import {
  eveningOthers,
  joinNames,
  participantsOf,
  startInDay,
  endInDay,
  titleHasName,
  type KeyedEvent,
  type KeyedFullEvent,
  type Member,
} from "@/components/calendario/model";
import { it as queueIt } from "@/components/offline/messages/it";
import type {
  DotPerson,
  EventRow,
  WeekPerson,
} from "@/components/settimana/model";
import {
  computeFreeEvenings,
  filterByLens,
  formatBusyAccessibleName,
  formatBusyLabel,
  formatEveningDay,
  formatTripPhrase,
  formatWithYou,
  openTonightWindow,
  touchesDay,
  type FreeEvening,
  type TripLeg,
} from "@/lib/calendar";
import {
  addDaysToDayKey,
  formatDayNumber,
  formatLongDay,
  formatTime,
  getCalendarDay,
  getWeekStartKey,
  toDayKey,
  type CalendarDay,
  type DayMoment,
} from "@/lib/datetime";
import { eventHref } from "@/lib/event-href";
import { plural, t } from "@/lib/i18n";
import type { Lens } from "@/lib/lens";
import { it } from "./messages/it";
import type { Household, InviteEntry, OpenTodo } from "./read";

/**
 * Pure rules of Oggi (#534, A1a): the rows of the day, the line of «adesso»,
 * the counts and the titles, «Domani», «I prossimi giorni», the starter list
 * and the sentence for who joined with an invitation. No reading and no
 * clock: the minute comes in as `nowMs`.
 */

/** At most this many rows in «Domani». */
export const TOMORROW_MAX_ROWS = 3;
/** At most this many rows in «I prossimi giorni». */
export const UPCOMING_MAX_ROWS = 6;
/** Days after today shown in «I prossimi giorni». */
export const UPCOMING_DAYS = 7;

/* ---------- Rows of a day ---------- */

export type TogetherRow = {
  kind: "insieme";
  key: string;
  time: string;
  second: string;
  dots: DotPerson[];
  /** The week of the evening, in the calendar */
  href: string;
  startMs: number;
  endMs: number;
};

export type NowRow = { kind: "adesso"; key: string; time: string };

export type DayItem = EventRow | TogetherRow | NowRow;

export type DayModel = {
  dayKey: string;
  items: DayItem[];
  /** Rows of the day: events, «Occupato» and «Liberi insieme» (no «adesso») */
  rowCount: number;
  /** Rows that start after now (an «all day» row never does) */
  remaining: number;
  /** At least one timed row has started */
  started: boolean;
};

function memberDot(person: WeekPerson): DotPerson {
  return { name: person.name, color: person.color, initials: person.initials };
}

function untilText(event: KeyedEvent, day: CalendarDay, who: string): string {
  const end = endInDay(event, day);
  // An end at midnight sharp belongs to the day that closes.
  const endsOnAnotherDay =
    toDayKey(new Date(new Date(event.endsAt).getTime() - 1)) > day.key;
  if (endsOnAnotherDay) {
    const params = {
      day: formatLongDay(event.endsAt, { capitalized: false }),
      time: formatTime(event.endsAt),
    };
    return who ? t(it.untilDayWho, { ...params, who }) : t(it.untilDay, params);
  }
  const time = formatTime(end);
  return who ? t(it.untilWho, { who, time }) : t(it.until, { time });
}

function tripLeg(
  memberId: string | null | undefined,
  undecided: boolean | undefined,
  members: readonly WeekPerson[],
  meId: string,
): TripLeg {
  if (memberId) {
    if (memberId === meId) return { kind: "me" };
    const person = members.find((member) => member.id === memberId);
    return person ? { kind: "member", name: person.name } : null;
  }
  return undecided ? { kind: "undecided" } : null;
}

/**
 * The people of a row, as its circles show them: the participants, who takes
 * them, who picks them up; for a masked row, its author.
 */
