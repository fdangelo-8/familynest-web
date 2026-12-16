import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysToDayKey, toDayKey } from "@/lib/datetime";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";
import type { EventOccurrence as BaseOccurrence } from "@/lib/household-events";
import type { DetailExtras, EventField } from "./occurrence";

/**
 * The occurrence a save works on: the one of the detail has the columns of
 * DB-1 (rides, reminder, chosen people); without them the defaults are sent.
 */
type EventOccurrence = BaseOccurrence & Partial<DetailExtras>;
import {
  failureReason,
  type FailureReason,
} from "@/components/evento-modulo/failure";
import {
  isoWeekdayOf,
  type EventFormValues,
  type EventMember,
} from "@/components/evento-modulo/model";
import { narrowVisibility } from "@/lib/visibility";
import { initialRepeat, shiftOf } from "./model";

type Client = SupabaseClient<Database>;
type Functions = Database["public"]["Functions"];
type UpdateEventArgs = Functions["update_event"]["Args"];
type UpdateOccurrenceArgs = Functions["update_event_occurrence"]["Args"];

/** «Solo questo» changes the open occurrence, «Tutti i prossimi» it and the following ones. */
export type SaveScope = "this" | "following";

export type SaveOutcome =
  | {
      ok: true;
      /** The event that now holds the occurrence (new after a split of the series) */
      id: string;
      /** `YYYY-MM-DD` of the occurrence for `?giorno=` */
      day: string;
    }
  | {
      ok: false;
      reason: FailureReason;
    };

/** The weekdays of the rule moved by the same days as the form's day. */
function shiftWeekdays(weekdays: ReadonlyArray<number>, shift: number) {
  return [
    ...new Set(weekdays.map((d) => ((((d - 1 + shift) % 7) + 7) % 7) + 1)),
  ].sort((a, b) => a - b);
}

/**
 * The repetition the form asks for, as the database wants it:
 * - same rule: the series keeps its rhythm, moved by the shift of the form's
 *   day (weekdays and last day move with it);
 * - new rule: it starts from the form's day; the last day stays only if it is
 *   not before that day.
 */
export function repetitionOf(
  occ: EventOccurrence,
  values: EventFormValues,
): {
  recurrence: UpdateEventArgs["p_recurrence"];
  weekdays: number[] | null;
  until: string | null;
} {
  const shift = shiftOf(occ, values);
  const sameRule = values.repeat === initialRepeat(occ);
  if (
    sameRule &&
    values.repeat === "current" &&
    occ.recurrence !== "weekly" &&
    occ.recurrence !== "monthly" &&
    occ.recurrence !== "none"
  ) {
    // daily, biweekly, yearly: the form cannot edit these rules, so the
    // series keeps its own rule and weekdays as saved.
    return {
      recurrence: occ.recurrence,
      weekdays: occ.recurrenceWeekdays.length
        ? shiftWeekdays(occ.recurrenceWeekdays, shift)
        : null,
      until: occ.recurrenceUntil
        ? addDaysToDayKey(occ.recurrenceUntil, shift)
        : null,
    };
  }
  if (values.repeat === "none") {
    return { recurrence: "none", weekdays: null, until: null };
  }
  const until = occ.recurrenceUntil
    ? sameRule
      ? addDaysToDayKey(occ.recurrenceUntil, shift)
      : occ.recurrenceUntil >= values.day
        ? occ.recurrenceUntil
        : null
    : null;
  if (values.repeat === "monthly") {
    return { recurrence: "monthly", weekdays: null, until };
  }
  const weekdays = sameRule
    ? shiftWeekdays(occ.recurrenceWeekdays, shift)
    : [isoWeekdayOf(values.day)];
  return { recurrence: "weekly", weekdays, until };
}

/**
 * The visibility to send. The form shows `selected` as «Solo io»; when the
 * person has not changed it, the saved value goes back untouched so the chosen
 * people keep seeing the event and a non-author does not fail.
 */
export function visibilityToSave(
  occ: EventOccurrence,
  values: EventFormValues,
): UpdateEventArgs["p_visibility"] {
  // «Solo io» chosen on purpose (#583, #686): the person closed the event, so
  // the people chosen before stop seeing it, even if the word did not change.
  if (values.visibilityChosen) return values.visibility;
  return values.visibility === narrowVisibility(occ.visibility)
    ? (occ.visibility as UpdateEventArgs["p_visibility"])
    : values.visibility;
}

/** The school flags of the series, as `update_event` wants them (DB-10 #727). */
export function schoolFlagsToSave(
  occ: Pick<EventOccurrence, "untilSchoolEnd" | "skipSchoolDaysOff">,
  recurrence: UpdateEventArgs["p_recurrence"],
  memberIds: ReadonlyArray<string>,
  members: ReadonlyArray<Pick<EventMember, "id" | "kind">>,
): { p_until_school_end: boolean; p_skip_school_days_off: boolean } {
  // The trigger `events_school_flags` (23514) wants a repetition AND at least
  // one child among the people of the event.
  const hasChild = members.some(
    (m) => m.kind === "child" && memberIds.includes(m.id),
  );
  const repeats = recurrence !== "none" && hasChild;
  return {
    p_until_school_end: repeats && occ.untilSchoolEnd === true,
    p_skip_school_days_off: repeats && occ.skipSchoolDaysOff === true,
  };
}

