import { TIME_ZONE } from "../i18n/config";
import type { ProviderEvent } from "./types";

/*
 * The smallest iCalendar (RFC 5545) reader iCloud needs (#36 §4), with no
 * package. Only these properties of a `VEVENT` are kept: UID, SUMMARY,
 * LOCATION, DTSTART, DTEND, DURATION, STATUS, CLASS, TRANSP, RRULE, EXDATE,
 * RECURRENCE-ID and, only to know whether the adult declined, ATTENDEE.
 * Everything else (notes, guests, organiser, attachments, links, alarms,
 * colours) is skipped line by line and never enters an object.
 *
 * Times are kept as «wall time» (the milliseconds of the written clock as if
 * it were UTC) with their zone, so a repeated event keeps its hour across the
 * change of clock; they become UTC instants at the end.
 */

const DAY_MS = 86_400_000;
const MAX_LINE_LENGTH = 20_000;
const MAX_EVENTS_PER_RESOURCE = 5_000;
// A rule is followed at most this many periods, and gives this many times.
const MAX_PERIODS = 60_000;
const MAX_OCCURRENCES = 3_000;
// The database refuses longer values (and with them the whole read).
const MAX_ID_LENGTH = 1_024;

type IcsTime = {
  /** Milliseconds of the wall clock, read as if it were UTC */
  wall: number;
  /** IANA name, "UTC", or null for a date without time */
  zone: string | null;
};

type VEvent = {
  uid: string;
  title?: string;
  location?: string;
  start?: IcsTime;
  end?: IcsTime;
  duration?: number;
  status?: "confirmed" | "tentative" | "cancelled";
  isPrivate: boolean;
  isFree: boolean;
  declined: boolean;
  rule?: string;
  exceptions: IcsTime[];
  recurrenceId?: IcsTime;
};

export type IcsWindow = { from: Date; to: Date };

// ---------------------------------------------------------------------------
// Time zones
// ---------------------------------------------------------------------------

const formatters = new Map<string, Intl.DateTimeFormat | null>();

function formatterFor(zone: string): Intl.DateTimeFormat | null {
  let found = formatters.get(zone);
  if (found === undefined) {
    try {
      found = new Intl.DateTimeFormat("und", {
        timeZone: zone,
        calendar: "gregory",
        numberingSystem: "latn",
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      found = null;
    }
    // The names come from outside: the cache stays small.
    if (formatters.size < 500) formatters.set(zone, found);
  }
  return found;
}

// How much the zone is ahead of UTC at that instant.
function offsetAt(zone: string, instant: number): number {
  const formatter = formatterFor(zone) ?? formatterFor(TIME_ZONE);
  if (!formatter) return 0;
  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(new Date(instant))) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  const wall = Date.UTC(
    parts.year ?? 1970,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

function toInstant(wall: number, zone: string | null): number {
  if (zone === null || zone === "UTC") return wall;
  const first = wall - offsetAt(zone, wall);
  return wall - offsetAt(zone, first);
}

const isDate = (time: IcsTime) => time.zone === null;
const dayOf = (wall: number) => new Date(wall).toISOString().slice(0, 10);
const instantOf = (time: IcsTime) => toInstant(time.wall, time.zone);

/** The stable key of one time of a series: the UTC instant (or the date). */
function keyOf(time: IcsTime): string {
  return isDate(time)
    ? dayOf(time.wall)
    : new Date(instantOf(time)).toISOString();
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

function unfold(text: string): string[] {
  const lines: string[] = [];
  let parts: string[] = [];
  const flush = () => {
    if (parts.length > 0) lines.push(parts.join(""));
    parts = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line.startsWith(" ") || line.startsWith("\t")) {
      parts.push(line.slice(1));
    } else {
      flush();
      parts.push(line);
    }
  }
  flush();
  return lines;
}

type Property = {
  name: string;
  params: Record<string, string>;
  value: string;
};

function nameOfLine(line: string): string {
  for (let i = 0; i < line.length && i < 80; i += 1) {
    if (line[i] === ":" || line[i] === ";") return line.slice(0, i);
  }
  return "";
}

// `NAME;KEY=VALUE;KEY="a:b":value`, with `:` and `;` allowed inside quotes.
function readProperty(line: string): Property | null {
  const pieces: string[] = [];
  let quoted = false;
  let from = 0;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === ";" || c === ":")) {
      pieces.push(line.slice(from, i));
      from = i + 1;
      if (c === ":") {
        const params: Record<string, string> = {};
        for (const piece of pieces.slice(1)) {
          const equals = piece.indexOf("=");
          if (equals <= 0) continue;
          const value = piece.slice(equals + 1).replaceAll('"', "");
          params[piece.slice(0, equals).toUpperCase()] = value;
        }
        return {
          name: (pieces[0] ?? "").toUpperCase(),
          params,
          value: line.slice(from),
        };
      }
    }
  }
  return null;
}

