import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import {
  addDaysToDayKey,
  calendarDaysUntil,
  formatDayNumber,
  formatDeadline,
  formatPastDay,
  formatTime,
  formatWeekdayLower,
  getWeekStart,
  getWeekStartKey,
  startOfDay,
  toDayKey,
} from "@/lib/datetime";
import { capitalize, compareText, formatList, plural, t } from "@/lib/i18n";
import { withPendingInfo } from "@/lib/casa-info";
import { it } from "./messages/it";

/** A thing to do, as Oggi shows it (one person at most). */
export type Todo = {
  /** Stable React key: the server id, or the temporary id of a new thing */
  key: string;
  /** Server id (a temporary `tmp-` id until the insert is confirmed) */
  id: string;
  title: string;
  /** The first person who takes care of it */
  assigneeId: string | null;
  /** «Per chi è» */
  forId: string | null;
  /** `YYYY-MM-DD`, a day without time */
  dueDate: string | null;
  isPrivate: boolean;
  /** null = still to do */
  doneAt: string | null;
  /** When it was done, kept while the row waits to leave «Fatte» (ordering) */
  doneSortAt: string | null;
  doneById: string | null;
  createdAt: string;
};

/** A thing to do, as the page of Casa shows it: with all its people. */
export type PageTodo = Todo & {
  /** «Chi se ne occupa»: nobody, one person or more */
  assigneeIds: string[];
};

export type TodoMember = {
  id: string;
  name: string;
  color: MemberColor;
  kind: "adult" | "child" | "pet";
};

/** The view chosen in the page: «Per persona» or «Per scadenza» */
export type TodoView = "persona" | "scadenza";

/** Deadlines up to today + 3 days were red (Oggi still uses it). */
const URGENT_DAYS = 3;
/** Under this a thing is «adesso» */
const NOW_MS = 60 * 1000;

