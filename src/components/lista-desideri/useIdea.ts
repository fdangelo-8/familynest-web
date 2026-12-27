"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { IdeaDetail } from "./model";

export type IdeaStatus = "loading" | "ready" | "error" | "missing";

type ReadResult =
  { kind: "ok"; idea: IdeaDetail } | { kind: "missing" } | { kind: "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** PostgREST gives an object for a one-to-one link and an array otherwise. */
function asList<T>(value: T | T[] | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

/**
 * Reads one idea of the list of `childId` with the session of the user (RLS
 * decides). The name of who gives is read here and only for this idea (D2);
 * the names of the other adults only when the idea is taken. Only the fact of
 * a failure is kept: error objects can carry rows and are never read.
 */
async function readIdea(childId: string, ideaId: string): Promise<ReadResult> {
  if (!UUID.test(ideaId)) return { kind: "missing" };
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("wishlist_items")
      .select(
        "id, title, note, private_note, price_cents, occasion, url, shop_name, added_by_member_id, created_at, wishlists!inner(member_id), wishlist_reservations(giver_name, created_at)",
      )
      .eq("id", ideaId)
      .eq("wishlists.member_id", childId)
      .maybeSingle();
    if (error) return { kind: "error" };
    if (!data) return { kind: "missing" };

    const taken = asList(data.wishlist_reservations)[0] ?? null;
    let otherAdults: string[] = [];
    if (taken) {
      const [adults, session] = await Promise.all([
        supabase
          .from("household_members")
          .select("id, name, user_id")
          .eq("kind", "adult")
          .not("user_id", "is", null)
          .order("created_at", { ascending: true }),
        supabase.auth.getSession(),
      ]);
      if (adults.error || session.error) return { kind: "error" };
      const me = session.data.session?.user.id ?? null;
      otherAdults = adults.data
        .filter((adult) => adult.user_id !== me)
        .map((adult) => adult.name);
    }

    return {
      kind: "ok",
      idea: {
        id: data.id,
        title: data.title,
        note: data.note,
        privateNote: data.private_note,
        priceCents: data.price_cents,
        occasion: data.occasion,
        url: data.url,
        shopName: data.shop_name,
        addedById: data.added_by_member_id,
        createdAt: data.created_at,
        reservation: taken
          ? { giverName: taken.giver_name, createdAt: taken.created_at }
          : null,
        otherAdults,
      },
    };
  } catch {
    return { kind: "error" };
  }
}

export type Idea = {
  status: IdeaStatus;
  idea: IdeaDetail | null;
  /** «Riprova» is reading */
  retrying: boolean;
  retry: () => Promise<boolean>;
  /** Reads again after a change. Resolves with `false` if the reading failed. */
  reload: () => Promise<boolean>;
};

/** Reads the idea in the browser, so the HTML carries nothing of it. */
export function useIdea(childId: string, ideaId: string): Idea {
  const [status, setStatus] = useState<IdeaStatus>("loading");
  const [idea, setIdea] = useState<IdeaDetail | null>(null);
  const [retrying, setRetrying] = useState(false);
  const alive = useRef(true);
  const sequence = useRef(0);

  const run = useCallback(async (): Promise<boolean> => {
    const mine = ++sequence.current;
    const result = await readIdea(childId, ideaId);
    if (!alive.current || mine !== sequence.current)
      return result.kind === "ok";
    if (result.kind === "ok") {
      setIdea(result.idea);
      setStatus("ready");
      return true;
    }
    // A failed re-reading keeps what is on screen (the page says it may be old).
    if (result.kind === "error") {
      setStatus((current) => (current === "ready" ? current : "error"));
    } else {
      setStatus("missing");
    }
    return false;
  }, [childId, ideaId]);

  useEffect(() => {
    alive.current = true;
    // Reads once when the idea opens (and when it changes).
    const first = () => {
      setStatus("loading");
      setIdea(null);
      void run();
    };
    first();
    return () => {
      alive.current = false;
    };
  }, [run]);

  const retry = useCallback(async () => {
    setRetrying(true);
    const ok = await run();
    if (alive.current) setRetrying(false);
    return ok;
  }, [run]);

  return { status, idea, retrying, retry, reload: run };
}
