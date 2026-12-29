import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import {
  involvedAmong,
  involves,
  involvesAny,
} from "@/components/calendario/involvement";
import {
  eveningOthers,
  joinNames,
  participantsOf,
  startInDay,
  endInDay,
  titleHasName,
  type KeyedEvent,
  type KeyedFullEvent,
  type Member,
} from "@/components/calendario/model";
import { it as queueIt } from "@/components/offline/messages/it";
import {
  computeFreeEvenings,
  formatBusyAccessibleName,
  formatBusyLabel,
  formatTripPhrase,
  formatWithYou,
  touchesDay,
  type FreeEvening,
  type TripLeg,
} from "@/lib/calendar";
import {
  formatDayNumber,
  formatLongDay,
  formatTime,
  fromFieldValues,
  getWeekDays,
  toDayKey,
  type CalendarDay,
} from "@/lib/datetime";
import { eventHref, type EventOverlap } from "@/lib/household-events";
import { memberInitials } from "@/lib/member-initials";
import { plural, t } from "@/lib/i18n";
import { it } from "./messages/it";

/**
 * Pure rules of Calendario · Settimana (#537): the rows of the list, the
 * heads of the days, the contours «Alla stessa ora» and the lanes. No reading
 * and no clock: `nowMs` comes from the caller.
 */

/* ---------- People ---------- */

/** A person of the Nest with the letters of the circle. */
export type WeekPerson = Member & { initials: string };

/**
 * The members with their initials (`memberInitials`). The members come in the
 * order of creation, so the order is also the date given to the function.
 */
export function withInitials(members: readonly Member[]): WeekPerson[] {
  const initials = memberInitials(
    members.map((member, index) => ({
      id: member.id,
      householdId: "nest",
      name: member.name,
      createdAt: new Date(index * 1000).toISOString(),
    })),
  );
  return members.map((member) => ({
    ...member,
    initials: initials.get(member.id) ?? "",
  }));
}

/* ---------- Arrangement (§7) ---------- */

export type WeekArrangement = "elenco" | "corsie" | "ore";

/**
 * How the week is laid out (answer 174, A4c #671). `wide` is the computer
 * with room for the grid: there the lens decides, «Nest» the lanes, «Io» the
 * grid with the hours. Elsewhere it is the choice of the person.
 */
export function weekArrangement(input: {
  wide: boolean;
  lens: "io" | "nest";
  choice: "elenco" | "corsie";
}): WeekArrangement {
  if (input.wide) return input.lens === "io" ? "ore" : "corsie";
  return input.choice;
}

/* ---------- Rows ---------- */

export type DotPerson = {
  name: string;
  color: MemberColor;
  initials: string;
};

export type EventRow = {
  kind: "event";
  key: string;
  masked: boolean;
  allDay: boolean;
  /** `8:10`; null for «Tutto il giorno» */
  time: string | null;
  title: string;
  /** Second line, empty when there is nothing to say */
  second: string;
  /** «Google» / «Outlook» for an imported event, only if the database says it */
  sourceLabel: string | null;
  /** Name of a masked row for the screen reader */
  accessibleName: string | null;
  dots: DotPerson[];
  /** Detail address; null for a masked row */
  href: string | null;
  past: boolean;
  /** Epoch ms of the start inside the day (−∞ for «Tutto il giorno») */
  startMs: number;
  endMs: number;
  overlapped: boolean;
  /**
   * Ids of the people who count for the contour and that the filter shows
   * (`overlapPeople`, not «c'entra»)
   */
  people: readonly string[];
  /** Entry of the queue of a row «In attesa di connessione» (#1199) */
  pendingId?: string;
};

export type TogetherRow = {
  kind: "insieme";
  key: string;
  time: string;
  second: string;
  dots: DotPerson[];
  startMs: number;
  past: boolean;
};

export type NowRow = { kind: "adesso"; key: string; time: string };

/** Rows of one day in conflict, directly or in a chain, in one red contour. */
export type OverlapGroup = {
  kind: "sovrapposti";
  key: string;
  rows: EventRow[];
};

export type DayItem = EventRow | TogetherRow | NowRow | OverlapGroup;

