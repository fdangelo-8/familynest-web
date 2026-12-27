"use client";

import { useCallback, useEffect, useState } from "react";
import { toDayKey } from "@/lib/datetime";
import type { WishlistsRead } from "./model";
import { readWishlists } from "./read";

/**
 * The children with their counts (the left column of the two columns, and the
 * whole page on the phone), read in the browser. `read` is `null` until the
 * first reading ends. `reload` reads again after a change (an idea added, a
 * link turned on or off) and keeps what is on screen if it fails.
 */
export function useChildren(enabled = true) {
  const [read, setRead] = useState<WishlistsRead | null>(null);
  const [today, setToday] = useState("");
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    const result = await readWishlists();
    setToday(toDayKey(new Date()));
    setRead(result);
    return result;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void readWishlists().then((result) => {
      if (cancelled) return;
      setToday(toDayKey(new Date()));
      setRead(result);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const retry = useCallback(async () => {
    setRetrying(true);
    const result = await load();
    setRetrying(false);
    return result;
  }, [load]);

  const reload = useCallback(async () => {
    const result = await readWishlists();
    // A failed second reading keeps the first one.
    if (result.ok) {
      setToday(toDayKey(new Date()));
      setRead(result);
    }
  }, []);

  return { read, today, retrying, retry, reload };
}
