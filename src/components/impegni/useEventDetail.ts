"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getEventCalendarLink,
  readOccurrenceView,
  type EventCalendarLink,
  type MaskedOccurrence,
} from "@/lib/household-events";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import type { EventMember } from "@/components/evento-modulo/model";
import { readAlsoOnTarget, type AlsoOnTarget } from "./also-on";
import { readDetailOccurrence, type DetailOccurrence } from "./occurrence";

type EventOccurrence = DetailOccurrence;

type Client = SupabaseClient<Database>;

export type DetailState =
  | { status: "loading" }
  /** The reading failed (network or technical error) */
  | { status: "error" }
  /** No such event for this reader: gone, not visible, or not an occurrence */
  | { status: "missing" }
  /** The reader sees only that the author is busy («occupato», #1072) */
  | ({ status: "masked" } & MaskedOccurrence)
  | {
      status: "ready";
      occurrence: EventOccurrence;
      members: EventMember[];
      /** Member id of the signed-in user */
      meId: string;
      /** Where the event comes from (imported or sent to a linked calendar) */
      link: EventCalendarLink;
      /** The calendar of «Dove vanno i nuovi impegni» of the reader, if any */
      alsoOnTarget: AlsoOnTarget | null;
    };

const LOADING: DetailState = { status: "loading" };

type Read =
  | {
      kind: "ok";
      occurrence: EventOccurrence;
      members: EventMember[];
      meId: string;
      link: EventCalendarLink;
      alsoOnTarget: AlsoOnTarget | null;
    }
  | { kind: "missing" }
  | ({ kind: "masked" } & MaskedOccurrence)
  | { kind: "error" };

async function readMembers(
  supabase: Client,
): Promise<{ members: EventMember[]; meId: string } | null> {
  const [session, rows] = await Promise.all([
    supabase.auth.getSession(),
    supabase
      .from("household_members")
      .select("id, name, color, kind, user_id")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
  ]);
  const userId = session.data.session?.user.id;
  if (!userId || rows.error) return null;
  const members: EventMember[] = rows.data.map((row) => ({
    id: row.id,
    name: row.name,
    color: row.color,
    kind: row.kind,
    userId: row.user_id,
  }));
  const me = members.find((member) => member.userId === userId);
  return me ? { members, meId: me.id } : null;
}

/** Reads one occurrence and the members of the Nest. Never throws. */
async function read(
  supabase: Client,
  id: string,
  day: string | null,
): Promise<Read> {
  try {
    const [view, people, link, target] = await Promise.all([
      readOccurrenceView(
        id,
        day,
        () => readDetailOccurrence(supabase, id, day),
        supabase,
      ),
      readMembers(supabase),
      getEventCalendarLink(id, supabase),
      readAlsoOnTarget(supabase),
    ]);
    if (view.kind === "error") return { kind: "error" };
    // «Occupato» needs nothing else of what was read beside it.
    if (view.kind === "masked") return view;
    if (!people) return { kind: "error" };
    if (view.kind === "none") return { kind: "missing" };
    if (!link.ok || target === "error") return { kind: "error" };
    return {
      kind: "ok",
      occurrence: view.occurrence,
      members: people.members,
      meId: people.meId,
      link: link.link,
      alsoOnTarget: target,
    };
  } catch {
    return { kind: "error" };
  }
}

export type EventDetail = {
  state: DetailState;
  /** «Riprova» is reading again */
  retrying: boolean;
  retry: () => void;
  /** Reads again (after a save) for the given occurrence; resolves when done */
  reload: (id: string, day: string) => Promise<void>;
  /** The event turned out to be gone (deleted by someone else) */
  markMissing: () => void;
};

/**
 * Reads the occurrence in the browser, so the page shows its own loading and
 * error states and the server HTML carries no data of the event (#19).
 */
export function useEventDetail(
  eventId: string,
  day: string | null,
  /**
   * A new value goes back to the skeleton: what was read belongs to another
   * event (the panel passes from one to the next, #1024).
   */
  instance = "",
): EventDetail {
  const [stored, setStored] = useState<{
    instance: string;
    value: DetailState;
  }>({ instance, value: LOADING });
  const [retrying, setRetrying] = useState(false);
  const instanceRef = useRef(instance);
  const setState = useCallback(
    (value: DetailState) => setStored({ instance: instanceRef.current, value }),
    [],
  );
  const state: DetailState =
    stored.instance === instance ? stored.value : LOADING;
  const client = useRef<Client | null>(null);
  // What the page shows now: «Riprova» reads this, not the first address.
  const current = useRef<{ id: string; day: string | null }>({
    id: eventId,
    day,
  });
  const alive = useRef(true);
  const sequence = useRef(0);

  const getClient = useCallback((): Client => {
    client.current ??= createClient();
    return client.current;
  }, []);

  const run = useCallback(
    async (id: string, nextDay: string | null) => {
      const mine = ++sequence.current;
      current.current = { id, day: nextDay };
      const result = await read(getClient(), id, nextDay);
      // A newer reading took over, or the page is gone.
      if (!alive.current || mine !== sequence.current) return;
      if (result.kind === "ok") {
        setState({
          status: "ready",
          occurrence: result.occurrence,
          members: result.members,
          meId: result.meId,
          link: result.link,
          alsoOnTarget: result.alsoOnTarget,
        });
      } else if (result.kind === "masked") {
        setState({
          status: "masked",
          startsAt: result.startsAt,
          endsAt: result.endsAt,
          authorName: result.authorName,
        });
      } else {
        setState({ status: result.kind });
      }
    },
    [getClient, setState],
  );

  useEffect(() => {
    instanceRef.current = instance;
  }, [instance]);

  useEffect(() => {
    alive.current = true;
    void run(eventId, day);
    return () => {
      alive.current = false;
    };
  }, [run, eventId, day]);

  const retry = useCallback(() => {
    setRetrying(true);
    void run(current.current.id, current.current.day).finally(() => {
      if (alive.current) setRetrying(false);
    });
  }, [run]);

  const reload = useCallback(
    (id: string, nextDay: string) => run(id, nextDay),
    [run],
  );

  const markMissing = useCallback(() => {
    sequence.current += 1;
    setState({ status: "missing" });
  }, [setState]);

  return { state, retrying, retry, reload, markMissing };
}
