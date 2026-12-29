import type { DayView as DayViewChoice } from "@/components/calendario-filtro/model";
import { numberInWords } from "@/components/calendario-filtro/model";
import {
  involvedAmong,
  involves,
  involvesAny,
} from "@/components/calendario/involvement";
import {
  QUARTERS,
  eveningOthers,
  heightClass,
  joinNames,
  startClass,
  type KeyedEvent,
  type KeyedFullEvent,
} from "@/components/calendario/model";
import { it as queueIt } from "@/components/offline/messages/it";
import {
  togetherShown,
  type DotPerson,
  type WeekPerson,
} from "@/components/settimana/model";
import { it as weekIt } from "@/components/settimana/messages/it";
import {
  BUSY_TITLE,
  computeFreeEvenings,
  formatBusyAccessibleName,
  formatBusyLabel,
  formatTripPhrase,
  formatWithYou,
  touchesDay,
  type TripLeg,
} from "@/lib/calendar";
import {
  addDaysToDayKey,
  formatDayNumber,
  formatLongDay,
  formatTime,
  formatTimeRange,
  fromFieldValues,
  startOfDay,
  type CalendarDay,
} from "@/lib/datetime";
import { eventHref, type EventOverlap } from "@/lib/household-events";
import { plural, t, toLower } from "@/lib/i18n";
import { memberColorClass } from "@/lib/member-colors";
import { it } from "./messages/it";

/**
 * Pure rules of Calendario · Giorno 2.0 (#538): who is seen and how (one
 * column or one for each person), where each block sits, which blocks share a
 * red contour «Alla stessa ora», and the texts. No reading and no clock:
 * `nowMs` comes from the caller.
 */

const QUARTER_MS = 15 * 60_000;
const HOUR_MS = 3_600_000;
const MAX_PARTS = 4;
/** Hours of the grid, 8:00 to 23:00 */
export const GRID_HOURS = 15;

/* ---------- Which view (rule 1) ---------- */

export type DayView = "insieme" | "colonne";

/**
 * The view for `count` visible people and `chosenCount` people chosen in the
 * filter (0 is «Tutti»). From two to four people the person can change it;
 * with one, or from five, there is only one column. `auto` opens two or three
 * chosen people by columns, everything else together.
 */
export function resolveDayView(input: {
  count: number;
  chosenCount: number;
  choice: DayViewChoice;
}): { view: DayView; canSwitch: boolean } {
  const { count, chosenCount, choice } = input;
  const canSwitch = count >= 2 && count <= 4;
  if (!canSwitch) return { view: "insieme", canSwitch };
  if (choice !== "auto") return { view: choice, canSwitch };
  return {
    view: chosenCount === 2 || chosenCount === 3 ? "colonne" : "insieme",
    canSwitch,
  };
}

/** The people the filter shows, in the order of the Nest. */
export function visiblePeople(
  members: readonly WeekPerson[],
  chosen: readonly string[],
): WeekPerson[] {
  return chosen.length === 0
    ? [...members]
    : members.filter((member) => chosen.includes(member.id));
}

export type DayColumn = {
  person: WeekPerson;
  /** «Tu» for me, the name for the others */
  label: string;
  isMe: boolean;
};

/** One column for each visible person: me first, then the order of the Nest. */
export function buildColumns(
  people: readonly WeekPerson[],
  meId: string | null,
): DayColumn[] {
  const me = people.find((person) => person.id === meId);
  const others = people.filter((person) => person.id !== meId);
  const columns: DayColumn[] = [];
  if (me) columns.push({ person: me, label: weekIt.you, isMe: true });
  for (const person of others) {
    columns.push({ person, label: person.name, isMe: false });
  }
  return columns;
}

/* ---------- Quarters ---------- */

/**
 * First and last quarter of an hour of a block, inside the 8:00-23:00 grid.
 * The start is rounded down, the end up. `minimum` is the shortest block in
 * quarters; near 23:00 a block that would go past the grid is moved up.
 */
export function gridQuarters(
  startMs: number,
  endMs: number,
  gridStart: number,
  gridEnd: number,
  minimum: number,
): { from: number; to: number } {
  if (endMs <= gridStart) return { from: 0, to: minimum };
  if (startMs >= gridEnd) return { from: QUARTERS - minimum, to: QUARTERS };
  const from = Math.min(
    QUARTERS - 1,
    Math.floor(Math.max(0, startMs - gridStart) / QUARTER_MS),
  );
  let to = Math.ceil((Math.min(gridEnd, endMs) - gridStart) / QUARTER_MS);
  if (to - from < minimum) to = from + minimum;
  if (to > QUARTERS) return { from: QUARTERS - minimum, to: QUARTERS };
  return { from, to };
}

/* ---------- Blocks ---------- */

export type BlockKind = "event" | "busy" | "insieme" | "viaggio";

