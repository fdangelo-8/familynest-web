"use client";

import { useState } from "react";

/** A row that fades out before leaving, or fades in when it comes back. */
export type RowPresence = "entering" | "leaving";

type Ghost<T> = { key: string; item: T; index: number };

type Memory<T> = {
  items: readonly T[];
  keys: readonly string[];
  /** Rows no longer in `items`, still drawn while they fade out */
  ghosts: ReadonlyArray<Ghost<T>>;
  /** Keys removed at some point: they fade in if they come back */
  gone: ReadonlySet<string>;
  entering: ReadonlySet<string>;
};

function sameItems<T>(a: readonly T[], b: readonly T[]) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

function follow<T>(
  memory: Memory<T>,
  items: readonly T[],
  keys: readonly string[],
): Memory<T> {
  const present = new Set(keys);
  const removed = memory.items.flatMap((item, index) => {
    const key = memory.keys[index]!;
    return present.has(key) ? [] : [{ key, item, index }];
  });
  const gone = new Set(memory.gone);
  const entering = new Set(
    [...memory.entering].filter((key) => present.has(key)),
  );
  for (const { key } of removed) gone.add(key);
  for (const key of keys) {
    if (gone.delete(key)) entering.add(key);
  }
  return {
    items,
    keys,
    ghosts: [
      ...memory.ghosts.filter((ghost) => !present.has(ghost.key)),
      ...removed,
    ],
    gone,
    entering,
  };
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
    keys: items.map(getKey),
    ghosts: [],
    gone: new Set(),
    entering: new Set(),
  }));

  // Adjusted during the render, so the removed row is never unmounted.
  let current = memory;
  if (!sameItems(memory.items, items)) {
    current = follow(memory, items, items.map(getKey));
    setMemory(current);
  }

  const rows = [...items];
  for (const ghost of [...current.ghosts].sort((a, b) => a.index - b.index)) {
    rows.splice(ghost.index, 0, ghost.item);
  }

  const presenceOf = (key: string): RowPresence | undefined => {
    if (current.ghosts.some((ghost) => ghost.key === key)) return "leaving";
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
        ghosts: previous.ghosts.filter((ghost) => ghost.key !== key),
      };
    });
  };

  return { rows, presenceOf, endPresence };
}
