import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysToDayKey } from "@/lib/datetime";
import type { EventOccurrence } from "@/lib/household-events";
import type { Database } from "@/types/database";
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
): Promise<SaveOutcome> {
  try {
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
      p_visibility: visibilityToSave(occ, values),
      p_member_ids: values.memberIds,
      p_location: orNull(values.place),
      p_escort_member_id: values.escortId,
      p_recurrence: repetition.recurrence,
      p_recurrence_weekdays: repetition.weekdays,
      p_recurrence_until: repetition.until,
      p_notes: orNull(values.notes),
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

export type { DeleteScope } from "@/lib/pending-deletions";
import type { DeleteScope } from "@/lib/pending-deletions";

/** Deletes the open occurrence («this»), or it and the following ones. Never throws. */
export async function deleteEvent(
  supabase: Client,
  occ: EventOccurrence,
  scope: DeleteScope,
): Promise<"ok" | "missing" | "failed"> {
  try {
    const { error } = await supabase.rpc("delete_event_occurrence", {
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
