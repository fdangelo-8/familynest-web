"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";

/*
 * Whether a scene is on screen (A1c, #1007): `SceneTop` announces itself and
 * the header of the phone stands on it only then, not by the address, so the
 * skeleton of `loading.tsx` and the page of `error.tsx` keep the header in
 * flow. A layout effect: its cleanup also runs when Next hides a cached page.
 */
let scenes = 0;
const listeners = new Set<() => void>();

function announce(step: 1 | -1): void {
  scenes += step;
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export function useAnnounceScene(): void {
  useLayoutEffect(() => {
    announce(1);
    return () => announce(-1);
  }, []);
}

export function useSceneShown(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => scenes > 0,
    () => false,
  );
}
