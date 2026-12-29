import { involves } from "@/components/calendario/involvement";
import type { KeyedEvent, KeyedFullEvent } from "@/components/calendario/model";
import { it as queueIt } from "@/components/offline/messages/it";
import { maskedKey, type WeekPerson } from "@/components/settimana/model";
import {
  formatDayNumber,
  formatTime,
  formatTimeRangeCompact,
  toDayKey,
  toTimeFieldValue,
  type CalendarDay,
} from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { memberColorClass } from "@/lib/member-colors";
import { it } from "./messages/it";

/**
 * Pure rules of the calendar on the computer (A4c #671): what one person has
 * in one day, where each block sits in the 00-24 grid and which blocks share a
 * column. Week grid, lanes and day columns use the same items. No reading and
 * no clock.
 */

const QUARTER = 15;
const QUARTERS_IN_DAY = 96;
/** A block is at least 44 px high: with 45 px an hour it takes about one. */
const MIN_QUARTERS = 4;

/** One row of `list_rides`. */
export type Ride = {
  eventId: string;
  leg: "escort" | "pickup";
  memberId: string;
  rideAt: string;
  occurrenceDate: string;
};

/** An event of the page that can be opened in the panel. */
export type Openable = {
  id: string;
  /** Rome day the occurrence starts */
  day: string;
  title: string;
  startMs: number;
};

export type CalItem = {
  key: string;
  kind: "event" | "viaggio" | "busy";
  /** Null: it cannot be opened («Occupato») */
  open: Openable | null;
  /** «9:30–11:00» */
  range: string;
  /** «9:30» */
  time: string;
  /** The event's title; for a trip the whole sentence («Porti · …») */
  title: string;
  /** Second line of a lane card */
  laneTime: string;
  /** Accessible name */
  name: string;
  colorClass: string;
  allDay: boolean;
  /** Quarters from midnight of the day */
  from: number;
  to: number;
  /** Real start and end, for the red edge */
  realStart: number;
  realEnd: number;
  /** Overlaps another occurrence of the same person (database) */
  flagged: boolean;
  /** Entry of the queue of a block «In attesa di connessione» (#1199) */
  pendingId?: string;
};

export type Ctx = {
  events: readonly KeyedEvent[];
  rides: readonly Ride[];
  /** Keys of `overlapKeysOf` for one person */
  overlapKeys: ReadonlySet<string>;
  person: WeekPerson;
  meId: string | null;
};

function ms(value: string): number {
  return new Date(value).getTime();
}

function quarterOf(instant: number, day: CalendarDay, up: boolean): number {
  if (instant <= day.start.getTime()) return 0;
  if (instant >= day.end.getTime()) return QUARTERS_IN_DAY;
  const [hours = 0, minutes = 0] = toTimeFieldValue(instant)
    .split(":")
    .map(Number);
  const value = (hours * 60 + minutes) / QUARTER;
  return up ? Math.ceil(value) : Math.floor(value);
}

function quarters(start: number, end: number, day: CalendarDay) {
  const from = Math.min(QUARTERS_IN_DAY - 1, quarterOf(start, day, false));
  const to = Math.max(from + 1, quarterOf(end, day, true));
  return { from, to: Math.min(QUARTERS_IN_DAY, to) };
}

/** The ride of one leg of one occurrence, or null. */
function rideOf(
  rides: readonly Ride[],
  event: KeyedFullEvent,
  leg: Ride["leg"],
): Ride | null {
  const stop = ms(leg === "escort" ? event.startsAt : event.endsAt);
  let best: Ride | null = null;
  for (const ride of rides) {
    if (ride.eventId !== event.id || ride.leg !== leg) continue;
    if (Math.abs(ms(ride.rideAt) - stop) >= 86_400_000) continue;
    if (
      !best ||
      Math.abs(ms(ride.rideAt) - stop) < Math.abs(ms(best.rideAt) - stop)
    ) {
      best = ride;
    }
  }
  return best;
}

