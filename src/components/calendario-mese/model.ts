import { numberInWords } from "@/components/calendario-filtro/model";
import { involves, involvesAny } from "@/components/calendario/involvement";
import {
  joinNames,
  type KeyedEvent,
  type Member,
} from "@/components/calendario/model";
import { formatImpegni } from "@/components/calendario-settimana/model";
import {
  buildWeek,
  groupOverlaps,
  togetherShown,
  type DayItem,
  type WeekPerson,
} from "@/components/settimana/model";
import {
  childrenOffByDay,
  type Occasion,
  type SchoolDaysOff,
} from "@/lib/calendar-marks";
import {
  computeFreeEvenings,
  touchesDay,
  type FreeEvening,
} from "@/lib/calendar";
import {
  addDaysToDayKey,
  formatDayNumber,
  formatLongDay,
  formatMonthYear,
  getMonthGridDays,
  getMonthStartKey,
  getWeekStartKey,
  startOfDay,
  type CalendarDay,
} from "@/lib/datetime";
import type { EventOverlap } from "@/lib/household-events";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";

/**
 * Pure rules of the month view (A6, #539): who has a dot, the signs of every
 * day and the name of the cell. No reading and no clock: `todayKey` and
 * `nowMs` come from the caller.
 */

/** From this number of people a day shows 4 dots and the grey one. */
export const MANY_PEOPLE = 6;
export const SHOWN_WHEN_MANY = 4;

export type MonthCell = {
  day: CalendarDay;
  /** Number shown in the cell */
  number: number;
  /** The day belongs to the month shown */
  inMonth: boolean;
  isToday: boolean;
  /**
   * The signs and the dots are there: the month was read and the day is in the
   * month. Without it the cell has only its number and «oggi».
   */
  marked: boolean;
  /** People with a dot, in order: me first, then the order of the Nest */
  people: Member[];
  /** Events the filter shows on the day */
  count: number;
  /** Occasions that fall on the day */
  occasions: number;
  /** At least one child has no school (Monday to Friday) */
  noSchool: boolean;
  /** Two events of a person the filter shows overlap on the day */
  sameTime: boolean;
  /** The day has a free evening of the adults to show */
  together: boolean;
};

export type MonthInput = {
  monthKey: string;
  /** Without the events (loading) the days have their number and «oggi» only */
  events: readonly KeyedEvent[] | null;
  overlaps: readonly EventOverlap[];
  occasions: readonly Occasion[];
  schoolDaysOff: readonly SchoolDaysOff[];
  members: readonly WeekPerson[];
  meId: string | null;
  /** The people of the filter, already cleaned; empty means «Tutti» */
  chosen: readonly string[];
  todayKey: string;
  nowMs: number;
};

/** The people of the Nest as the filter orders them: me first, then the Nest. */
function inFilterOrder<T extends { id: string }>(
  people: readonly T[],
  meId: string | null,
): T[] {
  const me = people.filter((person) => person.id === meId);
  return [...me, ...people.filter((person) => person.id !== meId)];
}

/** The days of the grid of a month, with dots and signs. */
export function buildMonthCells(input: MonthInput): MonthCell[] {
  const {
    monthKey,
    events,
    overlaps,
    occasions,
    schoolDaysOff,
    members,
    meId,
    chosen,
    todayKey,
    nowMs,
  } = input;
  const monthPrefix = monthKey.slice(0, 7);
  const days = getMonthGridDays(monthKey);
  const shown = events
    ? chosen.length === 0
      ? [...events]
      : events.filter((event) => involvesAny(event, chosen))
    : null;
  const candidates = inFilterOrder(
    chosen.length === 0
      ? members
      : members.filter((member) => chosen.includes(member.id)),
    meId,
  );
  const seenOverlaps = overlaps.filter(
    (overlap) => chosen.length === 0 || chosen.includes(overlap.memberId),
  );
  const off = childrenOffByDay(schoolDaysOff, days);
  const evenings =
    events && togetherShown(members, chosen)
      ? computeFreeEvenings(
          days,
          members.filter((member) => member.kind === "adult").map((m) => m.id),
          events,
        )
      : new Map<string, FreeEvening>();
  return days.map((day) => {
    const inMonth = day.key.startsWith(monthPrefix);
    const isToday = day.key === todayKey;
    const base = {
      day,
      number: Number(day.key.slice(8, 10)),
      inMonth,
      isToday,
    };
    if (!shown || !inMonth) {
      return {
        ...base,
        marked: false,
        people: [],
        count: 0,
        occasions: 0,
        noSchool: false,
        sameTime: false,
        together: false,
      };
    }
    const dayEvents = shown.filter((event) => touchesDay(event, day));
    const people = candidates.filter((person) =>
      dayEvents.some((event) => involves(event, person.id)),
    );
    const evening = evenings.get(day.key);
    return {
      ...base,
      marked: true,
      people,
      count: dayEvents.length,
      occasions: occasions.filter((occasion) => occasion.day === day.key)
        .length,
      noSchool: off.has(day.key),
      // Rule 4: the day the database gives (the Rome day the occurrence starts).
      sameTime: seenOverlaps.some((overlap) => overlap.day === day.key),
      together:
        evening !== undefined &&
        day.key >= todayKey &&
        (!isToday || evening.end.getTime() > nowMs),
    };
  });
}

