/**
 * The view chosen in Casa · Da fare («Per persona» or «Per scadenza»), kept
 * in this browser only (#541, #828). Only the word is stored: no names,
 * titles or ids. It is cleared on every way out (`clearDeviceData`).
 */

export type CasaView = "persona" | "scadenza";

export const CASA_VIEW_STORAGE_KEY = "casa.view";

/**
 * The choice made in this page, for a blocked storage: it decides only when
 * the storage cannot be read, or has refused to keep it.
 */
let chosen: CasaView | null = null;
let refused = false;

export function readCasaView(): CasaView {
  if (refused && chosen) return chosen;
  try {
    const stored = window.localStorage.getItem(CASA_VIEW_STORAGE_KEY);
    return stored === "scadenza" ? "scadenza" : "persona";
  } catch {
    return chosen ?? "persona";
  }
}

export function writeCasaView(view: CasaView): void {
  chosen = view;
  try {
    window.localStorage.setItem(CASA_VIEW_STORAGE_KEY, view);
    refused = false;
  } catch {
    // Storage not available: the choice is lost on reload, nothing else.
    refused = true;
  }
}

/** Leaving the account: the chosen view leaves with the person. */
export function clearCasaView(): void {
  chosen = null;
  refused = false;
  try {
    window.localStorage.removeItem(CASA_VIEW_STORAGE_KEY);
  } catch {
    // Storage not available: nothing was kept.
  }
}