/** One thing to draw before it has a place: a block of an event, a small block of a trip, «Liberi insieme». */
export type DayBlock = {
  key: string;
  kind: BlockKind;
  /** Columns it takes (always `[0]` when the day is together) */
  cols: number[];
  /** First and last quarter in the grid */
  from: number;
  to: number;
  /** Real start and end, for the contours */
  startMs: number;
  endMs: number;
  /** Starts before 8:00 / ends after 23:00 */
  cutTop: boolean;
  cutBottom: boolean;
  colorClass: string;
  title: string;
  second: string;
  /** The second line has words (place, «Fino alle…», «Liberi insieme»): it wraps between them */
  phrase?: boolean;
  /** With the place: the time range at the start of `second`, which does not wrap */
  interval?: string;
  third: string;
  dots: DotPerson[];
  /** Detail address; null when it cannot be opened */
  href: string | null;
  /** Accessible name of a link, or the hidden text of a block that is not one */
  name: string;
  /**
   * What an event link says after its visible lines (whose it is, the whole
   * range, the trip): the link is named by its content, so that the name
   * always holds the visible text (axe, label in name).
   */
  extra?: string;
  /** People for whom the block overlaps another one of theirs */
  flagged: readonly string[];
  /** Second and next block of a contour «Alla stessa ora» (or in a crowded stretch) */
  above: boolean;
  order: number;
  /** Entry of the queue of a block «In attesa di connessione» (#1199) */
  pendingId?: string;
};

/** A block with its place in the grid. An event in several columns can be several pieces. */
export type DayPiece = {
  key: string;
  block: DayBlock;
  classes: string;
  /** The piece that carries the text for screen readers and the Tab stop */
  primary: boolean;
  above: boolean;
  /** Horizontal place: first column, columns taken, and the part (n, p) of it */
  column: number;
  span: number;
  part: { n: number; p: number };
  /**
   * Lower than 44 px and touching another block of its column: its touch area
   * stays the block's own (spec #538 §7). The wider area for the isolated low
   * blocks is a shared class, #748.
   */
  touching: boolean;
  /** Lower than 44 px: gets `blocco-orario--tocco` (the wider area, #748) */
  low: boolean;
  /** A trip pill that sits over a block of its column */
  overBlock: boolean;
  /** A block with a trip pill on top: 1 same start, 2 a quarter later, 0 none */
  underTrip: 0 | 1 | 2;
};

export type DayEntry =
  | {
      kind: "piece";
      key: string;
      from: number;
      column: number;
      piece: DayPiece;
    }
  | {
      kind: "group";
      key: string;
      from: number;
      column: number;
      /** Name of the group for the screen reader */
      label: string;
      /** Position classes of the red contour */
      classes: string;
      pieces: DayPiece[];
    };

export type AllDayItem = {
  key: string;
  title: string;
  /** Null: still on the phone, nothing to open */
  href: string | null;
  pendingId?: string;
  colorClass: string;
  dots: DotPerson[];
  /** Said after the title, hidden: «tutto il giorno» */
  extra: string;
};

export type DayModel = {
  view: DayView;
  columns: DayColumn[];
  /** Everything in the grid, in order of time then column */
  entries: DayEntry[];
  allDay: AllDayItem[];
  /** Events the filter shows, «Tutto il giorno» too */
  visibleCount: number;
  /** Events of the day with «Tutti» */
  totalCount: number;
  /** First quarter drawn, or null with nothing in the grid */
  firstQuarter: number | null;
};

function memberDot(person: WeekPerson): DotPerson {
  return {
    name: person.name,
    color: person.color,
    initials: person.initials,
  };
}

function ms(value: string): number {
  return new Date(value).getTime();
}

function lowerFirst(text: string): string {
  return `${toLower(text.charAt(0))}${text.slice(1)}`;
}

/** Key of an event or of a masked row, as the overlaps of a person name them. */
function overlapKey(input: {
  id: string | null;
  masked: boolean;
  memberId: string | null;
  startsAt: string;
  endsAt: string;
}): string {
  return input.masked || input.id === null
    ? `masked|${input.memberId ?? ""}|${ms(input.startsAt)}|${ms(input.endsAt)}`
    : `${input.id}|${ms(input.startsAt)}`;
}

