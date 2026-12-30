import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import type { DotPerson, EventRow } from "@/components/settimana/model";
import { formatBusyAccessibleName } from "@/lib/calendar";
import {
  addDaysToDayKey,
  formatDayNumber,
  formatTime,
  getCalendarDay,
  toDayKey,
} from "@/lib/datetime";
import { eventHref } from "@/lib/event-href";
import type { Lens } from "@/lib/lens";
import type {
  SnapshotRow,
  SnapshotTile,
  TodaySnapshotV1,
} from "@/lib/today-snapshot";
import { editHref } from "@/components/aggiungi/coordination";
import {
  closeDay,
  togetherHref,
  TOMORROW_MAX_ROWS,
  type DayItem,
  type DayModel,
  type UpcomingDay,
} from "./model";
import type { HomeTile, TileSize } from "./read";
import {
  TILE_HREF,
  tileModel,
  viewOfTile,
  type Mark,
  type TileModel,
  type TileRow,
  type TileView,
} from "./tiles";

/**
 * The copy of the phone read back into what Oggi draws (#1008), for one lens
 * at one minute. Used by Oggi while the reading is not there and by the page
 * «Senza rete»: no Supabase client comes in with this file.
 */

const TILE_OF_KEY: Readonly<Record<SnapshotTile["key"], HomeTile>> = {
  todos: "my_things",
  shopping: "shopping",
  deadlines: "deadlines",
};

export type CopyTile = {
  tile: HomeTile;
  size: TileSize;
  model: TileModel;
  /** Open rows when the copy was made (the copy holds only the first ones) */
  total: number;
};

export type CopyModel = {
  today: DayModel;
  tomorrow: DayModel;
  /** The copy holds three rows of tomorrow: there may be more */
  tomorrowPartial: boolean;
  /** «I prossimi giorni»: the copy knows tomorrow only */
  upcoming: UpcomingDay[];
  tiles: CopyTile[];
  counts: { events: number; todos: number; shopping: number };
};

type People = ReadonlyMap<string, TodaySnapshotV1["people"][number]>;

function dotsOf(ids: readonly string[], people: People): DotPerson[] {
  return ids.flatMap((id) => {
    const person = people.get(id);
    return person
      ? [
          {
            name: person.name,
            color: person.color as MemberColor,
            initials: person.initials,
          },
        ]
      : [];
  });
}

function itemOf(
  row: SnapshotRow,
  dayKey: string,
  people: People,
  nowMs: number,
): DayItem {
  const day = getCalendarDay(dayKey);
  const start = new Date(row.startsAt);
  const inDay = new Date(Math.max(start.getTime(), day.start.getTime()));
  const endMs = Date.parse(row.endsAt);
  if (row.kind === "together") {
    const evening = toDayKey(start);
    return {
      kind: "insieme",
      key: `insieme-${evening}`,
      time: formatTime(start),
      second: row.line ?? "",
      dots: dotsOf(row.peopleIds, people),
      href: togetherHref(evening),
      startMs: start.getTime(),
      endMs,
    };
  }
  const masked = row.kind === "masked";
  const author = people.get(row.peopleIds[0] ?? "");
  const end = new Date(Math.min(endMs, day.end.getTime()));
  return {
    kind: "event",
    key: `${row.eventId ?? row.title}|${row.startsAt}|${row.endsAt}`,
    masked,
    allDay: row.allDay,
    time: row.allDay ? null : formatTime(inDay),
    title: row.title,
    second: row.line ?? "",
    sourceLabel: null,
    accessibleName: masked
      ? formatBusyAccessibleName(author?.name ?? "", inDay, end)
      : null,
    dots: dotsOf(row.peopleIds, people),
    href: !masked && row.eventId ? eventHref(row.eventId, row.startsAt) : null,
    past: endMs <= nowMs,
    startMs: row.allDay ? Number.NEGATIVE_INFINITY : inDay.getTime(),
    endMs,
    overlapped: false,
    people: [],
  };
}

function rowOf(
  tile: HomeTile,
  row: SnapshotTile["rows"][number],
  people: People,
): TileRow {
  return {
    id: row.id,
    title: row.title,
    info: row.line,
    people: dotsOf(row.peopleIds, people),
    peopleIds: row.peopleIds,
    // Format v1 has no date: the deadlines of the copy have no date block.
    date: null,
    href:
      tile === "deadlines"
        ? TILE_HREF.deadlines
        : editHref(tile === "my_things" ? "da-fare" : "spesa", row.id),
  };
}

export function modelFromSnapshot(
  snapshot: TodaySnapshotV1,
  lens: Lens,
  nowMs: number,
): CopyModel {
  const copy = snapshot.lenses[lens];
  const people: People = new Map(
    snapshot.people.map((person) => [person.id, person]),
  );
  const todayKey = snapshot.dayKey;
  const tomorrowKey = addDaysToDayKey(todayKey, 1);
  const day = (rows: SnapshotRow[], dayKey: string, live: boolean) =>
    closeDay(
      dayKey,
      rows
        // An evening free together that is over says nothing any more.
        .filter(
          (row) => row.kind !== "together" || Date.parse(row.endsAt) > nowMs,
        )
        .map((row) => itemOf(row, dayKey, people, nowMs)),
      nowMs,
      live,
    );
  const today = day(copy.day, todayKey, true);
  const tomorrow = day(copy.tomorrow, tomorrowKey, false);
  return {
    today,
    tomorrow,
    tomorrowPartial: copy.tomorrow.length >= TOMORROW_MAX_ROWS,
    upcoming: [
      {
        dayKey: tomorrowKey,
        heading: formatDayNumber(getCalendarDay(tomorrowKey).start),
        isTomorrow: true,
        rows: tomorrow.items.filter(
          (item): item is EventRow => item.kind === "event",
        ),
      },
    ],
    tiles: copy.tiles.map((entry) => {
      const tile = TILE_OF_KEY[entry.key];
      return {
        tile,
        size: entry.size === "count" ? "count_only" : "expanded",
        model: tileModel(
          tile,
          entry.title,
          entry.rows.map((row) => rowOf(tile, row, people)),
        ),
        total: entry.count,
      };
    }),
    // What is left today is counted now; the rest is what was read.
    counts: { ...copy.counts, events: today.remaining },
  };
}

/** `viewOfTile` for a box of the copy, which does not hold all its rows. */
export function viewOfCopyTile(
  entry: CopyTile,
  marks: ReadonlyMap<string, Mark>,
): TileView {
  const view = viewOfTile(entry.model, marks);
  const count = entry.total - (entry.model.rows.length - view.count);
  const shownOpen = view.shown.filter((row) => !row.barred).length;
  return { ...view, count, more: count - shownOpen };
}
