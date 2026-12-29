import type { SupabaseClient } from "@supabase/supabase-js";
import { isValidDayKey } from "@/lib/datetime";
import { failureOf, type NotificationFailure } from "@/lib/notifications";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";

/**
 * The two readings of the month besides the events (A6, #539): the occasions
 * of the Nest (`list_occasions`) and the days without school
 * (`list_school_days_off`). The columns are chosen on the call, so the network
 * carries only the fields the page shows: never the age or the years of an
 * occasion, never the reminders, never the name of a school period or the
 * reason of a closure. Neither function throws: a failure gives
 * `{ ok: false, reason }` (`network` or `server`, from the `status`).
 */

export type OccasionKind = Database["public"]["Enums"]["occasion_kind"];

/** An occasion that falls on a day: a birthday, an anniversary, a name day, another. */
export type Occasion = {
  /** Rome day, `YYYY-MM-DD` */
  day: string;
  kind: OccasionKind;
  /** The title as written (the name of the child for a birthday of a child), or null */
  title: string | null;
  /** The people of the occasion, in order; the page resolves the names */
  memberIds: string[];
};

export type ListOccasionsResult =
  | { ok: true; occasions: Occasion[] }
  | { ok: false; reason: NotificationFailure };

function validRange(from: string, to: string): boolean {
  return isValidDayKey(from) && isValidDayKey(to) && to >= from;
}

/** The occasions of the days `from` to `to`, both included (`YYYY-MM-DD`). */
export async function listOccasions(
  from: string,
  to: string,
  client?: SupabaseClient<Database>,
): Promise<ListOccasionsResult> {
  if (!validRange(from, to)) return { ok: false, reason: "server" };
  let rows: unknown;
  try {
    const supabase = client ?? createBrowserClient();
    // Only the columns the page shows: never `age`, `years` or the reminders.
    const { data, error, status } = await supabase
      .rpc("list_occasions", { p_from: from, p_to: to })
      .select("occurs_on,kind,title,member_ids");
    if (error) return { ok: false, reason: failureOf(status) };
    if (!Array.isArray(data)) return { ok: false, reason: "server" };
    rows = data;
  } catch {
    return { ok: false, reason: "network" };
  }
  const occasions: Occasion[] = [];
  for (const raw of rows as unknown[]) {
    if (typeof raw !== "object" || raw === null) continue;
    const row = raw as {
      occurs_on: string | null;
      kind: OccasionKind | null;
      title: string | null;
      member_ids: string[] | null;
    };
    if (typeof row.occurs_on !== "string" || !row.kind) continue;
    occasions.push({
      day: row.occurs_on,
      kind: row.kind,
      title: row.title ?? null,
      memberIds: Array.isArray(row.member_ids) ? row.member_ids : [],
    });
  }
  return { ok: true, occasions };
}

export type SchoolClosureKind =
  Database["public"]["Enums"]["school_closure_kind"];

/**
 * A stretch of days without school for some children. `official` and `manual`
 * are periods of the school calendar; `closure` is a closure of the Nest, with
 * its kind. The bounds of the school year (`year_start`, `year_end`) are rows
 * too: they do not mean «no school» and the page ignores them.
 */
export type SchoolDaysOff = {
  source: "official" | "manual" | "closure" | "year_start" | "year_end";
  /** First day, `YYYY-MM-DD` */
  startsOn: string;
  /** Last day, included, `YYYY-MM-DD` */
  endsOn: string;
  /** The children, in the order of the Nest */
  memberIds: string[];
  /** Only for a closure */
  closureKind: SchoolClosureKind | null;
  /**
   * `HH:MM:SS` of a `leaves_early` or `enters_late` closure; there only when
   * the reading asks for it (`withTime`)
   */
  atTime?: string | null;
};

export type ListSchoolDaysOffResult =
  | { ok: true; periods: SchoolDaysOff[] }
  | { ok: false; reason: NotificationFailure };

const SOURCES = [
  "official",
  "manual",
  "closure",
  "year_start",
  "year_end",
] as const;

/** The days without school from `from` to `to`, both included (`YYYY-MM-DD`). */
export async function listSchoolDaysOff(
  from: string,
  to: string,
  client?: SupabaseClient<Database>,
  /** `withTime` also reads `at_time`, for the pages that show hours */
  { withTime = false }: { withTime?: boolean } = {},
): Promise<ListSchoolDaysOffResult> {
  if (!validRange(from, to)) return { ok: false, reason: "server" };
  let rows: unknown;
  try {
    const supabase = client ?? createBrowserClient();
    // Only the columns the page shows: never the `name` of a period or closure.
    const columns = "source,starts_on,ends_on,member_ids,closure_kind";
    const { data, error, status } = await supabase
      .rpc("list_school_days_off", { p_from: from, p_to: to })
      .select(withTime ? `${columns},at_time` : columns);
    if (error) return { ok: false, reason: failureOf(status) };
    if (!Array.isArray(data)) return { ok: false, reason: "server" };
    rows = data;
  } catch {
    return { ok: false, reason: "network" };
  }
  const periods: SchoolDaysOff[] = [];
  for (const raw of rows as unknown[]) {
    if (typeof raw !== "object" || raw === null) continue;
    const row = raw as {
      source: string | null;
      starts_on: string | null;
      ends_on: string | null;
      member_ids: string[] | null;
      closure_kind: SchoolClosureKind | null;
      at_time?: string | null;
    };
    const source = SOURCES.find((value) => value === row.source);
    if (
      !source ||
      typeof row.starts_on !== "string" ||
      typeof row.ends_on !== "string"
    ) {
      continue;
    }
    periods.push({
      source,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      memberIds: Array.isArray(row.member_ids) ? row.member_ids : [],
      closureKind: row.closure_kind ?? null,
      ...(withTime ? { atTime: row.at_time ?? null } : {}),
    });
  }
  return { ok: true, periods };
}

/**
 * The children without school on each day (A6, rule 3): the days from Monday to
 * Friday inside an `official` or `manual` period, or inside a `closure` for the
 * whole day. Saturdays and Sundays never count. Returns the ids by day key, in
 * the order the database gives them.
 */
export function childrenOffByDay(
  periods: readonly SchoolDaysOff[],
  days: readonly { key: string }[],
): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const day of days) {
    // Rome weekday of a day key: noon UTC never crosses a day boundary.
    const weekday = new Date(`${day.key}T12:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const ids: string[] = [];
    for (const period of periods) {
      const counts =
        period.source === "official" ||
        period.source === "manual" ||
        (period.source === "closure" && period.closureKind === "all_day");
      if (!counts) continue;
      if (day.key < period.startsOn || day.key > period.endsOn) continue;
      for (const id of period.memberIds) if (!ids.includes(id)) ids.push(id);
    }
    if (ids.length > 0) result.set(day.key, ids);
  }
  return result;
}
