import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import { providerName } from "@/lib/linked-calendars";
import { isValidDayKey, toDayKey, type Instant } from "@/lib/datetime";
import { isPendingDeletion } from "@/lib/pending-deletions";

/**
 * Leaves out the occurrences whose deletion is «in attesa» (#793). Masked rows
 * have no id and stay.
 */
function withoutPendingDeletions(events: HouseholdEvent[]): HouseholdEvent[] {
  return events.filter(
    (event) =>
      event.masked || !isPendingDeletion(event.id, toDayKey(event.startsAt)),
  );
}

/**
 * The only place where pages read the events of the Nest (issue #88, decision
 * on PR #96): it calls the `list_household_events_with_source` function and tells apart,
 * in the type, the rows the caller may see in full from the «Occupato» rows of
 * the others, which the database already strips of every detail.
 */

type Visibility = Database["public"]["Enums"]["event_visibility"];

/** An event the reader may see in full (their own, or «Tutto il Nest»). */
export type FullEvent = {
  masked: false;
  /** Event id: the same for every occurrence of a repeated event */
  id: string;
  /** ISO instants (UTC), safe to pass from server to client components */
  startsAt: string;
  endsAt: string;
  visibility: Visibility;
  /** null if the author left the Nest (a «Tutto il Nest» stays without author) */
  authorMemberId: string | null;
  title: string;
  location: string | null;
  escortMemberId: string | null;
  /** Participants, in the order of the Nest members */
  memberIds: string[];
  /**
   * False if the event comes from a linked calendar with «Conta per «Liberi
   * insieme»» off (issue #34): it does not make its author busy there.
   * Missing means true (events built by hand, without the column).
   */
  countsForFreeTime?: boolean;
  /**
   * Only from `listCalendarEvents` (the calendar 2.0, #537): who picks up
   * after the event, the two «da decidere» flags and «tutto il giorno».
   * Missing means «no one», «not undecided», «not all day».
   */
  pickupMemberId?: string | null;
  escortUndecided?: boolean;
  pickupUndecided?: boolean;
  allDay?: boolean;
  /**
   * Set only on an event that still waits on the phone for the network
   * (`pending-events.ts`, #1199): it has no detail to open.
   */
  pendingId?: string;
  /**
   * «Google», «Outlook»: where the event was imported from, said by the
   * database only to its author (null for everybody else, even on a «Tutto il
   * Nest» event). It is the label of the source (#34, §13).
   */
  sourceLabel?: string | null;
};

/**
 * «Occupato» of someone else: only start, end and author. There is no id (it
 * cannot be opened), no title, place, escort or participants.
 */
export type MaskedEvent = {
  masked: true;
  startsAt: string;
  endsAt: string;
  visibility: "busy";
  authorMemberId: string;
  /** Said even on masked rows: it tells nothing about the content. */
  countsForFreeTime?: boolean;
};

export type HouseholdEvent = FullEvent | MaskedEvent;

export type ListEventsResult =
  | { ok: true; events: HouseholdEvent[] }
  /** The reading failed. No detail on purpose: it could carry event data. */
  | { ok: false };

type Row =
  Database["public"]["Functions"]["list_household_events_with_source"]["Returns"][number];

/**
 * The generated types declare these columns non-null, but the function returns
 * null on masked rows. Reading them through this type makes the checks honest.
 */
type RawRow = Omit<
  Row,
  | "id"
  | "title"
  | "location"
  | "escort_member_id"
  | "member_ids"
  | "author_member_id"
  | "counts_for_free_time"
  | "source_provider"
> & {
  source_provider?: Row["source_provider"] | null;
  id: string | null;
  author_member_id: string | null;
  title: string | null;
  location: string | null;
  escort_member_id: string | null;
  member_ids: string[] | null;
  /** Missing or null counts as true: only an explicit false leaves it out. */
  counts_for_free_time?: boolean | null;
};

