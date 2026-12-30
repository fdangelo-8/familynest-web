import { toDayKey, addDaysToDayKey } from "@/lib/datetime";
import {
  snapshotExpiry,
  type SnapshotLens,
  type SnapshotRow,
  type SnapshotTile,
  type TodaySnapshotV1,
} from "@/lib/today-snapshot";
import type { KeyedEvent } from "@/components/calendario/model";
import { withInitials, type WeekPerson } from "@/components/settimana/model";
import type { Lens } from "@/lib/lens";
import { it } from "./messages/it";
import {
  buildDay,
  dayMeta,
  rowPeopleIds,
  TOMORROW_MAX_ROWS,
  type DayItem,
  type NowRow,
} from "./model";
import type { HomeTile, OggiData } from "./read";
import { buildTiles, enabledTiles, isEmptyTile, viewOfTile } from "./tiles";

/**
 * The copy of Oggi (#1008, specification 534 §9) built from one reading that
 * just succeeded, and from nothing else: not from the copy before, the events
 * in real time, the checks that wait or the queue. The same rules as the page,
 * so the texts are the ones on screen. A pure function: a new version of the
 * format (#595) changes only this.
 */

const TILE_KEYS: Readonly<Record<HomeTile, SnapshotTile["key"]>> = {
  my_things: "todos",
  shopping: "shopping",
  deadlines: "deadlines",
};

function snapshotRow(
  item: Exclude<DayItem, NowRow>,
  events: ReadonlyMap<string, KeyedEvent>,
  members: readonly WeekPerson[],
): SnapshotRow {
  if (item.kind === "insieme") {
    return {
      kind: "together",
      eventId: null,
      startsAt: new Date(item.startMs).toISOString(),
      endsAt: new Date(item.endMs).toISOString(),
      allDay: false,
      title: it.together,
      line: item.second || null,
      peopleIds: members
        .filter((member) => member.kind === "adult")
        .map((member) => member.id),
    };
  }
  const event = events.get(item.key)!;
  return {
    kind: event.masked ? "masked" : "event",
    eventId: event.masked ? null : event.id,
    // The whole occurrence, not the part in the day: the link to the detail
    // needs the day it starts.
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    allDay: item.allDay,
    title: item.title,
    line: item.second || null,
    peopleIds: rowPeopleIds(event, members),
  };
}

export function buildTodaySnapshot(
  data: OggiData,
  savedAt: Date,
  todayKey: string,
): TodaySnapshotV1 {
  const members = withInitials(data.people.members);
  const { meId, householdId } = data.people;
  const nowMs = savedAt.getTime();
  const events = new Map(data.events.map((event) => [event.key, event]));
  const tomorrowKey = addDaysToDayKey(todayKey, 1);

  const lensOf = (lens: Lens): SnapshotLens => {
    const day = (dayKey: string, live: boolean) =>
      buildDay({
        events: data.events,
        lens,
        meId,
        members,
        dayKey,
        nowMs,
        live,
        hideBusy: !live,
      });
    const rows = (items: readonly DayItem[]) =>
      items.flatMap((item) =>
        item.kind === "adesso" ? [] : [snapshotRow(item, events, members)],
      );
    const today = day(todayKey, true);
    const tiles = buildTiles({ data, lens, meId, members, now: savedAt });
    const view = (key: HomeTile) => viewOfTile(tiles[key], new Map());
    return {
      counts: {
        events: today.remaining,
        todos: view("my_things").count,
        shopping: view("shopping").count,
      },
      dayTitle: dayMeta(today),
      day: rows(today.items),
      tomorrow: rows(day(tomorrowKey, false).items).slice(0, TOMORROW_MAX_ROWS),
      tiles: enabledTiles(data.layout).flatMap((entry) => {
        const key = entry.tile as HomeTile;
        const drawn = view(key);
        if (isEmptyTile(drawn, entry.size)) return [];
        const countOnly = entry.size === "count_only";
        return [
          {
            key: TILE_KEYS[key],
            title: drawn.tile.title,
            size: countOnly ? ("count" as const) : ("expanded" as const),
            count: drawn.count,
            rows: countOnly
              ? []
              : drawn.shown.map((row) => ({
                  id: row.id,
                  title: row.title,
                  line: row.info,
                  peopleIds: row.peopleIds,
                })),
          },
        ];
      }),
    };
  };

  const lenses = { io: lensOf("io"), nest: lensOf("nest") };
  // Only who shows in a row, and the person for the greeting.
  const shown = new Set([meId]);
  for (const lens of Object.values(lenses)) {
    const rows = [
      ...lens.day,
      ...lens.tomorrow,
      ...lens.tiles.flatMap((tile) => tile.rows),
    ];
    for (const row of rows) row.peopleIds.forEach((id) => shown.add(id));
  }

  return {
    version: 1,
    savedAt: savedAt.toISOString(),
    expiresAt: snapshotExpiry(savedAt).toISOString(),
    dayKey: toDayKey(savedAt),
    householdId,
    meId,
    people: members
      .filter((member) => shown.has(member.id))
      .map((member) => ({
        id: member.id,
        name: member.name,
        color: member.color,
        initials: member.initials,
      })),
    lenses,
  };
}
