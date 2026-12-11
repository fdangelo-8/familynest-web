"use server";

import {
  appearanceToMode,
  parseAppearance,
  type Appearance,
} from "@/lib/appearance";
import { isEveningDigestTime, isMorningDigestTime } from "@/lib/digest";
import { createClient } from "@/lib/supabase/server";

export type Failure = "network" | "server";
export type ActionResult = { ok: true } | { ok: false; reason: Failure };

const PREFERENCES = [
  "rides",
  "event_reminders",
  "assigned_todos",
  "deadlines",
  "shopping",
  "events",
  "birthdays",
  "gifts",
  "quiet_hours",
  "hide_content",
  "morning_digest",
  "digest_events",
  "digest_rides",
  "digest_deadlines",
  "digest_shopping",
] as const;
export type PreferenceKey = (typeof PREFERENCES)[number];

const MODES = ["each", "mine_now", "digest_only"] as const;
type Mode = (typeof MODES)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `status` 0: no answer arrived (network). Any other answer is the server's. */
function failureOf(status: number): Failure {
  return status === 0 ? "network" : "server";
}

const INVALID: ActionResult = { ok: false, reason: "server" };

/*
 * Every action is about the caller only. Nothing that identifies a Nest comes
 * from the browser: the database takes it from the session (RLS), and the
 * administrative client is never used. The only ids that arrive are those of
 * the members in «Chi organizza», checked as ids and decided by the rules.
 */