function toEvent(raw: RawRow): HouseholdEvent | null {
  // The database never sends «Solo io» of others and masks «Occupato» of
  // others: that guarantee is theirs. Here a row that is not provably complete
  // is reduced to the allowed fields, and rows that cannot exist are dropped.
  const countsForFreeTime = raw.counts_for_free_time !== false;
  const hasDetails =
    raw.is_masked !== true &&
    raw.id !== null &&
    raw.title !== null &&
    raw.member_ids !== null;
  if (hasDetails) {
    return {
      masked: false,
      id: raw.id as string,
      startsAt: raw.starts_at,
      endsAt: raw.ends_at,
      visibility: raw.visibility,
      authorMemberId: raw.author_member_id,
      title: raw.title as string,
      location: raw.location,
      escortMemberId: raw.escort_member_id,
      memberIds: raw.member_ids as string[],
      countsForFreeTime,
      sourceLabel: providerName(raw.source_provider ?? null),
    };
  }
  // Anything that is not provably a full row is treated as «Occupato»: only
  // the three allowed fields are copied, nothing else can leak.
  if (raw.visibility !== "busy" || raw.author_member_id === null) return null;
  return {
    masked: true,
    startsAt: raw.starts_at,
    endsAt: raw.ends_at,
    visibility: "busy",
    authorMemberId: raw.author_member_id,
    countsForFreeTime,
  };
}

/**
 * Events of the reader's Nest that touch `[from, to)`, repetitions expanded
 * (one entry per occurrence). The period lasts at most 42 days.
 *
 * - Never throws: a failure gives `{ ok: false }`, to be shown as the error of
 *   the page or of the part (never with technical details).
 * - Without `client` it uses the browser client; server code passes the one
 *   from `@/lib/supabase/server`.
 * - Rows come as the database gives them, in no particular order.
 */
export async function listHouseholdEvents(
  from: Instant,
  to: Instant,
  client?: SupabaseClient<Database>,
): Promise<ListEventsResult> {
  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (
    Number.isNaN(fromDate.getTime()) ||
    Number.isNaN(toDate.getTime()) ||
    toDate <= fromDate
  ) {
    return { ok: false };
  }

  let rows: unknown;
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error } = await supabase.rpc(
      "list_household_events_with_source",
      {
        p_from: fromDate.toISOString(),
        p_to: toDate.toISOString(),
      },
    );
    if (error || !Array.isArray(data)) return { ok: false };
    rows = data;
  } catch {
    return { ok: false };
  }

  const events: HouseholdEvent[] = [];
  for (const raw of rows as unknown[]) {
    if (typeof raw !== "object" || raw === null) continue;
    const event = toEvent(raw as RawRow);
    if (event) events.push(event);
  }
  return { ok: true, events: withoutPendingDeletions(events) };
}

type CalendarRow =
  Database["public"]["Functions"]["list_calendar_events"]["Returns"][number];

/**
 * The generated types declare the columns non-null; the function returns null
 * on masked rows (lesson of #96), so they are read through this type.
 */
type RawCalendarRow = Omit<
  CalendarRow,
  | "id"
  | "title"
  | "location"
  | "escort_member_id"
  | "pickup_member_id"
  | "member_ids"
  | "author_member_id"
  | "counts_for_free_time"
  | "all_day"
  | "escort_undecided"
  | "pickup_undecided"
  | "source_provider"
> & {
  id: string | null;
  author_member_id: string | null;
  title: string | null;
  location: string | null;
  escort_member_id: string | null;
  pickup_member_id: string | null;
  member_ids: string[] | null;
  counts_for_free_time?: boolean | null;
  all_day?: boolean | null;
  escort_undecided?: boolean | null;
  pickup_undecided?: boolean | null;
  source_provider?: CalendarRow["source_provider"] | null;
};

function toCalendarEvent(raw: RawCalendarRow): HouseholdEvent | null {
  const base = toEvent(raw as unknown as RawRow);
  if (!base || base.masked) return base;
  return {
    ...base,
    pickupMemberId: raw.pickup_member_id,
    escortUndecided: raw.escort_undecided === true,
    pickupUndecided: raw.pickup_undecided === true,
    allDay: raw.all_day === true,
  };
}

/**
 * Same as `listHouseholdEvents`, from `list_calendar_events` (the calendar
 * 2.0, #537): the rows also say who picks up, the two «da decidere» flags
 * and «tutto il giorno». The location is dropped by default (the week does
 * not show it); the day asks to keep it with `{ keepLocation: true }` (#538).
 * A masked row never has one.
 */
