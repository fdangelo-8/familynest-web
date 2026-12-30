import type { IconName } from "@/components/ui/Icon/Icon";
import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import { formatBusyLabel } from "@/lib/calendar";
import {
  addDaysToDayKey,
  dayAndMonth,
  daysUntilDay,
  formatDaysUntil,
  formatDeadline,
  formatFieldDay,
  formatShortWeekday,
  formatTime,
  formatTimeRange,
  isUrgent,
  startOfDay,
  toDayKey,
} from "@/lib/datetime";
import { plural, t } from "@/lib/i18n";
import {
  SEARCH_KINDS,
  eventHitHref,
  type SearchHit,
  type SearchKind,
} from "@/lib/search-household";
import type { Database } from "@/types/database";
import { highlightParts, type TitlePart } from "./highlight";
import { it } from "./messages/it";
import { normalizeSearchText } from "./parse-query";

/** What the page knows of a member of the Nest. */
export type PersonView = {
  id: string;
  name: string;
  color: MemberColor;
  kind: Database["public"]["Enums"]["member_kind"];
};

/** The kinds of the database, and the members of the Nest found by name. */
export type RowKind = SearchKind | "person";

/** Filter chips (mobile): everything, or one kind. */
export type FilterKey = "all" | RowKind;

/** Order of the chips when there are no numbers, and at equal numbers. */
export const FILTER_ORDER: readonly FilterKey[] = [
  "all",
  "event",
  "shopping_item",
  "todo",
  "deadline",
  "person",
];

/** Order of the groups on screen. */
export const GROUP_ORDER: readonly RowKind[] = [
  "event",
  "deadline",
  "todo",
  "shopping_item",
  "person",
];

/** Where the rows that are not events lead. */
export const KIND_HREFS = {
  deadline: "/casa/scadenze",
  todo: "/casa/da-fare",
  shopping_item: "/casa/spesa",
} as const;

/** A thing to do is red up to today + 3 days: the rule of Casa · Da fare (not the 14 days of the deadlines). */
const TODO_URGENT_DAYS = 3;

/** What stands at the left of a row of the palette. */
export type RowLead =
  | { type: "day"; text: string }
  | { type: "icon"; icon: IconName }
  | { type: "person"; memberId: string };

/** Everything a row shows, ready to be drawn on mobile or in the palette. */
export type RowModel = {
  key: string;
  kind: RowKind;
  /** «Occupato» of another person: not a link, nothing but time and author */
  masked: boolean;
  /** null for the masked rows */
  href: string | null;
  lead: RowLead;
  title: TitlePart[];
  titleText: string;
  /** Second line in the palette */
  info: string | null;
  /** Second line of the page (mobile) */
  line: string | null;
  urgent: boolean;
  /** Events only: already over */
  finished: boolean;
  /** Events only: a «Solo io» the reader sees in full */
  locked: boolean;
  /** Events only: «Google», «Outlook»… for an imported event of the reader */
  sourceLabel?: string | null;
  avatarMemberId: string | null;
  /** Things to do only: what the box on mobile changes */
  todoId: string | null;
};

type BuildContext = {
  now: Date;
  /** Words looked for, to highlight in the titles */
  words: readonly string[];
  people: ReadonlyMap<string, PersonView>;
};

type EventTimes = { startsAt: string; endsAt: string; occurrenceDay: string };

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function dayLead(dayKey: string, now: Date): string {
  const days = daysUntilDay(dayKey, now);
  if (days === 0) return it.today;
  if (days >= 1 && days <= 6) return formatShortWeekday(startOfDay(dayKey));
  return String(Number(dayKey.slice(8, 10)));
}

function isFinished(times: EventTimes, now: Date): boolean {
  return Date.parse(times.endsAt) < now.getTime();
}

/** Palette: «17:00 – 18:30», with the day first when it is not in this month. */
function timeInfo(times: EventTimes, now: Date): string {
  const range = formatTimeRange(times.startsAt, times.endsAt);
  const sameMonth =
    times.occurrenceDay.slice(0, 7) === toDayKey(now).slice(0, 7);
  return sameMonth
    ? range
    : `${dayAndMonth(startOfDay(times.occurrenceDay), now)}, ${range}`;
}