/** What one person has on a day, in order of time; «Tutto il giorno» apart. */
export function personItems(
  ctx: Ctx,
  day: CalendarDay,
): { timed: CalItem[]; allDay: CalItem[] } {
  const { person, meId } = ctx;
  const dayStart = day.start.getTime();
  const dayEnd = day.end.getTime();
  const colorClass = memberColorClass(person.color);
  const dayName = formatDayNumber(day.start);
  const isMe = person.id === meId;
  const timed: CalItem[] = [];
  const allDay: CalItem[] = [];

  for (const event of ctx.events) {
    const start = ms(event.startsAt);
    const end = ms(event.endsAt);
    if (start >= dayEnd || end <= dayStart) continue;
    if (!involves(event, person.id)) continue;
    const from = Math.max(start, dayStart);
    const until = Math.min(end, dayEnd);
    const range = formatTimeRangeCompact(from, until);
    const time = formatTime(from);

    if (event.masked) {
      timed.push({
        key: `${person.id}|${day.key}|${event.key}`,
        kind: "busy",
        open: null,
        range,
        time,
        title: it.busy,
        laneTime: range,
        name: t(it.busyName, { name: person.name, day: dayName, time: range }),
        colorClass: memberColorClass("neutro"),
        allDay: false,
        ...quarters(from, until, day),
        realStart: start,
        realEnd: end,
        flagged: ctx.overlapKeys.has(maskedKey(event.authorMemberId, event)),
      });
      continue;
    }

    const full = event as KeyedFullEvent;
    // Still on the phone (#1199): there is nothing to open.
    const pendingId = full.pendingId;
    const open: Openable | null =
      pendingId === undefined
        ? {
            id: full.id,
            day: toDayKey(full.startsAt),
            title: full.title,
            startMs: start,
          }
        : null;
    const pendingName = (when: string, what: string) =>
      `${when}, ${what}, ${dayName}, ${queueIt.pendingLine}`;
    const flagged = ctx.overlapKeys.has(`${full.id}|${start}`);
    const inIt =
      full.memberIds.includes(person.id) ||
      (full.memberIds.length === 0 && full.authorMemberId === person.id);

    if (inIt) {
      const isAllDay = full.allDay === true;
      const item: CalItem = {
        key: `${person.id}|${day.key}|${full.key}`,
        kind: "event",
        open,
        range,
        time,
        title: full.title,
        laneTime: isAllDay ? it.allDay : time,
        name:
          pendingId !== undefined
            ? pendingName(isAllDay ? it.allDay : time, full.title)
            : isAllDay
              ? `${full.title}, ${dayName}, ${it.allDay}`
              : `${full.title}, ${dayName}, ${range}`,
        pendingId,
        colorClass,
        allDay: isAllDay,
        ...quarters(from, until, day),
        realStart: start,
        realEnd: end,
        flagged: flagged && !isAllDay,
      };
      (isAllDay ? allDay : timed).push(item);
      continue;
    }

    // Takes or picks up without being in it: the small blocks of the trip.
    const legs: { leg: Ride["leg"]; id: string | null | undefined }[] = [
      { leg: "escort", id: full.escortMemberId },
      { leg: "pickup", id: full.pickupMemberId },
    ];
    for (const { leg, id } of legs) {
      if (id !== person.id) continue;
      const ride = rideOf(ctx.rides, full, leg);
      const stop = ride ? ms(ride.rideAt) : leg === "escort" ? start : end;
      if (stop < dayStart || stop > dayEnd) continue;
      const stopTime = formatTime(stop);
      const carry = leg === "escort";
      const sentence = t(
        carry ? (isMe ? it.carryMe : it.carry) : isMe ? it.pickupMe : it.pickup,
        { title: full.title },
      );
      const fromHome = carry && stop < start;
      const at = Math.min(quarterOf(stop, day, false), QUARTERS_IN_DAY - 1);
      timed.push({
        key: `${person.id}|${day.key}|${full.key}|${leg}`,
        kind: "viaggio",
        open,
        range,
        time: stopTime,
        title: sentence,
        laneTime: fromHome ? t(it.fromHome, { time: stopTime }) : stopTime,
        name:
          pendingId !== undefined
            ? pendingName(stopTime, sentence)
            : `${sentence}, ${dayName}, ${stopTime}`,
        pendingId,
        colorClass,
        allDay: false,
        from: at,
        to: at + 1,
        realStart: start,
        realEnd: end,
        flagged,
      });
    }
  }
  timed.sort((a, b) => a.from - b.from || a.realStart - b.realStart);
  return { timed, allDay };
}

/* ---------- Side by side ---------- */

export type Placed =
  | {
      kind: "item";
      item: CalItem;
      /** Parts of the column, and which one (from 1) */
      n: number;
      p: number;
      /** «Alla stessa ora»: the other block of the column (`sameTimeAs`) */
      same: CalItem | null;
    }
  | {
      kind: "more";
      key: string;
      n: number;
      p: number;
      from: number;
      count: number;
      dayKey: string;
      /** One of the hidden blocks is in conflict (`sameTimeAs`) */
      same: boolean;
    };