export type DayModel = {
  day: CalendarDay;
  key: string;
  heading: string;
  /** The line after the name: `2 impegni, finiti` */
  info: string;
  isToday: boolean;
  isPast: boolean;
  /** Rows of the day (events and «Occupato», not «Liberi insieme») */
  count: number;
  /** A past day with events: a button that opens and closes it */
  expandable: boolean;
  /** A past day: its rows are hidden until the person opens it */
  closed: boolean;
  items: DayItem[];
};

function memberDot(person: WeekPerson): DotPerson {
  return {
    name: person.name,
    color: person.color,
    initials: person.initials,
  };
}

function untilText(
  event: KeyedEvent,
  day: CalendarDay,
  who: string,
  allDay: boolean,
): string {
  if (allDay) return "";
  const end = endInDay(event, day);
  // An end at midnight sharp belongs to the day that closes.
  const endsOnAnotherDay =
    toDayKey(new Date(new Date(event.endsAt).getTime() - 1)) > day.key;
  if (endsOnAnotherDay) {
    const params = {
      day: formatLongDay(event.endsAt, { capitalized: false }),
      time: formatTime(event.endsAt),
    };
    return who ? t(it.untilDayWho, { ...params, who }) : t(it.untilDay, params);
  }
  const time = formatTime(end);
  return who ? t(it.untilWho, { who, time }) : t(it.until, { time });
}

function tripLeg(
  memberId: string | null | undefined,
  undecided: boolean | undefined,
  members: readonly WeekPerson[],
  meId: string | null,
): TripLeg {
  if (memberId) {
    if (memberId === meId) return { kind: "me" };
    const person = members.find((member) => member.id === memberId);
    return person ? { kind: "member", name: person.name } : null;
  }
  return undecided ? { kind: "undecided" } : null;
}

/**
 * Who has to be there, as `list_event_overlaps` counts it (§4 R1): the people,
 * who takes them and who picks them up; the author of a masked row. Unlike
 * `involves`, the author of an event without people never counts.
 */
function overlapPeople(event: KeyedEvent): (string | null | undefined)[] {
  if (event.masked) return [event.authorMemberId];
  return [...event.memberIds, event.escortMemberId, event.pickupMemberId];
}

function buildRow(input: {
  event: KeyedEvent;
  day: CalendarDay;
  members: readonly WeekPerson[];
  meId: string | null;
  chosen: readonly string[];
  nowMs: number;
  overlapKeys: ReadonlySet<string>;
}): EventRow {
  const { event, day, members, meId, chosen, nowMs, overlapKeys } = input;
  const startMs = new Date(event.startsAt).getTime();
  const endMs = new Date(event.endsAt).getTime();
  const past = endMs <= nowMs;
  const counted = overlapPeople(event);
  const people = members
    .map((member) => member.id)
    .filter(
      (id) =>
        (chosen.length === 0 || chosen.includes(id)) && counted.includes(id),
    );

  if (event.masked) {
    const author = members.find((member) => member.id === event.authorMemberId);
    const name = author?.name ?? "";
    return {
      kind: "event",
      key: event.key,
      masked: true,
      allDay: false,
      time: formatTime(startInDay(event, day)),
      title: formatBusyLabel(name),
      second: untilText(event, day, "", false),
      sourceLabel: null,
      accessibleName: formatBusyAccessibleName(
        name,
        startInDay(event, day),
        endInDay(event, day),
      ),
      dots: author ? [memberDot(author)] : [],
      href: null,
      past,
      startMs: startInDay(event, day).getTime(),
      endMs,
      overlapped: overlapKeys.has(maskedKey(event.authorMemberId, event)),
      people,
    };
  }

  const full = event as KeyedFullEvent;
  const allDay = full.allDay === true;
  const participants = participantsOf(full, members);

  // Second line: the trip, else who is in it and until when.
  const trip = formatTripPhrase({
    many: full.memberIds.length > 1,
    escort: tripLeg(full.escortMemberId, full.escortUndecided, members, meId),
    pickup: tripLeg(full.pickupMemberId, full.pickupUndecided, members, meId),
    escortDone: startMs <= nowMs,
    pickupDone: endMs <= nowMs,
  });
  let second = trip;
  if (!second) {
    const names = [
      ...participants.filter((member) => member.id === meId),
      ...participants.filter((member) => member.id !== meId),
    ]
      .filter((member) => !titleHasName(full.title, member.name))
      .map((member) => (member.id === meId ? it.you : member.name));
    second = untilText(event, day, joinNames(names), allDay);
  }

  // Dots: the people, who takes them, who picks them up; the ones of the
  // filter that are involved come first, in the order of the filter.
  const ids: string[] = [];
  for (const member of members) {
    if (full.memberIds.includes(member.id)) ids.push(member.id);
  }
  for (const id of [full.escortMemberId, full.pickupMemberId]) {
    if (id && !ids.includes(id)) ids.push(id);
  }
  const first = involvedAmong(full, chosen).filter((id) => ids.includes(id));
  const ordered = [...first, ...ids.filter((id) => !first.includes(id))];
  const dots = ordered.flatMap((id) => {
    const person = members.find((member) => member.id === id);
    return person ? [memberDot(person)] : [];
  });

  // Still on the phone: the second line says so and there is no detail to open.
  const waiting = full.pendingId !== undefined;
  const time = allDay ? null : formatTime(startInDay(event, day));

  return {
    kind: "event",
    key: event.key,
    masked: false,
    allDay,
    time,
    title: full.title,
    second: waiting ? queueIt.pendingLine : second,
    sourceLabel: full.sourceLabel ?? null,
    accessibleName: waiting
      ? `${time ?? it.allDay}, ${full.title}, ${queueIt.pendingLine}`
      : null,
    pendingId: full.pendingId,
    dots,
    href: waiting ? null : eventHref(full.id, full.startsAt),
    past,
    startMs: allDay
      ? Number.NEGATIVE_INFINITY
      : startInDay(event, day).getTime(),
    endMs,
    overlapped: overlapKeys.has(fullKey(full.id, full.startsAt)),
    people,
  };
}

