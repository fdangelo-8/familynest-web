"use client";

import { useState } from "react";

/** A row that fades out before leaving, or fades in when it comes back. */
export type RowPresence = "entering" | "leaving";

type Row<T> = { key: string; item: T; leaving: boolean };

type Memory<T> = {
  items: readonly T[];
  /** The rows as drawn: `items` plus those still fading out, in their place */
  rows: ReadonlyArray<Row<T>>;
  /**
   * Keys removed and not back yet: they fade in if they return. It grows with
   * every removed row for as long as the page lives (a few short strings, not
   * a leak): there is no way to know that an «Annulla» will never come.
   */
  gone: ReadonlySet<string>;
  entering: ReadonlySet<string>;
};

function sameItems<T>(a: readonly T[], b: readonly T[]) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

function toRows<T>(items: readonly T[], getKey: (item: T) => string): Row<T>[] {
  return items.map((item) => ({ key: getKey(item), item, leaving: false }));
}

function follow<T>(
  memory: Memory<T>,
  items: readonly T[],
  getKey: (item: T) => string,
): Memory<T> {
  const rows = toRows(items, getKey);
  const present = new Set(rows.map((row) => row.key));
  const gone = new Set(memory.gone);
  const entering = new Set(
    [...memory.entering].filter((key) => present.has(key)),
  );
  // A leaving row goes back after the row drawn before it, leaving or not.
  // In the drawn order, so that row is already in place.
  memory.rows.forEach((row, index) => {
    if (present.has(row.key)) return;
    const before = memory.rows[index - 1];
    const at = before
      ? rows.findIndex((other) => other.key === before.key) + 1
      : 0;
    rows.splice(at, 0, row.leaving ? row : { ...row, leaving: true });
    gone.add(row.key);
  });
  for (const key of present) {
    if (gone.delete(key)) entering.add(key);
  }
  return { items, rows, gone, entering };
}

/**
 * Keeps a removed row on screen while it fades out, and marks a row that comes
 * back («Annulla») so that it fades in (#1033). Draw `rows` instead of
 * `items` and give each `CheckRow` `presence={presenceOf(key)}` and
 * `onPresenceEnd={() => endPresence(key)}`. Rows present from the start and
 * new rows do not move.
 *
 * Pass **all** the items of the page, not one of its groups: a row that only
 * changes group (ticked) has not left and must not fade. `items` must keep the
 * identity of its elements between renders (state or `useMemo`) and `getKey`
 * must be stable. The empty state is decided on `rows`, so it appears after
 * the last row has gone.
 */
export function useRowPresence<T>(
  items: readonly T[],
  getKey: (item: T) => string,
) {
  const [memory, setMemory] = useState<Memory<T>>(() => ({
    items,
    rows: toRows(items, getKey),
    gone: new Set(),
    entering: new Set(),
  }));

  // Adjusted during the render, so the removed row is never unmounted.
  let current = memory;
  if (!sameItems(memory.items, items)) {
    current = follow(memory, items, getKey);
    setMemory(current);
  }

  const rows = current.rows.map((row) => row.item);

  const presenceOf = (key: string): RowPresence | undefined => {
    if (current.rows.some((row) => row.leaving && row.key === key)) {
      return "leaving";
    }
    return current.entering.has(key) ? "entering" : undefined;
  };

  /** The fade of the row has finished. */
  const endPresence = (key: string) => {
    setMemory((previous) => {
      const entering = new Set(previous.entering);
      entering.delete(key);
      return {
        ...previous,
        entering,
        rows: previous.rows.filter((row) => !(row.leaving && row.key === key)),
      };
    });
  };

  return { rows, presenceOf, endPresence };
}