export async function listCalendarEvents(
  from: Instant,
  to: Instant,
  client?: SupabaseClient<Database>,
  options?: {
    keepLocation?: boolean;
    /** The HTTP status of a failed reading (0: no answer, the network) */
    onStatus?: (status: number) => void;
  },
): Promise<ListEventsResult> {
  const keepLocation = options?.keepLocation === true;
  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (
    Number.isNaN(fromDate.getTime()) ||
    Number.isNaN(toDate.getTime()) ||
    toDate <= fromDate
  ) {
    return { ok: false };
  }
  let rows: unknown;
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error, status } = await supabase.rpc("list_calendar_events", {
      p_from: fromDate.toISOString(),
      p_to: toDate.toISOString(),
    });
    if (error || !Array.isArray(data)) {
      options?.onStatus?.(status);
      return { ok: false };
    }
    rows = data;
  } catch {
    options?.onStatus?.(0);
    return { ok: false };
  }
  const events: HouseholdEvent[] = [];
  for (const raw of rows as unknown[]) {
    if (typeof raw !== "object" || raw === null) continue;
    const event = toCalendarEvent({
      ...(raw as RawCalendarRow),
      // Not shown by the week: dropped here, it never reaches the page.
      ...(keepLocation ? {} : { location: null }),
    });
    if (event) events.push(event);
  }
  return { ok: true, events: withoutPendingDeletions(events) };
}

/**
 * One row of `list_event_overlaps`: a person and an occurrence that overlaps
 * another one of the same person. A masked row has no event id.
 */
export type EventOverlap = {
  memberId: string;
  /** Rome day the occurrence starts, `YYYY-MM-DD` (`day` of the function) */
  day: string;
  /** Event id; null on a masked row */
  eventId: string | null;
  startsAt: string;
  endsAt: string;
  masked: boolean;
};

export type ListOverlapsResult =
  { ok: true; overlaps: EventOverlap[] } | { ok: false };

/**
 * The occurrences of `[from, to)` that overlap another one of the same person
 * (#537, §4). Never throws: a failure gives `{ ok: false }`.
 */
export async function listEventOverlaps(
  from: Instant,
  to: Instant,
  client?: SupabaseClient<Database>,
  options?: {
    /** The HTTP status of a failed reading (0: no answer, the network) */
    onStatus?: (status: number) => void;
  },
): Promise<ListOverlapsResult> {
  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (
    Number.isNaN(fromDate.getTime()) ||
    Number.isNaN(toDate.getTime()) ||
    toDate <= fromDate
  ) {
    return { ok: false };
  }
  let rows: unknown;
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error, status } = await supabase.rpc("list_event_overlaps", {
      p_from: fromDate.toISOString(),
      p_to: toDate.toISOString(),
    });
    if (error || !Array.isArray(data)) {
      options?.onStatus?.(status);
      return { ok: false };
    }
    rows = data;
  } catch {
    options?.onStatus?.(0);
    return { ok: false };
  }
  const overlaps: EventOverlap[] = [];
  for (const raw of rows as unknown[]) {
    if (typeof raw !== "object" || raw === null) continue;
    const row = raw as {
      member_id: string | null;
      day: string | null;
      event_id: string | null;
      starts_at: string;
      ends_at: string;
      is_masked: boolean | null;
    };
    if (typeof row.member_id !== "string") continue;
    overlaps.push({
      memberId: row.member_id,
      day: typeof row.day === "string" ? row.day : toDayKey(row.starts_at),
      eventId: row.is_masked === true ? null : row.event_id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      masked: row.is_masked === true,
    });
  }
  return { ok: true, overlaps };
}

/**
 * Address of the detail page of one occurrence of an event (#19, #165):
 * `/impegni/<id>?giorno=<Rome day the occurrence starts>`. Every link to the
 * detail goes through here. Nothing else (title, names, place) is put in it.
 */
export function eventHref(id: string, startsAt: Instant): string {
  return `/impegni/${encodeURIComponent(id)}?giorno=${toDayKey(startsAt)}`;
}

type Recurrence = Database["public"]["Enums"]["event_recurrence"];

/** One occurrence of an event the reader sees in full, with the series data. */
export type EventOccurrence = {
  /** Event id: the same for every occurrence */
  id: string;
  /** Rome day the occurrence starts, `YYYY-MM-DD` */
  occurrenceDate: string;
  /** ISO instants (UTC) of this occurrence */
  startsAt: string;
  endsAt: string;
  title: string;
  location: string | null;
  notes: string | null;
  visibility: Visibility;
  /** null if the author left the Nest */
  authorMemberId: string | null;
  escortMemberId: string | null;
  /** Participants, in the order of the Nest members */
  memberIds: string[];
  recurrence: Recurrence;
  /** ISO weekdays 1 = Monday ... 7 = Sunday (weekly series) */
  recurrenceWeekdays: number[];
  /** Last day of the series, `YYYY-MM-DD` */
  recurrenceUntil: string | null;
  /** DB-10: the series runs until the end of the school year */
  untilSchoolEnd: boolean;
  /** DB-10: the series skips the days without school */
  skipSchoolDaysOff: boolean;
  /** First occurrence of the series */
  seriesStartsAt: string;
  seriesEndsAt: string;
  /** This occurrence has values of its own */
  isModified: boolean;
};

