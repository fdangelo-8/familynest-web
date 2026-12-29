"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  keyEvents,
  type KeyedEvent,
  type Roster,
} from "@/components/calendario/model";
import { readRoster } from "@/components/calendario/usePeriodData";
import {
  listOccasions,
  listSchoolDaysOff,
  type Occasion,
  type SchoolDaysOff,
} from "@/lib/calendar-marks";
import { addDaysToDayKey, startOfDay } from "@/lib/datetime";
import { subscribeEventsChanged } from "@/lib/events-changed";
import {
  listCalendarEvents,
  listEventOverlaps,
  type EventOverlap,
} from "@/lib/household-events";
import { useEntryWithPending } from "@/lib/pending-events";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

type Client = SupabaseClient<Database>;

export type MonthEntry = {
  events: KeyedEvent[];
  overlaps: EventOverlap[];
  occasions: Occasion[];
  schoolDaysOff: SchoolDaysOff[];
  /** Epoch ms of the last successful read of this month */
  readAt: number;
};

export type MonthData = {
  /** The month, once read at least one time */
  entry: MonthEntry | undefined;
  roster: Roster | null;
  /** The last reading of this month did not succeed */
  failed: boolean;
  /** It did not for want of an answer: the network, not the server */
  noAnswer: boolean;
  /** «Riprova» is running */
  retrying: boolean;
  retry: () => void;
};

/**
 * Reads the whole grid of a month in the browser (A6, #539, rule 9): the
 * events, the overlaps, the occasions and the days without school are one
 * reading, so if one of the four fails the month fails. `startKey` is the
 * Monday that opens the grid and `days` how many days it has (28 to 42).
 * Months already read stay in memory while the page is open; they are read
 * again at each change of month, with «Riprova», when the network comes back
 * and when an event is saved from Add.
 */
export function useMonthData(startKey: string, days: number): MonthData {
  const [entries, setEntries] = useState<Record<string, MonthEntry>>({});
  const [failures, setFailures] = useState<
    Record<string, "network" | "server" | false>
  >({});
  const [roster, setRoster] = useState<Roster | null>(null);
  const [retrying, setRetrying] = useState(false);

  const entriesRef = useRef(entries);
  const rosterRef = useRef<Roster | null>(null);
  const clientRef = useRef<Client | null>(null);
  const sequence = useRef<Record<string, number>>({});
  const open = useRef({ startKey, days });
  const cacheKey = `${startKey}|${days}`;

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);
  useEffect(() => {
    open.current = { startKey, days };
  }, [startKey, days]);

  const read = useCallback(
    async (from: string, length: number, keepFailure = false) => {
      const key = `${from}|${length}`;
      const mine = (sequence.current[key] ?? 0) + 1;
      sequence.current[key] = mine;
      // A month never read goes back to loading while it is read again.
      await Promise.resolve();
      if (!keepFailure && !entriesRef.current[key]) {
        setFailures((state) =>
          state[key] ? { ...state, [key]: false } : state,
        );
      }
      let found: Omit<MonthEntry, "readAt"> | null = null;
      let nextRoster: Roster | null = null;
      let answered = true;
      const onStatus = (status: number) => {
        if (status === 0) answered = false;
      };
      try {
        clientRef.current ??= createClient();
        const client = clientRef.current;
        const last = addDaysToDayKey(from, length - 1);
        const start = startOfDay(from);
        const end = startOfDay(addDaysToDayKey(from, length));
        const [events, overlaps, occasions, school, members] =
          await Promise.all([
            listCalendarEvents(start, end, client, { onStatus }),
            listEventOverlaps(start, end, client, { onStatus }),
            listOccasions(from, last, client),
            listSchoolDaysOff(from, last, client),
            rosterRef.current
              ? Promise.resolve(rosterRef.current)
              : readRoster(client),
          ]);
        if (events.ok && overlaps.ok && occasions.ok && school.ok && members) {
          found = {
            events: keyEvents(events.events),
            overlaps: overlaps.overlaps,
            occasions: occasions.occasions,
            schoolDaysOff: school.periods,
          };
          nextRoster = members;
        }
      } catch {
        found = null;
      }
      // A newer reading of the same month wins.
      if (sequence.current[key] !== mine) return;
      if (found === null || nextRoster === null) {
        const kind = answered && navigator.onLine ? "server" : "network";
        setFailures((state) => ({ ...state, [key]: kind }));
        return;
      }
      const entry: MonthEntry = { ...found, readAt: Date.now() };
      rosterRef.current = nextRoster;
      setRoster(nextRoster);
      setEntries((state) => ({ ...state, [key]: entry }));
      setFailures((state) => (state[key] ? { ...state, [key]: false } : state));
    },
    [],
  );

  useEffect(() => {
    void read(startKey, days);
  }, [read, startKey, days]);

  // The network goes away or comes back, or an event was saved from Add over
  // this page: read the open month again.
  useEffect(() => {
    const reload = () => void read(open.current.startKey, open.current.days);
    window.addEventListener("online", reload);
    window.addEventListener("offline", reload);
    const stop = subscribeEventsChanged(reload);
    return () => {
      stop();
      window.removeEventListener("online", reload);
      window.removeEventListener("offline", reload);
    };
  }, [read]);

  const retry = useCallback(() => {
    setRetrying(true);
    void read(open.current.startKey, open.current.days, true).finally(() =>
      setRetrying(false),
    );
  }, [read]);

  // With what waits on the phone for the network (#1199).
  const entry = useEntryWithPending(
    entries[cacheKey],
    startKey,
    days,
    roster?.members,
  );

  return {
    entry,
    roster,
    failed: !!failures[cacheKey],
    noAnswer: failures[cacheKey] === "network",
    retrying,
    retry,
  };
}
