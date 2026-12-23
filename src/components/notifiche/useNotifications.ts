"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useNotificationCount } from "@/components/ui/AppFrame/NotificationCount";
import { useOnline } from "@/lib/connection";
import { it } from "@/lib/i18n/messages/it";
import {
  listNotifications,
  markNotificationsRead,
  type NotificationFailure,
  type NotificationItem,
} from "@/lib/notifications";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import {
  readContext,
  readSummary,
  type PageContext,
  type SummaryState,
} from "./data";

type Client = SupabaseClient<Database>;

export type PageStatus = "loading" | "ready" | "error";

/** What one successful reading of the page gives. */
export type Loaded = {
  notifications: NotificationItem[];
  context: PageContext;
  summary: SummaryState;
  /** The moment of the reading: «oggi», «domani» and the hours follow it */
  now: Date;
};

/**
 * Reads the page in the browser (so it owns its loading and error states),
 * keeps which notifications were new when it opened, and runs «Segna tutte
 * come lette». When the connection comes back the page is read again.
 *
 * Opening the page marks the shown notifications read, but the dots stay for
 * the whole visit: the bell number is set (`setCount`) BEFORE the marking, so
 * a count read that was already on its way cannot take the dot away.
 */
export function useNotifications() {
  const { setCount } = useNotificationCount();
  const clientRef = useRef<Client | null>(null);
  const sequence = useRef(0);
  const newIdsRef = useRef<ReadonlySet<string>>(new Set());

  const [status, setStatus] = useState<PageStatus>("loading");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(new Set());
  const [retrying, setRetrying] = useState(false);
  const [summaryRetrying, setSummaryRetrying] = useState(false);
  const [marking, setMarking] = useState(false);
  const [allMarked, setAllMarked] = useState(false);
  const [markFailure, setMarkFailure] = useState<NotificationFailure | null>(
    null,
  );
  const [announcement, setAnnouncement] = useState("");
  const online = useOnline();

  const getClient = useCallback((): Client => {
    clientRef.current ??= createClient();
    return clientRef.current;
  }, []);

  /** Reads everything. "failed": nothing new to show; "stale": a newer read took over. */
  const load = useCallback(async (): Promise<"ok" | "failed" | "stale"> => {
    const mine = ++sequence.current;
    const now = new Date();
    const client = getClient();
    const contextRead = readContext(client);
    const [list, context, summary] = await Promise.all([
      listNotifications(client, now),
      contextRead,
      contextRead.then((found): Promise<SummaryState> | SummaryState =>
        found ? readSummary(client, found, now) : { kind: "error" },
      ),
    ]);
    if (mine !== sequence.current) return "stale";
    if (!list.ok || !context) return "failed";

    const unread = list.notifications
      .filter((item) => item.readAt === null)
      .map((item) => item.id);
    const nextNew = new Set([...newIdsRef.current, ...unread]);
    newIdsRef.current = nextNew;
    setNewIds(nextNew);
    setLoaded({ notifications: list.notifications, context, summary, now });
    setStatus("ready");
    setAllMarked(false);
    // The bell keeps the number of the opening; then the shown ones are read.
    setCount(list.notifications.filter((item) => nextNew.has(item.id)).length);
    void markNotificationsRead(unread, client);
    return "ok";
  }, [getClient, setCount]);

  useEffect(() => {
    let alive = true;
    void load().then((result) => {
      if (alive && result === "failed") setStatus("error");
    });
    return () => {
      alive = false;
    };
  }, [load]);

  // Back online: read again by itself (the offline notice has no «Riprova»).
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) void load();
    wasOnline.current = online;
  }, [online, load]);

  /** «Riprova» of the page error. */
  const retry = useCallback(() => {
    setRetrying(true);
    void load().finally(() => setRetrying(false));
  }, [load]);

  /** «Riprova» of the summary alone; true when it now can be shown. */
  const retrySummary = useCallback(async (): Promise<boolean> => {
    if (!loaded) return false;
    setSummaryRetrying(true);
    const now = new Date();
    const summary = await readSummary(getClient(), loaded.context, now);
    setLoaded((current) => (current ? { ...current, summary } : current));
    setSummaryRetrying(false);
    return summary.kind === "ready";
  }, [getClient, loaded]);

  /** «Segna tutte come lette» (computer). */
  const markAll = useCallback(async () => {
    if (marking || !online || allMarked || newIdsRef.current.size === 0) return;
    setMarking(true);
    setMarkFailure(null);
    const result = await markNotificationsRead(
      [...newIdsRef.current],
      getClient(),
    );
    setMarking(false);
    if (!result.ok) {
      setMarkFailure(result.reason);
      return;
    }
    newIdsRef.current = new Set();
    setNewIds(newIdsRef.current);
    setCount(0);
    setAllMarked(true);
    setAnnouncement(it.notifiche.markAllDone);
  }, [allMarked, getClient, marking, online, setCount]);

  return {
    status,
    loaded,
    newIds,
    online,
    retry,
    retrying,
    retrySummary,
    summaryRetrying,
    markAll,
    marking,
    allMarked,
    markFailure,
    announcement,
    getClient,
  };
}