const orNull = (text: string): string | null => {
  const trimmed = text.trim();
  return trimmed === "" ? null : trimmed;
};

/**
 * Saves the form. Never throws. `p_day` is always the day of the open
 * occurrence (`occurrenceDate`), never null (#129).
 */
export async function saveEvent(
  supabase: Client,
  occ: EventOccurrence,
  values: EventFormValues,
  times: { start: Date; end: Date },
  scope: SaveScope,
  members: ReadonlyArray<Pick<EventMember, "id" | "kind">> = [],
  /**
   * «Chi lo vede» as the sheet of A3 chooses it («Solo alcune persone» is not
   * a value of the form): the word and the people who see it. Without it the
   * form's choice is saved and the author's chosen people go back as read.
   */
  visibilityChoice?: {
    visibility: UpdateEventArgs["p_visibility"];
    viewerIds: ReadonlyArray<string>;
  },
): Promise<SaveOutcome> {
  try {
    const visibility =
      visibilityChoice?.visibility ?? visibilityToSave(occ, values);
    const viewerIds = visibilityChoice?.viewerIds ?? occ.viewerIds ?? null;
    // The database puts back the default of every column the call leaves
    // out: «Lo riprende», «Da decidere» and the other ones go back as read.
    const escortChanged = values.escortId !== occ.escortMemberId;
    const rides = {
      p_pickup_member_id: occ.pickupMemberId ?? null,
      p_escort_undecided: escortChanged ? false : occ.escortUndecided === true,
      p_pickup_undecided: occ.pickupUndecided === true,
    };
    if (scope === "this") {
      const args = {
        p_event_id: occ.id,
        p_day: occ.occurrenceDate,
        p_title: values.title.trim(),
        p_starts_at: times.start.toISOString(),
        p_ends_at: times.end.toISOString(),
        p_location: orNull(values.place),
        p_escort_member_id: values.escortId,
        p_notes: orNull(values.notes),
        ...rides,
      } as UpdateOccurrenceArgs;
      const { error } = await supabase.rpc("update_event_occurrence", args);
      if (error) return { ok: false, reason: failureReason(error) };
      return { ok: true, id: occ.id, day: values.day };
    }

    const repetition = repetitionOf(occ, values);
    const args = {
      p_event_id: occ.id,
      p_day: occ.occurrenceDate,
      p_title: values.title.trim(),
      p_starts_at: times.start.toISOString(),
      p_ends_at: times.end.toISOString(),
      p_visibility: visibility,
      p_member_ids: values.memberIds,
      p_location: orNull(values.place),
      p_escort_member_id: values.escortId,
      p_recurrence: repetition.recurrence,
      p_recurrence_weekdays: repetition.weekdays,
      p_recurrence_until: repetition.until,
      p_notes: orNull(values.notes),
      ...rides,
      p_all_day: occ.allDay === true,
      p_reminder_minutes_before: occ.reminderMinutesBefore ?? null,
      p_remind_rides: occ.remindRides === true,
      // Only «Solo alcune persone» carries chosen people; for anybody but
      // the author the database keeps them as they are.
      ...(visibility === "selected" && viewerIds && viewerIds.length > 0
        ? { p_viewer_ids: [...viewerIds] }
        : {}),
      // DB-10 (#727): the function turns the school flags off when they are
      // not sent, so the saved values go back as they are. Both need a
      // repetition: a series that stops repeating loses them.
      ...schoolFlagsToSave(
        occ,
        repetition.recurrence,
        values.memberIds,
        members,
      ),
    } as UpdateEventArgs;
    const { data, error } = await supabase.rpc("update_event", args);
    if (error) return { ok: false, reason: failureReason(error) };
    const row = Array.isArray(data) ? data[0] : null;
    if (!row || typeof row.id !== "string" || typeof row.day !== "string") {
      return { ok: false, reason: "failed" };
    }
    return { ok: true, id: row.id, day: row.day };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

/**
 * Changes only who sees an event that repeats (`update_event_visibility`,
 * #825): from the open occurrence on («following», `p_day` = the open day) or
 * the whole event («all», `p_day` null). The exceptions of single days stay.
 * Never throws.
 */
export async function saveVisibility(
  supabase: Client,
  occ: Pick<EventOccurrence, "id" | "occurrenceDate" | "startsAt">,
  scope: "following" | "all",
  choice: {
    visibility: Functions["update_event_visibility"]["Args"]["p_visibility"];
    viewerIds: ReadonlyArray<string>;
  },
): Promise<SaveOutcome> {
  try {
    const args = {
      p_event_id: occ.id,
      p_day: scope === "all" ? null : occ.occurrenceDate,
      p_visibility: choice.visibility,
      ...(choice.visibility === "selected"
        ? { p_viewer_ids: [...choice.viewerIds] }
        : {}),
    } as Functions["update_event_visibility"]["Args"];
    const { data, error } = await supabase.rpc("update_event_visibility", args);
    if (error) return { ok: false, reason: failureReason(error) };
    const row = Array.isArray(data) ? data[0] : null;
    if (!row || typeof row.id !== "string" || typeof row.day !== "string") {
      return { ok: false, reason: "failed" };
    }
    // For the whole event the function answers with its first occurrence; the
    // person stays on the day where the open occurrence really starts (it can
    // have been moved by itself, so not always its day in the series).
    return {
      ok: true,
      id: row.id,
      day: scope === "all" ? toDayKey(occ.startsAt) : row.day,
    };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export type { DeleteScope } from "@/lib/pending-deletions";
import type { DeleteScope } from "@/lib/pending-deletions";

/**
 * A client of the signed-in user whose requests are sent with `keepalive`, so
 * the browser finishes them even if the page goes away (#793). The session is
 * the one of the browser cookies; `isSingleton: false` leaves the shared
 * client of the page as it is. `supabase-js` has no `keepalive` for a single
 * call, so the `fetch` of the client adds it.
 */
export function createKeepaliveClient(): Client {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey, {
    isSingleton: false,
    global: {
      fetch: (input, init) => fetch(input, { ...init, keepalive: true }),
    },
  });
}

/**
 * Deletes the open occurrence («this»), or it and the following ones. Never
 * throws. With `keepalive` the request outlives the page (the page is going
 * away: the deletion «in attesa» is sent on `pagehide`).
 */
export async function deleteEvent(
  supabase: Client,
  occ: Pick<EventOccurrence, "id" | "occurrenceDate">,
  scope: DeleteScope,
  options: { keepalive?: boolean } = {},
): Promise<"ok" | "missing" | "failed"> {
  try {
    const client = options.keepalive ? createKeepaliveClient() : supabase;
    const { error } = await client.rpc("delete_event_occurrence", {
      p_event_id: occ.id,
      p_day: occ.occurrenceDate,
      p_scope: scope,
    });
    if (!error) return "ok";
    return failureReason(error) === "missing" ? "missing" : "failed";
  } catch {
    return "failed";
  }
}

/** «Lo porta» and «Lo riprende» of one occurrence. */
export type RidesValue = {
  escortId: string | null;
  escortUndecided: boolean;
  pickupId: string | null;
  pickupUndecided: boolean;
};

/**
 * «Fatto» of the sheet «Chi porta e chi riprende»: changes only this
 * occurrence (`update_event_occurrence`), the other values go back as read.
 * Never throws.
 */
export async function saveRides(
  supabase: Client,
  occ: EventOccurrence,
  rides: RidesValue,
): Promise<SaveOutcome> {
  try {
    const args = {
      p_event_id: occ.id,
      p_day: occ.occurrenceDate,
      p_title: occ.title,
      p_starts_at: occ.startsAt,
      p_ends_at: occ.endsAt,
      p_location: occ.location,
      p_notes: occ.notes,
      p_escort_member_id: rides.escortUndecided ? null : rides.escortId,
      p_escort_undecided: rides.escortUndecided,
      p_pickup_member_id: rides.pickupUndecided ? null : rides.pickupId,
      p_pickup_undecided: rides.pickupUndecided,
    } as UpdateOccurrenceArgs;
    const { error } = await supabase.rpc("update_event_occurrence", args);
    if (error) return { ok: false, reason: failureReason(error) };
    return { ok: true, id: occ.id, day: occ.occurrenceDate };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

/**
 * «Sì, confermo»: the fields that the phrase guessed are confirmed. Without
 * `fields` all of them (the function takes null as «all»). Never throws.
 */
export async function confirmFields(
  supabase: Client,
  eventId: string,
  fields?: ReadonlyArray<EventField>,
): Promise<boolean> {
  try {
    const { error } = await supabase.rpc(
      "confirm_event_fields",
      fields
        ? { p_event_id: eventId, p_fields: [...fields] }
        : { p_event_id: eventId },
    );
    return !error;
  } catch {
    return false;
  }
}

/** The «Da verificare» fields that a save changed: they are confirmed with it. */
export function changedUnverified(
  occ: Pick<EventOccurrence, "unverifiedFields">,
  initial: EventFormValues,
  current: EventFormValues,
): EventField[] {
  const changed: Record<EventField, boolean> = {
    title: initial.title.trim() !== current.title.trim(),
    day: initial.day !== current.day,
    time: initial.from !== current.from || initial.to !== current.to,
    members:
      initial.memberIds.length !== current.memberIds.length ||
      initial.memberIds.some((id) => !current.memberIds.includes(id)),
    location: initial.place.trim() !== current.place.trim(),
  };
  return (occ.unverifiedFields ?? []).filter((field) => changed[field]);
}
