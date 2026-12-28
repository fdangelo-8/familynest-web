import type { KeyedEvent, KeyedFullEvent } from "@/components/calendario/model";
import type { SchoolDaysOff } from "@/lib/calendar-marks";
import {
  formatTimeRangeCompact,
  fromFieldValues,
  type CalendarDay,
} from "@/lib/datetime";

/**
 * The «Scuola» band of the Day on the computer (#1104, risposta 195): when each
 * child is at school on one day. Pure rules: no reading and no clock.
 */

/** Weekly timetable of one child, from the profile. Times are `HH:MM[:SS]`. */
export type SchoolProfile = {
  memberId: string;
  startsAt: string | null;
  endsAt: string | null;
  /** ISO days: 1 Monday … 7 Sunday */
  days: number[];
};

/** A day of the week with hours different from the profile. */
export type SchoolDayTime = {
  memberId: string;
  weekday: number;
  startsAt: string;
  endsAt: string;
};

export type SchoolData = {
  profiles: SchoolProfile[];
  dayTimes: SchoolDayTime[];
  /** `list_school_days_off` of the school year of the day */
  periods: SchoolDaysOff[];
};

export type SchoolBand = {
  /** «8:30–16:30» */
  range: string;
  /** Quarters from midnight */
  from: number;
  to: number;
};

/** First and last day of the school year of `dayKey`: 1 September – 31 August. */
export function schoolYearOf(dayKey: string): { from: string; to: string } {
  const year = Number(dayKey.slice(0, 4));
  const first = Number(dayKey.slice(5, 7)) >= 9 ? year : year - 1;
  return { from: `${first}-09-01`, to: `${first + 1}-08-31` };
}

function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** The child already has, that day, a timed event called «Scuola». */
function written(
  events: readonly KeyedEvent[],
  memberId: string,
  day: CalendarDay,
): boolean {
  return events.some((event) => {
    if (event.masked) return false;
    const full = event as KeyedFullEvent;
    return (
      full.allDay !== true &&
      full.title.trim().toLowerCase() === "scuola" &&
      full.memberIds.includes(memberId) &&
      new Date(full.startsAt) < day.end &&
      new Date(full.endsAt) > day.start
    );
  });
}

/** The school hours of one child on one day, or null: no band. */
function bandOf(
  data: SchoolData,
  events: readonly KeyedEvent[],
  memberId: string,
  day: CalendarDay,
): SchoolBand | null {
  const profile = data.profiles.find((row) => row.memberId === memberId);
  // ISO day of a day key: noon UTC never crosses a day boundary.
  const weekday = new Date(`${day.key}T12:00:00Z`).getUTCDay() || 7;
  if (!profile || !profile.days.includes(weekday)) return null;
  const own = data.dayTimes.find(
    (row) => row.memberId === memberId && row.weekday === weekday,
  );
  const startsAt = own?.startsAt ?? profile.startsAt;
  const endsAt = own?.endsAt ?? profile.endsAt;
  if (!startsAt || !endsAt) return null;
  let start = minutesOf(startsAt);
  let end = minutesOf(endsAt);

  const periods = data.periods.filter((row) =>
    row.memberIds.includes(memberId),
  );
  let calendar = false;
  for (const period of periods) {
    if (period.source === "year_start") {
      calendar = true;
      if (day.key < period.startsOn) return null;
      continue;
    }
    if (period.source === "year_end") {
      calendar = true;
      if (day.key > period.endsOn) return null;
      continue;
    }
    if (day.key < period.startsOn || day.key > period.endsOn) continue;
    if (period.source !== "closure" || period.closureKind === "all_day") {
      return null;
    }
    if (!period.atTime) continue;
    if (period.closureKind === "leaves_early") {
      end = Math.min(end, minutesOf(period.atTime));
    } else {
      start = Math.max(start, minutesOf(period.atTime));
    }
  }
  // Without a school calendar: the summer is without school.
  const month = day.key.slice(5, 7);
  if (!calendar && (month === "07" || month === "08")) return null;
  if (start >= end || written(events, memberId, day)) return null;

  // Wall times of Rome: the instant is only for the shared formatting.
  const at = (minutes: number) =>
    fromFieldValues(
      day.key,
      `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`,
    );
  return {
    range: formatTimeRangeCompact(at(start), at(end)),
    from: Math.floor(start / 15),
    to: Math.ceil(end / 15),
  };
}

/** The band of each child of `memberIds` that has one, by member id. */
export function schoolBands(
  data: SchoolData | null | undefined,
  events: readonly KeyedEvent[],
  memberIds: readonly string[],
  day: CalendarDay,
): Map<string, SchoolBand> {
  const result = new Map<string, SchoolBand>();
  if (!data) return result;
  for (const id of memberIds) {
    const band = bandOf(data, events, id, day);
    if (band) result.set(id, band);
  }
  return result;
}
