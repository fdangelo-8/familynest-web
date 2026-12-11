"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toDayKey } from "@/lib/datetime";
import {
  markNewsOpened,
  markNewsSheetShown,
  readNewsStatus,
  type NewsRelease,
} from "@/lib/news";
import { createClient } from "@/lib/supabase/client";
import { hasOpenOverlay } from "../overlay";
import { useFramePathname } from "./useFramePathname";

/** Wait after arriving on Today before the sheet comes up (§5.4, requirement). */
export const NEWS_SHEET_DELAY_MS = 480;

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

const NewsStateContext = createContext<NewsStateValue | null>(null);

type Counts = { newCount: number; headline: string };
const OFF: Counts = { newCount: 0, headline: "" };

/** A deadline of the Nest falls today (Rome): the page has its own urgent thing. */
async function readDeadlineToday(): Promise<"yes" | "no" | "failed"> {
  try {
    // Only the count: no id and no title travel.
    const { count, error } = await createClient()
      .from("deadlines")
      .select("id", { count: "exact", head: true })
      .eq("due_date", toDayKey(new Date()));
    if (error) return "failed";
    return (count ?? 0) > 0 ? "yes" : "no";
  } catch {
    return "failed";
  }
}

const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "number",
  "date",
  "time",
  "datetime-local",
  "month",
  "week",
]);

/** The focus is in a field where a person is writing. */
function focusIsInTextField(): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  if (active.isContentEditable) return true;
  if (active instanceof HTMLTextAreaElement) return true;
  return (
    active instanceof HTMLInputElement &&
    TEXT_INPUT_TYPES.has(active.type.toLowerCase())
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * The state of the news for the frame (B5 #564): the dot on «Spazi», the line
 * of the newest release and the sheet. It is read in the browser from
 * `get_news_status` at every change of page (the layout does not render again
 * and the server must not wait for it). A failed read means everything off,
 * with no warning (CA-4).
 *
 * The sheet is decided here, on arriving at `/oggi` (§4 of #564): after 480 ms
 * and only if the address has no `?da=notifica`, no other sheet is open, the
 * focus is not in a text field, no deadline of the Nest falls today and every
 * read worked. `mark_news_sheet_shown` is written as soon as it comes up.
 */
export function NewsStateProvider({
  sheetEnabled = true,
  children,
}: {
  /** False when the frame failed: no sheet is decided and nothing is written */
  sheetEnabled?: boolean;
  children: ReactNode;
}) {
  const pathname = useFramePathname();
  const [counts, setCounts] = useState<Counts>(OFF);
  const [sheet, setSheet] = useState<NewsRelease | null>(null);
  // A newer read, or the page of the news, wins over an answer that comes late.
  const latest = useRef(0);
  // The write of «opened»: a read waits for it, so it cannot bring the dot back.
  const pendingWrite = useRef<Promise<unknown>>(Promise.resolve());
  // Sheets already shown in this session: never offered twice.
  const shownIds = useRef(new Set<string>());

  useEffect(() => {
    latest.current += 1;
    const mine = latest.current;
    const arriving = sheetEnabled && pathname === "/oggi";
    const read = pendingWrite.current.then(() => readNewsStatus());
    const arrival = arriving
      ? Promise.all([wait(NEWS_SHEET_DELAY_MS), readDeadlineToday()])
      : null;

    void read.then((result) => {
      if (mine !== latest.current) return;
      if (!result.ok) {
        setCounts(OFF);
        return;
      }
      setCounts({
        newCount: result.status.newCount,
        headline: result.status.headline,
      });
    });

    void Promise.all([read, arrival]).then(([result, done]) => {
      if (mine !== latest.current) return;
      // Leaving Today, or arriving elsewhere: no sheet.
      if (!done) {
        setSheet(null);
        return;
      }
      const release = result.ok ? result.status.sheet : null;
      const [, deadline] = done;
      const blocked =
        release === null ||
        shownIds.current.has(release.id) ||
        new URLSearchParams(window.location.search).get("da") === "notifica" ||
        deadline !== "no" ||
        hasOpenOverlay() ||
        focusIsInTextField();
      if (blocked) return;
      shownIds.current.add(release.id);
      setSheet(release);
      // Written as soon as it comes up: no waiting for a tap.
      void markNewsSheetShown(release.id);
    });
  }, [pathname, sheetEnabled]);

  const markOpened = useCallback(() => {
    latest.current += 1;
    setCounts((current) =>
      current.newCount === 0 && current.headline === "" ? current : OFF,
    );
    pendingWrite.current = markNewsOpened();
  }, []);

  const value = useMemo(
    () => ({ ...counts, sheet, markOpened }),
    [counts, sheet, markOpened],
  );
  return (
    <NewsStateContext.Provider value={value}>
      {children}
    </NewsStateContext.Provider>
  );
}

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