/** The occurrences that overlap another one of the same person, by person. */
function overlapSets(
  overlaps: readonly EventOverlap[],
): Map<string, Set<string>> {
  const sets = new Map<string, Set<string>>();
  for (const overlap of overlaps) {
    const set = sets.get(overlap.memberId) ?? new Set<string>();
    set.add(
      overlapKey({
        id: overlap.eventId,
        masked: overlap.masked,
        memberId: overlap.memberId,
        startsAt: overlap.startsAt,
        endsAt: overlap.endsAt,
      }),
    );
    sets.set(overlap.memberId, set);
  }
  return sets;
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

export type DayInput = {
  day: CalendarDay;
  events: readonly KeyedEvent[];
  overlaps: readonly EventOverlap[];
  members: readonly WeekPerson[];
  meId: string | null;
  /** The people of the filter, already cleaned; empty means «Tutti» */
  chosen: readonly string[];
  view: DayView;
  todayKey: string;
  nowMs: number;
};

type Context = DayInput & {
  gridStart: number;
  gridEnd: number;
  columns: DayColumn[];
  people: WeekPerson[];
  compact: boolean;
};

/** The sentence of the trip of an event. */
function tripOf(event: KeyedFullEvent, ctx: Context): string {
  return formatTripPhrase({
    many: event.memberIds.length > 1,
    escort: tripLeg(
      event.escortMemberId,
      event.escortUndecided,
      ctx.members,
      ctx.meId,
    ),
    pickup: tripLeg(
      event.pickupMemberId,
      event.pickupUndecided,
      ctx.members,
      ctx.meId,
    ),
    escortDone: ms(event.startsAt) <= ctx.nowMs,
    pickupDone: ms(event.endsAt) <= ctx.nowMs,
  });
}

/** What the block says of time: the range, or where an event that goes out of the day stops. */
function whenOf(
  event: KeyedEvent,
  ctx: Context,
): { text: string; isRange: boolean } {
  const startMs = ms(event.startsAt);
  const endMs = ms(event.endsAt);
  if (endMs > ctx.day.end.getTime()) {
    return {
      text: t(weekIt.untilDay, {
        day: formatLongDay(event.endsAt, { capitalized: false }),
        time: formatTime(event.endsAt),
      }),
      isRange: false,
    };
  }
  if (startMs < ctx.gridStart) {
    return {
      text: t(weekIt.until, { time: formatTime(event.endsAt) }),
      isRange: false,
    };
  }
  return ctx.compact
    ? { text: formatTime(event.startsAt), isRange: false }
    : {
        text: formatTimeRange(event.startsAt, event.endsAt),
        isRange: true,
      };
}

/** The dots of an event of the day: the people, who takes them, who picks them up. */
function eventDots(
  event: KeyedFullEvent,
  ctx: Context,
  together: boolean,
): DotPerson[] {
  const ids: string[] = [];
  for (const member of ctx.members) {
    if (event.memberIds.includes(member.id)) ids.push(member.id);
  }
  if (together) {
    for (const id of [event.escortMemberId, event.pickupMemberId]) {
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  // With a filter the people it chose that are in the event come first.
  const first = involvedAmong(event, ctx.chosen).filter((id) =>
    ids.includes(id),
  );
  const ordered = [...first, ...ids.filter((id) => !first.includes(id))];
  return ordered.flatMap((id) => {
    const person = ctx.members.find((member) => member.id === id);
    return person ? [memberDot(person)] : [];
  });
}

/** Color of an event of the day when it is together: the one visible person it involves, else neutral. */
function togetherColor(event: KeyedEvent, people: readonly WeekPerson[]) {
  const involved = people.filter((person) => involves(event, person.id));
  return involved.length === 1 && involved[0]
    ? memberColorClass(involved[0].color)
    : memberColorClass("neutro");
}

type Draft = Omit<DayBlock, "order" | "above">;

/* ---------- The blocks of the day ---------- */

function eventBlocks(
  event: KeyedEvent,
  ctx: Context,
  sets: Map<string, Set<string>>,
): Draft[] {
  const startMs = ms(event.startsAt);
  const endMs = ms(event.endsAt);
  const quarters = gridQuarters(
    Math.max(startMs, ctx.day.start.getTime()),
    Math.min(endMs, ctx.day.end.getTime()),
    ctx.gridStart,
    ctx.gridEnd,
    2,
  );
  const cutTop = startMs < ctx.gridStart;
  const cutBottom = endMs > ctx.gridEnd;
  const key = event.key;
  const flaggedKey = event.masked
    ? overlapKey({
        id: null,
        masked: true,
        memberId: event.authorMemberId,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
      })
    : overlapKey({
        id: event.id,
        masked: false,
        memberId: null,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
      });
  const flaggedFor = (ids: readonly string[]) =>
    ids.filter((id) => sets.get(id)?.has(flaggedKey));
  const together = ctx.view === "insieme";
  const base = {
    startMs,
    endMs,
    cutTop,
    cutBottom,
    from: quarters.from,
    to: quarters.to,
  };

  // ---- Somebody else's «Occupato»: the author's column, no detail
  if (event.masked) {
    const author = ctx.members.find(
      (member) => member.id === event.authorMemberId,
    );
    const authorName = author?.name ?? "";
    const colIndex = ctx.columns.findIndex(
      (column) => column.person.id === event.authorMemberId,
    );
    const col = together ? 0 : colIndex;
    if (col < 0) return [];
    const busyName = formatBusyAccessibleName(
      authorName,
      Math.max(startMs, ctx.day.start.getTime()),
      Math.min(endMs, ctx.day.end.getTime()),
    );
    return [
      {
        ...base,
        key,
        kind: "busy",
        cols: [col],
        colorClass: author
          ? memberColorClass(author.color)
          : memberColorClass("neutro"),
        title: together ? formatBusyLabel(authorName) : BUSY_TITLE,
        second: whenOf(event, ctx).text,
        third: "",
        dots: !ctx.compact && author ? [memberDot(author)] : [],
        href: null,
        name: together ? busyName : t(it.busyColumnName, { name: busyName }),
        flagged: flaggedFor(author ? [author.id] : []),
      },
    ];
  }

  const full = event as KeyedFullEvent;
  const whenInfo = whenOf(full, ctx);
  const when = whenInfo.text;
  const place = full.location ?? "";
  // Still on the phone (#1199): the second line says so and nothing opens.
  const waiting = full.pendingId !== undefined;
  const second = waiting
    ? queueIt.pendingLine
    : place && whenInfo.isRange
      ? t(it.withPlace, { time: when, place })
      : when;
  const trip = waiting ? "" : tripOf(full, ctx);
  const href = waiting ? null : eventHref(full.id, full.startsAt);
  const pendingName = `${formatTime(Math.max(startMs, ctx.day.start.getTime()))}, ${full.title}, ${queueIt.pendingLine}`;
  // The name starts with the visible lines in their order (axe, label in
  // name), then says what the block leaves out: the whole range when it shows
  // the start only, the place, whose it is and the trip.
  const nameOf = (owner: string) => {
    if (waiting) return { name: pendingName, extra: "" };
    const shownTrip = ctx.compact ? "" : trip;
    const lead = [full.title, second, shownTrip].filter(Boolean).join(", ");
    const startOnly = ctx.compact && when === formatTime(event.startsAt);
    const extras = [
      startOnly ? formatTimeRange(event.startsAt, event.endsAt) : "",
      place && !second.includes(place) ? place : "",
      owner,
      ctx.compact ? trip : "",
    ].filter(Boolean);
    const extra = extras.join(", ");
    return { name: extra ? `${lead}, ${extra}` : lead, extra };
  };
  const main = {
    ...base,
    kind: "event" as const,
    title: full.title,
    second,
    phrase:
      waiting ||
      Boolean(place && whenInfo.isRange) ||
      (!whenInfo.isRange && when !== formatTime(event.startsAt)),
    interval: !waiting && place && whenInfo.isRange ? when : undefined,
    third: ctx.compact ? "" : trip,
    href,
    pendingId: full.pendingId,
  };

  if (together) {
    return [
      {
        ...main,
        key,
        cols: [0],
        colorClass: togetherColor(full, ctx.people),
        dots: eventDots(full, ctx, true),
        ...nameOf(""),
        flagged: flaggedFor(ctx.people.map((person) => person.id)),
      },
    ];
  }

  // ---- By columns (rule 4)
  const columnOf = (id: string | null | undefined) =>
    id ? ctx.columns.findIndex((column) => column.person.id === id) : -1;
  const ownIds =
    full.memberIds.length > 0
      ? full.memberIds
      : full.authorMemberId
        ? [full.authorMemberId]
        : [];
  const own = ctx.columns.flatMap((column, index) =>
    ownIds.includes(column.person.id) ? [index] : [],
  );
  const dots = ctx.compact
    ? []
    : ctx.members
        .filter((member) => full.memberIds.includes(member.id))
        .map(memberDot);
  const all = ctx.columns.map((_, index) => index);
  const neutral = memberColorClass("neutro");
  const make = (cols: number[], suffix: string): Draft => {
    const spanning = cols.length > 1;
    const owner = spanning ? undefined : ctx.columns[cols[0] ?? 0];
    return {
      ...main,
      key: `${key}${suffix}`,
      cols,
      colorClass: owner ? memberColorClass(owner.person.color) : neutral,
      dots,
      ...nameOf(owner ? (owner.isMe ? it.ownerYou : owner.person.name) : ""),
      flagged: owner ? flaggedFor([owner.person.id]) : [],
    };
  };
  const result: Draft[] = [];
  const places =
    own.length > 0
      ? own
      : [
          ...new Set([
            columnOf(full.escortMemberId),
            columnOf(full.pickupMemberId),
          ]),
        ]
          .filter((index) => index >= 0)
          .sort((a, b) => a - b);
  if (places.length === all.length && all.length >= 2) {
    result.push(make(all, ""));
  } else {
    for (const col of places) result.push(make([col], `|${col}`));
  }

  // The small blocks of whoever takes or picks up and has a column but is not
  // in the event.
  if (own.length > 0) {
    const legs: {
      id: string | null;
      kind: "carry" | "pickup";
    }[] = [
      { id: full.escortMemberId, kind: "carry" },
      { id: full.pickupMemberId ?? null, kind: "pickup" },
    ];
    for (const leg of legs) {
      const col = columnOf(leg.id);
      if (col < 0 || own.includes(col)) continue;
      const isCarry = leg.kind === "carry";
      const stopMs = isCarry ? startMs : endMs;
      if (
        isCarry
          ? startMs < ctx.day.start.getTime() || startMs > ctx.gridEnd
          : endMs > ctx.day.end.getTime() || endMs < ctx.gridStart
      ) {
        continue;
      }
      const q = isCarry
        ? Math.floor(Math.max(0, startMs - ctx.gridStart) / QUARTER_MS)
        : Math.ceil(Math.max(0, endMs - ctx.gridStart) / QUARTER_MS);
      const from = isCarry
        ? Math.max(0, Math.min(QUARTERS - 1, q) - 1)
        : Math.min(QUARTERS - 1, q);
      const isMe = ctx.columns[col]?.isMe === true;
      const label = isCarry
        ? isMe
          ? it.tripCarryMe
          : it.tripCarry
        : isMe
          ? it.tripPickupMe
          : it.tripPickup;
      const person = ctx.columns[col]?.person;
      result.push({
        key: `${key}|${isCarry ? "porta" : "riprende"}`,
        kind: "viaggio",
        cols: [col],
        from,
        to: from + 1,
        startMs: stopMs,
        endMs: stopMs,
        cutTop: false,
        cutBottom: false,
        colorClass: person ? memberColorClass(person.color) : neutral,
        title: label,
        second: "",
        third: "",
        dots: [],
        href,
        pendingId: full.pendingId,
        name: [
          t(it.tripName, {
            label,
            title: full.title,
            time: formatTime(stopMs),
          }),
          waiting ? queueIt.pendingLine : "",
        ]
          .filter(Boolean)
          .join(", "),
        flagged: [],
      });
    }
  }
  return result;
}

/* ---------- Contours «Alla stessa ora» ---------- */

/**
 * Groups the blocks of one person that overlap: a group is a list of block
 * keys. A block is in a group when it overlaps another one of a visible person
 * (`flagged`) and they touch in time. Blocks that go through more columns are
 * never grouped.
 */
function groupBlocks(
  blocks: readonly DayBlock[],
  personIds: readonly string[],
  together: boolean,
  columns: readonly DayColumn[],
): string[][] {
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    let root = key;
    while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
    parent.set(key, root);
    return root;
  };
  const union = (a: string, b: string) => {
    parent.set(find(a), find(b));
  };
  const eligible = blocks.filter(
    (block) =>
      (block.kind === "event" || block.kind === "busy") &&
      block.cols.length === 1,
  );
  for (const block of eligible) parent.set(block.key, block.key);
  for (const personId of personIds) {
    const column = together
      ? 0
      : columns.findIndex((candidate) => candidate.person.id === personId);
    const list = eligible
      .filter(
        (block) => block.flagged.includes(personId) && block.cols[0] === column,
      )
      .sort((a, b) => a.startMs - b.startMs || b.endMs - a.endMs);
    let current: DayBlock | null = null;
    let currentEnd = 0;
    for (const block of list) {
      if (current && block.startMs < currentEnd) {
        union(current.key, block.key);
        currentEnd = Math.max(currentEnd, block.endMs);
      } else {
        current = block;
        currentEnd = block.endMs;
      }
    }
  }
  const groups = new Map<string, string[]>();
  for (const block of eligible) {
    const root = find(block.key);
    groups.set(root, [...(groups.get(root) ?? []), block.key]);
  }
  return [...groups.values()].filter((keys) => keys.length > 1);
}

/* ---------- Place in the grid ---------- */

type Unit = {
  id: string;
  cols: number[];
  from: number;
  to: number;
  order: number;
};

type Slot = { n: number; p: number; above: boolean };

/**
 * Column by column, units (a block, or a group in its contour) that touch
 * share the width in equal parts, the first that starts on the left. From the
 * fifth at the same time the next ones sit in the fourth part, one over the
 * other.
 */
function assignSlots(units: readonly Unit[], columnCount: number) {
  const slots = new Map<string, Slot>();
  for (let column = 0; column < columnCount; column++) {
    const inColumn = units
      .filter((unit) => unit.cols.includes(column))
      .sort((a, b) => a.from - b.from || b.to - a.to || a.order - b.order);
    let cluster: { unit: Unit; lane: number }[] = [];
    let laneEnds: number[] = [];
    let clusterEnd = -1;
    const flush = () => {
      const lanes = laneEnds.length;
      for (const { unit, lane } of cluster) {
        slots.set(
          `${unit.id}|${column}`,
          lanes <= MAX_PARTS
            ? { n: lanes, p: lane + 1, above: false }
            : {
                n: MAX_PARTS,
                p: Math.min(lane + 1, MAX_PARTS),
                above: lane >= MAX_PARTS,
              },
        );
      }
      cluster = [];
      laneEnds = [];
      clusterEnd = -1;
    };
    for (const unit of inColumn) {
      if (cluster.length > 0 && unit.from >= clusterEnd) flush();
      let lane = laneEnds.findIndex((end) => end <= unit.from);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(unit.to);
      } else {
        laneEnds[lane] = unit.to;
      }
      cluster.push({ unit, lane });
      clusterEnd = Math.max(clusterEnd, unit.to);
    }
    if (cluster.length > 0) flush();
  }
  return slots;
}

function place(
  from: number,
  to: number,
  column: number,
  span: number,
  part: { n: number; p: number } | null,
): string {
  return [
    startClass(from),
    heightClass(to - from),
    `col-${column + 1}`,
    `largo-${span}`,
    part && part.n > 1 ? `parte-${part.n}-${part.p}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/* ---------- The day ---------- */

export function buildDay(input: DayInput): DayModel {
  const { day, members, meId, chosen, view, todayKey, nowMs } = input;
  const people = visiblePeople(members, chosen);
  // Together there is one column and no head: `columns` stays empty.
  const columns = view === "colonne" ? buildColumns(people, meId) : [];
  const columnCount = view === "colonne" ? columns.length : 1;
  const ctx: Context = {
    ...input,
    gridStart: fromFieldValues(day.key, "08:00").getTime(),
    gridEnd: fromFieldValues(day.key, "23:00").getTime(),
    columns,
    people,
    compact: view === "colonne" && columns.length >= 3,
  };

  const dayEvents = input.events
    .filter((event) => touchesDay(event, day))
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));
  const shown =
    chosen.length === 0
      ? dayEvents
      : dayEvents.filter((event) => involvesAny(event, chosen));
  const isAllDay = (event: KeyedEvent) =>
    !event.masked && event.allDay === true;
  const timed = shown.filter((event) => !isAllDay(event));
  const sets = overlapSets(input.overlaps);

  // «Tutto il giorno»: the same colour rule as together, whatever the view.
  const allDay = shown.filter(isAllDay).map((event): AllDayItem => {
    const full = event as KeyedFullEvent;
    return {
      key: event.key,
      title: full.title,
      href:
        full.pendingId === undefined ? eventHref(full.id, full.startsAt) : null,
      pendingId: full.pendingId,
      colorClass: togetherColor(full, people),
      dots: eventDots(full, ctx, true),
      extra:
        full.pendingId === undefined
          ? lowerFirst(weekIt.allDay)
          : `${lowerFirst(weekIt.allDay)}, ${queueIt.pendingLine}`,
    };
  });

  const drafts: Draft[] = timed.flatMap((event) =>
    eventBlocks(event, ctx, sets),
  );

  // «Liberi insieme» (rule 7)
  const adults = members.filter((member) => member.kind === "adult");
  const evening =
    togetherShown(members, chosen) && day.key >= todayKey
      ? computeFreeEvenings(
          [day],
          adults.map((member) => member.id),
          dayEvents,
        ).get(day.key)
      : undefined;
  if (evening && (day.key !== todayKey || evening.end.getTime() > nowMs)) {
    const adultColumns = columns.flatMap((column, index) =>
      column.person.kind === "adult" ? [index] : [],
    );
    const allAdults =
      view === "colonne" &&
      adultColumns.length === columns.length &&
      columns.length >= 2;
    const time = formatTime(evening.start);
    const second = allAdults
      ? t(it.togetherAll, { time, n: numberInWords(columns.length) })
      : t(it.togetherNames, {
          time,
          who: lowerFirst(formatWithYou(eveningOthers(adults, meId))),
        });
    const quarters = gridQuarters(
      evening.start.getTime(),
      evening.start.getTime() + HOUR_MS,
      ctx.gridStart,
      ctx.gridEnd,
      4,
    );
    const cols =
      view === "colonne"
        ? allAdults
          ? [columns.map((_, index) => index)]
          : adultColumns.map((index) => [index])
        : [[0]];
    for (const placeCols of cols) {
      drafts.push({
        key: `insieme-${day.key}|${placeCols.join("-")}`,
        kind: "insieme",
        cols: placeCols,
        ...quarters,
        startMs: evening.start.getTime(),
        endMs: evening.end.getTime(),
        cutTop: false,
        cutBottom: false,
        colorClass: memberColorClass("insieme"),
        title: weekIt.together,
        second,
        phrase: true,
        third: "",
        dots: ctx.compact ? [] : adults.map(memberDot),
        href: null,
        name: t(it.togetherName, { text: lowerFirst(second) }),
        flagged: [],
      });
    }
  }

  // ---- Contours, order inside a contour, units
  const personIds =
    view === "colonne"
      ? columns.map((column) => column.person.id)
      : people.map((person) => person.id);
  const blocks: DayBlock[] = drafts.map((draft, order) => ({
    ...draft,
    above: false,
    order,
  }));
  const byKey = new Map(blocks.map((block) => [block.key, block]));
  const groups = groupBlocks(
    blocks,
    personIds,
    view === "insieme",
    columns,
  ).map((keys) =>
    keys
      .map((key) => byKey.get(key) as DayBlock)
      .sort(
        (a, b) =>
          a.startMs - b.startMs ||
          b.endMs - b.startMs - (a.endMs - a.startMs) ||
          a.order - b.order,
      ),
  );
  const groupOf = new Map<string, number>();
  groups.forEach((group, index) => {
    group.forEach((block, position) => {
      groupOf.set(block.key, index);
      block.above = position > 0;
    });
  });

  const units: Unit[] = [];
  groups.forEach((group, index) => {
    units.push({
      id: `g${index}`,
      cols: [group[0]?.cols[0] ?? 0],
      from: Math.min(...group.map((block) => block.from)),
      to: Math.max(...group.map((block) => block.to)),
      order: group[0]?.order ?? 0,
    });
  });
  for (const block of blocks) {
    if (groupOf.has(block.key)) continue;
    // A trip pill marks a moment: it does not share the column (spec #538).
    if (block.kind === "viaggio") continue;
    units.push({
      id: block.key,
      cols: block.cols,
      from: block.from,
      to: block.to,
      order: block.order,
    });
  }
  const slots = assignSlots(units, columnCount);

  const entries: DayEntry[] = [];
  const piecesOf = (block: DayBlock, unitId: string): DayPiece[] => {
    const runs: {
      column: number;
      span: number;
      slot: Slot;
    }[] = [];
    for (const column of block.cols) {
      const slot =
        slots.get(`${unitId}|${column}`) ??
        (block.kind === "viaggio" ? { n: 1, p: 1, above: false } : undefined);
      if (!slot) continue;
      const last = runs[runs.length - 1];
      if (
        slot.n === 1 &&
        last &&
        last.slot.n === 1 &&
        column === last.column + last.span
      ) {
        last.span += 1;
      } else {
        runs.push({ column, span: 1, slot });
      }
    }
    const pieces = runs.map((run): DayPiece => ({
      key: `${block.key}|${run.column}`,
      block,
      classes: place(block.from, block.to, run.column, run.span, run.slot),
      primary: false,
      above: block.above || run.slot.above,
      column: run.column,
      span: run.span,
      part: { n: run.slot.n, p: run.slot.p },
      touching: false,
      low: false,
      overBlock: false,
      underTrip: 0,
    }));
    if (pieces[0]) pieces[0].primary = true;
    return pieces;
  };

  groups.forEach((group, index) => {
    const unit = units.find((candidate) => candidate.id === `g${index}`);
    if (!unit) return;
    const column = unit.cols[0] ?? 0;
    const slot = slots.get(`${unit.id}|${column}`);
    const pieces = group.flatMap((block) => piecesOf(block, unit.id));
    const titles = group.map((block) => block.title);
    entries.push({
      kind: "group",
      key: `g|${group[0]?.key ?? index}`,
      from: unit.from,
      column,
      label: t(it.sameTimeGroup, { titles: joinNames(titles) }),
      classes: place(unit.from, unit.to, column, 1, slot ?? null),
      pieces,
    });
  });
  for (const block of blocks) {
    if (groupOf.has(block.key)) continue;
    for (const piece of piecesOf(block, block.key)) {
      entries.push({
        kind: "piece",
        key: piece.key,
        from: block.from,
        column: block.cols[0] ?? 0,
        piece,
      });
    }
  }
  const isTrip = (entry: DayEntry) =>
    entry.kind === "piece" && entry.piece.block.kind === "viaggio" ? 1 : 0;
  // At the same start and column the block comes before the trip pill.
  entries.sort(
    (a, b) => a.from - b.from || a.column - b.column || isTrip(a) - isTrip(b),
  );
  const allPieces = entries.flatMap((entry) =>
    entry.kind === "group" ? entry.pieces : [entry.piece],
  );
  markTouching(allPieces);
  markTripOverBlocks(allPieces);

  return {
    view,
    columns,
    entries,
    allDay,
    visibleCount: shown.length,
    totalCount: dayEvents.length,
    firstQuarter:
      blocks.length > 0 ? Math.min(...blocks.map((block) => block.from)) : null,
  };
}

/** A quarter of an hour in px: a fourth of the hour height, token `--h` (56 px) */
const QUARTER_PX = 14;
/** The touch size in px, token `--size-tocco` */
const TOUCH_PX = 44;

/** Where a piece is across the page, in columns: its column plus its part of it. */
function horizontalSpan(piece: DayPiece): { start: number; end: number } {
  const { column, span, part } = piece;
  return part.n > 1
    ? {
        start: column + (part.p - 1) / part.n,
        end: column + part.p / part.n,
      }
    : { start: column, end: column + span };
}

/**
 * Marks the blocks lower than 44 px that touch another block above or below
 * them: the other one overlaps their columns (and part of it) and starts or
 * ends within a block height of them. Blocks side by side do not count.
 */
export function markTouching(pieces: DayPiece[]): void {
  const span = (piece: DayPiece) => {
    const quarters = Math.max(piece.block.to - piece.block.from, 2);
    return { start: piece.block.from, end: piece.block.from + quarters };
  };
  for (const piece of pieces) {
    const mine = span(piece);
    if ((mine.end - mine.start) * QUARTER_PX >= TOUCH_PX) continue;
    piece.low = true;
    const across = horizontalSpan(piece);
    piece.touching = pieces.some((other) => {
      if (other === piece || other.block.key === piece.block.key) return false;
      const there = horizontalSpan(other);
      if (!(there.start < across.end && across.start < there.end)) {
        return false;
      }
      const theirs = span(other);
      return theirs.start <= mine.end && theirs.end >= mine.start;
    });
  }
}

/** Height of a trip pill in px, token `--space-5` (at 100% text) */
const PILL_PX = 20;

/**
 * A trip pill that crosses a block of its column sits over it
 * (`overBlock`), and the block starts its text under the pill: `underTrip` is
 * 1 when the pill starts with the block, 2 a quarter of an hour later.
 */
function markTripOverBlocks(pieces: DayPiece[]): void {
  for (const pill of pieces) {
    if (pill.block.kind !== "viaggio") continue;
    const pillTop = pill.block.from * QUARTER_PX;
    const pillBottom = pillTop + PILL_PX;
    const across = horizontalSpan(pill);
    for (const other of pieces) {
      if (other === pill || other.block.kind === "viaggio") continue;
      const there = horizontalSpan(other);
      if (!(there.start < across.end && across.start < there.end)) continue;
      const top = other.block.from * QUARTER_PX;
      const bottom =
        top + Math.max(other.block.to - other.block.from, 2) * QUARTER_PX;
      if (!(pillTop < bottom && top < pillBottom)) continue;
      pill.overBlock = true;
      if (pill.block.from === other.block.from) other.underTrip = 1;
      else if (pill.block.from === other.block.from + 1) other.underTrip = 2;
    }
  }
}

/* ---------- Opening of the area (rule 9) ---------- */

/**
 * The hour (0 is 8:00, up to 14) at the top of the area when it opens: today
 * three whole hours before now, never before 8:00; other days the whole hour
 * of the first block, or 8:00.
 */
export function openingHour(input: {
  isToday: boolean;
  nowMs: number;
  dayKey: string;
  firstQuarter: number | null;
}): number {
  const { isToday, nowMs, dayKey, firstQuarter } = input;
  if (isToday) {
    const hours = Math.floor(
      (nowMs - fromFieldValues(dayKey, "08:00").getTime()) / HOUR_MS,
    );
    return Math.min(GRID_HOURS - 1, Math.max(0, hours - 3));
  }
  return firstQuarter === null
    ? 0
    : Math.min(GRID_HOURS - 1, Math.floor(firstQuarter / 4));
}

/** Hours since 8:00 of «now» in the day, or null outside 8:00-23:00. */
export function nowHours(nowMs: number, dayKey: string): number | null {
  const gridStart = fromFieldValues(dayKey, "08:00").getTime();
  const gridEnd = fromFieldValues(dayKey, "23:00").getTime();
  if (nowMs < gridStart || nowMs > gridEnd) return null;
  return (nowMs - gridStart) / HOUR_MS;
}

/* ---------- Texts ---------- */

/** `oggi`, `domani`, `ieri` or null. */
export function dayMeta(dayKey: string, todayKey: string): string | null {
  if (dayKey === todayKey) return it.metaToday;
  if (dayKey === addDaysToDayKey(todayKey, 1)) return it.metaTomorrow;
  if (dayKey === addDaysToDayKey(todayKey, -1)) return it.metaYesterday;
  return null;
}

/** `Nessuno ha impegni oggi.` / `domani.` / `giovedì 22.` / `Nessuno aveva impegni ieri.` */
export function emptyDayText(dayKey: string, todayKey: string): string {
  if (dayKey === todayKey) return t(it.noOneHas, { when: it.whenToday });
  if (dayKey === addDaysToDayKey(todayKey, 1)) {
    return t(it.noOneHas, { when: it.whenTomorrow });
  }
  if (dayKey === addDaysToDayKey(todayKey, -1)) {
    return t(it.noOneHad, { when: it.whenYesterday });
  }
  const sameMonth = dayKey.slice(0, 7) === todayKey.slice(0, 7);
  const when = formatDayNumber(startOfDay(dayKey), {
    capitalized: false,
    withMonth: !sameMonth,
  });
  return t(dayKey < todayKey ? it.noOneHad : it.noOneHas, { when });
}

/** The people who are not in the filter and are named in the free day: adults and children, three at most. */
export function othersNothingText(
  members: readonly WeekPerson[],
  chosen: readonly string[],
): string {
  const names = members
    .filter((member) => member.kind !== "pet" && !chosen.includes(member.id))
    .map((member) => member.name);
  if (names.length === 0 || names.length > 3) return it.othersNothingMany;
  if (names.length === 1) {
    return t(it.otherNothing, { name: names[0] ?? "" });
  }
  return t(it.othersNothing, { names: joinNames(names) });
}

/** `Giovedì 10 giugno, 4 impegni` for the screen reader after a change of day. */
export function dayAnnouncement(dayKey: string, count: number): string {
  return t(it.announcement, {
    day: formatLongDay(startOfDay(dayKey)),
    count:
      count === 0 ? it.announcementNone : plural(it.announcementCount, count),
  });
}
