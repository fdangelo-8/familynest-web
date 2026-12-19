/**
 * The view chosen in Casa · Da fare («Per persona» or «Per scadenza»), kept
 * in this browser only (#541, #828). Only the word is stored: no names,
 * titles or ids. It is cleared on every way out (`clearDeviceData`).
 */

export type CasaView = "persona" | "scadenza";

export const CASA_VIEW_STORAGE_KEY = "familynest.casa.view";

export function readCasaView(): CasaView {
  try {
    const stored = window.localStorage.getItem(CASA_VIEW_STORAGE_KEY);
    return stored === "scadenza" ? "scadenza" : "persona";
  } catch {
    return "persona";
  }
}

export function writeCasaView(view: CasaView): void {
  try {
    window.localStorage.setItem(CASA_VIEW_STORAGE_KEY, view);
  } catch {
    // Storage not available: the choice is lost on reload, nothing else.
  }
}

/** Leaving the account: the chosen view leaves with the person. */
export function clearCasaView(): void {
  try {
    window.localStorage.removeItem(CASA_VIEW_STORAGE_KEY);
  } catch {
    // Storage not available: nothing was kept.
  }
}
