"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  subscribeListsChanged,
  type ListKind,
} from "@/components/aggiungi/coordination";
import { subscribeEventsChanged } from "@/lib/events-changed";
import { createClient } from "@/lib/supabase/client";
import { readOggi, type Client, type OggiData, type ReadFailure } from "./read";

type State = {
  /** Last good reading; null until the first one works */
  data: OggiData | null;
  /** Why the first reading failed (nothing to show yet) */
  failure: ReadFailure | null;
  /** A later reading failed: the page keeps what it has */
  stale: boolean;
  /** Epoch ms of the last reading that worked */
  lastOkAt: number;
  /** The first reading is over, well or badly */
  settled: boolean;
};

const START: State = {
  data: null,
  failure: null,
  stale: false,
  lastOkAt: 0,
  settled: false,
};

export type Oggi = State & {
  retrying: boolean;
  retry: () => void;
};

/**
 * Reads everything Oggi shows, all or nothing, and keeps the last good
 * reading when a later one fails. It reads again when the page is opened,
 * when the person comes back to it (`visibilitychange`), when the connection
 * returns, when someone saves from Aggiungi, after «Riprova» and when the day
 * changes (the caller passes the new `todayKey`).
 */
export function useOggi(todayKey: string): Oggi {
  const [state, setState] = useState<State>(START);
  const [retrying, setRetrying] = useState(false);
  const clientRef = useRef<Client | null>(null);
  const dataRef = useRef<OggiData | null>(null);
  const todayKeyRef = useRef(todayKey);
  const sequence = useRef(0);
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  const refresh = useCallback(async (): Promise<void> => {
    clientRef.current ??= createClient();
    const mine = ++sequence.current;
    const result = await readOggi(
      clientRef.current,
      todayKeyRef.current,
      dataRef.current?.welcome ?? null,
    );
    // A newer reading wins.
    if (mine !== sequence.current) return;
    if (result.ok) {
      dataRef.current = result.data;
      setState({
        data: result.data,
        failure: null,
        stale: false,
        lastOkAt: Date.now(),
        settled: true,
      });
      return;
    }
    setState((previous) => ({
      ...previous,
      failure: previous.data ? null : result.reason,
      stale: previous.data !== null,
      settled: true,
    }));
  }, []);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // First reading, and again when the day changes.
  useEffect(() => {
    todayKeyRef.current = todayKey;
    void refresh();
  }, [refresh, todayKey]);

  useEffect(() => {
    const reload = () => void refreshRef.current();
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", reload);
    const kinds: ListKind[] = ["todos", "deadlines", "shopping"];
    const stops = kinds.map((kind) => subscribeListsChanged(kind, reload));
    stops.push(subscribeEventsChanged(reload));
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", reload);
      stops.forEach((stop) => stop());
    };
  }, []);

  const retry = useCallback(() => {
    setRetrying(true);
    void (async () => {
      try {
        await refreshRef.current();
      } finally {
        setRetrying(false);
      }
    })();
  }, []);

  return { ...state, retrying, retry };
}
