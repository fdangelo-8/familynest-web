/**
 * Where the copy of the news is kept in this browser, and its removal. Apart
 * from `news.ts`, which brings the Supabase client: `clearDeviceData` is also
 * in the offline page, whose files hold no client (#148, #1192).
 */

export const NEWS_CACHE_KEY = "familynest:news-cache";

/** The part of `Storage` the copy uses (tests pass a fake one). */
export type NewsStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function defaultNewsStorage(): NewsStorage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Removes the copy: it leaves the browser with the person. */
export function clearNewsCache(
  storage: NewsStorage | null = defaultNewsStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(NEWS_CACHE_KEY);
  } catch {
    // Storage not available: nothing was kept.
  }
}
