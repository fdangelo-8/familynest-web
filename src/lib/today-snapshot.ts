/**
 * The copy of Oggi kept on the phone (#691, specification 534 §9). One entry,
 * overwritten, built by the page from a read that just succeeded. The format is
 * documented in `docs/agenti/APP.md`: a change of shape raises `version`.
 *
 * Only the declared fields are written and read back: anything else given in
 * the object is dropped.
 */

import { addDaysToDayKey, startOfDay, toDayKey } from "@/lib/datetime";
import {
  canKeepLocalCopy,
  clearDeviceData,
  deviceClearedAt,
} from "@/lib/device-data";
import { inStore, SNAPSHOT_STORE } from "@/lib/device-store";
import { savedSessionUserId } from "@/lib/offline-identity";

export type SnapshotRow = {
  kind: "event" | "masked" | "together";
  eventId: string | null;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  title: string;
  line: string | null;
  peopleIds: string[];
};

export type SnapshotTile = {
  key: "todos" | "shopping" | "deadlines";
  title: string;
  size: "expanded" | "count";
  count: number;
  rows: {
    id: string;
    title: string;
    line: string | null;
    peopleIds: string[];
  }[];
};

export type SnapshotLens = {
  counts: { events: number; todos: number; shopping: number };
  dayTitle: string;
  day: SnapshotRow[];
  tomorrow: SnapshotRow[];
  tiles: SnapshotTile[];
};

export type TodaySnapshotV1 = {
  version: 1;
  savedAt: string;
  expiresAt: string;
  dayKey: string;
  householdId: string;
  meId: string;
  people: { id: string; name: string; color: string; initials: string }[];
  lenses: Record<"io" | "nest", SnapshotLens>;
};

const ENTRY = "today";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** The first of midnight in Rome after `savedAt` and `savedAt` + 12 hours. */
export function snapshotExpiry(savedAt: Date): Date {
  const midnight = startOfDay(addDaysToDayKey(toDayKey(savedAt), 1));
  const limit = savedAt.getTime() + MAX_AGE_MS;
  return new Date(Math.min(midnight.getTime(), limit));
}

// ---------- Shape

class Invalid extends Error {}

type Fields = Record<string, unknown>;

function record(value: unknown): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Invalid();
  }
  return value as Fields;
}

function text(value: unknown): string {
  if (typeof value !== "string") throw new Invalid();
  return value;
}

function textOrNull(value: unknown): string | null {
  return value === null ? null : text(value);
}

function instant(value: unknown): string {
  const result = text(value);
  if (Number.isNaN(Date.parse(result))) throw new Invalid();
  return result;
}

function count(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Invalid();
  return value;
}