/* ---------- Overlaps (§4) ---------- */

function ms(value: string): number {
  return new Date(value).getTime();
}

function fullKey(eventId: string, startsAt: string): string {
  return `${eventId}|${ms(startsAt)}`;
}

/** Key of a masked row in the set of `overlapKeysOf`. */
export function maskedKey(
  authorId: string | null,
  event: { startsAt: string; endsAt: string },
): string {
  return `masked|${authorId ?? ""}|${ms(event.startsAt)}|${ms(event.endsAt)}`;
}

/**
 * The keys of the rows that overlap another one of a person the filter shows
 * («Tutti» shows everybody). Full rows are matched by event and start, masked
 * rows by author, start and end.
 */
export function overlapKeysOf(
  overlaps: readonly EventOverlap[],
  chosen: readonly string[],
): Set<string> {
  const keys = new Set<string>();
  for (const overlap of overlaps) {
    if (chosen.length > 0 && !chosen.includes(overlap.memberId)) continue;
    keys.add(
      overlap.masked || overlap.eventId === null
        ? maskedKey(overlap.memberId, overlap)
        : fullKey(overlap.eventId, overlap.startsAt),
    );
  }
  return keys;
}

/**
 * Same person in two places: times that cross and a shown person in common,
 * among the ones of `overlapPeople`.
 */
function inConflict(a: EventRow, b: EventRow): boolean {
  return (
    a.startMs < b.endMs &&
    b.startMs < a.endMs &&
    a.people.some((id) => b.people.includes(id))
  );
}

/**
 * Puts the rows in conflict, directly or in a chain, in one group that sits
 * where its first row is. A group has at least two rows; any other row stays
 * out of it and does not split it, even if its time falls in between.
 */