/**
 * Page: «Oggi, 17:00 · Piscina comunale», «Sabato 30 ottobre · finito». An
 * event of the whole day goes from midnight to midnight (the database keeps it
 * so, and the search does not give the flag back): no time.
 */
function eventLine(
  times: EventTimes,
  location: string | null,
  now: Date,
): string {
  const today = toDayKey(now);
  const day =
    times.occurrenceDay === today
      ? it.today
      : formatFieldDay(times.occurrenceDay, today);
  if (isFinished(times, now)) return `${day} · ${it.finished}`;
  const start = formatTime(times.startsAt);
  const allDay = start === "0:00" && formatTime(times.endsAt) === "0:00";
  const head = allDay ? day : `${day}, ${start}`;
  return location ? `${head} · ${location}` : head;
}

function withFinished(info: string, finished: boolean): string {
  return finished ? `${info} · ${it.finished}` : info;
}

function buildRow(
  hit: SearchHit,
  index: number,
  context: BuildContext,
): RowModel | null {
  const { now, words, people } = context;
  if (hit.kind === "event") {
    const finished = isFinished(hit, now);
    const lead: RowLead = {
      type: "day",
      text: dayLead(hit.occurrenceDay, now),
    };
    if (hit.masked) {
      const author = people.get(hit.authorMemberId);
      // Without the author's name there is nothing honest to say.
      if (!author) return null;
      const label = formatBusyLabel(author.name);
      return {
        key: `busy-${index}`,
        kind: "event",
        masked: true,
        href: null,
        lead,
        title: [{ text: label, mark: false }],
        titleText: label,
        info: withFinished(timeInfo(hit, now), finished),
        line: eventLine(hit, null, now),
        urgent: false,
        finished,
        locked: false,
        avatarMemberId: author.id,
        todoId: null,
      };
    }
    const place = hit.location ? `, ${hit.location}` : "";
    return {
      key: `event-${index}`,
      kind: "event",
      masked: false,
      href: eventHitHref(hit),
      lead,
      title: highlightParts(hit.title, words),
      titleText: hit.title,
      info: withFinished(`${timeInfo(hit, now)}${place}`, finished),
      line: eventLine(hit, hit.location, now),
      urgent: false,
      finished,
      locked: hit.visibility === "private",
      sourceLabel: hit.sourceLabel ?? null,
      avatarMemberId: hit.memberIds[0] ?? hit.authorMemberId,
      todoId: null,
    };
  }

  if (hit.kind === "deadline") {
    const days = hit.dueDate ? daysUntilDay(hit.dueDate, now) : null;
    const parts: string[] = [];
    if (hit.dueDate) {
      parts.push(
        capitalizeFirst(formatDaysUntil(startOfDay(hit.dueDate), now)),
      );
    }
    if (hit.isPrivate) parts.push(it.privateDeadline);
    const info = parts.length > 0 ? parts.join(", ") : null;
    return {
      key: `deadline-${index}`,
      kind: "deadline",
      masked: false,
      href: KIND_HREFS.deadline,
      lead: { type: "icon", icon: "file-clock" },
      title: highlightParts(hit.title, words),
      titleText: hit.title,
      info,
      line: info,
      urgent: days !== null && isUrgent(days),
      finished: false,
      locked: false,
      avatarMemberId: hit.forMemberId ?? hit.assigneeMemberId,
      todoId: null,
    };
  }

  if (hit.kind === "todo") {
    const assignee = hit.assigneeMemberId
      ? people.get(hit.assigneeMemberId)
      : undefined;
    const parts: string[] = [];
    if (assignee) parts.push(assignee.name);
    if (hit.dueDate) {
      parts.push(
        formatDeadline(startOfDay(hit.dueDate), now, { capitalized: false }),
      );
    }
    if (hit.isPrivate) parts.push(it.privateDeadline);
    const info = parts.length > 0 ? capitalizeFirst(parts.join(", ")) : null;
    return {
      key: `todo-${index}`,
      kind: "todo",
      masked: false,
      href: KIND_HREFS.todo,
      lead: { type: "icon", icon: "square-check" },
      title: highlightParts(hit.title, words),
      titleText: hit.title,
      info,
      line: info,
      urgent:
        hit.dueDate !== null &&
        hit.dueDate <= addDaysToDayKey(toDayKey(now), TODO_URGENT_DAYS),
      finished: false,
      locked: hit.isPrivate,
      avatarMemberId: hit.assigneeMemberId,
      todoId: hit.id,
    };
  }

  return {
    key: `shopping-${index}`,
    kind: "shopping_item",
    masked: false,
    href: KIND_HREFS.shopping_item,
    lead: { type: "icon", icon: "shopping-basket" },
    title: highlightParts(hit.title, words),
    titleText: hit.title,
    info: hit.quantity,
    line: hit.quantity,
    urgent: false,
    finished: false,
    locked: false,
    avatarMemberId: null,
    todoId: null,
  };
}

