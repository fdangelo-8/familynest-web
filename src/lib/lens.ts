export type Lens = "io" | "nest";

export const LENS_STORAGE_KEY = "familynest.lens";

const listeners = new Set<() => void>();
/**
 * The lens chosen in this page, for a blocked storage: it decides only when
 * the storage cannot be read, or has refused to keep it.
 */
let chosen: Lens | null = null;
let refused = false;

/**
 * Lens kept for the browser session (sessionStorage) if the person already
 * touched it in this session; otherwise the one chosen in the profile.
 */
export function getLensSnapshot(startLens: Lens): Lens {
  if (refused && chosen) return chosen;
  try {
    const stored = window.sessionStorage.getItem(LENS_STORAGE_KEY);
    return stored === "io" || stored === "nest" ? stored : startLens;
  } catch {
    return chosen ?? startLens;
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
  chosen = lens;
  try {
    window.sessionStorage.setItem(LENS_STORAGE_KEY, lens);
    refused = false;
  } catch {
    // Storage not available: the choice is lost on reload, nothing else.
    refused = true;
  }
  listeners.forEach((listener) => listener());
}

/** Leaving the account: the lens of this session leaves with the person. */
export function clearLens(): void {
  chosen = null;
  refused = false;
  try {
    window.sessionStorage.removeItem(LENS_STORAGE_KEY);
  } catch {
    // Storage not available: nothing was kept.
  }
}