function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, c: string) =>
    c === "n" || c === "N" ? "\n" : c,
  );
}

function readTime(value: string, params: Record<string, string>) {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(
    value.trim(),
  );
  if (!match) return undefined;
  const [, y, m, d, h, min, s, z] = match;
  const wall = Date.UTC(
    Number(y),
    Number(m) - 1,
    Number(d),
    Number(h ?? 0),
    Number(min ?? 0),
    Number(s ?? 0),
  );
  if (Number.isNaN(wall)) return undefined;
  if (h === undefined) return { wall, zone: null };
  // A time without zone («floating») is read in the zone of the app.
  return { wall, zone: z ? "UTC" : (params.TZID ?? TIME_ZONE) };
}

function readDuration(value: string): number | undefined {
  const match =
    /^([+-])?P(?:(\d{1,4})W)?(?:(\d{1,5})D)?(?:T(?:(\d{1,5})H)?(?:(\d{1,6})M)?(?:(\d{1,7})S)?)?$/.exec(
      value.trim(),
    );
  if (!match) return undefined;
  const [, sign, w, d, h, m, s] = match;
  const total =
    Number(w ?? 0) * 7 * DAY_MS +
    Number(d ?? 0) * DAY_MS +
    Number(h ?? 0) * 3_600_000 +
    Number(m ?? 0) * 60_000 +
    Number(s ?? 0) * 1000;
  return sign === "-" ? 0 : total;
}

const KEPT = new Set([
  "BEGIN",
  "END",
  "UID",
  "SUMMARY",
  "LOCATION",
  "DTSTART",
  "DTEND",
  "DURATION",
  "STATUS",
  "CLASS",
  "TRANSP",
  "ATTENDEE",
  "RRULE",
  "EXDATE",
  "RECURRENCE-ID",
]);

const STATUSES = ["confirmed", "tentative", "cancelled"] as const;

