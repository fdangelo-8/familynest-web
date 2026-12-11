"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useShellLayout } from "@/lib/breakpoints";
import { useMediaQuery } from "@/components/ui/overlay";
import type { Device, SaveResult } from "./model";

/** «telefono» or «computer» in the texts: the shape of the window decides (D8). */
export function useDevice(): Device {
  return useShellLayout() === "telefono" ? "phone" : "computer";
}

/** `prefers-reduced-motion: reduce`; false until the page is in the browser. */
export function useReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

function subscribeOnline(notify: () => void): () => void {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

/** False when the browser knows it is offline. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * One saving at a time for each key: a second tap on the same switch while it
 * saves sends nothing. `run` gives the result, or `null` when it was ignored.
 */
export function useSaver() {
  const inFlight = useRef(new Set<string>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());

  const has = useCallback((key: string) => inFlight.current.has(key), []);

  const run = useCallback(
    async (
      key: string,
      action: () => Promise<SaveResult>,
    ): Promise<SaveResult | null> => {
      if (inFlight.current.has(key)) return null;
      inFlight.current.add(key);
      setBusy((current) => new Set(current).add(key));
      let result: SaveResult;
      try {
        result = await action();
      } catch {
        result = { ok: false, reason: "network" };
      }
      inFlight.current.delete(key);
      setBusy((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
      return result;
    },
    [],
  );

  return { busy, has, run };
}