/** `una ricorrenza`, `due ricorrenze`, `13 ricorrenze`. */
export function occasionsText(count: number): string {
  return count === 1
    ? it.occasionOne
    : t(it.occasionMany, { n: numberInWords(count) });
}

/**
 * Name of a cell. It starts with the visible number (WCAG 2.5.3), then the
 * whole day and the parts that are there, separated by commas:
 * `10, giovedì 10 giugno, 3 impegni: tu, Sofia e Tommaso, alla stessa ora,
 * liberi insieme la sera`. Before the reading only the number, the day and
 * «oggi».
 */
export function cellLabel(cell: MonthCell, meId: string | null): string {
  const parts = [
    String(cell.number),
    formatLongDay(cell.day.start, { capitalized: false }),
  ];
  if (cell.isToday) parts.push(it.today);
  if (cell.marked) {
    if (cell.noSchool) parts.push(it.noSchool);
    if (cell.occasions > 0) parts.push(occasionsText(cell.occasions));
    if (cell.count === 0) {
      parts.push(it.noEvents);
    } else {
      const names = cell.people.map((member) =>
        member.id === meId ? it.you : member.name,
      );
      const amount = formatImpegni(cell.count);
      parts.push(names.length > 0 ? `${amount}: ${joinNames(names)}` : amount);
    }
    if (cell.sameTime) parts.push(it.sameTime);
    if (cell.together) parts.push(it.togetherEvening);
  }
  return parts.join(", ");
}

/** The day chosen when the month opens: today if it is in the month, else the 1st. */
export function defaultChoice(monthKey: string, todayKey: string): string {
  const first = getMonthStartKey(monthKey);
  return todayKey.slice(0, 7) === first.slice(0, 7) ? todayKey : first;
}

/* ---------- The chosen day (rules 7 and 8) ---------- */

export type OccasionRow = { key: string; title: string };

export type ChosenDayModel = {
  /** The line after the title: `domani, 3 impegni` */
  info: string;
  /** `Niente scuola per Sofia e Tommaso.`, or null */
  notice: string | null;
  occasions: OccasionRow[];
  /** «Tutto il giorno», the «Alla stessa ora» groups, then the rest by start */
  items: DayItem[];
};

/** A day after the last day of the grid is still read from the periods; a year is enough. */
const MAX_DAYS_AHEAD = 366;