function timeValue(value: string | null): number {
  const parsed = value ? Date.parse(value) : 0;
  return Number.isNaN(parsed) ? 0 : parsed;
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Oldest first, then by id so the order never jumps. */
function byCreation(a: Todo, b: Todo): number {
  return (
    timeValue(a.createdAt) - timeValue(b.createdAt) ||
    compareStrings(a.id, b.id)
  );
}

/** Earliest deadline first (overdue on top); no date goes last. */
export function byDeadline(a: Todo, b: Todo): number {
  if (a.dueDate !== b.dueDate) {
    if (a.dueDate === null) return 1;
    if (b.dueDate === null) return -1;
    return compareStrings(a.dueDate, b.dueDate);
  }
  return byCreation(a, b);
}

/** «Fatte questa settimana»: the first one done on top. */
function byFirstDone(a: Todo, b: Todo): number {
  return (
    timeValue(a.doneSortAt) - timeValue(b.doneSortAt) ||
    compareStrings(a.id, b.id)
  );
}

/**
 * A row that was just toggled (`settling`) stays in the group it was in until
 * it settles: «shown open» = not done XOR settling.
 */
export function isShownOpen(
  todo: Todo,
  settling: ReadonlySet<string>,
): boolean {
  return (todo.doneAt === null) !== settling.has(todo.key);
}

export type GroupKind = "person" | "anyone" | "thisWeek" | "later";

export type OpenGroup = {
  /** Stable key of the group (`person:<id>`, `anyone`, `thisWeek`, `later`) */
  key: string;
  kind: GroupKind;
  /** The person of a `person` group */
  member: TodoMember | null;
  rows: PageTodo[];
};

export type TodoLayout = {
  groups: OpenGroup[];
  /** «Fatte questa settimana», the first one done on top */
  done: PageTodo[];
  /** The things shown as open, each counted once */
  openCount: number;
};

/** Is the day of this thing before today? */
export function isOverdue(todo: Todo, now: Date): boolean {
  return todo.dueDate !== null && todo.dueDate < toDayKey(now);
}

/**
 * What the page draws: the open things in groups (one per person, or this
 * week and later) and the things done since Monday of this week. A thing with
 * more people is in the group of each one.
 */
export function buildLayout(
  todos: ReadonlyArray<PageTodo>,
  options: {
    view: TodoView;
    settling: ReadonlySet<string>;
    members: ReadonlyArray<TodoMember>;
    now: Date;
  },
): TodoLayout {
  const { view, settling, members, now } = options;
  const open: PageTodo[] = [];
  const done: PageTodo[] = [];
  const weekStart = getWeekStart(now).getTime();
  for (const todo of todos) {
    if (isShownOpen(todo, settling)) open.push(todo);
    else if (timeValue(todo.doneSortAt) >= weekStart) done.push(todo);
  }
  done.sort(byFirstDone);

  const groups: OpenGroup[] = [];
  if (view === "persona") {
    const people = members
      .filter((member) => member.kind !== "pet")
      .sort((a, b) => compareText(a.name, b.name));
    const byPerson = new Map<string, PageTodo[]>(
      people.map((member) => [member.id, []]),
    );
    const anyone: PageTodo[] = [];
    for (const todo of open) {
      const carers = todo.assigneeIds.filter((id) => byPerson.has(id));
      if (carers.length === 0) anyone.push(todo);
      for (const id of carers) byPerson.get(id)?.push(todo);
    }
    for (const member of people) {
      const rows = byPerson.get(member.id) ?? [];
      if (rows.length === 0) continue;
      rows.sort(byDeadline);
      groups.push({
        key: `person:${member.id}`,
        kind: "person",
        member,
        rows,
      });
    }
    if (anyone.length > 0) {
      anyone.sort(byDeadline);
      groups.push({
        key: "anyone",
        kind: "anyone",
        member: null,
        rows: anyone,
      });
    }
  } else {
    const weekEnd = addDaysToDayKey(getWeekStartKey(toDayKey(now)), 6);
    const thisWeek = open.filter(
      (todo) => todo.dueDate !== null && todo.dueDate <= weekEnd,
    );
    const later = open.filter(
      (todo) => todo.dueDate === null || todo.dueDate > weekEnd,
    );
    if (thisWeek.length > 0) {
      groups.push({
        key: "thisWeek",
        kind: "thisWeek",
        member: null,
        rows: thisWeek.sort(byDeadline),
      });
    }
    if (later.length > 0) {
      groups.push({
        key: "later",
        kind: "later",
        member: null,
        rows: later.sort(byDeadline),
      });
    }
  }
  return { groups, done, openCount: open.length };
}

/** Things still to do (what the switcher and the title count). */
export function countOpen(todos: ReadonlyArray<Todo>): number {
  return todos.filter((todo) => todo.doneAt === null).length;
}

/** «ieri», «lunedì» or «il 15 ottobre»: how a day gone reads after «Scaduta». */
function overdueWhen(dueDate: string, now: Date): string {
  const days = -calendarDaysUntil(startOfDay(dueDate), now);
  if (days === 1) return it.info.yesterday;
  if (days < 7) return formatWeekdayLower(dueDate);
  return formatPastDay(startOfDay(dueDate), now);
}

export type RowInfo = { text: string | undefined; urgent: boolean };

/**
 * The line under the title of a row. Open: «Per Tommaso · entro sabato»,
 * «Scaduta ieri» (red, only for what is late), «Chi la fa la spunta» in the
 * group of nobody. Done: «Fatta da Laura alle 9:30», «Fatta da te, ieri».
 * `pending`: the row has not left yet (no connection).
 */
export function rowInfo(
  todo: PageTodo,
  options: {
    shownOpen: boolean;
    groupKind: GroupKind;
    now: Date;
    membersById: ReadonlyMap<string, TodoMember>;
    meMemberId: string | null;
    pending: boolean;
  },
): RowInfo {
  const { shownOpen, groupKind, now, membersById, meMemberId, pending } =
    options;
  const parts: string[] = [];
  if (!shownOpen && todo.doneSortAt) {
    if (pending) {
      parts.push(it.info.doneByYou);
    } else {
      const by = todo.doneById ? membersById.get(todo.doneById) : undefined;
      const mine = todo.doneById !== null && todo.doneById === meMemberId;
      const name = by?.name;
      const doneKey = toDayKey(todo.doneSortAt);
      const todayKey = toDayKey(now);
      if (doneKey === todayKey) {
        // «adesso» only for you, or for someone who is no longer in the Nest
        if (
          timeValue(todo.doneSortAt) > now.getTime() - NOW_MS &&
          (mine || !name)
        ) {
          parts.push(mine ? it.info.doneByYouNow : it.info.doneNow);
        } else {
          const time = formatTime(todo.doneSortAt);
          parts.push(
            mine
              ? t(it.info.doneTodayByYou, { time })
              : name
                ? t(it.info.doneToday, { name, time })
                : t(it.info.doneTodayAlone, { time }),
          );
        }
      } else {
        const day =
          doneKey === addDaysToDayKey(todayKey, -1)
            ? it.info.yesterday
            : formatWeekdayLower(doneKey);
        parts.push(
          mine
            ? t(it.info.doneDayByYou, { day })
            : name
              ? t(it.info.doneDay, { name, day })
              : t(it.info.doneDayAlone, { day }),
        );
      }
    }
    if (todo.isPrivate) parts.push(it.info.private);
    return { text: withPendingInfo(parts.join(" · "), pending), urgent: false };
  }

  const forMember = todo.forId ? membersById.get(todo.forId) : undefined;
  if (forMember) parts.push(t(it.info.forWho, { name: forMember.name }));
  const overdue = isOverdue(todo, now);
  if (todo.dueDate) {
    parts.push(
      overdue
        ? t(it.info.overdue, { when: overdueWhen(todo.dueDate, now) })
        : formatDeadline(startOfDay(todo.dueDate), now, {
            capitalized: false,
          }),
    );
  }
  if (todo.isPrivate) parts.push(it.info.private);
  if (groupKind === "anyone") parts.push(it.info.anyone);
  const text = parts.length > 0 ? capitalize(parts.join(" · ")) : undefined;
  return { text: withPendingInfo(text, pending), urgent: overdue };
}

/** «, tocca a Laura» / «, toccano a Laura e Marco»: read after the title. */
export function hiddenCarers(names: readonly string[]): string | undefined {
  if (names.length === 0) return undefined;
  return t(names.length === 1 ? it.hidden.oneCarer : it.hidden.manyCarers, {
    names: formatList(names),
  });
}

/** «6 aperte» / «1 aperta» (computer: title and entry of Casa). */
export function openCountText(count: number): string {
  return plural(it.countDesktop, count);
}

/** `oggi`, `ieri`, or `sabato 17` (the old line, used by Oggi). */
function formatDoneWhen(doneAt: string, now: Date): string {
  const doneKey = toDayKey(doneAt);
  const todayKey = toDayKey(now);
  if (doneKey === todayKey) return it.oldInfo.today;
  if (doneKey === addDaysToDayKey(todayKey, -1)) return it.oldInfo.yesterday;
  return formatDayNumber(doneAt, { capitalized: false });
}

export type TodoInfo = { text: string; urgent: boolean };

/**
 * The old line under the title, still used by Oggi: «Per Sofia, entro
 * venerdì, solo tu». Red (`urgent`) for a thing due up to today + 3 days.
 */
export function todoInfo(
  todo: Todo,
  options: {
    shownOpen: boolean;
    now: Date;
    membersById: ReadonlyMap<string, TodoMember>;
  },
): TodoInfo | null {
  const { shownOpen, now, membersById } = options;
  const parts: string[] = [];
  if (!shownOpen && todo.doneSortAt) {
    const doneBy = todo.doneById ? membersById.get(todo.doneById) : undefined;
    const when = formatDoneWhen(todo.doneSortAt, now);
    parts.push(
      doneBy
        ? t(it.oldInfo.doneBy, { name: doneBy.name, when })
        : t(it.oldInfo.done, { when }),
    );
    if (todo.isPrivate) parts.push(it.oldInfo.private);
    return { text: parts.join(", "), urgent: false };
  }
  const forMember = todo.forId ? membersById.get(todo.forId) : undefined;
  if (forMember) parts.push(t(it.oldInfo.forWho, { name: forMember.name }));
  if (todo.dueDate) {
    parts.push(
      formatDeadline(startOfDay(todo.dueDate), now, { capitalized: false }),
    );
  }
  if (todo.isPrivate) parts.push(it.oldInfo.private);
  if (parts.length === 0) return null;
  const urgent =
    todo.doneAt === null &&
    todo.dueDate !== null &&
    todo.dueDate <= addDaysToDayKey(toDayKey(now), URGENT_DAYS);
  return { text: capitalize(parts.join(", ")), urgent };
}