function effectiveEnd(item: CalItem): number {
  return Math.max(item.to, item.from + MIN_QUARTERS);
}

function overlapping(a: CalItem, b: CalItem): boolean {
  return a.realStart < b.realEnd && b.realStart < a.realEnd;
}

/** The two legs of one trip are the same occurrence, not two places. */
function sameOccurrence(a: CalItem, b: CalItem): boolean {
  return (
    a.open !== null &&
    b.open !== null &&
    a.open.id === b.open.id &&
    a.open.startMs === b.open.startMs
  );
}

/**
 * The block of the same column (one person, one day) that this one is in
 * conflict with, or null: real times that cross, never «Tutto il giorno».
 * «Occupato» counts like any other block. The other one must be in conflict for
 * the database too (#1194: the author of an event without people does not).
 */
export function sameTimeAs(
  item: CalItem,
  items: readonly CalItem[],
): CalItem | null {
  if (!item.flagged || item.allDay) return null;
  return (
    items.find(
      (other) =>
        other !== item &&
        other.flagged &&
        !other.allDay &&
        // The database has not seen it yet: it is in no «Alla stessa ora».
        other.pendingId === undefined &&
        !sameOccurrence(item, other) &&
        overlapping(item, other),
    ) ?? null
  );
}

/**
 * Puts blocks that would touch (also because a short one is 44 px high) side by
 * side. With more parts than `slots`, the last one is «altri N».
 */
export function layoutColumn(
  items: readonly CalItem[],
  slots: number,
  dayKey: string,
): Placed[] {
  const placed: Placed[] = [];
  let cluster: CalItem[] = [];
  let clusterEnd = 0;

  const flush = () => {
    if (cluster.length === 0) return;
    const ends: number[] = [];
    const lanes = cluster.map((item) => {
      let lane = ends.findIndex((end) => end <= item.from);
      if (lane === -1) lane = ends.length;
      ends[lane] = effectiveEnd(item);
      return lane;
    });
    const n = Math.min(ends.length, slots);
    const visible = ends.length > slots ? slots - 1 : ends.length;
    let hidden = 0;
    let hiddenSame = false;
    cluster.forEach((item, index) => {
      const lane = lanes[index] ?? 0;
      if (lane >= visible) {
        hidden += 1;
        hiddenSame ||= sameTimeAs(item, items) !== null;
        return;
      }
      // Looked for in the whole column: a trip can sit far from its real time.
      const same = sameTimeAs(item, items);
      placed.push({ kind: "item", item, n, p: lane + 1, same });
    });
    const from = cluster[0]?.from ?? 0;
    if (hidden > 0) {
      placed.push({
        kind: "more",
        key: `altri-${dayKey}-${from}`,
        n,
        p: n,
        from,
        count: hidden,
        dayKey,
        same: hiddenSame,
      });
    }
    cluster = [];
  };

  for (const item of items) {
    if (cluster.length > 0 && item.from >= clusterEnd) flush();
    if (cluster.length === 0) clusterEnd = 0;
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, effectiveEnd(item));
  }
  flush();
  return placed;
}

/**
 * First quarter of «Liberi insieme»: it is drawn under the blocks that are on
 * screen at its hour (a block is at least 44 px high), so it never hides one.
 */
export function freeFrom(start: number, items: readonly CalItem[]): number {
  let from = start;
  for (;;) {
    const inTheWay = items.filter(
      (item) => item.from < from + MIN_QUARTERS && effectiveEnd(item) > from,
    );
    const next = Math.max(from, ...inTheWay.map(effectiveEnd));
    if (next === from) return Math.min(from, QUARTERS_IN_DAY - MIN_QUARTERS);
    from = next;
  }
}

/** Classes of the place in the 00-24 grid (`.posto`). */
export function placeClasses(from: number, to: number): string {
  const long = Math.max(1, to - from);
  return [
    "posto",
    `ora-${Math.floor(from / 4)}`,
    `quarto-${from % 4}`,
    `dura-${Math.floor(long / 4)}`,
    `dura-q-${long % 4}`,
  ].join(" ");
}

/**
 * The events the panel passes through with ↑ ↓: each one once, by start of the
 * occurrence; at the same start, the order of the content (Tab).
 */
export function panelEntries(items: readonly CalItem[]): Openable[] {
  const seen = new Map<string, Openable>();
  for (const item of items) {
    if (!item.open) continue;
    const key = `${item.open.id}|${item.open.day}`;
    if (!seen.has(key)) seen.set(key, item.open);
  }
  return [...seen.values()].sort((a, b) => a.startMs - b.startMs);
}
