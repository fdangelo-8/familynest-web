export type Lens = "io" | "nest";

export const LENS_STORAGE_KEY = "familynest.lens";

const listeners = new Set<() => void>();
/** A lens the storage refused to keep: it lasts while the page is open. */
let unsaved: Lens | null = null;

/**
 * Lens kept for the browser session (sessionStorage) if the person already
 * touched it in this session; otherwise the one chosen in the profile.
 */
export function getLensSnapshot(startLens: Lens): Lens {
  if (unsaved) return unsaved;
  try {
    const stored = window.sessionStorage.getItem(LENS_STORAGE_KEY);
    return stored === "io" || stored === "nest" ? stored : startLens;
  } catch {
    return startLens;
  }
}

/** The server cannot see the session: the first render starts from the profile. */
export function getServerLensSnapshot(startLens: Lens): Lens {
  return startLens;
}

export function subscribeLens(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setLens(lens: Lens): void {
  try {
    window.sessionStorage.setItem(LENS_STORAGE_KEY, lens);
    unsaved = null;
  } catch {
    // Storage not available: the choice is lost on reload, nothing else.
    unsaved = lens;
  }
  listeners.forEach((listener) => listener());
}

/** Leaving the account: the lens of this session leaves with the person. */
export function clearLens(): void {
  unsaved = null;
  try {
    window.sessionStorage.removeItem(LENS_STORAGE_KEY);
  } catch {
    // Storage not available: nothing was kept.
  }
}
