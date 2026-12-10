import type { CreateEventInput } from "../../lib/create-event";
import type { EventConflict } from "../../lib/event-conflicts";
import {
  addDaysToDayKey,
  addMonthsToDayKey,
  formatFieldDay,
  formatMonthName,
  formatWeekdayLower,
  fromFieldValues,
  isValidDayKey,
  toDayKey,
  toTimeFieldValue,
} from "../../lib/datetime";
import { capitalize, formatList, t, toLower } from "../../lib/i18n";
import { WEEKDAYS } from "../ui/WeekdayPicker/WeekdayPicker";
import { isoWeekdayOf } from "../evento-modulo/model";
import { it } from "./messages/it";
import type { NestPerson } from "./people";
import { BAND_MINUTES, parsePhrase, type DayBand } from "./parse-phrase";

/** The data of the sheet «Nuovo impegno» and the rules on it (A2, #535). */

const text = it.event;

export const TITLE_MAX = 100;
export const PLACE_MAX = 100;
export const NOTES_MAX = 500;
export const PHRASE_MAX = 200;

export type RepeatKind =
  "none" | "daily" | "weekly" | "biweekly" | "monthly" | "yearly";
export type EventVisibilityChoice = "household" | "busy" | "selected";
/** What the phrase may have left out (`p_unverified_fields`) */
export type DeducedField = "day" | "time" | "members";

/** Who takes or picks up: a person, «Da decidere» or nobody */
export type Rider = { id: string | null; undecided: boolean };

export type Draft = {
  title: string;
  /** `YYYY-MM-DD`, Rome */
  day: string;
  /** `HH:MM`, Rome */
  from: string;
  to: string;
  allDay: boolean;
  memberIds: string[];
  repeat: RepeatKind;
  /** ISO weekdays, 1 = Monday; only for weekly and biweekly */
  weekdays: number[];
  /** Last day of the series, null = always */
  until: string | null;
  place: string;
  escort: Rider;
  pickup: Rider;
  remindRides: boolean;
  /** Minutes before the start, null = no reminder */
  reminder: number | null;
  visibility: EventVisibilityChoice;
  viewerIds: string[];
  notes: string;
};

export const NO_RIDER: Rider = { id: null, undecided: false };

const pad = (value: number): string => String(value).padStart(2, "0");

/** Minutes from midnight of `HH:MM`; NaN if it is not a time. */
export function minutesOf(clock: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN;
}

export function clockOf(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

const LAST_MINUTE = 23 * 60 + 59;

/** Next full hour and an hour after it; from 23:00 on, 23:00 and 23:59. */
export function initialTimes(now: Date): { from: string; to: string } {
  const hour = Number(toTimeFieldValue(now).slice(0, 2));
  const start = Math.min(hour + 1, 23) * 60;
  return {
    from: clockOf(start),
    to: clockOf(Math.min(start + 60, LAST_MINUTE)),
  };
}

/** «Alle» after «Dalle» changes: the length stays, up to 23:59. */
export function shiftedEnd(
  oldFrom: string,
  oldTo: string,
  newFrom: string,
): string {
  const from = minutesOf(newFrom);
  if (Number.isNaN(from)) return oldTo;
  const length = minutesOf(oldTo) - minutesOf(oldFrom);
  const kept = Number.isNaN(length) || length <= 0 ? 60 : length;
  return clockOf(Math.min(from + kept, LAST_MINUTE));
}

/** Who sees a new event: lens «Nest» everybody, otherwise the profile. */
export function startVisibility(
  lens: "io" | "nest",
  preference: string,
): EventVisibilityChoice {
  if (lens === "nest") return "household";
  return preference === "household" ? "household" : "busy";
}

export function newDraft(args: {
  now: Date;
  day: string | null;
  visibility: EventVisibilityChoice;
  meId: string | null;
}): Draft {
  const today = toDayKey(args.now);
  const times = initialTimes(args.now);
  return {
    title: "",
    day: args.day !== null && isValidDayKey(args.day) ? args.day : today,
    from: times.from,
    to: times.to,
    allDay: false,
    memberIds: args.meId ? [args.meId] : [],
    repeat: "none",
    weekdays: [],
    until: null,
    place: "",
    escort: NO_RIDER,
    pickup: NO_RIDER,
    remindRides: true,
    reminder: 60,
    visibility: args.visibility,
    viewerIds: [],
    notes: "",
  };
}

export function cleanTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim();
}

export type DraftErrors = {
  title?: string;
  time?: string;
  people?: string;
};

