"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Ride } from "@/components/calendario-computer/model";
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

export type WeekEntry = {
  events: KeyedEvent[];
  overlaps: EventOverlap[];
  /** Who takes and picks up, and when; empty unless asked for */
  rides: Ride[];
  /** Linked accounts not updating (#1113); empty if they could not be read */
  delays: StaleAccount[];
  /** Epoch ms of the last successful read of this week */
  readAt: number;
};

export type WeekData = {
  /** The week, once read at least one time */
  entry: WeekEntry | undefined;
  roster: Roster | null;
  /** The last reading of this week did not succeed */
  failed: boolean;
  /** It did not for want of an answer: the network, not the server */
  noAnswer: boolean;
  /** «Riprova» is running */
  retrying: boolean;
  retry: () => void;
};

/**
 * `list_rides` of the period, or null on failure. Only the columns shown.
 * It takes two days of Rome (`YYYY-MM-DD`), both included.
 */
async function readRides(
  client: Client,
  firstDay: string,
  lastDay: string,
): Promise<Ride[] | null> {
  const { data, error } = await client.rpc("list_rides", {
    p_from: firstDay,
    p_to: lastDay,
  });
  if (error || !Array.isArray(data)) return null;
  return data.map((row) => ({
    eventId: row.event_id,
    leg: row.leg,
    memberId: row.member_id,
    rideAt: row.ride_at,
    occurrenceDate: row.occurrence_date,
  }));
}

/**
 * Reads the seven days of a week in the browser (#537, §6 of the issue): the
 * events (`list_calendar_events`) and the overlaps (`list_event_overlaps`) are
 * one reading, so if one fails the whole week fails. Weeks already read stay
 * in memory while the page is open; they are read again at each change of
 * week, with «Riprova», when the network comes back and when an event is
 * saved from Add.
 */
export function useWeekData(
  weekKey: string,
  /** `days` 1 for the day on the computer; `rides` also reads `list_rides` (A4c) */
  { days = 7, rides = false }: { days?: number; rides?: boolean } = {},
): WeekData {
  const [entries, setEntries] = useState<Record<string, WeekEntry>>({});
  const [failures, setFailures] = useState<
    Record<string, "network" | "server" | false>
  >({});
  const [roster, setRoster] = useState<Roster | null>(null);
  const [retrying, setRetrying] = useState(false);

  const entriesRef = useRef(entries);
  const rosterRef = useRef<Roster | null>(null);
  const clientRef = useRef<Client | null>(null);
  const sequence = useRef<Record<string, number>>({});
  const currentKey = useRef(weekKey);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);
  useEffect(() => {
    currentKey.current = weekKey;
  }, [weekKey]);

  const read = useCallback(
    async (key: string, keepFailure = false): Promise<void> => {
      const mine = (sequence.current[key] ?? 0) + 1;
      sequence.current[key] = mine;
      // A week never read goes back to loading while it is read again.
      await Promise.resolve();
      if (!keepFailure && !entriesRef.current[key]) {
        setFailures((current) =>
          current[key] ? { ...current, [key]: false } : current,
        );
      }
      let events: KeyedEvent[] | null = null;
      let overlaps: EventOverlap[] | null = null;
      let nextRoster: Roster | null = null;
      let nextRides: Ride[] = [];
      let delays: StaleAccount[] = [];
      let answered = true;
      const onStatus = (status: number) => {
        if (status === 0) answered = false;
      };
      try {
        clientRef.current ??= createClient();
        const client = clientRef.current;
        const from = startOfDay(key);
        const to = startOfDay(addDaysToDayKey(key, days));
        const [result, overlapResult, members, rideRows, stale] =
          await Promise.all([
            listCalendarEvents(from, to, client, { onStatus }),
            listEventOverlaps(from, to, client, { onStatus }),
            rosterRef.current
              ? Promise.resolve(rosterRef.current)
              : readRoster(client),
            rides
              ? readRides(client, key, addDaysToDayKey(key, days - 1))
              : Promise.resolve<Ride[] | null>([]),
            readStaleAccounts(client),
          ]);
        if (result.ok && overlapResult.ok && members && rideRows) {
          events = keyEvents(result.events);
          overlaps = overlapResult.overlaps;
          nextRoster = members;
          nextRides = rideRows;
          delays = stale;
        }
      } catch {
        events = null;
      }
      // A newer reading of the same week wins.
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
          rides: nextRides,
          delays,
          readAt: Date.now(),
        },
      }));
      setFailures((current) =>
        current[key] ? { ...current, [key]: false } : current,
      );
    },
    [days, rides],
  );

  useEffect(() => {
    void read(weekKey);
  }, [read, weekKey]);

  // The network goes away or comes back, or an event was saved from Add over
  // this page: read the open week again.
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
    entries[weekKey],
    weekKey,
    days,
    roster?.members,
  );

  return {
    entry,
    roster,
    failed: !!failures[weekKey],
    noAnswer: failures[weekKey] === "network",
    retrying,
    retry,
  };
}