export function groupOverlaps(rows: readonly DayItem[]): DayItem[] {
  const candidates = rows.filter(
    (item): item is EventRow =>
      item.kind === "event" && item.overlapped && !item.allDay,
  );
  let groups: EventRow[][] = [];
  for (const row of candidates) {
    const linked = groups.filter((group) =>
      group.some((other) => inConflict(row, other)),
    );
    const merged = [...linked.flat(), row];
    groups = [...groups.filter((group) => !linked.includes(group)), merged];
  }
  const groupOf = new Map<DayItem, EventRow[]>();
  for (const group of groups) {
    if (group.length < 2) continue;
    // Merged chains go back to the order of the list.
    group.sort((a, b) => candidates.indexOf(a) - candidates.indexOf(b));
    for (const row of group) groupOf.set(row, group);
  }
  return rows.flatMap((item): DayItem[] => {
    const group = groupOf.get(item);
    if (!group) return [item];
    if (group[0] !== item) return [];
    return [
      { kind: "sovrapposti", key: `sovrapposti-${item.key}`, rows: group },
    ];
  });
}

/* ---------- Days ---------- */

export function dayInfo(input: {
  count: number;
  isToday: boolean;
  isPast: boolean;
  /** Rows of today that start after the clock (only for today) */
  upcoming: number;
}): string {
  const { count, isToday, isPast, upcoming } = input;
  if (isToday) {
    if (count === 0) return it.dayTodayEmpty;
    return upcoming > 0 ? plural(it.dayTodayLeft, upcoming) : it.dayTodayDone;
  }
  if (count === 0) return it.dayNothing;
  return isPast ? plural(it.dayPast, count) : plural(it.dayFuture, count);
}

export type WeekInput = {
  weekKey: string;
  events: readonly KeyedEvent[];
  overlaps: readonly EventOverlap[];
  members: readonly WeekPerson[];
  meId: string | null;
  /** The people of the filter, already cleaned; empty means «Tutti» */
  chosen: readonly string[];
  todayKey: string;
  nowMs: number;
};

export type WeekModel = {
  days: DayModel[];
  /** Rows the filter shows in the whole week */
  visibleCount: number;
  /** Rows of the whole week with «Tutti» */
  totalCount: number;
  /** «Liberi insieme» shows for this filter (rule 5) */
  togetherShown: boolean;
  /** The free evenings of the Nest, by day key */
  evenings: Map<string, FreeEvening>;
};

/** True when the Nest has two adults and the filter is «Tutti» or has one. */
export function togetherShown(
  members: readonly WeekPerson[],
  chosen: readonly string[],
): boolean {
  const adults = members.filter((member) => member.kind === "adult");
  if (adults.length < 2) return false;
  return (
    chosen.length === 0 || adults.some((adult) => chosen.includes(adult.id))
  );
}

export function buildWeek(input: WeekInput): WeekModel {
  const { weekKey, events, overlaps, members, meId, chosen, todayKey, nowMs } =
    input;
  const days = getWeekDays(weekKey);
  const adults = members.filter((member) => member.kind === "adult");
  const evenings = computeFreeEvenings(
    days,
    adults.map((member) => member.id),
    events,
  );
  const showTogether = togetherShown(members, chosen);
  const shown =
    chosen.length === 0
      ? [...events]
      : events.filter((event) => involvesAny(event, chosen));
  const overlapKeys = overlapKeysOf(overlaps, chosen);
  const heading = (day: CalendarDay) =>
    formatDayNumber(day.start, {
      withMonth: day.key.slice(5, 7) !== weekKey.slice(5, 7),
    });

  let visibleCount = 0;
  const models = days.map((day): DayModel => {
    const isToday = day.key === todayKey;
    const isPast = day.key < todayKey;
    const dayEvents = shown.filter((event) => touchesDay(event, day));
    const rows = dayEvents.map((event) =>
      buildRow({ event, day, members, meId, chosen, nowMs, overlapKeys }),
    );
    // «Tutto il giorno» first; the rest keeps the order of the reading.
    rows.sort((a, b) => Number(!b.allDay) - Number(!a.allDay));
    visibleCount += rows.length;

    const items: DayItem[] = [...rows];
    const evening = evenings.get(day.key);
    if (
      showTogether &&
      evening &&
      !isPast &&
      (!isToday || evening.end.getTime() > nowMs)
    ) {
      const startMs = evening.start.getTime();
      let index = items.findIndex(
        (item) => item.kind === "event" && item.startMs > startMs,
      );
      if (index === -1) index = items.length;
      items.splice(index, 0, {
        kind: "insieme",
        key: `insieme-${day.key}`,
        time: formatTime(evening.start),
        second: formatWithYou(eveningOthers(adults, meId)),
        dots: adults.map(memberDot),
        startMs,
        past: false,
      });
    }
    if (isToday && rows.length > 0) {
      let index = items.findIndex(
        (item) =>
          (item.kind === "event" || item.kind === "insieme") &&
          item.startMs > nowMs,
      );
      if (index === -1) index = items.length;
      items.splice(index, 0, {
        kind: "adesso",
        key: `adesso-${day.key}`,
        time: formatTime(nowMs),
      });
    }
    const upcoming = rows.filter(
      (row) => !row.allDay && row.startMs > nowMs,
    ).length;
    return {
      day,
      key: day.key,
      heading: heading(day),
      info: dayInfo({ count: rows.length, isToday, isPast, upcoming }),
      isToday,
      isPast,
      count: rows.length,
      expandable: isPast && rows.length > 0,
      closed: isPast,
      items: groupOverlaps(items),
    };
  });

  return {
    days: models,
    visibleCount,
    totalCount: events.length,
    togetherShown: showTogether,
    evenings,
  };
}