/**
 * The members of the Nest (adults and children, never the animals) whose name
 * holds the text typed, whatever the case and the accents.
 */
export function buildPersonRows(
  people: readonly PersonView[],
  text: string,
): RowModel[] {
  const needle = normalizeSearchText(text);
  if (needle.replace(/\s/g, "").length < 2) return [];
  return people
    .filter(
      (person) =>
        person.kind !== "pet" &&
        normalizeSearchText(person.name).includes(needle),
    )
    .map((person) => ({
      key: `person-${person.id}`,
      kind: "person" as const,
      masked: false,
      href: person.kind === "child" ? `/figli/${person.id}` : "/nest",
      lead: { type: "person" as const, memberId: person.id },
      title: highlightParts(person.name, [needle]),
      titleText: person.name,
      info: null,
      line: null,
      urgent: false,
      finished: false,
      locked: false,
      avatarMemberId: null,
      todoId: null,
    }));
}

export type RowGroups = Record<RowKind, RowModel[]>;

/** Rows of the hits, grouped by kind in the order the database gave them. */
export function buildGroups(
  hits: readonly SearchHit[],
  persons: RowModel[],
  context: BuildContext,
): RowGroups {
  const groups: RowGroups = {
    event: [],
    deadline: [],
    todo: [],
    shopping_item: [],
    person: persons,
  };
  hits.forEach((hit, index) => {
    const row = buildRow(hit, index, context);
    if (row) groups[row.kind].push(row);
  });
  return groups;
}

/** Number of rows shown for each chip («Tutto» is the sum). */
export function countRows(groups: RowGroups): Record<FilterKey, number> {
  const counts = {
    event: groups.event.length,
    deadline: groups.deadline.length,
    todo: groups.todo.length,
    shopping_item: groups.shopping_item.length,
    person: groups.person.length,
  };
  return {
    ...counts,
    all: [...SEARCH_KINDS, "person" as const].reduce(
      (sum, kind) => sum + counts[kind],
      0,
    ),
  };
}

/**
 * The chips to draw. Without numbers (`counts` null) the base order, with
 * «Persone» only if chosen. With the numbers: «Tutto», then from the highest
 * number (at equal numbers the base order); the ones at zero go, unless chosen.
 */
export function filterKeys(
  counts: Record<FilterKey, number> | null,
  chosen: FilterKey,
): FilterKey[] {
  if (!counts) {
    return FILTER_ORDER.filter((key) => key !== "person" || chosen === key);
  }
  const others = FILTER_ORDER.filter(
    (key) => key !== "all" && (counts[key] > 0 || key === chosen),
  ).sort((a, b) => counts[b] - counts[a]);
  return ["all", ...others];
}

/** The title of a group: its name with «Tutto», the count with its filter. */
export function groupTitle(
  kind: RowKind,
  filter: FilterKey,
  rows: number,
): string {
  return filter === "all" ? it.groups[kind] : plural(it.count[kind], rows);
}

/** The sentence of the hidden live region, said when the results arrive. */
export function resultsAnnouncement(
  text: string,
  total: number,
  filter: FilterKey,
): string {
  if (filter === "all") {
    return total === 0
      ? t(it.announce.none, { text })
      : plural(it.announce.results, total, { text });
  }
  const params = { text, filter: it.filters[filter] };
  return total === 0
    ? t(it.announce.noneInFilter, params)
    : plural(it.announce.resultsInFilter, total, params);
}

/** «Niente con «x»», or «Niente in Spesa con «x»» when a filter hides the rest. */
export function emptyTitle(text: string, filter: FilterKey): string {
  return filter === "all"
    ? t(it.empty.title, { text })
    : t(it.empty.titleInFilter, { text, filter: it.filters[filter] });
}