export function rowPeopleIds(
  event: KeyedEvent,
  members: readonly WeekPerson[],
): string[] {
  const known = (id: string) => members.some((member) => member.id === id);
  if (event.masked) {
    const author = event.authorMemberId;
    return author && known(author) ? [author] : [];
  }
  const full = event as KeyedFullEvent;
  const ids: string[] = [];
  for (const member of members) {
    if (full.memberIds.includes(member.id)) ids.push(member.id);
  }
  for (const id of [full.escortMemberId, full.pickupMemberId]) {
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids.filter(known);
}

function buildEventRow(input: {
  event: KeyedEvent;
  day: CalendarDay;
  members: readonly WeekPerson[];
  meId: string;
  lens: Lens;
  nowMs: number;
}): EventRow {
  const { event, day, members, meId, lens, nowMs } = input;
  const endMs = new Date(event.endsAt).getTime();
  const startMs = new Date(event.startsAt).getTime();
  const past = endMs <= nowMs;

  if (event.masked) {
    const author = members.find((member) => member.id === event.authorMemberId);
    const name = author?.name ?? "";
    return {
      kind: "event",
      key: event.key,
      masked: true,
      allDay: false,
      time: formatTime(startInDay(event, day)),
      title: formatBusyLabel(name),
      second: untilText(event, day, ""),
      sourceLabel: null,
      accessibleName: formatBusyAccessibleName(
        name,
        startInDay(event, day),
        endInDay(event, day),
      ),
      dots: author ? [memberDot(author)] : [],
      href: null,
      past,
      startMs: startInDay(event, day).getTime(),
      endMs,
      overlapped: false,
      // Oggi draws no contour: the people serve only the grouping.
      people: [],
    };
  }

  const full = event as KeyedFullEvent;
  const allDay = full.allDay === true;

  // Second line (§4): the trip; else the place; else, for «Io», until when,
  // and for «Nest» who is in it and until when.
  let second = formatTripPhrase({
    many: full.memberIds.length > 1,
    escort: tripLeg(full.escortMemberId, full.escortUndecided, members, meId),
    pickup: tripLeg(full.pickupMemberId, full.pickupUndecided, members, meId),
    escortDone: startMs <= nowMs,
    pickupDone: endMs <= nowMs,
  });
  if (!second && full.location) second = full.location;
  if (!second && !allDay) {
    if (lens === "io") {
      second = untilText(event, day, "");
    } else {
      const participants = participantsOf(full, members);
      const names = [
        ...participants.filter((member) => member.id === meId),
        ...participants.filter((member) => member.id !== meId),
      ]
        .filter((member) => !titleHasName(full.title, member.name))
        .map((member) => (member.id === meId ? it.you : member.name));
      second = untilText(event, day, joinNames(names));
    }
  }

  const dots = rowPeopleIds(event, members).flatMap((id) => {
    const person = members.find((member) => member.id === id);
    return person ? [memberDot(person)] : [];
  });

  // Still on the phone (#1199): the second line says so, no detail to open.
  const waiting = full.pendingId !== undefined;
  const time = allDay ? null : formatTime(startInDay(event, day));

  return {
    kind: "event",
    key: event.key,
    masked: false,
    allDay,
    time,
    title: full.title,
    second: waiting ? queueIt.pendingLine : second,
    sourceLabel: full.sourceLabel ?? null,
    accessibleName: waiting
      ? `${time ?? it.allDay}, ${full.title}, ${queueIt.pendingLine}`
      : null,
    pendingId: full.pendingId,
    dots,
    href: waiting ? null : eventHref(full.id, full.startsAt),
    past,
    startMs: allDay
      ? Number.NEGATIVE_INFINITY
      : startInDay(event, day).getTime(),
    endMs,
    overlapped: false,
    people: [],
  };
}

/**
 * The rows of one day for the lens. Today (`live`) also has «Liberi insieme»
 * and the line of «adesso»; the other days only the events.
 */
export function buildDay(input: {
  events: readonly KeyedEvent[];
  lens: Lens;
  meId: string;
  members: readonly WeekPerson[];
  dayKey: string;
  nowMs: number;
  live: boolean;
  /** Leave out the «Occupato» of the others (tomorrow, decision of 04/11) */
  hideBusy?: boolean;
}): DayModel {
  const { events, lens, meId, members, dayKey, nowMs, live, hideBusy } = input;
  const day = getCalendarDay(dayKey);
  const adults = members.filter((member) => member.kind === "adult");

  const shown = hideBusy ? events.filter((event) => !event.masked) : events;
  const rows = filterByLens(shown, lens, meId)
    .filter((event) => touchesDay(event, day))
    .map((event) => buildEventRow({ event, day, members, meId, lens, nowMs }));
  // «Tutto il giorno» first; the rest keeps the order of the reading.
  rows.sort((a, b) => Number(!b.allDay) - Number(!a.allDay));

  const items: DayItem[] = [...rows];
  if (live) {
    const evening: FreeEvening | null = openTonightWindow(
      adults.map((member) => member.id),
      events,
      nowMs,
    );
    if (evening) {
      const startMs = evening.start.getTime();
      let index = items.findIndex(
        (item) => item.kind === "event" && item.startMs > startMs,
      );
      if (index === -1) index = items.length;
      items.splice(index, 0, {
        kind: "insieme",
        key: `insieme-${evening.dayKey}`,
        time: formatTime(evening.start),
        second: formatWithYou(eveningOthers(adults, meId)),
        dots: adults.map(memberDot),
        href: togetherHref(evening.dayKey),
        startMs,
        endMs: evening.end.getTime(),
      });
    }
  }

  return closeDay(dayKey, items, nowMs, live);
}

/** The week of an evening free together, in the calendar. */
export function togetherHref(dayKey: string): string {
  return `/calendario?settimana=${getWeekStartKey(dayKey)}`;
}

/**
 * The rows of a day in order, made into the day: the counts and, today
 * (`live`), the line of «adesso».
 */
export function closeDay(
  dayKey: string,
  items: DayItem[],
  nowMs: number,
  live: boolean,
): DayModel {
  const timed = items.flatMap((item) =>
    item.kind === "event" && !item.allDay
      ? [item.startMs]
      : item.kind === "insieme"
        ? [item.startMs]
        : [],
  );
  const rowCount = items.length;
  const remaining = timed.filter((startMs) => startMs > nowMs).length;
  const started = timed.some((startMs) => startMs <= nowMs);

  if (live && rowCount > 0) {
    let index = items.findIndex(
      (item) =>
        (item.kind === "event" || item.kind === "insieme") &&
        item.startMs > nowMs,
    );
    if (index === -1) index = items.length;
    items.splice(index, 0, {
      kind: "adesso",
      key: `adesso-${dayKey}`,
      time: formatTime(nowMs),
    });
  }
  return { dayKey, items, rowCount, remaining, started };
}

/** `restano 2 impegni`, `2 impegni`, or nothing when no row remains (§3). */
export function dayMeta(model: DayModel): string {
  if (model.remaining === 0) return "";
  const forms = model.started ? it.dayLeft : it.dayCount;
  return plural(forms, model.remaining);
}

/** The event rows of a day (not «Liberi insieme» nor the line of «adesso»). */
export function eventRowsOf(model: DayModel): EventRow[] {
  return model.items.filter((item): item is EventRow => item.kind === "event");
}

/* ---------- Counts ---------- */

/** Things to do that count for the lens: mine, or all the shared ones. */
export function countTodos(
  todos: readonly Pick<OpenTodo, "isPrivate" | "createdById" | "assigneeIds">[],
  lens: Lens,
  meId: string,
): number {
  return todos.filter((todo) =>
    lens === "io"
      ? todo.isPrivate
        ? todo.createdById === meId
        : todo.assigneeIds.includes(meId)
      : !todo.isPrivate,
  ).length;
}

/* ---------- Domani ---------- */

export type TomorrowPlace = "after-tiles" | "after-day" | "instead";

/**
 * Where «Domani» sits on the phone (§4). Morning and afternoon: after the
 * last box of the house; evening, and night with rows left: right after «La
 * giornata»; night with nothing left: in place of it.
 */
export function tomorrowPlace(
  moment: DayMoment,
  remainingToday: number,
): TomorrowPlace {
  if (moment === "mattina" || moment === "pomeriggio") return "after-tiles";
  return moment === "notte" && remainingToday === 0 ? "instead" : "after-day";
}

/* ---------- I prossimi giorni ---------- */

export type UpcomingDay = {
  dayKey: string;
  /** `Giovedì 18` */
  heading: string;
  isTomorrow: boolean;
  rows: EventRow[];
};

/** The 7 days from tomorrow that have rows, at most 6 rows in all. */
export function buildUpcoming(input: {
  events: readonly KeyedEvent[];
  lens: Lens;
  meId: string;
  members: readonly WeekPerson[];
  todayKey: string;
  nowMs: number;
}): UpcomingDay[] {
  const { events, lens, meId, members, todayKey, nowMs } = input;
  const days: UpcomingDay[] = [];
  let left = UPCOMING_MAX_ROWS;
  for (let index = 1; index <= UPCOMING_DAYS && left > 0; index++) {
    const dayKey = addDaysToDayKey(todayKey, index);
    const rows = eventRowsOf(
      buildDay({
        events,
        lens,
        meId,
        members,
        dayKey,
        nowMs,
        live: false,
        hideBusy: index === 1,
      }),
    ).slice(0, left);
    if (rows.length === 0) continue;
    left -= rows.length;
    days.push({
      dayKey,
      heading: formatDayNumber(getCalendarDay(dayKey).start),
      isTomorrow: index === 1,
      rows,
    });
  }
  return days;
}

/* ---------- Starter list (§7.3) ---------- */

export type StarterStep = {
  key: "calendario" | "spesa" | "impegno" | "invito";
  done: boolean;
  title: string;
  /** Second line */
  hint?: string;
  /** `Invito inviato`, `Inviti inviati` */
  tag?: string;
  href?: string;
};

export type StarterView = {
  steps: StarterStep[];
  doneCount: number;
  allDone: boolean;
  /** `Quattro cose per partire bene` (`Tre` without the invitation step) */
  title: string;
};

function providerName(provider: Household["calendarProvider"]): string {
  if (provider === "google") return it.providerGoogle;
  if (provider === "outlook") return it.providerOutlook;
  if (provider === "icloud") return it.providerICloud;
  return it.providerOther;
}

/** A completed list stays on the page this long (A21 #554 §8). */
const STARTER_KEPT_MS = 24 * 60 * 60 * 1000;

/**
 * `null` when the list is not for this person (only who created the Nest), or
 * completed more than 24 hours ago. Within those hours every step is done.
 */
export function buildStarter(input: {
  household: Household;
  invites: readonly InviteEntry[];
  isCreator: boolean;
  members: readonly Member[];
  events: readonly KeyedEvent[];
  nowMs: number;
}): StarterView | null {
  const { household, invites, isCreator, members, events, nowMs } = input;
  const completedAt = household.starterCompletedAt;
  if (!isCreator) return null;
  const completed = completedAt !== null;
  if (completed && nowMs - Date.parse(completedAt) >= STARTER_KEPT_MS) {
    return null;
  }

  const todayKey = toDayKey(nowMs);
  const weekStart = getWeekStartKey(todayKey);
  const weekEnd = addDaysToDayKey(weekStart, 6);
  const eventThisWeek = events.some((event) => {
    const dayKey = toDayKey(event.startsAt);
    return dayKey >= weekStart && dayKey <= weekEnd;
  });

  const names = (entries: readonly InviteEntry[]) =>
    Array.from(new Set(entries.map((entry) => entry.memberId)))
      .map((id) => members.find((member) => member.id === id)?.name ?? null)
      .filter((name): name is string => name !== null);
  // A revoked or expired invitation does not count and is not shown.
  const waiting = names(
    invites.filter(
      (entry) =>
        entry.status === "pending" &&
        new Date(entry.expiresAt).getTime() > nowMs,
    ),
  );
  const joined = names(invites.filter((entry) => entry.status === "accepted"));

  const inviteNames = waiting.length > 0 ? waiting : joined;
  // The invitation step is there only when someone has been invited.
  const invite: StarterStep | null =
    inviteNames.length === 0
      ? null
      : {
          key: "invito",
          done: waiting.length === 0,
          title: t(
            inviteNames.length > 1 ? it.starterInviteMany : it.starterInvite,
            { names: joinNames(inviteNames) },
          ),
          ...(waiting.length > 0
            ? {
                hint:
                  waiting.length > 1
                    ? it.starterInviteHintMany
                    : it.starterInviteHint,
                tag:
                  waiting.length > 1
                    ? it.starterInviteSentMany
                    : it.starterInviteSent,
              }
            : {}),
        };

  const steps: StarterStep[] = [
    {
      key: "calendario",
      done: household.hasLinkedCalendar,
      title: it.starterCalendar,
      ...(household.hasLinkedCalendar
        ? {
            hint: t(it.starterCalendarDone, {
              provider: providerName(household.calendarProvider),
            }),
          }
        : { href: "/calendari-collegati" }),
    },
    {
      key: "spesa",
      done: household.firstShoppingAt !== null,
      title: it.starterShopping,
      ...(household.firstShoppingAt === null
        ? { hint: it.starterShoppingHint, href: "/casa/spesa" }
        : {}),
    },
    {
      key: "impegno",
      done: eventThisWeek,
      title: it.starterEvent,
      ...(eventThisWeek ? {} : { href: "/aggiungi" }),
    },
    ...(invite ? [invite] : []),
  ];
  // Completed stays completed, whatever changed since: nothing to tap.
  const shown = completed
    ? steps.map(({ key, title, hint, done }) => ({
        key,
        title,
        done: true,
        ...(done && hint ? { hint } : {}),
      }))
    : steps;
  const doneCount = shown.filter((step) => step.done).length;
  return {
    steps: shown,
    doneCount,
    allDone: doneCount === steps.length,
    title: t(it.starterTitle, {
      count: steps.length === 4 ? it.starterFour : it.starterThree,
    }),
  };
}

/* ---------- Summary for who joined with an invitation ---------- */

export type SummaryView = {
  event: { when: "today" | "tomorrow"; title: string; time: string } | null;
  shopping: number;
  /** `Stasera`, `Domani sera`, `Venerdì sera` */
  free: string | null;
};

export function buildSummary(input: {
  events: readonly KeyedEvent[];
  members: readonly Member[];
  shoppingCount: number;
  nowMs: number;
}): SummaryView {
  const { events, members, shoppingCount, nowMs } = input;
  const todayKey = toDayKey(nowMs);
  const tomorrowKey = addDaysToDayKey(todayKey, 1);
  const today = getCalendarDay(todayKey);
  const tomorrow = getCalendarDay(tomorrowKey);

  // Only the events of everybody: nothing «Solo io» or «Occupato».
  const shared = events.flatMap((event) =>
    !event.masked && event.visibility === "household"
      ? [event as KeyedFullEvent]
      : [],
  );
  const todayNext = shared.find(
    (event) =>
      touchesDay(event, today) && new Date(event.startsAt).getTime() > nowMs,
  );
  const tomorrowFirst = shared.find((event) => touchesDay(event, tomorrow));
  const chosen = todayNext ?? tomorrowFirst ?? null;
  const when = todayNext ? "today" : "tomorrow";

  const days = Array.from({ length: 7 }, (_, index) =>
    getCalendarDay(addDaysToDayKey(todayKey, index)),
  );
  const evenings = computeFreeEvenings(
    days,
    members
      .filter((member) => member.kind === "adult")
      .map((member) => member.id),
    events,
  );
  const evening = days
    .map((day) => evenings.get(day.key))
    .find((item) => item !== undefined && item.end.getTime() > nowMs);

  return {
    event: chosen
      ? {
          when,
          title: chosen.title,
          time: formatTime(
            startInDay(chosen, when === "today" ? today : tomorrow),
          ),
        }
      : null,
    shopping: shoppingCount,
    free: evening ? formatEveningDay(evening.dayKey, nowMs) : null,
  };
}
