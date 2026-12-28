"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MEMBER_COLORS, type MemberColor } from "@/components/ui/Avatar/Avatar";
import { createClient } from "@/lib/supabase/client";
import type { LinkOccasion, WishItem, WishlistData } from "./model";

export type WishlistStatus = "loading" | "ready" | "error" | "missing";

type ReadResult =
  { kind: "ok"; data: WishlistData } | { kind: "missing" } | { kind: "error" };

const isMemberColor = (value: string): value is MemberColor =>
  (MEMBER_COLORS as ReadonlyArray<string>).includes(value);

/** PostgREST gives an object for a one-to-one link and an array otherwise. */
function asList<T>(value: T | T[] | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

/**
 * Reads the child and the list with the session of the signed-in user (RLS
 * decides what is visible). «Now» is taken here, in the browser. Only what the
 * page shows is read: never the name of who gives, the address of a shop, a
 * photo or the code of the link (it is only needed when sharing). On a failure
 * only the fact is kept: the error objects can carry the rows, so they are
 * never read, shown or logged.
 */
async function readWishlist(childId: string): Promise<ReadResult> {
  try {
    const supabase = createClient();
    const now = new Date();
    const [member, list, session] = await Promise.all([
      supabase
        .from("household_members")
        .select("id, kind, name, color, birth_date")
        .eq("id", childId)
        .maybeSingle(),
      supabase
        .from("wishlists")
        .select(
          "id, wishlist_items(id, title, note, private_note, price_cents, occasion, added_by_member_id, created_at, wishlist_reservations(item_id)), wishlist_share_links(occasion, expires_at, disabled_at)",
        )
        .eq("member_id", childId)
        .maybeSingle(),
      supabase.auth.getSession(),
    ]);
    if (member.error || list.error || session.error) return { kind: "error" };

    const child = member.data;
    if (!child || child.kind !== "child") return { kind: "missing" };
    if (!isMemberColor(child.color)) return { kind: "error" };

    const rows = asList(list.data?.wishlist_items);
    const authorIds = [
      ...new Set(
        rows
          .map((item) => item.added_by_member_id)
          .filter((id): id is string => id !== null),
      ),
    ];
    const userId = session.data.session?.user.id ?? null;
    const [authors, me] = await Promise.all([
      authorIds.length > 0
        ? supabase
            .from("household_members")
            .select("id, name")
            .in("id", authorIds)
        : Promise.resolve({ data: [], error: null }),
      userId
        ? supabase
            .from("household_members")
            .select("id")
            .eq("user_id", userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (authors.error || me.error) return { kind: "error" };

    const items: WishItem[] = rows.map((item) => ({
      id: item.id,
      title: item.title,
      note: item.note,
      privateNote: item.private_note,
      priceCents: item.price_cents,
      occasion: item.occasion,
      addedById: item.added_by_member_id,
      createdAt: item.created_at,
      reserved: asList(item.wishlist_reservations).length > 0,
    }));
    const links = asList(list.data?.wishlist_share_links);
    const active = links.find(
      (link) => link.disabled_at === null && new Date(link.expires_at) > now,
    );

    return {
      kind: "ok",
      data: {
        child: {
          id: child.id,
          name: child.name,
          color: child.color,
          birthDate: child.birth_date,
        },
        items,
        authors: Object.fromEntries(
          authors.data.map((author) => [author.id, author.name]),
        ),
        meId: me.data?.id ?? null,
        linkOccasion: active
          ? active.occasion === "birthday"
            ? "birthday"
            : "christmas"
          : null,
        readAt: now,
      },
    };
  } catch {
    return { kind: "error" };
  }
}

export type Wishlist = {
  status: WishlistStatus;
  data: WishlistData | null;
  /** The page was loaded, but the last reading failed (no network) */
  offline: boolean;
  /** «Riprova» is reading */
  retrying: boolean;
  /** «Riprova» of the page error and of the offline notice */
  retry: () => Promise<boolean>;
  /** Reads again after a change. Resolves with `false` if the reading failed. */
  reload: () => Promise<boolean>;
  /**
   * The link was just turned on or off and the database answered: shown at
   * once, also if the reading that follows fails.
   */
  setLinkOccasion: (occasion: LinkOccasion | null) => void;
};

/**
 * Reads the list in the browser, so the server HTML carries nothing of the
 * child and the page has its own loading and error states.
 */
export function useWishlist(childId: string): Wishlist {
  const [status, setStatus] = useState<WishlistStatus>("loading");
  const [data, setData] = useState<WishlistData | null>(null);
  const [offline, setOffline] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const alive = useRef(true);
  const sequence = useRef(0);
  const loaded = useRef(false);

  const run = useCallback(async (): Promise<boolean> => {
    const mine = ++sequence.current;
    const result = await readWishlist(childId);
    // A newer reading took over, or the page is gone.
    if (!alive.current || mine !== sequence.current)
      return result.kind === "ok";
    if (result.kind === "ok") {
      loaded.current = true;
      setData(result.data);
      setStatus("ready");
      setOffline(false);
      return true;
    }
    if (loaded.current && result.kind === "error") {
      // Keep what is on screen and say that it may be old.
      setOffline(true);
    } else {
      setStatus(result.kind);
    }
    return false;
  }, [childId]);

  useEffect(() => {
    alive.current = true;
    // Reads once when the page opens (and when the child changes).
    loaded.current = false;
    const first = () => {
      setStatus("loading");
      void run();
    };
    first();
    return () => {
      alive.current = false;
    };
  }, [run]);

  // The network goes away or comes back while the page is open.
  useEffect(() => {
    const goOffline = () => {
      if (loaded.current) setOffline(true);
    };
    const comeBack = () => {
      if (loaded.current) void run();
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", comeBack);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", comeBack);
    };
  }, [run]);

  const retry = useCallback(async () => {
    setRetrying(true);
    const ok = await run();
    if (alive.current) setRetrying(false);
    return ok;
  }, [run]);

  const setLinkOccasion = useCallback((occasion: LinkOccasion | null) => {
    setData((current) =>
      current ? { ...current, linkOccasion: occasion } : current,
    );
  }, []);

  return {
    status,
    data,
    offline,
    retrying,
    retry,
    reload: run,
    setLinkOccasion,
  };
}