/** Monday to Friday; noon UTC never crosses a day boundary. */
function isSchoolWeekday(dayKey: string): boolean {
  const weekday = new Date(`${dayKey}T12:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

/**
 * The last school weekday on which all these children are still without
 * school, going on from `dayKey`; null if the next one already is a school day.
 */
function lastDayOff(
  periods: readonly SchoolDaysOff[],
  dayKey: string,
  childIds: readonly string[],
): { key: string; schoolDays: number } | null {
  let last: string | null = null;
  let schoolDays = 0;
  for (let step = 1; step <= MAX_DAYS_AHEAD; step += 1) {
    const key = addDaysToDayKey(dayKey, step);
    if (!isSchoolWeekday(key)) continue;
    const off = childrenOffByDay(periods, [{ key }]).get(key) ?? [];
    if (!childIds.every((id) => off.includes(id))) break;
    last = key;
    schoolDays += 1;
  }
  return last === null ? null : { key: last, schoolDays };
}

function schoolNotice(
  periods: readonly SchoolDaysOff[],
  dayKey: string,
  children: readonly Member[],
): string | null {
  if (children.length === 0) return null;
  const names = joinNames(children.map((child) => child.name));
  const last = lastDayOff(
    periods,
    dayKey,
    children.map((child) => child.id),
  );
  if (!last) return t(it.schoolOff, { children: names });
  const day = formatDayNumber(startOfDay(last.key), {
    capitalized: false,
    withMonth: last.key.slice(0, 7) !== dayKey.slice(0, 7),
  });
  return t(last.schoolDays === 1 ? it.schoolOffAlso : it.schoolOffUntil, {
    children: names,
    day,
  });
}

/** The title of an occasion: never the age nor the years. */
function occasionTitle(occasion: Occasion, members: readonly Member[]): string {
  const who =
    occasion.title ||
    joinNames(
      occasion.memberIds.flatMap((id) => {
        const member = members.find((person) => person.id === id);
        return member ? [member.name] : [];
      }),
    );
  switch (occasion.kind) {
    case "birthday":
      return t(it.birthdayOf, { who });
    case "anniversary":
      return t(it.anniversaryOf, { who });
    case "name_day":
      return t(it.nameDayOf, { who });
    case "other":
      return who;
  }
}

/**
 * The rows of the day of the week in the order of the month: no line of
 * «adesso» (not drawn), «Tutto il giorno» first, then the «Alla stessa ora»
 * groups, then the rest in order of start.
 */
export function monthItems(items: readonly DayItem[]): DayItem[] {
  const flat = items.flatMap((item): DayItem[] => {
    if (item.kind === "adesso") return [];
    return item.kind === "sovrapposti" ? item.rows : [item];
  });
  const grouped = groupOverlaps(flat);
  const rank = (item: DayItem) =>
    item.kind === "event" && item.allDay
      ? 0
      : item.kind === "sovrapposti"
        ? 1
        : 2;
  return grouped.sort((a, b) => rank(a) - rank(b));
}

export type ChosenDayInput = Omit<
  MonthInput,
  "monthKey" | "events" | "overlaps"
> & {
  dayKey: string;
  events: readonly KeyedEvent[];
  overlaps: readonly EventOverlap[];
};

/**
 * What the section under the grid says about a day. Also a day out of the
 * month has it: the grid shows no sign there, the section does.
 */
export function buildChosenDay(input: ChosenDayInput): ChosenDayModel {
  const {
    dayKey,
    events,
    overlaps,
    occasions,
    schoolDaysOff,
    members,
    meId,
    chosen,
    todayKey,
    nowMs,
  } = input;
  const week = buildWeek({
    weekKey: getWeekStartKey(dayKey),
    events,
    overlaps,
    members,
    meId,
    chosen,
    todayKey,
    nowMs,
  });
  const day = week.days.find((entry) => entry.key === dayKey);
  const count = day?.count ?? 0;
  const off =
    childrenOffByDay(schoolDaysOff, [{ key: dayKey }]).get(dayKey) ?? [];
  const dayOccasions = occasions.filter((occasion) => occasion.day === dayKey);

  const parts: string[] = [];
  if (dayKey === todayKey) parts.push(it.today);
  else if (dayKey === addDaysToDayKey(todayKey, 1)) parts.push(it.tomorrow);
  else if (dayKey === addDaysToDayKey(todayKey, -1)) parts.push(it.yesterday);
  if (off.length > 0) {
    parts.push(it.noSchool);
  } else if (count === 0 && dayOccasions.length === 0) {
    parts.push(it.nothingPlanned);
  } else {
    if (dayOccasions.length > 0) {
      parts.push(occasionsText(dayOccasions.length));
    }
    if (count > 0) parts.push(formatImpegni(count));
  }

  return {
    info: parts.join(", "),
    notice: schoolNotice(
      schoolDaysOff,
      dayKey,
      // The order of the Nest.
      members.filter((member) => off.includes(member.id)),
    ),
    occasions: dayOccasions.map((occasion, index) => ({
      key: `ricorrenza-${index}`,
      title: occasionTitle(occasion, members),
    })),
    items: monthItems(day?.items ?? []),
  };
}

/** `Novembre 2026`: the month of the address, as announced. */
export function monthTitle(monthKey: string): string {
  return formatMonthYear(startOfDay(monthKey));
}

/** `{ month: "Giugno", year: "2027" }` for the title with the year softened. */
export function monthTitleParts(monthKey: string): {
  month: string;
  year: string;
} {
  const title = monthTitle(monthKey);
  const cut = title.lastIndexOf(" ");
  return { month: title.slice(0, cut), year: title.slice(cut + 1) };
}
