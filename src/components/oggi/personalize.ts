import { t } from "@/lib/i18n";
import type { Lens } from "@/lib/lens";
import { it } from "./messages/it";
import type {
  HomeTile,
  DeadlineCountRow,
  LayoutEntry,
  TileSize,
  TodoCountRow,
} from "./read";
import { countTodos } from "./model";

/**
 * Pure rules of «Personalizza Oggi» (#534 §6, A1b): the order of the places,
 * the texts of the rows and the lists sent to `set_today_layout`.
 */

export const TILE_TITLE: Readonly<Record<HomeTile, string>> = {
  my_things: it.tileMine,
  shopping: it.tileShopping,
  deadlines: it.tileDeadlines,
};

/** The line under the name of a box, in «Personalizza Oggi». */
export const TILE_HINT: Readonly<Record<HomeTile, string>> = {
  my_things: it.tileHintMine,
  shopping: it.tileHintShopping,
  deadlines: it.tileHintDeadlines,
};

const TILE_ROWS_TEXT: Readonly<Record<HomeTile, string>> = {
  my_things: it.sheetRowsMine,
  shopping: it.sheetRowsShopping,
  deadlines: it.sheetRowsDeadlines,
};

export function sizeText(size: TileSize): string {
  return size === "count_only" ? it.sizeCountOnly : it.sizeExpanded;
}

/** The line under «Esteso» in the sheet of the size. */
export function expandedLine(tile: HomeTile): string {
  return t(it.sheetExpandedLine, { rows: TILE_ROWS_TEXT[tile] });
}

/** The line under «Solo il conto»: `Una riga: «Scadenze · 2».` */
export function countLine(tile: HomeTile, count: number): string {
  return t(it.sheetCountLine, { title: TILE_TITLE[tile], count });
}

/** The count of a box as the person sees it (for the line of the sheet). */
export function tileCount(
  tile: HomeTile,
  numbers: {
    todos: readonly TodoCountRow[];
    shoppingCount: number;
    deadlines: readonly DeadlineCountRow[];
    lens: Lens;
    meId: string;
  },
): number {
  if (tile === "my_things") {
    return countTodos(numbers.todos, numbers.lens, numbers.meId);
  }
  if (tile === "shopping") return numbers.shoppingCount;
  return numbers.deadlines.filter(
    (deadline) => numbers.lens === "io" || !deadline.isPrivate,
  ).length;
}

/** The places in Oggi: «La giornata» first, then the boxes that are on. */
export function inToday(layout: readonly LayoutEntry[]): LayoutEntry[] {
  return layout.filter((entry) => entry.enabled);
}

/** The boxes that are off, in the order they are kept. */
export function outOfToday(layout: readonly LayoutEntry[]): LayoutEntry[] {
  return layout.filter((entry) => !entry.enabled);
}

/** The tiles in their order, as a list of keys (to compare two orders). */
export function orderOf(layout: readonly LayoutEntry[]): string {
  return inToday(layout)
    .map((entry) => entry.tile)
    .join(",");
}

/**
 * Moves a box to a place of the list «In Oggi» (0 is «La giornata», which
 * never moves: the first place a box can take is 1).
 */
export function moveEntry(
  layout: readonly LayoutEntry[],
  tile: HomeTile,
  toIndex: number,
): LayoutEntry[] {
  const on = inToday(layout);
  const from = on.findIndex((entry) => entry.tile === tile);
  if (from < 1) return [...layout];
  const target = Math.min(Math.max(toIndex, 1), on.length - 1);
  if (target === from) return [...layout];
  const next = [...on];
  const [moved] = next.splice(from, 1);
  if (!moved) return [...layout];
  next.splice(target, 0, moved);
  return [...next, ...outOfToday(layout)];
}

/** Turns a box on (at the end of «In Oggi») or off (first of «Non in Oggi»). */
export function setEnabled(
  layout: readonly LayoutEntry[],
  tile: HomeTile,
  enabled: boolean,
  size?: TileSize,
): LayoutEntry[] {
  const entry = layout.find((item) => item.tile === tile);
  if (!entry || entry.tile === "day") return [...layout];
  const others = layout.filter((item) => item.tile !== tile);
  const changed: LayoutEntry = {
    ...entry,
    enabled,
    size: size ?? entry.size,
  };
  // On: last of «In Oggi». Off: first of «Non in Oggi». Either way it stands
  // between the two groups.
  return [...inToday(others), changed, ...outOfToday(others)];
}

/** Changes the size of a box without moving it. */
export function setSize(
  layout: readonly LayoutEntry[],
  tile: HomeTile,
  size: TileSize,
): LayoutEntry[] {
  return layout.map((entry) =>
    entry.tile === tile ? { ...entry, size } : entry,
  );
}

/** The two lists of `set_today_layout`: the boxes that are on, in order. */
export function layoutArgs(layout: readonly LayoutEntry[]): {
  p_tiles: LayoutEntry["tile"][];
  p_sizes: TileSize[];
} {
  const on = inToday(layout);
  return {
    p_tiles: on.map((entry) => entry.tile),
    p_sizes: on.map((entry) =>
      entry.tile === "day" ? "expanded" : entry.size,
    ),
  };
}

/** `{title} preso, posto 3 di 4` and the other lines of the live region. */
export function placeText(
  template: string,
  title: string,
  index: number,
  total: number,
): string {
  return t(template, { title, place: index + 1, total });
}