export function validateDraft(draft: Draft): DraftErrors {
  const errors: DraftErrors = {};
  const title = cleanTitle(draft.title);
  if (title === "") errors.title = text.titleMissing;
  else if ([...title].length > TITLE_MAX) errors.title = text.titleTooLong;
  if (!draft.allDay) {
    const from = minutesOf(draft.from);
    const to = minutesOf(draft.to);
    if (Number.isNaN(from) || Number.isNaN(to) || to <= from) {
      errors.time = text.endsBeforeStart;
    }
  }
  if (draft.memberIds.length === 0) errors.people = text.peopleMissing;
  return errors;
}

/** True when the people of the draft include a child. */
export function hasChild(
  draft: Pick<Draft, "memberIds">,
  people: readonly NestPerson[],
): boolean {
  return people.some(
    (person) => person.kind === "child" && draft.memberIds.includes(person.id),
  );
}

/** The two instants of the occurrence (Rome clock to UTC). */
export function timesOf(draft: Draft): { start: Date; end: Date } {
  if (draft.allDay) {
    return {
      start: fromFieldValues(draft.day, "00:00"),
      end: fromFieldValues(addDaysToDayKey(draft.day, 1), "00:00"),
    };
  }
  return {
    start: fromFieldValues(draft.day, draft.from),
    end: fromFieldValues(draft.day, draft.to),
  };
}

/** The values of `create_event` from the sheet. The people only if a child is in. */
export function toCreateInput(
  draft: Draft,
  people: readonly NestPerson[],
  requestId: string,
  unverified: readonly DeducedField[],
): CreateEventInput {
  const { start, end } = timesOf(draft);
  const withChild = hasChild(draft, people);
  const repeats = draft.repeat !== "none";
  const days = draft.repeat === "weekly" || draft.repeat === "biweekly";
  const place = draft.place.trim();
  const notes = draft.notes.trim();
  return {
    title: cleanTitle(draft.title),
    startsAt: start,
    endsAt: end,
    visibility: draft.visibility,
    memberIds: draft.memberIds,
    location: place === "" ? null : place,
    notes: notes === "" ? null : notes,
    allDay: draft.allDay,
    recurrence: draft.repeat,
    recurrenceWeekdays: days ? draft.weekdays : null,
    recurrenceUntil: repeats ? draft.until : null,
    escortId: withChild ? draft.escort.id : null,
    pickupId: withChild ? draft.pickup.id : null,
    escortUndecided: withChild && draft.escort.undecided,
    pickupUndecided: withChild && draft.pickup.undecided,
    remindRides: withChild && draft.remindRides,
    reminderMinutesBefore: draft.allDay ? null : draft.reminder,
    viewerIds: draft.visibility === "selected" ? draft.viewerIds : null,
    unverifiedFields: unverified,
    clientRequestId: requestId,
  };
}

// ---------- Day and date texts

/** `7 dicembre`, or `1° dicembre` for the first. */
export function dayAndMonthText(dayKey: string): string {
  const number = Number(dayKey.slice(8, 10));
  const day = number === 1 ? text.firstOfMonth : String(number);
  return `${day} ${toLower(formatMonthName(dayKey))}`;
}

/** `1 dicembre`: the day and the month, always with the plain number. */
export function dayMonthPlain(dayKey: string): string {
  return `${Number(dayKey.slice(8, 10))} ${toLower(formatMonthName(dayKey))}`;
}

function lowerFirst(value: string): string {
  const [first = "", ...rest] = Array.from(value);
  return toLower(first) + rest.join("");
}

/** `all'8 giugno`, `al 15 giugno`, `al 1° giugno`; the year if far (12 months). */
function untilText(until: string, day: string): string {
  const number = Number(until.slice(8, 10));
  const far = until > addMonthsToDayKey(day, 12);
  const date = `${dayAndMonthText(until)}${far ? ` ${until.slice(0, 4)}` : ""}`;
  const elided = number === 8 || number === 11;
  return t(elided ? text.untilToElided : text.untilTo, { date });
}

function weekdayNames(days: readonly number[], article: boolean): string {
  const names = [...days]
    .sort((a, b) => a - b)
    .map((day) =>
      article
        ? text.theWeekday[day as keyof typeof text.theWeekday]
        : (WEEKDAYS.find((w) => w.day === day)?.full ?? ""),
    );
  return formatList(names);
}

