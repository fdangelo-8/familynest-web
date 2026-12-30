/**
 * Whether the messages at the bottom (toasts) stay longer (#1209, WCAG
 * 2.2.1). Kept in the browser's `localStorage`: a preference of the device, no
 * personal data. Off at the start; only the value `"long"` turns it on.
 */

export const TOAST_LENGTH_STORAGE_KEY = "toast-length";

const listeners = new Set<() => void>();
/** Choice kept while the page is open, when the storage is blocked. */
let inMemory: boolean | null = null;

export function getLongToasts(): boolean {
  try {
    return window.localStorage.getItem(TOAST_LENGTH_STORAGE_KEY) === "long";
  } catch {
    return inMemory ?? false;
  }
}

/** The server cannot read the browser: off. */
export function getServerLongToasts(): boolean {
  return false;
}

export function setLongToasts(on: boolean): void {
  inMemory = on;
  try {
    if (on) window.localStorage.setItem(TOAST_LENGTH_STORAGE_KEY, "long");
    else window.localStorage.removeItem(TOAST_LENGTH_STORAGE_KEY);
  } catch {
    // Storage blocked: the choice lasts until the page is closed.
  }
  for (const listener of listeners) listener();
}

export function subscribeLongToasts(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