/** Saves one notification choice of the caller. */
export async function setNotificationPreference(
  preference: PreferenceKey,
  enabled: boolean,
): Promise<ActionResult> {
  if (
    !(PREFERENCES as ReadonlyArray<unknown>).includes(preference) ||
    typeof enabled !== "boolean"
  ) {
    return INVALID;
  }
  try {
    const supabase = await createClient();
    const { error, status } = await supabase.rpc(
      "set_notification_preference",
      {
        p_preference: preference,
        p_enabled: enabled,
      },
    );
    return error ? { ok: false, reason: failureOf(status) } : { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** The way the caller wants the notifications. */
export async function setDeliveryMode(mode: Mode): Promise<ActionResult> {
  if (!(MODES as ReadonlyArray<unknown>).includes(mode)) return INVALID;
  try {
    const supabase = await createClient();
    const { error, status } = await supabase.rpc("set_notification_options", {
      p_delivery_mode: mode,
    });
    return error ? { ok: false, reason: failureOf(status) } : { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** The time of the evening summary, `HH:MM` on a quarter of an hour. */
export async function setEveningTime(time: string): Promise<ActionResult> {
  if (typeof time !== "string" || !isEveningDigestTime(time)) return INVALID;
  try {
    const supabase = await createClient();
    const { error, status } = await supabase.rpc("set_notification_options", {
      p_evening_digest_time: time,
    });
    return error ? { ok: false, reason: failureOf(status) } : { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** The days of the morning summary: 1 = Monday … 7 = Sunday, at least one. */
export async function setDigestWeekdays(
  days: readonly number[],
): Promise<ActionResult> {
  if (
    !Array.isArray(days) ||
    days.length === 0 ||
    days.some((day) => !Number.isInteger(day) || day < 1 || day > 7)
  ) {
    return INVALID;
  }
  const clean = [...new Set(days)].sort((a, b) => a - b);
  try {
    const supabase = await createClient();
    const { error, status } = await supabase.rpc("set_notification_options", {
      p_morning_digest_weekdays: clean,
    });
    return error ? { ok: false, reason: failureOf(status) } : { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** One value of the caller's own profile. The filter is always their own row. */
async function updateProfile(
  patch:
    | { morning_digest_time: string }
    | { default_event_visibility: "household" | "busy" }
    | { appearance: "light" | "dark" | "system" },
): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError) {
      return {
        ok: false,
        reason:
          userError.name === "AuthRetryableFetchError" ? "network" : "server",
      };
    }
    if (!data.user) return INVALID;
    const { error, status, count } = await supabase
      .from("profiles")
      .update(patch, { count: "exact" })
      .eq("id", data.user.id);
    if (error) return { ok: false, reason: failureOf(status) };
    // No row touched (for example refused by the rules): not saved.
    return count === 0 ? INVALID : { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** The time of the morning summary, `HH:MM` on a quarter of an hour. */
export async function setMorningTime(time: string): Promise<ActionResult> {
  if (typeof time !== "string" || !isMorningDigestTime(time)) return INVALID;
  return updateProfile({ morning_digest_time: time });
}

/** What a new event starts with: seen by everyone in the Nest or «Solo io». */
export async function setDefaultVisibility(
  visibility: "household" | "busy",
): Promise<ActionResult> {
  if (visibility !== "household" && visibility !== "busy") return INVALID;
  return updateProfile({ default_event_visibility: visibility });
}

/** The look the caller chose (saved in the profile; the page applies it). */
export async function setAppearance(
  appearance: Appearance,
): Promise<ActionResult> {
  if (parseAppearance(appearance) !== appearance) return INVALID;
  return updateProfile({ appearance: appearanceToMode(appearance) });
}

/**
 * Who organizes the Nest: `is_admin` is set to true for the people who enter
 * first and then to false for the people who leave, so someone always
 * organizes (the database refuses a Nest with nobody). Only who organizes can
 * do it: the rules of the table decide.
 */
export async function setOrganizers(
  chosen: readonly string[],
): Promise<ActionResult> {
  if (
    !Array.isArray(chosen) ||
    chosen.length === 0 ||
    !chosen.every((id) => typeof id === "string" && UUID.test(id))
  ) {
    return INVALID;
  }
  try {
    const supabase = await createClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) {
      return {
        ok: false,
        reason:
          userError.name === "AuthRetryableFetchError" ? "network" : "server",
      };
    }
    if (!userData.user) return INVALID;

    // Who organizes now is read here, never taken from the browser. The rows
    // are the ones of the caller's Nest (the rules of the table).
    const {
      data: rows,
      error,
      status,
    } = await supabase
      .from("household_members")
      .select("id, is_admin, kind, user_id");
    if (error) return { ok: false, reason: failureOf(status) };
    const adults = rows.filter((r) => r.kind === "adult" && r.user_id !== null);
    const known = new Set(adults.map((r) => r.id));
    if (!chosen.every((id) => known.has(id))) return INVALID;
    // In a couple both organize and nothing can be taken away (the database
    // would refuse it): nothing to write.
    if (adults.length === 2) return { ok: true };

    const myId = adults.find((r) => r.user_id === userData.user.id)?.id;
    const entering = chosen.filter(
      (id) => !adults.find((r) => r.id === id)?.is_admin,
    );
    // The caller leaves last: once they are not an organizer they could not
    // change the others any more.
    const leaving = adults
      .filter((r) => r.is_admin && !chosen.includes(r.id))
      .map((r) => r.id)
      .sort((a, b) => Number(a === myId) - Number(b === myId));

    // People enter first, so somebody always organizes; the people who leave
    // go one at a time, the caller last. If a write fails nothing is lost: the
    // page reads the values again and shows what is really saved.
    for (const [id, isAdmin] of [
      ...entering.map((id) => [id, true] as const),
      ...leaving.map((id) => [id, false] as const),
    ]) {
      const written = await supabase
        .from("household_members")
        .update({ is_admin: isAdmin }, { count: "exact" })
        .eq("id", id);
      if (written.error) {
        return { ok: false, reason: failureOf(written.status) };
      }
      if (written.count !== 1) return INVALID;
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/**
 * The caller leaves the Nest: deletes their own member row. The database does
 * the rest (promotes an administrator, or deletes the Nest with the last adult
 * who has an account). Already gone counts as done.
 */
export async function leaveHousehold(): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError) {
      return {
        ok: false,
        reason:
          userError.name === "AuthRetryableFetchError" ? "network" : "server",
      };
    }
    if (!data.user) return { ok: false, reason: "server" };

    const removed = await supabase
      .from("household_members")
      .delete()
      .eq("user_id", data.user.id);
    if (removed.error) {
      return { ok: false, reason: failureOf(removed.status) };
    }

    // A refused delete touches no row and gives no error: the row is read
    // again (separate query). Gone, or not visible any more, is done.
    const reread = await supabase
      .from("household_members")
      .select("id")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (reread.error) return { ok: false, reason: failureOf(reread.status) };
    return reread.data ? { ok: false, reason: "server" } : { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}