/** The words of the «Si ripete» row. */
export function repeatSummary(
  draft: Pick<Draft, "repeat" | "weekdays" | "until" | "day">,
): string {
  let base: string;
  switch (draft.repeat) {
    case "none":
      return text.repeatNone;
    case "daily":
      base = text.summaryEveryDay;
      break;
    case "weekly":
      base = t(text.summaryEveryWeekday, {
        days: weekdayNames(draft.weekdays, false),
      });
      break;
    case "biweekly":
      base = t(text.summaryEveryTwoWeeks, {
        days: weekdayNames(draft.weekdays, true),
      });
      break;
    case "monthly":
      base = t(text.summaryMonthly, { day: Number(draft.day.slice(8, 10)) });
      break;
    case "yearly":
      base = t(text.summaryYearly, { date: dayAndMonthText(draft.day) });
      break;
  }
  return draft.until
    ? t(text.summaryUntil, {
        summary: base,
        date: untilText(draft.until, draft.day),
      })
    : base;
}

/** «Aggiunto a martedì 1 dicembre.» and its repeating forms. */
export function addedText(draft: Draft, todayKey: string): string {
  if (draft.repeat === "none") {
    return t(text.addedOnce, {
      day: toLower(formatFieldDay(draft.day, todayKey)),
    });
  }
  const only = draft.weekdays.length === 1 ? draft.weekdays[0] : undefined;
  if (draft.repeat === "weekly" && only !== undefined) {
    const every = text.everyPlural[only as keyof typeof text.everyPlural];
    return draft.until
      ? t(text.addedWeekly, {
          every,
          date: untilText(draft.until, draft.day),
        })
      : t(text.addedWeeklyOpen, { every });
  }
  return t(text.addedOther, { summary: lowerFirst(repeatSummary(draft)) });
}

/** Start values of the «Si ripete» sheet: the day of «Giorno» is always chosen. */
export function defaultWeekdays(day: string): number[] {
  return [isoWeekdayOf(day)];
}

/**
 * The series follows its first day (`events_weekdays_include_start`,
 * `events_until_after_start`): the weekday of the start is always in the
 * days, and a last day before the start is dropped.
 */
export function alignSeries(draft: Draft): Draft {
  if (draft.repeat === "none" || !isValidDayKey(draft.day)) return draft;
  let { weekdays, until } = draft;
  if (draft.repeat === "weekly" || draft.repeat === "biweekly") {
    const start = isoWeekdayOf(draft.day);
    if (!weekdays.includes(start)) {
      weekdays = [...weekdays, start].sort((a, b) => a - b);
    }
  }
  if (until !== null && until < draft.day) until = null;
  return weekdays === draft.weekdays && until === draft.until
    ? draft
    : { ...draft, weekdays, until };
}

/**
 * «Giorno» changed: the weekdays of the series move by the same distance,
 * and a last day that is now before the start is dropped.
 */
export function withDay(draft: Draft, day: string): Draft {
  if (!isValidDayKey(day)) return { ...draft, day };
  let weekdays = draft.weekdays;
  if (isValidDayKey(draft.day) && weekdays.length > 0) {
    const distance = isoWeekdayOf(day) - isoWeekdayOf(draft.day);
    weekdays = weekdays
      .map((weekday) => ((((weekday - 1 + distance) % 7) + 7) % 7) + 1)
      .sort((a, b) => a - b);
  }
  return alignSeries({ ...draft, day, weekdays });
}

export const REMINDER_CHOICES: ReadonlyArray<{
  minutes: number | null;
  label: string;
}> = [
  { minutes: null, label: text.reminderNone },
  { minutes: 10, label: text.reminder10 },
  { minutes: 30, label: text.reminder30 },
  { minutes: 60, label: text.reminder60 },
  { minutes: 120, label: text.reminder120 },
  { minutes: 1440, label: text.reminder1440 },
];

export function reminderSummary(
  draft: Pick<Draft, "reminder" | "remindRides" | "escort" | "pickup">,
): string {
  const rides = draft.remindRides && (draft.escort.id || draft.pickup.id);
  const own = REMINDER_CHOICES.find((c) => c.minutes === draft.reminder);
  if (draft.reminder === null) {
    return rides ? text.reminderNoneRides : text.reminderNone;
  }
  const reminder = own?.label ?? text.reminderNone;
  return rides ? t(text.reminderWithRides, { reminder }) : reminder;
}

export function visibilitySummary(
  draft: Pick<Draft, "visibility" | "viewerIds">,
  people: readonly NestPerson[],
): string {
  if (draft.visibility === "household") return text.visibilityAll;
  if (draft.visibility === "busy") return text.visibilityBusy;
  const names = people
    .filter((person) => draft.viewerIds.includes(person.id))
    .map((person) => person.name);
  if (names.length === 0) return text.visibilityBusy;
  return names.length === 1
    ? t(text.visibilityOnlyYouAnd, { names: names[0] ?? "" })
    : t(text.visibilityOnlyYouAndMany, { names: formatList(names) });
}

