"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  keyEvents,
  type KeyedEvent,
  type Roster,
} from "@/components/calendario/model";
import {
  readStaleAccounts,
  type StaleAccount,
} from "@/components/calendario/staleAccounts";
import { readRoster } from "@/components/calendario/usePeriodData";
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

export type DayEntry = {
  events: KeyedEvent[];
  overlaps: EventOverlap[];
  /** Linked accounts not updating (#1113); empty if they could not be read */
  delays: StaleAccount[];
  /** Epoch ms of the last successful read of this day */
  readAt: number;
};

export type DayData = {
  /** The day, once read at least one time */
  entry: DayEntry | undefined;
  roster: Roster | null;
  /** The last reading of this day did not succeed */
  failed: boolean;
  /** It did not for want of an answer: the network, not the server */
  noAnswer: boolean;
  /** «Riprova» is running */
  retrying: boolean;
  retry: () => void;
};

/**
 * Reads one day (00:00-24:00, Rome) in the browser (#538, rule 10): the events
 * with their place (`list_calendar_events`) and the overlaps
 * (`list_event_overlaps`) are one reading, so if one fails the whole day
 * fails. Days already read stay in memory while the page is open; they are
 * read again at each change of day, with «Riprova», when the network comes
 * back and when an event is saved from Add.
 */
export function useDayData(dayKey: string): DayData {
  const [entries, setEntries] = useState<Record<string, DayEntry>>({});
  const [failures, setFailures] = useState<
    Record<string, "network" | "server" | false>
  >({});
  const [roster, setRoster] = useState<Roster | null>(null);
  const [retrying, setRetrying] = useState(false);

  const entriesRef = useRef(entries);
  const rosterRef = useRef<Roster | null>(null);
  const clientRef = useRef<Client | null>(null);
  const sequence = useRef<Record<string, number>>({});
  const currentKey = useRef(dayKey);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);
  useEffect(() => {
    currentKey.current = dayKey;
  }, [dayKey]);

  const read = useCallback(
    async (key: string, keepFailure = false): Promise<void> => {
      const mine = (sequence.current[key] ?? 0) + 1;
      sequence.current[key] = mine;
      // A day never read goes back to loading while it is read again.
      await Promise.resolve();
      if (!keepFailure && !entriesRef.current[key]) {
        setFailures((current) =>
          current[key] ? { ...current, [key]: false } : current,
        );
      }
      let events: KeyedEvent[] | null = null;
      let overlaps: EventOverlap[] | null = null;
      let nextRoster: Roster | null = null;
      let delays: StaleAccount[] = [];
      let answered = true;
      const onStatus = (status: number) => {
        if (status === 0) answered = false;
      };
      try {
        clientRef.current ??= createClient();
        const client = clientRef.current;
        const from = startOfDay(key);
        const to = startOfDay(addDaysToDayKey(key, 1));
        const [result, overlapResult, members, stale] = await Promise.all([
          listCalendarEvents(from, to, client, {
            keepLocation: true,
            onStatus,
          }),
          listEventOverlaps(from, to, client, { onStatus }),
          rosterRef.current
            ? Promise.resolve(rosterRef.current)
            : readRoster(client),
          readStaleAccounts(client),
        ]);
        if (result.ok && overlapResult.ok && members) {
          delays = stale;
          events = keyEvents(result.events);
          overlaps = overlapResult.overlaps;
          nextRoster = members;
        }
      } catch {
        events = null;
      }
      // A newer reading of the same day wins.
      if (sequence.current[key] !== mine) return;
      if (events === null || overlaps === null || nextRoster === null) {
        const kind = answered && navigator.onLine ? "server" : "network";
        setFailures((current) => ({ ...current, [key]: kind }));
        return;
      }
      rosterRef.current = nextRoster;
      setRoster(nextRoster);
      setEntries((current) => ({
        ...current,
        [key]: {
          events: events as KeyedEvent[],
          overlaps: overlaps as EventOverlap[],
          delays,
          readAt: Date.now(),
        },
      }));
      setFailures((current) =>
        current[key] ? { ...current, [key]: false } : current,
      );
    },
    [],
  );

  useEffect(() => {
    void read(dayKey);
  }, [read, dayKey]);

  // The network goes away or comes back, or an event was saved from Add over
  // this page: read the open day again.
  useEffect(() => {
    const reload = () => void read(currentKey.current);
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
    void read(currentKey.current, true).finally(() => setRetrying(false));
  }, [read]);

  // With what waits on the phone for the network (#1199).
  const entry = useEntryWithPending(
    entries[dayKey],
    dayKey,
    1,
    roster?.members,
  );

  return {
    entry,
    roster,
    failed: !!failures[dayKey],
    noAnswer: failures[dayKey] === "network",
    retrying,
    retry,
  };
}
