/**
 * Novità (B5 #564, DB-7 #516): the calls to the four functions of the
 * database and the copy of the texts kept in this browser.
 *
 * - Every call reads `error` and answers `{ ok: false, reason }`; network or
 *   server is decided from the `status` of the answer (`failureOf`), never
 *   from the `code`. No detail is returned: it could carry texts.
 * - The functions work for every account, with or without a Nest. The answer
 *   never has ids or names of a Nest, nor who else saw a release: the only
 *   name is the one the author chose to show (`creditName`).
 * - The local copy holds only the texts of the releases, never the state
 *   «new» (without a network nobody knows what is new). It belongs to this
 *   browser and leaves with the person (`clearDeviceData`).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { failureOf, type NotificationFailure } from "@/lib/notifications";
import type { Database } from "@/types/database";

/** The only icons a highlight can have (§5.3 of the graphic specification). */
export const NEWS_HIGHLIGHT_ICONS = [
  "paw-print",
  "chef-hat",
  "calendar-days",
  "calendar",
  "sun",
  "house",
  "shopping-cart",
  "hourglass",
  "megaphone",
  "square-check",
  "gift",
  "car",
  "users",
  "bell",
  "sparkles",
  "palette",
  "layout-grid",
  "search",
] as const;

export type NewsHighlightIcon = (typeof NEWS_HIGHLIGHT_ICONS)[number];

/** Thanks of a release or of a highlight (`name` carries a name). */
export type NewsCredit =
  { kind: "none" } | { kind: "anonymous" } | { kind: "name"; name: string };

export type NewsHighlight = {
  icon: NewsHighlightIcon;
  title: string;
  line: string;
  credit: NewsCredit;
  /** What the person proposed, for «Grazie a {nome}, che ha proposto {argomento}.» */
  creditTopic: string | null;
};

export type NewsRelease = {
  id: string;
  /** ISO instant (UTC) */
  publishedAt: string;
  kind: "major" | "small";
  title: string;
  body: string;
  headline: string;
  /** Address of «Prova adesso», or empty */
  tryPath: string;
  credit: NewsCredit;
  highlights: NewsHighlight[];
};

/** A release as the page reads it: with the state «new». */
export type NewsItem = NewsRelease & { isNew: boolean };

export type NewsStatus = {
  /** How many releases are new for the reader */
  newCount: number;
  /** Short line of the newest, or empty */
  headline: string;
  /** The major release to show once, or null */
  sheet: NewsRelease | null;
};

export type NewsFailure = NotificationFailure;

export type NewsStatusResult =
  { ok: true; status: NewsStatus } | { ok: false; reason: NewsFailure };

export type NewsListResult =
  { ok: true; news: NewsItem[] } | { ok: false; reason: NewsFailure };

export type NewsWriteResult = { ok: true } | { ok: false; reason: NewsFailure };

const ICONS: readonly string[] = NEWS_HIGHLIGHT_ICONS;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function creditOf(kind: unknown, name: unknown): NewsCredit {
  if (kind === "name" && typeof name === "string" && name !== "") {
    return { kind: "name", name };
  }
  return kind === "anonymous" ? { kind: "anonymous" } : { kind: "none" };
}

function toHighlight(raw: unknown): NewsHighlight | null {
  if (!isRecord(raw)) return null;
  const title = text(raw.title);
  const line = text(raw.line);
  if (title === "" || line === "") return null;
  const icon = typeof raw.icon === "string" ? raw.icon : "";
  return {
    // An icon outside the list never breaks the sheet: the general one.
    icon: ICONS.includes(icon) ? (icon as NewsHighlightIcon) : "megaphone",
    title,
    line,
    credit: creditOf(raw.credit, raw.credit_name),
    creditTopic:
      typeof raw.credit_topic === "string" && raw.credit_topic !== ""
        ? raw.credit_topic
        : null,
  };
}

/** A release from the row of the database (or of the sheet), or null. */
function toRelease(raw: unknown): NewsRelease | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  const title = text(raw.title);
  if (id === "" || title === "") return null;
  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .map(toHighlight)
        .filter((item): item is NewsHighlight => item !== null)
    : [];
  return {
    id,
    publishedAt: text(raw.published_at),
    kind: raw.kind === "major" ? "major" : "small",
    title,
    body: text(raw.body),
    headline: text(raw.headline),
    tryPath: text(raw.try_path),
    credit: creditOf(raw.credit, raw.credit_name),
    highlights,
  };
}

/**
 * `get_news_status`: how many releases are new, the line of the newest and
 * the sheet to show. Called by the frame on every page.
 */
