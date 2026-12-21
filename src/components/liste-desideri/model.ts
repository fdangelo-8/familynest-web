import type { Database } from "@/types/database";
import { formatMonthName, formatWeekdayShortLower } from "@/lib/datetime";
import { plural, t } from "@/lib/i18n";
import { it } from "./messages/it";

export type ChildColor = Database["public"]["Enums"]["member_color"];

/** What the page reads of a child: counts and presence, never the ideas. */
export type WishlistChild = {
  id: string;
  name: string;
  color: ChildColor;
  /** `YYYY-MM-DD`, or null */
  birthDate: string | null;
  ideas: number;
  reserved: number;
  /** A link is on (not turned off, not expired) */
  shared: boolean;
};

export type WishlistsRead =
  { ok: true; children: WishlistChild[] } | { ok: false };

export type ChildRowView = {
  id: string;
  name: string;
  color: ChildColor;
  line: string;
};

export type OccasionRowView = {
  key: string;
  kind: "christmas" | "birthday";
  weekday: string;
  day: string;
  title: string;
  line: string;
  /** The child of a birthday: the dot on the right */
  child?: { name: string; color: ChildColor };
};

/** Unifying space before «·»: the parts of a line split only after it. */
const SEPARATOR = "\u00a0· ";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function dayKeyOf(year: number, month: number, day: number): string {
  // 29 February becomes 28 February in years that are not leap
  const safeDay = month === 2 && day === 29 && !isLeap(year) ? 28 : day;
  return `${year}-${pad(month)}-${pad(safeDay)}`;
}

/** The next 25 December, today included. */
export function nextChristmas(today: string): string {
  const year = Number(today.slice(0, 4));
  const this_ = `${year}-12-25`;
  return this_ >= today ? this_ : `${year + 1}-12-25`;
}

/** The next birthday and the age turned, today included. */
export function nextBirthday(
  birthDate: string,
  today: string,
): { dayKey: string; age: number } {
  const year = Number(today.slice(0, 4));
  const birthYear = Number(birthDate.slice(0, 4));
  const month = Number(birthDate.slice(5, 7));
  const day = Number(birthDate.slice(8, 10));
  const thisYear = dayKeyOf(year, month, day);
  const target = thisYear >= today ? year : year + 1;
  return {
    dayKey: dayKeyOf(target, month, day),
    age: target - birthYear,
  };
}

function daysBetween(from: string, to: string): number {
  const ms = (key: string) =>
    Date.UTC(
      Number(key.slice(0, 4)),
      Number(key.slice(5, 7)) - 1,
      Number(key.slice(8, 10)),
    );
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

function wholeMonths(from: string, to: string): number {
  const months =
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    (Number(to.slice(5, 7)) - Number(from.slice(5, 7)));
  return Number(to.slice(8, 10)) < Number(from.slice(8, 10))
    ? months - 1
    : months;
}

/** «Oggi», «Domani», «Tra 5 settimane», «Tra 11 mesi» (days counted in Rome). */
export function distanceText(today: string, target: string): string {
  const days = daysBetween(today, target);
  if (days <= 0) return it.today;
  if (days === 1) return it.tomorrow;
  if (days < 14) return t(it.inDays, { count: days });
  if (days < 70) return t(it.inWeeks, { count: Math.floor(days / 7) });
  return plural(it.inMonths, wholeMonths(today, target));
}

/** «9 febbraio»: day and month, no year, lower case. */
function dayAndMonthText(dayKey: string): string {
  return `${Number(dayKey.slice(8, 10))} ${formatMonthName(dayKey).toLocaleLowerCase("it-IT")}`;
}

/** The line under the name of a child (§3 of the requirement). */
export function childLine(child: WishlistChild, computer: boolean): string {
  if (child.ideas === 0) return it.noIdeas;
  const parts = [plural(it.ideas, child.ideas)];
  if (child.reserved > 0) parts.push(plural(it.reserved, child.reserved));
  parts.push(
    child.shared
      ? computer
        ? it.sharedComputer
        : it.sharedPhone
      : it.notShared,
  );
  return parts.join(SEPARATOR);
}

/**
 * Christmas and the next birthday of every child with a birth date, by date;
 * on the same day Christmas first, then the children in the order of the Nest.
 */
export function buildOccasions(
  children: readonly WishlistChild[],
  today: string,
): OccasionRowView[] {
  type Entry = OccasionRowView & { dayKey: string; order: number };
  const entries: Entry[] = [];
  const christmas = nextChristmas(today);
  entries.push({
    key: "christmas",
    kind: "christmas",
    dayKey: christmas,
    order: -1,
    weekday: formatWeekdayShortLower(christmas),
    day: String(Number(christmas.slice(8, 10))),
    title: it.christmas,
    line: distanceText(today, christmas),
  });
  children.forEach((child, index) => {
    if (!child.birthDate) return;
    const { dayKey, age } = nextBirthday(child.birthDate, today);
    entries.push({
      key: `birthday-${child.id}`,
      kind: "birthday",
      dayKey,
      order: index,
      weekday: formatWeekdayShortLower(dayKey),
      day: String(Number(dayKey.slice(8, 10))),
      title: plural(it.birthday, age, { name: child.name }),
      line: dayAndMonthText(dayKey),
      child: { name: child.name, color: child.color },
    });
  });
  entries.sort((a, b) =>
    a.dayKey === b.dayKey ? a.order - b.order : a.dayKey < b.dayKey ? -1 : 1,
  );
  return entries.map((entry) => ({
    key: entry.key,
    kind: entry.kind,
    weekday: entry.weekday,
    day: entry.day,
    title: entry.title,
    line: entry.line,
    child: entry.child,
  }));
}
