import type { SupabaseClient } from "@supabase/supabase-js";
import { failureOf, type NotificationFailure } from "@/lib/notifications";
import type { Database } from "@/types/database";

/**
 * The one call that saves a new event (`create_event`), with the whole
 * signature of today (DB-1 #510, `p_client_request_id`, `p_place_id`, the
 * school flags `p_until_school_end` and `p_skip_school_days_off` of DB-10
 * #727). Shared by «Aggiungi» (A2), the Giorno and every page that creates an
 * event. The app never sends the author or the Nest: the database decides.
 *
 * Only what is set goes in the call: an argument left out takes the default of
 * the function (null, false or empty), so a new argument of the database does
 * not change what the old callers send.
 */

type Args = Database["public"]["Functions"]["create_event"]["Args"];

export type NewEventVisibility = Args["p_visibility"];
export type NewEventRecurrence = NonNullable<Args["p_recurrence"]>;
export type NewEventField = NonNullable<Args["p_unverified_fields"]>[number];

export type CreateEventInput = {
  title: string;
  startsAt: Date;
  endsAt: Date;
  visibility: NewEventVisibility;
  memberIds: readonly string[];
  location?: string | null;
  escortId?: string | null;
  recurrence?: NewEventRecurrence;
  /** ISO weekdays, 1 = Monday ... 7 = Sunday */
  recurrenceWeekdays?: readonly number[] | null;
  /** Last day of the series, `YYYY-MM-DD` */
  recurrenceUntil?: string | null;
  notes?: string | null;
  allDay?: boolean;
  pickupId?: string | null;
  escortUndecided?: boolean;
  pickupUndecided?: boolean;
  /** Minutes before the start; null or left out = no reminder */
  reminderMinutesBefore?: number | null;
  remindRides?: boolean;
  /** Fields the phrase did not say (`day`, `time`, `members`...) */
  unverifiedFields?: readonly NewEventField[];
  /** Only with `selected`: who else sees the event */
  viewerIds?: readonly string[] | null;
  /** The same request again returns the event already created */
  clientRequestId?: string | null;
  placeId?: string | null;
  /** DB-10: the series runs until the end of the school year */
  untilSchoolEnd?: boolean;
  /** DB-10: the series skips the days without school */
  skipSchoolDaysOff?: boolean;
};

export type CreateEventResult =
  { ok: true; id: string } | { ok: false; reason: NotificationFailure };

/** The arguments of the call, without the ones left out. Pure, for the tests. */
export function createEventArgs(input: CreateEventInput): Args {
  const args: Args = {
    p_title: input.title,
    p_starts_at: input.startsAt.toISOString(),
    p_ends_at: input.endsAt.toISOString(),
    p_visibility: input.visibility,
    p_member_ids: [...input.memberIds],
  };
  if (input.location) args.p_location = input.location;
  if (input.escortId) args.p_escort_member_id = input.escortId;
  if (input.recurrence) args.p_recurrence = input.recurrence;
  if (input.recurrenceWeekdays && input.recurrenceWeekdays.length > 0) {
    args.p_recurrence_weekdays = [...input.recurrenceWeekdays];
  }
  if (input.recurrenceUntil) args.p_recurrence_until = input.recurrenceUntil;
  if (input.notes) args.p_notes = input.notes;
  if (input.allDay) args.p_all_day = true;
  if (input.pickupId) args.p_pickup_member_id = input.pickupId;
  if (input.escortUndecided) args.p_escort_undecided = true;
  if (input.pickupUndecided) args.p_pickup_undecided = true;
  if (typeof input.reminderMinutesBefore === "number") {
    args.p_reminder_minutes_before = input.reminderMinutesBefore;
  }
  if (input.remindRides) args.p_remind_rides = true;
  if (input.unverifiedFields && input.unverifiedFields.length > 0) {
    args.p_unverified_fields = [...input.unverifiedFields];
  }
  if (input.viewerIds && input.viewerIds.length > 0) {
    args.p_viewer_ids = [...input.viewerIds];
  }
  if (input.clientRequestId) args.p_client_request_id = input.clientRequestId;
  if (input.placeId) args.p_place_id = input.placeId;
  // The school flags need a repetition (trigger `events_school_flags`).
  const repeats = !!input.recurrence && input.recurrence !== "none";
  if (repeats && input.untilSchoolEnd) args.p_until_school_end = true;
  if (repeats && input.skipSchoolDaysOff) args.p_skip_school_days_off = true;
  return args;
}

/**
 * Saves a new event. Never throws and never reads the error object (it can
 * carry the row, with the free title): `reason` is only «network» (no answer,
 * or the browser is offline) or «server», told by the `status`.
 */
export async function createEvent(
  supabase: SupabaseClient<Database>,
  input: CreateEventInput,
): Promise<CreateEventResult> {
  try {
    const { data, error, status } = await supabase.rpc(
      "create_event",
      createEventArgs(input),
    );
    if (error) return { ok: false, reason: failureOf(status) };
    if (typeof data !== "string") return { ok: false, reason: "server" };
    return { ok: true, id: data };
  } catch {
    return { ok: false, reason: "network" };
  }
}
