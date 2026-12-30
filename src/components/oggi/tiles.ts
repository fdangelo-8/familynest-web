import { editHref } from "@/components/aggiungi/coordination";
import {
  byDeadline,
  todoInfo,
  type Todo,
  type TodoMember,
} from "@/components/casa-da-fare/model";
import type { WeekPerson } from "@/components/settimana/model";
import type { AvatarStackPerson } from "@/components/ui/AvatarStack/AvatarStack";
import { formatWeekdayShortLower } from "@/lib/datetime";
import { plural, t } from "@/lib/i18n";
import type { Lens } from "@/lib/lens";
import { it } from "./messages/it";
import type {
  HomeTile,
  LayoutEntry,
  OpenDeadline,
  OpenShoppingItem,
  OpenTodo,
} from "./read";

/**
 * Pure rules of the boxes of the house (#534 §5, A1b): which rows each box has
 * for the lens, how many are shown, and what a checked row does to the counts.
 * No reading and no clock: `now` comes in.
 */

/** Rows shown by a box in the extended size. */
export const TILE_ROWS: Readonly<Record<HomeTile, number>> = {
  my_things: 3,
  shopping: 3,
  deadlines: 2,
};

/** Where each box leads («Altre cose», «Solo il conto»). */
export const TILE_HREF: Readonly<Record<HomeTile, string>> = {
  my_things: "/casa/da-fare",
  shopping: "/casa/spesa",
  deadlines: "/casa/scadenze",
};

/** The kind of the «+» (`/aggiungi?tipo=`). */
const ADD_KIND: Readonly<Record<HomeTile, string>> = {
  my_things: "da-fare",
  shopping: "spesa",
  deadlines: "scadenza",
};

export type TileRow = {
  /** Server id: the key of the row and of the check (never shown) */
  id: string;
  title: string;
  /** The line under the title, if any */
  info: string | null;
  people: AvatarStackPerson[];
  /** Ids of `people`, for the copy of the phone (#1008); never shown */
  peopleIds: string[];
  /** Deadlines only: the block of the date (`mar` over `23`) */
  date: { weekday: string; day: string } | null;
  /** Where the text of the row leads */
  href: string;
};

export type TileModel = {
  key: HomeTile;
  title: string;
  /** All the open rows of the lens, in order */
  rows: TileRow[];
  addHref: string;
  addLabel: string;
  /** Where the box, or its «Altre cose», leads */
  href: string;
  /** Something can be checked in it (things to do, shopping) */
  checkable: boolean;
};

export type TileInput = {
  data: {
    todos: readonly OpenTodo[];
    shopping: readonly OpenShoppingItem[];
    deadlines: readonly OpenDeadline[];
  };
  lens: Lens;
  meId: string;
  members: readonly WeekPerson[];
  now: Date;
};

function peopleOf(
  ids: readonly string[],
  members: ReadonlyMap<string, WeekPerson>,
): AvatarStackPerson[] {
  return ids.flatMap((id) => {
    const person = members.get(id);
    return person
      ? [
          {
            name: person.name,
            color: person.color,
            initials: person.initials,
          },
        ]
      : [];
  });
}

/** Things to do that count for the lens: mine, or all the shared ones. */
function todosOfLens(
  todos: readonly OpenTodo[],
  lens: Lens,
  meId: string,
): OpenTodo[] {
  return todos.filter((todo) =>
    lens === "io"
      ? todo.isPrivate
        ? todo.createdById === meId
        : todo.assigneeIds.includes(meId)
      : !todo.isPrivate,
  );
}

function deadlineInfo(deadline: OpenDeadline): string | null {
  switch (deadline.recurrence) {
    case "monthly":
      return it.deadlineMonthly;
    case "every_3_months":
      return it.deadlineEvery3Months;
    case "every_6_months":
      return it.deadlineEvery6Months;
    case "yearly":
      return it.deadlineYearly;
    case "every_n_days":
      return deadline.intervalDays
        ? plural(it.deadlineEveryDays, deadline.intervalDays)
        : null;
    default:
      return null;
  }
}

function asTodo(todo: OpenTodo): Todo {
  return {
    key: todo.id,
    id: todo.id,
    title: todo.title,
    assigneeId: todo.assigneeIds[0] ?? null,
    forId: todo.forId,
    dueDate: todo.dueDate,
    isPrivate: todo.isPrivate,
    doneAt: null,
    doneSortAt: null,
    doneById: null,
    createdAt: todo.createdAt,
  };
}

