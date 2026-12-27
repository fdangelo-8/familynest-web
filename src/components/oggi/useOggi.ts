"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  subscribeListsChanged,
  type ListKind,
} from "@/components/aggiungi/coordination";
import { subscribeEventsChanged } from "@/lib/events-changed";
import { subscribePendingChecks } from "@/lib/pending-checks";
import { createClient } from "@/lib/supabase/client";
import {
  readOggi,
  readShopping,
  type Client,
  type OggiData,
  type ReadFailure,
} from "./read";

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

/** Without a working realtime channel the page is read again this often. */
const FALLBACK_POLL_MS = 4000;

const START: State = {
  data: null,
  failure: null,
  stale: false,
  lastOkAt: 0,
  settled: false,
};

export type Oggi = State & {
  /** A new reading is going on while the page already shows data */
  reading: boolean;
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
  const [reading, setReading] = useState(false);
  const clientRef = useRef<Client | null>(null);
  const dataRef = useRef<OggiData | null>(null);
  const todayKeyRef = useRef(todayKey);
  const sequence = useRef(0);
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  const refresh = useCallback(async (): Promise<void> => {
    clientRef.current ??= createClient();
    const mine = ++sequence.current;
    if (dataRef.current) setReading(true);
    const result = await readOggi(
      clientRef.current,
      todayKeyRef.current,
      dataRef.current?.welcome ?? null,
    );
    // A newer reading wins.
    if (mine !== sequence.current) return;
    setReading(false);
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

  /**
   * The background read of the shopping list (realtime, and the fallback
   * poll): only the list is read and only if it changed, and it never touches
   * `stale` or `failure`. The alert «Non riusciamo ad aggiornare» is the
   * business of the readings the person causes: a background read must not
   * make it vanish under the finger that is about to tap «Riprova», nor flash
   * a new alert for a list nobody asked about.
   */
  const refreshShopping = useCallback(async (): Promise<void> => {
    const current = dataRef.current;
    if (!current) return;
    clientRef.current ??= createClient();
    const mine = sequence.current;
    try {
      const shopping = await readShopping(clientRef.current);
      // A full reading started meanwhile has the newer truth.
      if (mine !== sequence.current || dataRef.current !== current) return;
      const same =
        shopping.length === current.shopping.length &&
        shopping.every(
          (item, index) =>
            JSON.stringify(item) === JSON.stringify(current.shopping[index]),
        );
      if (same) return;
      const next = { ...current, shopping, shoppingCount: shopping.length };
      dataRef.current = next;
      setState((previous) => ({ ...previous, data: next }));
    } catch {
      // Nothing to say: the next reading will try again.
    }
  }, []);

  const refreshShoppingRef = useRef(refreshShopping);
  useEffect(() => {
    refreshRef.current = refresh;
    refreshShoppingRef.current = refreshShopping;
  }, [refresh, refreshShopping]);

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
    // Back online: the old failure says nothing any more, the page reads again
    // and the notice of the failed update comes back only if this one fails.
    const onOnline = () => {
      setState((previous) => ({ ...previous, stale: false }));
      reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const kinds: ListKind[] = ["todos", "deadlines", "shopping"];
    const stops = kinds.map((kind) => subscribeListsChanged(kind, reload));
    stops.push(subscribeEventsChanged(reload));
    // A check was written (maybe started by the page before): read again so
    // a refusal or an old reading lines up with the database.
    stops.push(subscribePendingChecks(reload));
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      stops.forEach((stop) => stop());
    };
  }, []);

  // The shopping list in real time (decision 4 of 20/12): when another session
  // of the Nest changes `shopping_items` the page reads again. An unknown id of
  // a deletion is ignored (it can come from another Nest).
  const householdId = state.data?.people.householdId ?? null;
  const shoppingIdsRef = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    shoppingIdsRef.current = new Set(state.data?.shopping.map((i) => i.id));
  }, [state.data]);
  const [realtimeOk, setRealtimeOk] = useState(false);
  useEffect(() => {
    if (!householdId) return;
    clientRef.current ??= createClient();
    const supabase = clientRef.current;
    let closed = false;
    let timer: number | undefined;
    let channel: ReturnType<Client["channel"]> | null = null;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refreshShoppingRef.current(), 120);
    };
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (closed) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      const filter = `household_id=eq.${householdId}`;
      channel = supabase
        .channel(`oggi-shopping-${householdId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "shopping_items",
            filter,
          },
          schedule,
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "shopping_items",
            filter,
          },
          schedule,
        )
        .on(
          // A deletion cannot be filtered by Nest: it arrives with the bare id.
          "postgres_changes",
          { event: "DELETE", schema: "public", table: "shopping_items" },
          (payload) => {
            const id = (payload.old as { id?: string }).id;
            if (id && shoppingIdsRef.current.has(id)) schedule();
          },
        )
        .subscribe((status) => {
          const connected = status === "SUBSCRIBED";
          setRealtimeOk(connected);
          // What happened while the channel was down is not sent again.
          if (connected) schedule();
        });
    })();
    return () => {
      closed = true;
      window.clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [householdId]);

  // Without a working channel the page reads again every few seconds.
  useEffect(() => {
    if (!householdId || realtimeOk) return;
    const timer = window.setInterval(() => {
      // Not while the tab is hidden: nobody sees the list.
      if (document.visibilityState === "visible") {
        void refreshShoppingRef.current();
      }
    }, FALLBACK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [householdId, realtimeOk]);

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

  return { ...state, reading, retrying, retry };
}