export type EventOccurrenceResult =
  /** `occurrence` is null when there is nothing to show: no such event, not visible in full, or the day is not an occurrence (the database does not tell them apart) */
  | { ok: true; occurrence: EventOccurrence | null }
  /** The reading failed. No detail on purpose. */
  | { ok: false };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type OccurrenceRow =
  Database["public"]["Functions"]["get_event_occurrence"]["Returns"][number];

/** Nullable columns that the generated types declare as non-null. */
type RawOccurrence = Omit<
  OccurrenceRow,
  | "location"
  | "notes"
  | "author_member_id"
  | "escort_member_id"
  | "recurrence_until"
  | "recurrence_weekdays"
  | "member_ids"
> & {
  location: string | null;
  notes: string | null;
  author_member_id: string | null;
  escort_member_id: string | null;
  recurrence_until: string | null;
  recurrence_weekdays: number[] | null;
  member_ids: string[] | null;
};

function toOccurrence(raw: RawOccurrence): EventOccurrence | null {
  if (
    typeof raw.id !== "string" ||
    typeof raw.title !== "string" ||
    typeof raw.starts_at !== "string" ||
    typeof raw.ends_at !== "string" ||
    typeof raw.occurrence_date !== "string" ||
    typeof raw.series_starts_at !== "string" ||
    typeof raw.series_ends_at !== "string"
  ) {
    return null;
  }
  return {
    id: raw.id,
    occurrenceDate: raw.occurrence_date,
    startsAt: raw.starts_at,
    endsAt: raw.ends_at,
    title: raw.title,
    location: raw.location,
    notes: raw.notes,
    visibility: raw.visibility,
    authorMemberId: raw.author_member_id,
    escortMemberId: raw.escort_member_id,
    memberIds: raw.member_ids ?? [],
    recurrence: raw.recurrence,
    recurrenceWeekdays: raw.recurrence_weekdays ?? [],
    recurrenceUntil: raw.recurrence_until,
    untilSchoolEnd: raw.recurrence_until_school_end === true,
    skipSchoolDaysOff: raw.skip_school_days_off === true,
    seriesStartsAt: raw.series_starts_at,
    seriesEndsAt: raw.series_ends_at,
    isModified: raw.is_modified === true,
  };
}

/**
 * Reads one occurrence of an event for the detail page: the database function
 * `get_event_occurrence` returns a row only if the reader sees the event in
 * full and `day` (`YYYY-MM-DD`, Rome) is a live occurrence.
 *
 * - `day` missing or not a real day: the occurrence in progress or the next
 *   one, else the last one (decided by the database).
 * - An `id` that is not a uuid is not sent: `{ ok: true, occurrence: null }`.
 * - Never throws: a failure gives `{ ok: false }`, distinct from «not found».
 * - Without `client` it uses the browser client; server code passes the one
 *   from `@/lib/supabase/server`.
 */
export async function getEventOccurrence(
  id: string,
  day?: string | null,
  client?: SupabaseClient<Database>,
): Promise<EventOccurrenceResult> {
  if (!UUID.test(id)) return { ok: true, occurrence: null };
  const validDay = typeof day === "string" && isValidDayKey(day) ? day : null;

  let rows: unknown;
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error } = await supabase.rpc("get_event_occurrence", {
      p_event_id: id,
      ...(validDay ? { p_day: validDay } : {}),
    });
    if (error || !Array.isArray(data)) return { ok: false };
    rows = data;
  } catch {
    return { ok: false };
  }

  const first = (rows as unknown[])[0];
  if (typeof first !== "object" || first === null) {
    return { ok: true, occurrence: null };
  }
  const occurrence = toOccurrence(first as RawOccurrence);
  // A row that cannot be read is an error, not «not found».
  return occurrence ? { ok: true, occurrence } : { ok: false };
}

