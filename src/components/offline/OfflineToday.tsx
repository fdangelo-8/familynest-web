import type { ReactNode } from "react";
import type { TodaySnapshotV1 } from "@/lib/today-snapshot";

/**
 * Where Oggi drawn from the copy of the phone goes, in the page «Senza rete»
 * (#1192). `copy` is given only when it belongs to the person of the session
 * saved in this browser. The view is of A1d (#1008): until then the page keeps
 * its form with nothing saved (`rt1-24`).
 */
export function OfflineToday({
  fallback,
}: {
  copy: TodaySnapshotV1 | null;
  fallback: ReactNode;
}) {
  return fallback;
}
