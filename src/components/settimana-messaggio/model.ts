import {
  joinNames,
  startInDay,
  type KeyedEvent,
  type KeyedFullEvent,
  type Member,
} from "@/components/calendario/model";
import { touchesDay } from "@/lib/calendar";
import {
  addDaysToDayKey,
  formatDayRange,
  formatShortWeekday,
  formatWeekdayLower,
  getWeekDays,
  startOfDay,
  toTimeFieldValue,
  type CalendarDay,
} from "@/lib/datetime";
import { capitalize, t, toLower } from "@/lib/i18n";
import { it } from "./messages/it";

/**
 * The message of the week for WhatsApp (#537, §5): which events go in, how the
 * text is written and the lines of the page. Pure: no reading, no clock. Only
 * events seen by the whole Nest (`household`) get in, never a masked row, a
 * private one or one of «Solo alcune persone», not even the reader's own.
 */

export type MessageOptions = {
  /** The events with at least one child among the people */
  kids: boolean;
  /** The part `. Porta …, riprende …` */
  rides: boolean;
  /** The section «Da decidere» */
  undecided: boolean;
  /** The other events of the Nest (adults, animals, nobody) */
  house: boolean;
};

export const DEFAULT_OPTIONS: MessageOptions = {
  kids: true,
  rides: true,
  undecided: true,
  house: false,
};

/** A piece of a line: bold or plain. In the copied text bold is `*…*`. */
export type Segment = { text: string; bold: boolean };
export type MessageLine = Segment[];

export type WeekMessage = {
  /** The text that is copied and sent, with `*…*` for bold */
  text: string;
  /** The same text as lines of segments, for the box of the page */
  lines: MessageLine[];
  /** Nothing to say this week with these choices */
  isEmpty: boolean;
};

/** The first letter in small, unless the first word is the name of a person of the Nest. */
export function lowerFirst(title: string, names: readonly string[]): string {
  const firstWord = title.trim().split(/\s+/)[0] ?? "";
  if (names.some((name) => toLower(name) === toLower(firstWord))) return title;
  const [first = "", ...rest] = Array.from(title);
  return toLower(first) + rest.join("");
}

function hasChild(event: KeyedFullEvent, members: readonly Member[]): boolean {
  return members.some(
    (member) => member.kind === "child" && event.memberIds.includes(member.id),
  );
}

/** The events that get in, from the toggles. */
export function includedEvents(
  events: readonly KeyedEvent[],
  members: readonly Member[],
  options: MessageOptions,
): KeyedFullEvent[] {
  const result: KeyedFullEvent[] = [];
  for (const event of events) {
    if (event.masked || event.visibility !== "household") continue;
    const full = event as KeyedFullEvent;
    const forKids = hasChild(full, members);
    if ((forKids && options.kids) || (!forKids && options.house)) {
      result.push(full);
    }
  }
  return result;
}

function nameOf(members: readonly Member[], id: string | null | undefined) {
  if (!id) return null;
  return members.find((member) => member.id === id)?.name ?? null;
}

/** `Porta Laura`, `Porta Laura, riprende Marco`, `Riprende Marco`; empty if no one is decided. */
function rideText(event: KeyedFullEvent, members: readonly Member[]): string {
  const escort = nameOf(members, event.escortMemberId);
  const pickup = nameOf(members, event.pickupMemberId);
  if (escort && pickup) {
    return `${t(it.escorts, { name: escort })}${it.comma}${t(it.picksUp, { name: pickup })}`;
  }
  if (escort) return t(it.escorts, { name: escort });
  if (pickup) return t(it.picksUpFirst, { name: pickup });
  return "";
}

/** The day a row of the message sits on: the day it starts, or the first of the week. */
function dayOf(
  event: KeyedFullEvent,
  days: readonly CalendarDay[],
): CalendarDay | undefined {
  return days.find((day) => touchesDay(event, day));
}

/** The people of a «Da decidere» line: the children, else the people, else nobody. */
function undecidedPeople(
  event: KeyedFullEvent,
  members: readonly Member[],
): string {
  const inEvent = members.filter((member) =>
    event.memberIds.includes(member.id),
  );
  const children = inEvent.filter((member) => member.kind === "child");
  const chosen = children.length > 0 ? children : inEvent;
  return joinNames(chosen.map((member) => member.name));
}

