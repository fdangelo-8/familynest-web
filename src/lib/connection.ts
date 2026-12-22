"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * The one place that knows the state of the network (#507 F6, §5). Pages ask
 * here and never read `navigator.onLine` themselves: in the native shell this
 * file will read the network plugin instead.
 */

function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** False while the device says it has no connection; true on the server. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.navigator.onLine,
    () => true,
  );
}

/**
 * True when `waiting` has been true for at least `after` ms (2 s by default):
 * a re-read that takes long, to show «rete lenta» (`rt1-22`). It goes back to
 * false as soon as `waiting` does.
 */
export function useSlowAfter(waiting: boolean, after = 2000): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setSlow(true), after);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [waiting, after]);
  return waiting && slow;
}
