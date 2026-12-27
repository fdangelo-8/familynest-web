/**
 * The repetition and the reminders of a deadline, and how they read (A9, #542).
 * One source for the list, the sheet and the page of one deadline. The next
 * date is the preview of `private.deadline_next_due_date`: calendar months, and
 * the last day of the month when the day does not exist there.
 */

import {
  addDaysToDayKey,
  addMonthsToDayKey,
  dayAndMonth,
  daysUntilDay,
  formatFieldDay,
  formatMonthName,
  startOfDay,
  type Instant,
} from "./datetime";
import { formatList, t } from "./i18n";
import { DEFAULT_LOCALE, LOCALE_TAGS } from "./i18n/config";
import { it } from "./i18n/messages/it";
import { REPEAT_EVERY_N_DAYS, REPEAT_NEVER } from "./repeat-options";
import type { Database } from "@/types/database";

const text = it.deadlines;

export type DeadlineRecurrence =
  Database["public"]["Enums"]["deadline_recurrence"];

/** The last day a date can have (`deadlines_due_date_range`). */
export const LAST_DEADLINE_DAY = "2100-12-31";

/** Value of the «Si ripete» choice (`repeat-options`) and of the database. */
const CHOICES: ReadonlyArray<readonly [string, DeadlineRecurrence]> = [
  [REPEAT_NEVER, "none"],
  ["monthly", "monthly"],
  ["every-3-months", "every_3_months"],
  ["every-6-months", "every_6_months"],
  ["yearly", "yearly"],
  [REPEAT_EVERY_N_DAYS, "every_n_days"],
];

export function toRecurrence(choice: string): DeadlineRecurrence {
  return CHOICES.find(([value]) => value === choice)?.[1] ?? "none";
}

export function toRepeatChoice(recurrence: DeadlineRecurrence): string {
  return CHOICES.find(([, value]) => value === recurrence)?.[0] ?? REPEAT_NEVER;
}

/** The number of «Ogni … giorni», 1 to 365; null for anything else. */
export function parseIntervalDays(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const days = Number(trimmed);
  return days >= 1 && days <= 365 ? days : null;
}

/** «Ogni 45 giorni», «Ogni anno», «Mai»: the line of «Torna» and «Si ripete». */
export function repeatText(
  recurrence: DeadlineRecurrence,
  days: number | null,
): string {
  switch (recurrence) {
    case "monthly":
      return text.repeatMonthly;
    case "every_3_months":
      return text.repeatEvery3Months;
    case "every_6_months":
      return text.repeatEvery6Months;
    case "yearly":
      return text.repeatYearly;
    case "every_n_days":
      if (days === null) return text.daysChoice;
      return days === 1
        ? text.repeatEveryDay
        : t(text.repeatEveryDays, { count: days });
    case "none":
      return text.repeatNever;
  }
}

/** Lower case, in a row of the list; null when the deadline does not repeat. */
export function rowRepeatText(
  recurrence: DeadlineRecurrence,
  days: number | null,
): string | null {
  switch (recurrence) {
    case "monthly":
      return text.rowMonthly;
    case "every_3_months":
      return text.rowEvery3Months;
    case "every_6_months":
      return text.rowEvery6Months;
    case "yearly":
      return text.rowYearly;
    case "every_n_days":
      if (days === null) return null;
      return days === 1
        ? text.rowEveryDay
        : t(text.rowEveryDays, { count: days });
    case "none":
      return null;
  }
}

/** The reminders, days before (0 = the day itself), from the farthest. */
export function reminderText(reminders: readonly number[]): string {
  const before = [
    [30, text.reminder30Short],
    [7, text.reminder7Short],
    [1, text.reminder1Short],
  ] as const;
  const names = before
    .filter(([days]) => reminders.includes(days))
    .map(([, name]) => name);
  const onDay = reminders.includes(0);
  if (names.length === 0) {
    return onDay ? text.reminderDayOnly : text.reminderNone;
  }
  return onDay
    ? t(text.reminderBeforeAndDay, { list: names.join(", ") })
    : t(text.reminderBefore, { list: formatList(names) });
}

/** The day after `from` repeated once; null for a deadline that does not repeat. */
export function nextDueDay(
  recurrence: DeadlineRecurrence,
  days: number | null,
  from: string,
): string | null {
  switch (recurrence) {
    case "monthly":
      return addMonthsToDayKey(from, 1);
    case "every_3_months":
      return addMonthsToDayKey(from, 3);
    case "every_6_months":
      return addMonthsToDayKey(from, 6);
    case "yearly":
      return addMonthsToDayKey(from, 12);
    case "every_n_days":
      return days === null ? null : addDaysToDayKey(from, days);
    case "none":
      return null;
  }
}

/** Why the proposed date is that one, counted from `from` (today). */
export function nextDueWhy(
  recurrence: DeadlineRecurrence,
  days: number | null,
  from: string,
): string {
  const next = nextDueDay(recurrence, days, from);
  if (next === null) return "";
  const fromDay = Number(from.slice(8));
  const shortened =
    recurrence !== "every_n_days" && Number(next.slice(8)) !== fromDay;
  const short = { month: formatMonthName(next), day: fromDay };
  switch (recurrence) {
    case "monthly":
      return shortened ? t(text.whyShortMonth, short) : text.whyMonth;
    case "every_3_months":
      return shortened ? t(text.whyShort3Months, short) : text.why3Months;
    case "every_6_months":
      return shortened ? t(text.whyShort6Months, short) : text.why6Months;
    case "yearly":
      return shortened ? t(text.whyShortYear, short) : text.whyYear;
    case "every_n_days":
      return days === 1 ? text.whyOneDay : t(text.whyDays, { count: days! });
    case "none":
      return "";
  }
}

/** «venerdì 18 dicembre», with the year when it is not the one of `todayKey`. */
export function lowerFieldDay(dayKey: string, todayKey: string): string {
  const full = formatFieldDay(dayKey, todayKey);
  const first = full.charAt(0).toLocaleLowerCase(LOCALE_TAGS[DEFAULT_LOCALE]);
  return first + full.slice(1);
}

/** «18 dicembre», with the year when it is not the one of `now`. */
export function shortDay(dayKey: string, now: Instant): string {
  return dayAndMonth(startOfDay(dayKey), now);
}

/** When it is due, as a row of the list says it. */
export function rowWhenText(dueDate: string, now: Instant): string {
  const days = daysUntilDay(dueDate, now);
  if (days === -1) return text.overdueYesterday;
  if (days < 0) return t(text.overdueDays, { count: -days });
  if (days === 0) return text.today;
  if (days === 1) return text.tomorrow;
  if (days <= 14) return t(text.inDays, { count: days });
  return shortDay(dueDate, now);
}

/** The distance after the long date, on the page of a deadline. */
export function detailWhenText(dueDate: string, now: Instant): string {
  const days = daysUntilDay(dueDate, now);
  if (days === -1) return text.detailOverdueYesterday;
  if (days < 0) return t(text.detailOverdueDays, { count: -days });
  if (days === 0) return text.detailToday;
  if (days === 1) return text.detailTomorrow;
  return t(text.detailInDays, { count: days });
}