/** The three boxes with all their open rows for the lens. */
export function buildTiles(input: TileInput): Record<HomeTile, TileModel> {
  const { data, lens, meId, members, now } = input;
  const byId = new Map<string, WeekPerson>();
  const todoMembers = new Map<string, TodoMember>();
  for (const member of members) {
    byId.set(member.id, member);
    todoMembers.set(member.id, member);
  }

  const todoRows = todosOfLens(data.todos, lens, meId)
    .map((todo) => ({ source: todo, todo: asTodo(todo) }))
    .sort((a, b) => byDeadline(a.todo, b.todo))
    .map(({ source, todo }): TileRow => {
      const info = todoInfo(todo, {
        shownOpen: true,
        now,
        membersById: todoMembers,
      });
      return {
        id: source.id,
        title: source.title,
        info: info ? info.text : null,
        people: peopleOf(source.assigneeIds, byId),
        peopleIds: source.assigneeIds.filter((id) => byId.has(id)),
        date: null,
        href: editHref("da-fare", source.id),
      };
    });

  const shoppingRows = data.shopping.map((item): TileRow => ({
    id: item.id,
    title: item.name,
    info: item.quantity,
    people: peopleOf(item.assigneeIds, byId),
    peopleIds: item.assigneeIds.filter((id) => byId.has(id)),
    date: null,
    href: editHref("spesa", item.id),
  }));

  const deadlineRows = data.deadlines
    .filter((deadline) => lens === "io" || !deadline.isPrivate)
    .map((deadline): TileRow => {
      const who = deadline.forId ?? deadline.assigneeIds[0] ?? null;
      return {
        id: deadline.id,
        title: deadline.title,
        info: deadlineInfo(deadline),
        people: who ? peopleOf([who], byId) : [],
        peopleIds: who && byId.has(who) ? [who] : [],
        date: {
          weekday: formatWeekdayShortLower(deadline.dueDate),
          day: String(Number(deadline.dueDate.slice(8, 10))),
        },
        href: TILE_HREF.deadlines,
      };
    });

  return {
    my_things: tileModel(
      "my_things",
      lens === "io" ? it.tileMine : it.tileHouse,
      todoRows,
    ),
    shopping: tileModel("shopping", it.tileShopping, shoppingRows),
    deadlines: tileModel("deadlines", it.tileDeadlines, deadlineRows),
  };
}

/** A box of the house with its links: only the deadlines cannot be checked. */
export function tileModel(
  key: HomeTile,
  title: string,
  rows: TileRow[],
): TileModel {
  return {
    key,
    title,
    rows,
    addHref: `/aggiungi?tipo=${ADD_KIND[key]}`,
    addLabel: t(it.tileAdd, { title }),
    href: TILE_HREF[key],
    checkable: key !== "deadlines",
  };
}

/** A box with nothing to say is not drawn. */
export function isEmptyTile(
  view: TileView,
  size: LayoutEntry["size"],
): boolean {
  return size === "count_only"
    ? view.count === 0
    : view.count === 0 && view.shown.length === 0;
}

/** How a row that was just checked stands: barred (waiting) or gone. */
export type CheckMark = "barred" | "gone";

/**
 * A row checked in this page. The row itself is kept: a reading that arrives
 * while the message is open no longer has it, and it must stay barred until
 * the message closes.
 */
export type Mark = {
  tile: HomeTile;
  mark: CheckMark;
  row: TileRow;
  /** Where the row was in the list of its box */
  index: number;
};

/** The keys of the checks: a thing to do and a thing to buy never clash. */
export function markKey(tile: HomeTile, id: string): string {
  return `${tile}|${id}`;
}

export type ShownRow = TileRow & { barred: boolean };

export type TileView = {
  tile: TileModel;
  /** Open rows: what the title and the top count say */
  count: number;
  /** The rows drawn, in the extended size (barred ones stay where they were) */
  shown: ShownRow[];
  /** Open rows not drawn: «Altre {k} cose» */
  more: number;
};

/**
 * What a box draws, given the rows already checked here. A barred row stays
 * where it was and does not count; a gone one is out. The count of «Altre»
 * is the open rows that are not on screen.
 */
export function viewOfTile(
  tile: TileModel,
  marks: ReadonlyMap<string, Mark>,
): TileView {
  const markOf = (row: TileRow) => marks.get(markKey(tile.key, row.id))?.mark;
  const open = tile.rows.filter((row) => markOf(row) === undefined);
  const visible = tile.rows.filter((row) => markOf(row) !== "gone");
  // A barred row that the reading no longer has goes back where it was.
  const known = new Set(tile.rows.map((row) => row.id));
  for (const mark of marks.values()) {
    if (mark.tile === tile.key && mark.mark === "barred") {
      if (!known.has(mark.row.id)) {
        visible.splice(Math.min(mark.index, visible.length), 0, mark.row);
      }
    }
  }
  const shown = visible
    .slice(0, TILE_ROWS[tile.key])
    .map((row): ShownRow => ({ ...row, barred: markOf(row) === "barred" }));
  const shownOpen = shown.filter((row) => !row.barred).length;
  return { tile, count: open.length, shown, more: open.length - shownOpen };
}

/** «2 da fare» for the box of the things to do, the bare number for the others. */
export function countText(tile: HomeTile, count: number): string {
  return tile === "my_things"
    ? t(it.tileTodoCount, { count: String(count) })
    : String(count);
}

/** «Altre 3 cose» / «Un'altra cosa». */
export function moreText(more: number): string {
  return plural(it.tileMore, more);
}

/** The boxes in the order of the layout, the disabled ones left out. */
export function enabledTiles(layout: readonly LayoutEntry[]): LayoutEntry[] {
  return layout.filter((entry) => entry.enabled && entry.tile !== "day");
}
