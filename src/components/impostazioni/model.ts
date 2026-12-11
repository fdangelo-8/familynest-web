import { plural, t } from "@/lib/i18n";
import { digestTimeLabel, toDigestTime } from "@/lib/digest";
import { joinNames } from "@/lib/event-texts";
import type { AppearanceMode } from "@/lib/appearance";
import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import { it } from "./messages/it";

/**
 * The first row of a read, or `null` when the read failed or gave no row: the
 * page then shows the page error and no switch (a missing row is an error, not
 * a set of default values).
 */
export function firstRow<Row>(
  error: unknown,
  data: readonly Row[] | null | undefined,
): Row | null {
  if (error || !Array.isArray(data)) return null;
  return data[0] ?? null;
}

export type Failure = "network" | "server";
export type SaveResult = { ok: true } | { ok: false; reason: Failure };

/** The shape of the window decides «telefono» or «computer» in the texts. */
export type Device = "phone" | "computer";

export type DeliveryMode = "each" | "mine_now" | "digest_only";

/** The six places of the notification choices, as the database spells them. */
export type SwitchKey =
  | "rides"
  | "event_reminders"
  | "assigned_todos"
  | "deadlines"
  | "shopping"
  | "events"
  | "birthdays"
  | "gifts"
  | "quiet_hours"
  | "hide_content"
  | "morning_digest"
  | "digest_events"
  | "digest_rides"
  | "digest_deadlines"
  | "digest_shopping";

export type NotificationValues = Record<SwitchKey, boolean> & {
  delivery_mode: DeliveryMode;
  /** `HH:MM` */
  evening_digest_time: string;
};

/** The adults with an account, for the sheet «Chi organizza». */
export type Organizer = {
  id: string;
  name: string;
  color: MemberColor;
  isAdmin: boolean;
};

/** Texts for the household counts: «2 adulti, 2 figli, 2 animali». */
export function livesHereText(counts: {
  adults: number;
  children: number;
  pets: number;
}): string {
  const parts: string[] = [];
  if (counts.adults > 0) parts.push(plural(it.adults, counts.adults));
  if (counts.children > 0) parts.push(plural(it.children, counts.children));
  if (counts.pets > 0) parts.push(plural(it.pets, counts.pets));
  return parts.join(it.countsSeparator);
}

/** Weekdays of the morning summary as a phrase (§6 of the specification). */
export function weekdaysText(days: readonly number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  const key = sorted.join(",");
  if (key === "1,2,3,4,5") return it.daysWorkweek;
  if (key === "1,2,3,4,5,6,7") return it.daysAll;
  if (key === "6,7") return it.daysWeekend;
  const names = [
    it.dayNames.mon,
    it.dayNames.tue,
    it.dayNames.wed,
    it.dayNames.thu,
    it.dayNames.fri,
    it.dayNames.sat,
    it.dayNames.sun,
  ];
  const picked = sorted.flatMap((day) => {
    const name = names[day - 1];
    return name ? [name] : [];
  });
  const text = joinNames(picked);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The line of the row «Sintesi del mattino» in Notifiche. */
export function morningLine(args: {
  on: boolean;
  time: string | null | undefined;
  days: readonly number[];
}): string {
  if (!args.on) return it.morningDigestOff;
  return t(it.morningDigestOn, {
    time: digestTimeLabel(toDigestTime(args.time)),
    days: weekdaysText(args.days).toLowerCase(),
  });
}

/** The line of the row «Notifiche» in Impostazioni. */
export function notificationsLine(eveningTime: string, quiet: boolean): string {
  return t(quiet ? it.digestLineQuiet : it.digestLine, { time: eveningTime });
}

export function modeLabel(mode: DeliveryMode): string {
  if (mode === "each") return it.modeEach;
  if (mode === "digest_only") return it.modeDigest;
  return it.modeMine;
}

export function appearanceLabel(mode: AppearanceMode, device: Device): string {
  if (mode === "light") return it.light;
  if (mode === "dark") return it.dark;
  return device === "computer" ? it.likeComputer : it.likePhone;
}

/**
 * A couple, as the database sees it (`private.household_is_couple`): exactly
 * two members and both are adults with an account. Two adults with an account
 * and a child or a pet are not a couple.
 */
export function isCouple(
  members: readonly { kind: string; hasAccount: boolean }[],
): boolean {
  return (
    members.length === 2 &&
    members.every((member) => member.kind === "adult" && member.hasAccount)
  );
}

/** A write that failed: status 0 or an offline browser is the network. */
export function failureOfStatus(status: number): Failure {
  return status === 0 ? "network" : "server";
}
