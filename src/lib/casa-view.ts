/**
 * The view chosen in Casa · Da fare («Per persona» or «Per scadenza»), kept
 * in this browser only (#541, #828). Only the word is stored: no names,
 * titles or ids. It is cleared on every way out (`clearDeviceData`).
 */

export type CasaView = "persona" | "scadenza";

export const CASA_VIEW_STORAGE_KEY = "casa.view";

/** A choice the storage refused to keep: it lasts while the page is open. */
let unsaved: CasaView | null = null;

export function readCasaView(): CasaView {
  if (unsaved) return unsaved;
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
    unsaved = null;
  } catch {
    // Storage not available: the choice is lost on reload, nothing else.
    unsaved = view;
  }
}

/** Leaving the account: the chosen view leaves with the person. */
export function clearCasaView(): void {
  unsaved = null;
  try {
    window.localStorage.removeItem(CASA_VIEW_STORAGE_KEY);
  } catch {
    // Storage not available: nothing was kept.
  }
}
