"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  subscribeListsChanged,
  type ListKind,
} from "@/components/aggiungi/coordination";
import { toDayKey } from "@/lib/datetime";
import { canKeepLocalCopy, onDeviceCleared } from "@/lib/device-data";
import { subscribeEventsChanged } from "@/lib/events-changed";
import { subscribePendingChecks } from "@/lib/pending-checks";
import { createClient } from "@/lib/supabase/client";
import {
  readTodaySnapshot,
  saveTodaySnapshot,
  type TodaySnapshotV1,
} from "@/lib/today-snapshot";
import { buildTodaySnapshot } from "./snapshot";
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

/** Back online the page reads up to this many times before saying it failed. */
const ONLINE_ROUND_READS = 3;
/** The wait after the 1st and after the 2nd failed reading of that round. */
const ONLINE_ROUND_WAITS_MS: readonly number[] = [2000, 5000];

/** `superseded`: a newer reading started, this answer counts for nothing. */
type ReadOutcome = "ok" | "failed" | "superseded";

const START: State = {
  data: null,
  failure: null,
  stale: false,
  lastOkAt: 0,
  settled: false,
};

/**
 * The copy of the phone after a reading that fully worked (#1008). Only where
 * the device may keep it: in a browser tab nothing is written or removed.
 */
function keepCopy(data: OggiData, readAt: Date, dayKey: string): void {
  // A reading across midnight holds the rows of the day before: not written.
  if (!canKeepLocalCopy() || toDayKey(readAt) !== dayKey) return;
  void saveTodaySnapshot(buildTodaySnapshot(data, readAt, dayKey)).catch(
    () => undefined,
  );
}

/** Whose copy of the phone the page may show: decided by the server. */
export type CopyOwner = { householdId: string; meId: string };

export type Oggi = State & {
  /**
   * The copy of the phone, to show while there is no reading; `null` when
   * there is none that can be used (#1008)
   */
  copy: TodaySnapshotV1 | null;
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
 *
 * Back online it makes a «round»: up to `ONLINE_ROUND_READS` readings, and only
 * the failure of the last one is shown (#1167). Going offline, leaving the page
 * or any other full reading ends the round.
 */
export function useOggi(todayKey: string, owner: CopyOwner): Oggi {
  const [state, setState] = useState<State>(START);
  const [copy, setCopy] = useState<TodaySnapshotV1 | null>(null);
  const { householdId: ownerHousehold, meId: ownerId } = owner;
  const [retrying, setRetrying] = useState(false);
  const [reading, setReading] = useState(false);
  const clientRef = useRef<Client | null>(null);
  const dataRef = useRef<OggiData | null>(null);
  const todayKeyRef = useRef(todayKey);
  const sequence = useRef(0);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const [inRound, setInRound] = useState(false);
  const round = useRef(0);
  const roundTimer = useRef<number | undefined>(undefined);
  /** A failure of a round was not shown: going offline may have to say it. */
  const heldBack = useRef(false);

  /**
   * One reading of everything. `quiet`: a failure leaves the page as it is
   * (the skeleton too), unless the round ended while the reading was going on.
   */
  const read = useCallback(async (quiet: boolean): Promise<ReadOutcome> => {
    clientRef.current ??= createClient();
    const mine = ++sequence.current;
    const myRound = round.current;
    if (dataRef.current) setReading(true);
    const readAt = new Date();
    const dayKey = todayKeyRef.current;
    const result = await readOggi(
      clientRef.current,
      dayKey,
      dataRef.current?.welcome ?? null,
    );
    // A newer reading wins.
    if (mine !== sequence.current) return "superseded";
    setReading(false);
    // Only a quiet failure leaves the round going.
    if (result.ok || !quiet) setInRound(false);
    if (result.ok) {
      dataRef.current = result.data;
      keepCopy(result.data, readAt, dayKey);
      setState({
        data: result.data,
        failure: null,
        stale: false,
        lastOkAt: Date.now(),
        settled: true,
      });
      return "ok";
    }
    const roundGoesOn = myRound === round.current;
    if (quiet && roundGoesOn) heldBack.current = true;
    setState((previous) =>
      // With data on screen a quiet failure says nothing, even after the round.
      quiet && (roundGoesOn || previous.settled)
        ? previous
        : {
            ...previous,
            failure: previous.data ? null : result.reason,
            stale: previous.data !== null,
            settled: true,
          },
    );
    return "failed";
  }, []);

  /** No further reading of the round starts. */
  const cancelRound = useCallback(() => {
    round.current += 1;
    window.clearTimeout(roundTimer.current);
  }, []);

  const stopRound = useCallback(() => {
    cancelRound();
    setInRound(false);
  }, [cancelRound]);

  const startRound = useCallback(() => {
    cancelRound();
    const mine = round.current;
    setInRound(true);
    const attempt = async (number: number): Promise<void> => {
      const last = number === ONLINE_ROUND_READS;
      const outcome = await read(!last);
      if (mine !== round.current || outcome !== "failed" || last) return;
      roundTimer.current = window.setTimeout(
        () => void attempt(number + 1),
        ONLINE_ROUND_WAITS_MS[number - 1],
      );
    };
    void attempt(1);
  }, [read, cancelRound]);

  /** A reading of its own: it takes the place of the round, if any. */
  const refresh = useCallback(async (): Promise<void> => {
    cancelRound();
    await read(false);
  }, [read, cancelRound]);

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

  // The copy of the phone, read while the first reading is on its way. One
  // that cannot be used (another day, person or Nest, too old) is removed by
  // the reader and never given. When the device is cleared it leaves the
  // screen too, and a reading of it still on its way is not taken.
  useEffect(() => {
    if (!canKeepLocalCopy()) return;
    let alive = true;
    const stopForgetting = onDeviceCleared(() => {
      alive = false;
      setCopy(null);
    });
    void readTodaySnapshot({
      householdId: ownerHousehold,
      meId: ownerId,
    }).then(
      (read) => {
        if (alive) setCopy(read);
      },
      () => undefined,
    );
    return () => {
      alive = false;
      stopForgetting();
    };
  }, [ownerHousehold, ownerId]);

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
    // Back online: the old failure says nothing any more (with nothing read yet
    // the error page stays, without «manca la rete»), and a round starts.
    const onOnline = () => {
      setState((previous) => ({
        ...previous,
        stale: false,
        failure: previous.failure ? "server" : null,
      }));
      startRound();
    };
    // Offline the round ends. With only the skeleton on screen and a failure
    // held back, it would stay there with nothing coming: the error shows.
    const onOffline = () => {
      stopRound();
      if (!heldBack.current) return;
      setState((previous) =>
        previous.settled
          ? previous
          : { ...previous, failure: "network", settled: true },
      );
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const kinds: ListKind[] = ["todos", "deadlines", "shopping"];
    const stops = kinds.map((kind) => subscribeListsChanged(kind, reload));
    stops.push(subscribeEventsChanged(reload));
    // A check was written (maybe started by the page before): read again so
    // a refusal or an old reading lines up with the database.
    stops.push(subscribePendingChecks(reload));
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      stops.forEach((stop) => stop());
      // The page is left: no reading of the round starts after this.
      stopRound();
    };
  }, [startRound, stopRound]);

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
      // Not while the tab is hidden: nobody sees the list. Not without a
      // connection either: back online the round of readings reads it at once.
      if (document.visibilityState === "visible" && navigator.onLine) {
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

  // The whole round, waits included, is one reading for who looks at the page.
  return { ...state, copy, reading: reading || inRound, retrying, retry };
}
