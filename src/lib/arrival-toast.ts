/**
 * A toast that has to be seen on the next page (#672).
 *
 * The sign-in pages, the onboarding and the app have each their own root
 * layout, so going from one to the other is a full page load and the toast of
 * the page that is left would be lost. The page that leaves writes the kind of
 * toast here, the one that arrives reads it once and shows it. Only a word of
 * a closed list is kept, in `sessionStorage` (same tab, gone with it).
 */

import { BRAND } from "@/lib/brand";

export type ArrivalToastKind = "password-saved";

export const ARRIVAL_TOAST_KEY = `${BRAND.slug}.arrival-toast`;

const KINDS: readonly ArrivalToastKind[] = ["password-saved"];

/** Browser only. Without storage nothing is kept and no toast is shown. */
export function rememberArrivalToast(kind: ArrivalToastKind): void {
  try {
    window.sessionStorage.setItem(ARRIVAL_TOAST_KEY, kind);
  } catch {
    // Storage not available: the toast is lost, nothing else.
  }
}

/** Reads the toast waiting for this page and removes it: it shows only once. */
export function takeArrivalToast(): ArrivalToastKind | null {
  try {
    const stored = window.sessionStorage.getItem(ARRIVAL_TOAST_KEY);
    window.sessionStorage.removeItem(ARRIVAL_TOAST_KEY);
    return KINDS.find((kind) => kind === stored) ?? null;
  } catch {
    return null;
  }
}