export async function readNewsStatus(
  client?: SupabaseClient<Database>,
): Promise<NewsStatusResult> {
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error, status } = await supabase.rpc("get_news_status");
    if (error) return { ok: false, reason: failureOf(status) };
    const row = Array.isArray(data) ? data[0] : undefined;
    if (!row) return { ok: false, reason: "server" };
    return {
      ok: true,
      status: {
        newCount: Math.max(0, Math.floor(Number(row.new_count) || 0)),
        headline: text(row.headline),
        sheet: toRelease(row.sheet),
      },
    };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** `get_news`: every published release, the newest first. */
export async function readNews(
  client?: SupabaseClient<Database>,
): Promise<NewsListResult> {
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error, status } = await supabase.rpc("get_news");
    if (error) return { ok: false, reason: failureOf(status) };
    if (!Array.isArray(data)) return { ok: false, reason: "server" };
    const news: NewsItem[] = [];
    for (const row of data) {
      const release = toRelease(row);
      if (release) news.push({ ...release, isNew: row.is_new === true });
    }
    return { ok: true, news };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** `mark_news_opened`: from now on nothing published so far is new. */
export async function markNewsOpened(
  client?: SupabaseClient<Database>,
): Promise<NewsWriteResult> {
  try {
    const supabase = client ?? createBrowserClient();
    const { error, status } = await supabase.rpc("mark_news_opened");
    if (error) return { ok: false, reason: failureOf(status) };
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** `mark_news_sheet_shown`: the sheet of this release is not shown again. */
export async function markNewsSheetShown(
  releaseId: string,
  client?: SupabaseClient<Database>,
): Promise<NewsWriteResult> {
  try {
    const supabase = client ?? createBrowserClient();
    const { error, status } = await supabase.rpc("mark_news_sheet_shown", {
      p_release_id: releaseId,
    });
    if (error) return { ok: false, reason: failureOf(status) };
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

// ---------------------------------------------------------------------------
// Copy of the texts kept in this browser
// ---------------------------------------------------------------------------

export const NEWS_CACHE_KEY = "familynest:news-cache";

/** The part of `Storage` the copy uses (tests pass a fake one). */
export type NewsStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): NewsStorage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** The texts of the releases, without the state «new». */
function toCopy(release: NewsRelease): NewsRelease {
  return {
    id: release.id,
    publishedAt: release.publishedAt,
    kind: release.kind,
    title: release.title,
    body: release.body,
    headline: release.headline,
    tryPath: release.tryPath,
    credit: release.credit,
    highlights: release.highlights.map((item) => ({
      icon: item.icon,
      title: item.title,
      line: item.line,
      credit: item.credit,
      creditTopic: item.creditTopic,
    })),
  };
}

/** Keeps the texts of the releases read; never throws. */
export function saveNewsCache(
  news: readonly NewsRelease[],
  storage: NewsStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(NEWS_CACHE_KEY, JSON.stringify(news.map(toCopy)));
  } catch {
    // Storage full or blocked: there is simply no copy.
  }
}

/** The copy, newest first, or an empty list (nothing kept, or unreadable). */
export function readNewsCache(
  storage: NewsStorage | null = defaultStorage(),
): NewsRelease[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(NEWS_CACHE_KEY);
    if (raw === null) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    // The copy is read like a row of the database, in the stored shape.
    return value
      .map(fromCopy)
      .filter((item): item is NewsRelease => item !== null);
  } catch {
    return [];
  }
}

function creditFromCopy(raw: unknown): NewsCredit {
  if (!isRecord(raw)) return { kind: "none" };
  return creditOf(raw.kind, raw.name);
}

function fromCopy(raw: unknown): NewsRelease | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  const title = text(raw.title);
  if (id === "" || title === "") return null;
  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .map((item): NewsHighlight | null => {
          if (!isRecord(item)) return null;
          const itemTitle = text(item.title);
          const line = text(item.line);
          if (itemTitle === "" || line === "") return null;
          const icon = text(item.icon);
          return {
            icon: ICONS.includes(icon)
              ? (icon as NewsHighlightIcon)
              : "megaphone",
            title: itemTitle,
            line,
            credit: creditFromCopy(item.credit),
            creditTopic:
              typeof item.creditTopic === "string" ? item.creditTopic : null,
          };
        })
        .filter((item): item is NewsHighlight => item !== null)
    : [];
  return {
    id,
    publishedAt: text(raw.publishedAt),
    kind: raw.kind === "major" ? "major" : "small",
    title,
    body: text(raw.body),
    headline: text(raw.headline),
    tryPath: text(raw.tryPath),
    credit: creditFromCopy(raw.credit),
    highlights,
  };
}

/** Removes the copy: it leaves the browser with the person. */
export function clearNewsCache(
  storage: NewsStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(NEWS_CACHE_KEY);
  } catch {
    // Storage not available: nothing was kept.
  }
}
