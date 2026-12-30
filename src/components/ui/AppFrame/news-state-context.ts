/**
 * The state of the news, apart from its provider: the navigation of the frame
 * is also drawn by the page «Senza rete» (#1008), which must not bring in the
 * Supabase client of `NewsState.tsx`.
 */
import { createContext, useContext } from "react";
import type { NewsRelease } from "@/lib/news";

export type NewsStateValue = {
  /** How many releases are new for the reader. 0 = no dot. */
  newCount: number;
  /** Short line of the newest release, or empty */
  headline: string;
  /**
   * The release whose sheet is to be shown now, or null. It is set once for
   * an arrival on Today, when every condition holds (§4 of #564), and is
   * already written as «shown» in the database.
   */
  sheet: NewsRelease | null;
  /**
   * The page of the news was opened: the dot goes off at once, without
   * reloading, and the database remembers it. A failed write changes nothing
   * on the screen.
   */
  markOpened: () => void;
};

export const NewsStateContext = createContext<NewsStateValue | null>(null);

/** The state of the news, or null outside the frame (the gallery). */
export function useNewsState(): NewsStateValue | null {
  return useContext(NewsStateContext);
}

/** The state of the news. Inside the app frame only. */
export function useNews(): NewsStateValue {
  const value = useContext(NewsStateContext);
  if (!value) {
    throw new Error("useNews must be used inside <NewsStateProvider>");
  }
  return value;
}