function readEvents(text: string, accountEmail: string): VEvent[] {
  const found: VEvent[] = [];
  const ownAddress = `mailto:${accountEmail.toLowerCase()}`;
  // Components open now: only the properties written directly in a VEVENT
  // count, not those of a VALARM inside it.
  const open: string[] = [];
  let event: VEvent | null = null;
  for (const line of unfold(text)) {
    const name = nameOfLine(line).toUpperCase();
    if (!KEPT.has(name) || line.length > MAX_LINE_LENGTH) continue;
    const property = readProperty(line);
    if (!property) continue;
    const { value, params } = property;
    if (name === "BEGIN") {
      open.push(value.toUpperCase());
      if (value.toUpperCase() === "VEVENT") {
        event = {
          uid: "",
          isPrivate: false,
          isFree: false,
          declined: false,
          exceptions: [],
        };
      }
      continue;
    }
    if (name === "END") {
      if (open.pop() === "VEVENT" && event) {
        if (event.uid && event.uid.length <= MAX_ID_LENGTH) found.push(event);
        event = null;
        if (found.length >= MAX_EVENTS_PER_RESOURCE) break;
      }
      continue;
    }
    if (!event || open[open.length - 1] !== "VEVENT") continue;
    switch (name) {
      case "UID":
        event.uid = value;
        break;
      case "SUMMARY":
        event.title = unescapeText(value);
        break;
      case "LOCATION":
        event.location = unescapeText(value);
        break;
      case "DTSTART":
        event.start = readTime(value, params);
        break;
      case "DTEND":
        event.end = readTime(value, params);
        break;
      case "DURATION":
        event.duration = readDuration(value);
        break;
      case "STATUS":
        event.status = STATUSES.find((s) => s === value.toLowerCase());
        break;
      case "CLASS":
        event.isPrivate = ["PRIVATE", "CONFIDENTIAL"].includes(
          value.toUpperCase(),
        );
        break;
      case "TRANSP":
        event.isFree = value.toUpperCase() === "TRANSPARENT";
        break;
      case "ATTENDEE":
        // Only the row of the adult is looked at, and nothing of it is kept.
        if (
          value.toLowerCase() === ownAddress &&
          params.PARTSTAT?.toUpperCase() === "DECLINED"
        ) {
          event.declined = true;
        }
        break;
      case "RRULE":
        event.rule = value;
        break;
      case "EXDATE":
        for (const one of value.split(",")) {
          const time = readTime(one, params);
          if (time) event.exceptions.push(time);
        }
        break;
      case "RECURRENCE-ID":
        event.recurrenceId = readTime(value, params);
        break;
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Repetition rules
// ---------------------------------------------------------------------------

const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

type ByDay = { ordinal: number; weekday: number };

type Rule = {
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  count: number | null;
  until: IcsTime | null;
  byDay: ByDay[];
  byMonthDay: number[];
  byMonth: number[];
  bySetPos: number[];
  weekStart: number;
};

const UNSUPPORTED = ["BYYEARDAY", "BYWEEKNO", "BYHOUR", "BYMINUTE", "BYSECOND"];

function numbers(value: string | undefined): number[] {
  return (value ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n !== 0);
}

function readRule(value: string, zone: string | null): Rule | null {
  const parts: Record<string, string> = {};
  for (const piece of value.toUpperCase().split(";")) {
    const equals = piece.indexOf("=");
    if (equals > 0) parts[piece.slice(0, equals)] = piece.slice(equals + 1);
  }
  const freq = (["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const).find(
    (f) => f === parts.FREQ,
  );
  if (!freq || UNSUPPORTED.some((key) => key in parts)) return null;
  const byDay: ByDay[] = [];
  for (const piece of (parts.BYDAY ?? "").split(",")) {
    const match = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(piece);
    if (!match?.[2]) continue;
    byDay.push({
      ordinal: Number(match[1] ?? 0),
      weekday: WEEKDAYS.indexOf(match[2]),
    });
  }
  const count = Number(parts.COUNT);
  return {
    freq,
    interval: Math.max(Math.trunc(Number(parts.INTERVAL)) || 1, 1),
    count: Number.isInteger(count) && count > 0 ? count : null,
    until: parts.UNTIL
      ? (readTime(parts.UNTIL, zone ? { TZID: zone } : {}) ?? null)
      : null,
    byDay,
    byMonthDay: numbers(parts.BYMONTHDAY),
    byMonth: numbers(parts.BYMONTH).filter((m) => m >= 1 && m <= 12),
    bySetPos: numbers(parts.BYSETPOS),
    weekStart: Math.max(WEEKDAYS.indexOf(parts.WKST ?? "MO"), 0),
  };
}

const weekdayOf = (wall: number) => new Date(wall).getUTCDay();

// The days (at midnight) of one month that the rule picks.
function monthDays(
  rule: Rule,
  year: number,
  month: number,
  startDay: number,
): number[] {
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const at = (day: number) => Date.UTC(year, month, day);
  if (rule.byMonthDay.length > 0) {
    return rule.byMonthDay
      .map((n) => (n > 0 ? n : length + n + 1))
      .filter((day) => day >= 1 && day <= length)
      .map(at)
      .filter(
        (wall) =>
          rule.byDay.length === 0 ||
          rule.byDay.some((d) => d.weekday === weekdayOf(wall)),
      );
  }
  if (rule.byDay.length > 0) {
    return rule.byDay.flatMap(({ ordinal, weekday }) => {
      const all: number[] = [];
      for (let day = 1; day <= length; day += 1) {
        if (weekdayOf(at(day)) === weekday) all.push(at(day));
      }
      if (ordinal === 0) return all;
      const one = all[ordinal > 0 ? ordinal - 1 : all.length + ordinal];
      return one === undefined ? [] : [one];
    });
  }
  return startDay <= length ? [at(startDay)] : [];
}

// The days of the n-th period of the rule, in order.
function periodDays(rule: Rule, start: number, index: number): number[] {
  const first = new Date(start);
  const midnight = start - (start % DAY_MS);
  const step = index * rule.interval;
  let days: number[];
  if (rule.freq === "DAILY") {
    const day = midnight + step * DAY_MS;
    days =
      (rule.byDay.length === 0 ||
        rule.byDay.some((d) => d.weekday === weekdayOf(day))) &&
      (rule.byMonth.length === 0 ||
        rule.byMonth.includes(new Date(day).getUTCMonth() + 1))
        ? [day]
        : [];
  } else if (rule.freq === "WEEKLY") {
    const back = (weekdayOf(midnight) - rule.weekStart + 7) % 7;
    const week = midnight - back * DAY_MS + step * 7 * DAY_MS;
    const wanted =
      rule.byDay.length > 0
        ? rule.byDay.map((d) => d.weekday)
        : [weekdayOf(midnight)];
    days = wanted.map(
      (weekday) => week + ((weekday - rule.weekStart + 7) % 7) * DAY_MS,
    );
  } else if (rule.freq === "MONTHLY") {
    const month = first.getUTCMonth() + step;
    const year = first.getUTCFullYear() + Math.floor(month / 12);
    days = monthDays(rule, year, month % 12, first.getUTCDate());
  } else {
    const year = first.getUTCFullYear() + step;
    const months =
      rule.byMonth.length > 0
        ? rule.byMonth.map((m) => m - 1)
        : [first.getUTCMonth()];
    days = months.flatMap((month) =>
      monthDays(rule, year, month, first.getUTCDate()),
    );
  }
  days = [...new Set(days)].sort((a, b) => a - b);
  if (rule.bySetPos.length === 0) return days;
  const picked = rule.bySetPos
    .map((n) => days[n > 0 ? n - 1 : days.length + n])
    .filter((day): day is number => day !== undefined);
  return [...new Set(picked)].sort((a, b) => a - b);
}

/**
 * The wall times of a series that can matter for the window, starting from the
 * first one. `COUNT` counts from the start, exceptions included.
 */
function repeat(
  value: string,
  start: IcsTime,
  earliest: number,
  latest: number,
): number[] {
  const rule = readRule(value, start.zone);
  // A rule this reader does not know gives only the first time.
  if (!rule) return [start.wall];
  const timeOfDay = start.wall % DAY_MS;
  const times: number[] = [];
  let counted = 0;
  for (let index = 0; index < MAX_PERIODS; index += 1) {
    for (const day of periodDays(rule, start.wall, index)) {
      const wall = day + timeOfDay;
      if (wall < start.wall) continue;
      if (rule.count !== null && counted >= rule.count) return times;
      if (rule.until) {
        const past =
          rule.until.zone === null
            ? day > rule.until.wall
            : toInstant(wall, start.zone) > instantOf(rule.until);
        if (past) return times;
      }
      if (wall > latest) return times;
      counted += 1;
      if (wall >= earliest) times.push(wall);
      if (times.length >= MAX_OCCURRENCES) return times;
    }
    // A rule that picks no day at all (30 February) must still end.
    if (index > 1_000 && counted === 0) return times;
  }
  return times;
}

// ---------------------------------------------------------------------------
// From components to the events of FamilyNest
// ---------------------------------------------------------------------------

function lengthOf(event: VEvent): number {
  const start = event.start as IcsTime;
  if (event.end) return Math.max(instantOf(event.end) - instantOf(start), 0);
  if (event.duration !== undefined) return event.duration;
  return isDate(start) ? DAY_MS : 0;
}

function toProviderEvent(
  event: VEvent,
  startWall: number,
  occurrenceKey: string,
  version: string | undefined,
  window: IcsWindow,
): ProviderEvent | null {
  const start = event.start as IcsTime;
  const length = lengthOf(event);
  const startsAt = toInstant(startWall, start.zone);
  const endsAt = startsAt + (isDate(start) ? Math.max(length, DAY_MS) : length);
  if (startsAt >= window.to.getTime() || endsAt < window.from.getTime()) {
    return null;
  }
  const result: ProviderEvent = {
    id: event.uid,
    occurrenceKey,
    declined: event.declined,
    isPrivate: event.isPrivate,
    isFree: event.isFree,
  };
  if (version && version.length <= MAX_ID_LENGTH) result.version = version;
  if (event.title !== undefined) result.title = event.title;
  if (event.location !== undefined) result.location = event.location;
  if (event.status) result.status = event.status;
  if (isDate(start)) {
    result.allDay = true;
    result.startDate = dayOf(startsAt);
    result.endDate = dayOf(endsAt);
  } else {
    result.startsAt = new Date(startsAt).toISOString();
    result.endsAt = new Date(endsAt).toISOString();
  }
  return result;
}

/**
 * The events of one `.ics` resource inside the window: one per single event,
 * one per time of a series (already expanded by the server, or expanded here).
 */
export function parseCalendarResource(
  text: string,
  options: { accountEmail: string; window: IcsWindow; version?: string },
): ProviderEvent[] {
  const { window, version } = options;
  const byUid = new Map<string, VEvent[]>();
  for (const event of readEvents(text, options.accountEmail)) {
    if (!event.start) continue;
    const group = byUid.get(event.uid);
    if (group) group.push(event);
    else byUid.set(event.uid, [event]);
  }

  const result: ProviderEvent[] = [];
  const push = (event: VEvent, wall: number, key: string) => {
    const one = toProviderEvent(event, wall, key, version, window);
    if (one) result.push(one);
  };

  for (const group of byUid.values()) {
    const master = group.find((e) => e.rule && !e.recurrenceId);
    if (!master) {
      const series = group.length > 1 || group.some((e) => e.recurrenceId);
      for (const event of group) {
        const start = event.start as IcsTime;
        const key = series ? keyOf(event.recurrenceId ?? start) : "";
        push(event, start.wall, key);
      }
      continue;
    }

    const start = master.start as IcsTime;
    const changed = new Map<string, VEvent>();
    for (const event of group) {
      if (event.recurrenceId) changed.set(keyOf(event.recurrenceId), event);
    }
    const skipped = new Set(master.exceptions.map(keyOf));
    // Two days of margin: the zone moves a wall time by less than that.
    const margin = lengthOf(master) + 2 * DAY_MS;
    const times = repeat(
      master.rule as string,
      start,
      window.from.getTime() - margin,
      window.to.getTime() + 2 * DAY_MS,
    );
    for (const wall of times) {
      const key = keyOf({ wall, zone: start.zone });
      const override = changed.get(key);
      if (override) continue;
      if (!skipped.has(key)) push(master, wall, key);
    }
    // The changed times, also those moved here from outside the window.
    for (const [key, event] of changed) {
      push(event, (event.start as IcsTime).wall, key);
    }
  }
  return result;
}