/* ---------- Lanes (§3) ---------- */

/** The three bands of a day, in Rome hours: the one place where they are set. */
export const BANDS = [
  { id: "morning", from: "00:00", to: "13:00" },
  { id: "afternoon", from: "13:00", to: "19:00" },
  { id: "evening", from: "19:00", to: null },
] as const;

export type BandId = (typeof BANDS)[number]["id"];

export type LaneCell = {
  /** One flag for each band, in the order of `BANDS` */
  filled: [boolean, boolean, boolean];
  /** The words of the cell for the screen reader */
  text: string;
};

export type Lane =
  | { kind: "person"; person: WeekPerson; cells: LaneCell[] }
  | { kind: "insieme"; cells: LaneCell[] };

function bandText(id: BandId): string {
  if (id === "morning") return it.bandMorning;
  if (id === "afternoon") return it.bandAfternoon;
  return it.bandEvening;
}

/** The lanes: one row for each person of the filter and, if it shows, «Liberi insieme». */
export function buildLanes(input: {
  weekKey: string;
  events: readonly KeyedEvent[];
  members: readonly WeekPerson[];
  chosen: readonly string[];
  evenings: ReadonlyMap<string, FreeEvening>;
  showTogether: boolean;
}): Lane[] {
  const { weekKey, events, members, chosen, evenings, showTogether } = input;
  const days = getWeekDays(weekKey);
  const people =
    chosen.length === 0
      ? members
      : members.filter((member) => chosen.includes(member.id));

  const bandsOf = (day: CalendarDay) =>
    BANDS.map((band) => ({
      id: band.id,
      start: fromFieldValues(day.key, band.from).getTime(),
      end:
        band.to === null
          ? day.end.getTime()
          : fromFieldValues(day.key, band.to).getTime(),
    }));

  const lanes: Lane[] = people.map((person) => {
    const mine = events.filter(
      (event) => involves(event, person.id) && !(!event.masked && event.allDay),
    );
    const cells = days.map((day): LaneCell => {
      const filled = bandsOf(day).map((band) =>
        mine.some(
          (event) =>
            new Date(event.startsAt).getTime() < band.end &&
            new Date(event.endsAt).getTime() > band.start,
        ),
      ) as [boolean, boolean, boolean];
      const words = BANDS.filter((_, index) => filled[index]).map((band) =>
        bandText(band.id),
      );
      return {
        filled,
        text: words.length > 0 ? words.join(", ") : it.bandsFree,
      };
    });
    return { kind: "person", person, cells };
  });

  if (showTogether) {
    lanes.push({
      kind: "insieme",
      cells: days.map((day): LaneCell => {
        const free = evenings.has(day.key);
        return {
          filled: [false, false, free],
          text: free ? it.togetherEvening : it.togetherNo,
        };
      }),
    });
  }
  return lanes;
}

/** The day a person sees chosen in the lanes: today, or the Monday. */
export function defaultLaneDay(weekKey: string, todayKey: string): string {
  return getWeekDays(weekKey).some((day) => day.key === todayKey)
    ? todayKey
    : weekKey;
}
