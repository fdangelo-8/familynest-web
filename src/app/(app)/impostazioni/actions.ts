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
  previous: readonly string[],
): Promise<ActionResult> {
  const valid = (ids: readonly string[]) =>
    Array.isArray(ids) &&
    ids.every((id) => typeof id === "string" && UUID.test(id));
  if (!valid(chosen) || !valid(previous) || chosen.length === 0) {
    return INVALID;
  }
  const entering = chosen.filter((id) => !previous.includes(id));
  const leaving = previous.filter((id) => !chosen.includes(id));
  try {
    const supabase = await createClient();
    for (const [ids, isAdmin] of [
      [entering, true],
      [leaving, false],
    ] as const) {
      if (ids.length === 0) continue;
      const { error, status, count } = await supabase
        .from("household_members")
        .update({ is_admin: isAdmin }, { count: "exact" })
        .in("id", ids);
      if (error) return { ok: false, reason: failureOf(status) };
      if (count !== ids.length) return INVALID;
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
