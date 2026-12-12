import type { SupabaseClient } from "@supabase/supabase-js";
import { isValidDayKey } from "@/lib/datetime";
import type { EventOccurrence } from "@/lib/household-events";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;
type Row =
  Database["public"]["Functions"]["get_event_occurrence"]["Returns"][number];

export type EventField = Database["public"]["Enums"]["event_field"];

/**
 * One occurrence as the detail of A3 (#536) needs it: the occurrence of
 * `@/lib/household-events` and the columns DB-1 (#510) added to
 * `get_event_occurrence`.
 */
export type DetailExtras = {
  allDay: boolean;
  /** «Lo riprende» */
  pickupMemberId: string | null;
  /** «Lo porta» is «Da decidere» */
  escortUndecided: boolean;
  pickupUndecided: boolean;
  /** Minutes before the start; null = no reminder */
  reminderMinutesBefore: number | null;
  /** The reminder also goes the evening before and an hour before to who takes and picks up */
  remindRides: boolean;
  /** Fields the phrase of «Aggiungi» guessed and nobody confirmed yet */
  unverifiedFields: EventField[];
  /** People chosen in «Solo alcune persone»: the database says them only to the author */
  viewerIds: string[] | null;
};

export type DetailOccurrence = EventOccurrence & DetailExtras;

export type DetailOccurrenceResult =
  /** `occurrence` is null when there is nothing to show (the database does not tell «gone» from «not visible») */
  { ok: true; occurrence: DetailOccurrence | null } | { ok: false };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The generated types say non-null where the function can send null. */
type Raw = Omit<
  Row,
  | "location"
  | "notes"
  | "author_member_id"
  | "escort_member_id"
  | "pickup_member_id"
  | "recurrence_until"
  | "recurrence_weekdays"
  | "member_ids"
  | "reminder_minutes_before"
  | "unverified_fields"
  | "viewer_ids"
> & {
  location: string | null;
  notes: string | null;
  author_member_id: string | null;
  escort_member_id: string | null;
  pickup_member_id: string | null;
  recurrence_until: string | null;
  recurrence_weekdays: number[] | null;
  member_ids: string[] | null;
  reminder_minutes_before: number | null;
  unverified_fields: EventField[] | null;
  viewer_ids: string[] | null;
};

function toDetail(raw: Raw): DetailOccurrence | null {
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
    allDay: raw.all_day === true,
    pickupMemberId: raw.pickup_member_id,
    escortUndecided: raw.escort_undecided === true,
    pickupUndecided: raw.pickup_undecided === true,
    reminderMinutesBefore: raw.reminder_minutes_before,
    remindRides: raw.remind_rides === true,
    unverifiedFields: raw.unverified_fields ?? [],
    viewerIds: raw.viewer_ids,
  };
}

/**
 * Reads one occurrence of an event for the detail page. The database sends a
 * row only if the reader sees the event in full and `day` is a live
 * occurrence. Never throws: a failure gives `{ ok: false }`.
 */
export async function readDetailOccurrence(
  supabase: Client,
  id: string,
  day: string | null,
): Promise<DetailOccurrenceResult> {
  if (!UUID.test(id)) return { ok: true, occurrence: null };
  const validDay = typeof day === "string" && isValidDayKey(day) ? day : null;
  try {
    const { data, error } = await supabase.rpc("get_event_occurrence", {
      p_event_id: id,
      ...(validDay ? { p_day: validDay } : {}),
    });
    if (error || !Array.isArray(data)) return { ok: false };
    const first = (data as unknown[])[0];
    if (typeof first !== "object" || first === null) {
      return { ok: true, occurrence: null };
    }
    const occurrence = toDetail(first as Raw);
    return occurrence ? { ok: true, occurrence } : { ok: false };
  } catch {
    return { ok: false };
  }
}