export function buildMessage(input: {
  nestName: string;
  weekKey: string;
  events: readonly KeyedEvent[];
  members: readonly Member[];
  options: MessageOptions;
}): WeekMessage {
  const { nestName, weekKey, events, members, options } = input;
  const days = getWeekDays(weekKey);
  const names = members.map((member) => member.name);
  const range = formatDayRange(
    startOfDay(weekKey),
    startOfDay(addDaysToDayKey(weekKey, 6)),
  );
  const included = includedEvents(events, members, options);

  const lines: MessageLine[] = [
    [{ text: t(it.heading, { nest: nestName }), bold: true }],
    [{ text: range, bold: false }],
    [],
  ];

  const sections: MessageLine[] = [];
  const undecidedLines: string[] = [];
  for (const day of days) {
    const items = included.filter((event) => dayOf(event, days) === day);
    if (items.length === 0) continue;
    const parts = items.map((event) => {
      const time = event.allDay
        ? it.allDay
        : toTimeFieldValue(startInDay(event, day));
      const title = lowerFirst(event.title, names);
      const item = t(it.dayLine, { time, title });
      const ride = options.rides ? rideText(event, members) : "";
      if (options.undecided) {
        const lead =
          event.escortUndecided && event.pickupUndecided
            ? it.undecidedBoth
            : event.escortUndecided
              ? it.undecidedEscort
              : event.pickupUndecided
                ? it.undecidedPickup
                : "";
        if (lead) {
          const people = undecidedPeople(event, members);
          undecidedLines.push(
            t(it.undecidedLine, {
              lead: people ? `${lead} ${people}` : lead,
              day: formatWeekdayLower(day.key),
              time,
              title,
            }),
          );
        }
      }
      return ride ? t(it.withRide, { item, ride }) : item;
    });
    sections.push([
      {
        text: `${formatShortWeekday(day.start)} ${Number(day.key.slice(8, 10))}`,
        bold: true,
      },
      { text: `${it.separator}${parts.join(it.separator)}`, bold: false },
    ]);
  }

  const isEmpty = sections.length === 0;
  if (isEmpty) {
    lines.push([{ text: it.nothingInProgram, bold: false }]);
  } else {
    lines.push(...sections);
    if (undecidedLines.length > 0) {
      lines.push([]);
      lines.push([{ text: it.undecidedHeading, bold: true }]);
      for (const line of undecidedLines) {
        lines.push([{ text: line, bold: false }]);
      }
    }
  }

  const text = lines
    .map((line) =>
      line
        .map((segment) => (segment.bold ? `*${segment.text}*` : segment.text))
        .join(""),
    )
    .join("\n");
  return { text, lines, isEmpty };
}

/* ---------- Which week ---------- */

export type WeekChoice = { weekKey: string; label: string };

/**
 * The weeks the sheet «Quale settimana» offers: the one the page opened on,
 * this one and the next, with no repeats, in order of time.
 */
export function weekChoices(input: {
  startKey: string;
  currentKey: string;
}): WeekChoice[] {
  const { startKey, currentKey } = input;
  const nextKey = addDaysToDayKey(currentKey, 7);
  const keys = [...new Set([startKey, currentKey, nextKey])].sort();
  return keys.map((weekKey) => {
    const range = formatDayRange(
      startOfDay(weekKey),
      startOfDay(addDaysToDayKey(weekKey, 6)),
    );
    const label =
      weekKey === currentKey
        ? t(it.thisWeek, { range })
        : weekKey === nextKey
          ? t(it.nextWeek, { range })
          : t(it.otherWeek, { range });
    return { weekKey, label };
  });
}

/** `Impegni dei figli, viaggi, da decidere`, or `Niente`. */
export function optionsSummary(options: MessageOptions): string {
  const parts = [
    options.kids ? it.partKids : null,
    options.rides ? it.partRides : null,
    options.undecided ? it.partUndecided : null,
    options.house ? it.partHouse : null,
  ].filter((part): part is string => part !== null);
  return parts.length === 0
    ? it.nothingChosen
    : capitalize(parts.join(it.partsSeparator));
}
