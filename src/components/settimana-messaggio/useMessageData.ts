"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyedEvent, Member } from "@/components/calendario/model";
import { keyEvents } from "@/components/calendario/model";
import { readRoster } from "@/components/calendario/usePeriodData";
import { addDaysToDayKey, startOfDay } from "@/lib/datetime";
import { listCalendarEvents } from "@/lib/household-events";
import { createClient } from "@/lib/supabase/client";

export type MessageData =
  | { state: "loading" }
  /** `network`: no answer at all (status 0), not an error of the server */
  | { state: "error"; network: boolean }
  | {
      state: "ready";
      nestName: string;
      events: KeyedEvent[];
      members: Member[];
    };

/**
 * Reads what the message of a week needs, in the browser (#537, §5): the name
 * of the Nest (`households.name`, the only place it is read), the people and
 * the events of the week. If one reading fails the whole message fails: no
 * message with a piece missing. The text of the message is never sent
 * anywhere by this hook.
 */
export function useMessageData(weekKey: string): {
  data: MessageData;
  retry: () => void;
} {
  const [data, setData] = useState<MessageData>({ state: "loading" });
  const sequence = useRef(0);
  const nestRef = useRef<{ name: string; members: Member[] } | null>(null);

  const read = useCallback(async (key: string) => {
    const mine = ++sequence.current;
    // Back to loading after the effect has run (no state set inside it).
    await Promise.resolve();
    if (sequence.current !== mine) return;
    setData({ state: "loading" });
    let network = false;
    const onStatus = (status: number) => {
      if (status === 0) network = true;
    };
    let next: MessageData | null = null;
    try {
      const client = createClient();
      const from = startOfDay(key);
      const to = startOfDay(addDaysToDayKey(key, 7));
      const [nest, events] = await Promise.all([
        nestRef.current
          ? Promise.resolve(nestRef.current)
          : (async () => {
              const [household, roster] = await Promise.all([
                client.from("households").select("name").limit(1),
                readRoster(client),
              ]);
              if (household.error) onStatus(household.status);
              const name = household.data?.[0]?.name;
              if (household.error || typeof name !== "string" || !roster) {
                return null;
              }
              return { name, members: roster.members };
            })(),
        listCalendarEvents(from, to, client, { onStatus }),
      ]);
      if (nest && events.ok) {
        nestRef.current = nest;
        next = {
          state: "ready",
          nestName: nest.name,
          events: keyEvents(events.events),
          members: nest.members,
        };
      }
    } catch {
      next = null;
    }
    // A newer reading wins.
    if (sequence.current === mine) {
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      setData(next ?? { state: "error", network: network || offline });
    }
  }, []);

  useEffect(() => {
    void read(weekKey);
  }, [read, weekKey]);

  const retry = useCallback(() => void read(weekKey), [read, weekKey]);
  return { data, retry };
}