/** What a private event says to who cannot see it (#824): nothing else. */
export type MaskedOccurrence = {
  startsAt: string;
  endsAt: string;
  authorName: string;
};

/** What the reader may see of one occurrence (#1072). */
export type OccurrenceView<T> =
  | { kind: "full"; occurrence: T }
  | ({ kind: "masked" } & MaskedOccurrence)
  /** No such event for this reader: gone, not visible, or not an occurrence */
  | { kind: "none" }
  /** A reading failed. No detail on purpose. */
  | { kind: "error" };

/**
 * The only reading of «one occurrence, whatever the reader may see of it», for
 * A3, the panel of Oggi and the Calendar. `readFull` is the reading of the
 * event seen in full (`get_event_occurrence`, with the columns the caller
 * needs); only when it gives nothing, `get_masked_event_occurrence` says if in
 * that time the author is busy. `id` may also be the `masked_id` of a row of
 * `list_calendar_events`, which needs the day. Never throws: a failed reading
 * or a row with something missing is `error`, never `none`.
 */
export async function readOccurrenceView<T>(
  id: string,
  day: string | null,
  readFull: () => Promise<{ ok: true; occurrence: T | null } | { ok: false }>,
  client?: SupabaseClient<Database>,
): Promise<OccurrenceView<T>> {
  if (!UUID.test(id)) return { kind: "none" };
  const validDay = typeof day === "string" && isValidDayKey(day) ? day : null;
  try {
    const full = await readFull();
    if (!full.ok) return { kind: "error" };
    if (full.occurrence) {
      return { kind: "full", occurrence: full.occurrence };
    }

    const supabase = client ?? createBrowserClient();
    const { data, error } = await supabase.rpc("get_masked_event_occurrence", {
      p_id: id,
      ...(validDay ? { p_day: validDay } : {}),
    });
    if (error || !Array.isArray(data)) return { kind: "error" };
    // The generated types say non-null; the name of the author may be missing.
    const row = (data as unknown[])[0] as
      | {
          starts_at?: unknown;
          ends_at?: unknown;
          author_name?: unknown;
          is_masked?: unknown;
        }
      | undefined;
    if (!row) return { kind: "none" };
    if (
      row.is_masked !== true ||
      typeof row.starts_at !== "string" ||
      typeof row.ends_at !== "string" ||
      typeof row.author_name !== "string" ||
      row.author_name === ""
    ) {
      return { kind: "error" };
    }
    return {
      kind: "masked",
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      authorName: row.author_name,
    };
  } catch {
    return { kind: "error" };
  }
}

/**
 * Where an event comes from, as the database says it to the reader (#34,
 * §15 and §16). `isImported` is told to everybody (it makes the event
 * read-only); the provider, the calendar and `isSent` only to the author.
 */
export type EventCalendarLink = {
  /** Arrived from a linked calendar: it changes only there */
  isImported: boolean;
  /** Sent to a linked calendar with «Anche su» (also while waiting to go) */
  isSent: boolean;
  /** «Google», «Outlook»; null for who is not the author */
  providerLabel: string | null;
  calendarName: string | null;
};

export type EventCalendarLinkResult =
  { ok: true; link: EventCalendarLink } | { ok: false };

/** Reads where one event comes from. Never throws: a failure gives `{ ok: false }`. */
export async function getEventCalendarLink(
  id: string,
  client?: SupabaseClient<Database>,
): Promise<EventCalendarLinkResult> {
  if (!UUID.test(id)) return { ok: false };
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error } = await supabase.rpc("get_event_calendar_link", {
      p_event_id: id,
    });
    if (error || !Array.isArray(data)) return { ok: false };
    // The generated types say non-null; the function sends null to non-authors.
    const row = data[0] as
      | {
          is_imported: boolean | null;
          is_sent: boolean | null;
          provider: string | null;
          calendar_name: string | null;
        }
      | undefined;
    // No row: the reader cannot read the event, so there is no source to say.
    // Not an error: the database refuses every change to an imported event anyway.
    if (!row) {
      return {
        ok: true,
        link: {
          isImported: false,
          isSent: false,
          providerLabel: null,
          calendarName: null,
        },
      };
    }
    return {
      ok: true,
      link: {
        isImported: row.is_imported === true,
        isSent: row.is_sent === true,
        providerLabel: providerName(row.provider),
        calendarName: row.calendar_name,
      },
    };
  } catch {
    return { ok: false };
  }
}