// ---------- The phrase

export type PhraseReading = {
  draft: Draft;
  /** What the phrase did not say, and is still to be checked */
  deduced: DeducedField[];
  /** The part of the day the phrase wrote, for the sentence of the hour */
  band: { kind: DayBand; word: string } | null;
  /** Three proposals around the part of the day (centre first chosen) */
  options: string[];
  /** The number of people said in the sentence when everybody was chosen */
  everyoneCount: number;
};

/**
 * Reads a phrase into a draft. Null if the phrase has no «what». The rest of
 * the draft comes from `base` (the starting values of the sheet).
 */
export function readPhrase(
  phrase: string,
  args: {
    base: Draft;
    todayKey: string;
    people: readonly NestPerson[];
  },
): PhraseReading | null {
  const { base, todayKey, people } = args;
  const parsed = parsePhrase(phrase, todayKey, people);
  if (parsed.title === "") return null;
  const title = [...parsed.title].slice(0, TITLE_MAX).join("");
  const draft: Draft = { ...base, title };
  const deduced: DeducedField[] = [];

  draft.day = parsed.dayKey ?? todayKey;
  if (parsed.dayKey === null) deduced.push("day");

  let options: string[] = [];
  if (parsed.time) {
    draft.allDay = false;
    draft.from = clockOf(parsed.time.start);
    draft.to =
      parsed.time.end === null
        ? clockOf(Math.min(parsed.time.start + 60, LAST_MINUTE))
        : clockOf(parsed.time.end);
  } else if (parsed.band) {
    const start = BAND_MINUTES[parsed.band.kind];
    draft.allDay = false;
    draft.from = clockOf(start);
    draft.to = clockOf(start + 60);
    options = [start - 30, start, start + 30].map(clockOf);
    deduced.push("time");
  } else {
    draft.allDay = true;
    deduced.push("time");
  }

  const together = people.filter((person) => person.kind !== "pet");
  let everyoneCount = 0;
  if (parsed.memberIds.length > 0) {
    draft.memberIds = parsed.memberIds;
  } else if (people.length > 1 && together.length > 1) {
    draft.memberIds = together.map((person) => person.id);
    everyoneCount = together.length;
    deduced.push("members");
  }
  return {
    draft,
    deduced,
    band: parsed.time ? null : parsed.band,
    options,
    everyoneCount,
  };
}

/** «tutti e quattro»: the number in words up to ten, then in digits. */
export function everyoneText(count: number): string {
  return (
    text.checkWhoAll[count as keyof typeof text.checkWhoAll] ??
    t(text.checkWhoMany, { count })
  );
}

// ---------- The overlaps

export type ConflictCard = {
  key: string;
  masked: boolean;
  start: string;
  title: string | null;
  untilClock: string;
  /** The day name when the occurrence ends on another day */
  untilDay: string | null;
  authorId: string | null;
  memberIds: string[];
};

/** One card for each occurrence, even when it touches more people. */
export function conflictCards(
  conflicts: readonly EventConflict[],
): ConflictCard[] {
  const cards = new Map<string, ConflictCard>();
  for (const conflict of conflicts) {
    const key = conflict.masked
      ? `m-${conflict.startsAt}-${conflict.endsAt}-${conflict.authorMemberId ?? ""}`
      : `${conflict.eventId}-${conflict.occurrenceDate}`;
    if (cards.has(key)) continue;
    const startDay = toDayKey(conflict.startsAt);
    const endDay = toDayKey(conflict.endsAt);
    cards.set(key, {
      key,
      masked: conflict.masked,
      start: toTimeFieldValue(conflict.startsAt),
      title: conflict.masked ? null : conflict.title,
      untilClock: toTimeFieldValue(conflict.endsAt),
      untilDay:
        endDay === startDay ? null : toLower(formatWeekdayLower(endDay)),
      authorId: conflict.authorMemberId,
      memberIds: conflict.masked ? [] : conflict.memberIds,
    });
  }
  return [...cards.values()];
}

/** «Giovedì», or «Giovedì 3 dicembre» when it is beyond next week. */
export function overlapDay(startsAt: string, todayKey: string): string {
  const dayKey = toDayKey(startsAt);
  const weekday = capitalize(formatWeekdayLower(dayKey));
  const weekStart = addDaysToDayKey(
    todayKey,
    -((isoWeekdayOf(todayKey) + 6) % 7),
  );
  const near = dayKey < addDaysToDayKey(weekStart, 14);
  return near ? weekday : `${weekday} ${dayAndMonthText(dayKey)}`;
}