function list<T>(value: unknown, item: (entry: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Invalid();
  return value.map(item);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (!allowed.includes(value as T)) throw new Invalid();
  return value as T;
}

function row(value: unknown): SnapshotRow {
  const v = record(value);
  if (typeof v.allDay !== "boolean") throw new Invalid();
  const kind = oneOf(v.kind, ["event", "masked", "together"] as const);
  return {
    kind,
    // Only a visible event carries its id.
    eventId: kind === "event" ? textOrNull(v.eventId) : null,
    startsAt: instant(v.startsAt),
    endsAt: instant(v.endsAt),
    allDay: v.allDay,
    title: text(v.title),
    line: textOrNull(v.line),
    peopleIds: list(v.peopleIds, text),
  };
}

function tile(value: unknown): SnapshotTile {
  const v = record(value);
  return {
    key: oneOf(v.key, ["todos", "shopping", "deadlines"] as const),
    title: text(v.title),
    size: oneOf(v.size, ["expanded", "count"] as const),
    count: count(v.count),
    rows: list(v.rows, (entry) => {
      const r = record(entry);
      return {
        id: text(r.id),
        title: text(r.title),
        line: textOrNull(r.line),
        peopleIds: list(r.peopleIds, text),
      };
    }),
  };
}

function lens(value: unknown): SnapshotLens {
  const v = record(value);
  const counts = record(v.counts);
  return {
    counts: {
      events: count(counts.events),
      todos: count(counts.todos),
      shopping: count(counts.shopping),
    },
    dayTitle: text(v.dayTitle),
    day: list(v.day, row),
    tomorrow: list(v.tomorrow, row),
    tiles: list(v.tiles, tile),
  };
}

/** The snapshot with its declared fields only, or null when the shape is wrong. */
export function parseTodaySnapshot(value: unknown): TodaySnapshotV1 | null {
  try {
    const v = record(value);
    if (v.version !== 1) return null;
    const lenses = record(v.lenses);
    return {
      version: 1,
      savedAt: instant(v.savedAt),
      expiresAt: instant(v.expiresAt),
      dayKey: text(v.dayKey),
      householdId: text(v.householdId),
      meId: text(v.meId),
      people: list(v.people, (entry) => {
        const p = record(entry);
        return {
          id: text(p.id),
          name: text(p.name),
          color: text(p.color),
          initials: text(p.initials),
        };
      }),
      lenses: { io: lens(lenses.io), nest: lens(lenses.nest) },
    };
  } catch {
    return null;
  }
}

/** True when the copy is of today and not past any of its two limits. */
export function isSnapshotCurrent(
  snapshot: TodaySnapshotV1,
  now: Date,
): boolean {
  const expires = Math.min(
    Date.parse(snapshot.expiresAt),
    snapshotExpiry(new Date(snapshot.savedAt)).getTime(),
  );
  return snapshot.dayKey === toDayKey(now) && now.getTime() < expires;
}

// ---------- Store

export async function clearTodaySnapshot(): Promise<void> {
  await inStore(SNAPSHOT_STORE, "readwrite", (store) => {
    store.delete(ENTRY);
    return () => undefined;
  });
}

/**
 * The entry `today`: the copy and, beside it (never inside), the user of the
 * session that saved it (#1192). The id stays in the database.
 */
type StoredCopy = { userId: string; snapshot: unknown };

function storedCopy(value: unknown): StoredCopy | null {
  if (typeof value !== "object" || value === null) return null;
  const entry = value as Partial<StoredCopy>;
  return typeof entry.userId === "string" && entry.userId
    ? { userId: entry.userId, snapshot: entry.snapshot }
    : null;
}

/**
 * Writes the copy over the old one. False when the device may not keep it (the
 * old one is removed), when the shape is wrong, when it was read before the
 * device was last cleared or when no session is saved in this browser.
 */
export async function saveTodaySnapshot(
  snapshot: TodaySnapshotV1,
): Promise<boolean> {
  if (!canKeepLocalCopy()) {
    await clearTodaySnapshot();
    return false;
  }
  const clean = parseTodaySnapshot(snapshot);
  if (!clean || Date.parse(clean.savedAt) < deviceClearedAt()) return false;
  const userId = await savedSessionUserId();
  if (!userId) return false;
  const entry: StoredCopy = { userId, snapshot: clean };
  const result = await inStore(SNAPSHOT_STORE, "readwrite", (store) => {
    store.put(entry, ENTRY);
    return () => undefined;
  });
  return result.ok;
}

/**
 * The copy, or null. A copy that cannot be used is removed: not allowed here,
 * wrong shape, no owner, not of today, expired. It is given only to the user of
 * the session saved in this browser: with another one, or none, the whole
 * device is cleared. A page that knows the session also passes its Nest and
 * member, checked too; the offline page passes nothing.
 */
export async function readTodaySnapshot(session?: {
  householdId: string;
  meId: string;
}): Promise<TodaySnapshotV1 | null> {
  if (!canKeepLocalCopy()) {
    await clearTodaySnapshot();
    return null;
  }
  const result = await inStore(SNAPSHOT_STORE, "readonly", (store) => {
    const request = store.get(ENTRY);
    return () => request.result as unknown;
  });
  if (!result.ok || result.value === undefined) return null;
  const entry = storedCopy(result.value);
  if (!entry) {
    await clearTodaySnapshot();
    return null;
  }
  if ((await savedSessionUserId()) !== entry.userId) {
    await clearDeviceData();
    return null;
  }
  const snapshot = parseTodaySnapshot(entry.snapshot);
  if (!snapshot || !isSnapshotCurrent(snapshot, new Date())) {
    await clearTodaySnapshot();
    return null;
  }
  if (
    session &&
    (snapshot.householdId !== session.householdId ||
      snapshot.meId !== session.meId)
  ) {
    await clearDeviceData();
    return null;
  }
  return snapshot;
}
