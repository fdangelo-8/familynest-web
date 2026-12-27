"use client";

import { useSyncExternalStore } from "react";
import { isInstalledApp } from "./installed-app";

/** How the app was opened does not change while the page is up. */
const subscribe = () => () => {};

/**
 * `isInstalledApp()` for components: false on the server and during the
 * hydration, then the real answer.
 */
export function useInstalledApp(): boolean {
  return useSyncExternalStore(subscribe, isInstalledApp, () => false);
}
