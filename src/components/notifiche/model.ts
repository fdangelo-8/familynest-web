import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import type { IconName } from "@/components/ui/Icon/Icon";
import {
  addDaysToDayKey,
  dayAndMonth,
  daysUntilDay,
  formatDeadline,
  formatLongDay,
  formatTime,
  formatWeekday,
  startOfDay,
  toDayKey,
  type Instant,
} from "@/lib/datetime";
import { formatEveningDay } from "@/lib/calendar";
import { formatDayInSentence, joinNames } from "@/lib/event-texts";
import { DEFAULT_LOCALE, LOCALE_TAGS } from "@/lib/i18n/config";
import { it } from "@/lib/i18n/messages/it";
import { plural, t, type Params } from "@/lib/i18n/translate";
import type {
  NotificationActor,
  NotificationItem,
  NotificationOccurrence,
  OccasionReminderNotification,
} from "@/lib/notifications";

const text_ = it.notifiche;

/** A member of the Nest as the page needs it (names of the people in a text). */
export type Member = {
  id: string;
  name: string;
  color: MemberColor;
  kind: "adult" | "child" | "pet";
};

/** A piece of a row text: plain or bold (`<b>`). */
export type Part = { kind: "text" | "bold"; text: string };

export type RowLead =
  | { type: "avatar"; name: string; color: MemberColor }
  | { type: "icon"; icon: IconName };

/** What the reads of today give to the summary. */
export type SummaryData = {
  /** Things added today to the shopping list by somebody else */
  shopping: number;
  /** Things to do done today by others, one entry for each person */
  done: { memberId: string; count: number }[];
};

export type SummaryRow = {
  key: string;
  icon: IconName;
  text: string;
  /** Null: the row is not a link and has no chevron */
  href: string | null;
};

/** What a row of «Tocca a te» can do. */
export type TurnAction =
  | { kind: "recurring"; todoId: string }
  | {
      kind: "deadline";
      deadlineId: string;
      dueDate: string;
      /** Only a deadline that repeats can be marked done by the database */
      repeats: boolean;
    }
  | { kind: "todo"; todoId: string }
  | { kind: "event"; href: string }
  | { kind: "birthday"; childId: string; canSnooze: boolean };

export type TurnRow = {
  /** Position in the list read: used in ids and focus, never an id of data */
  index: number;
  notificationId: string;
  lead: RowLead;
  title: string;
  sub: string;
  /** «Scaduta» */
  expired: boolean;
  action: TurnAction;
};

export type HomeRow = {
  index: number;
  notificationId: string;
  lead: RowLead;
  parts: Part[];
  /** «Ieri, 18:40» */
  when: string;
  /** Null: the row does not lead anywhere */
  href: string | null;
};

const BOLD = /<b>(.*?)<\/b>/g;

/** A message with `<b>` tags to the parts of a row; the values are plain text. */
function richParts(template: string, params: Params): Part[] {
  const parts: Part[] = [];
  const push = (kind: Part["kind"], value: string) =>
    parts.push({ kind, text: t(value, params) });
  let last = 0;
  for (const match of template.matchAll(BOLD)) {
    if (match.index > last) push("text", template.slice(last, match.index));
    push("bold", match[1] ?? "");
    last = match.index + match[0].length;
  }
  if (last < template.length) push("text", template.slice(last));
  return parts;
}

const plain = (parts: readonly Part[]): string =>
  parts.map((part) => part.text).join("");

const capitalize = (value: string): string =>
  value.charAt(0).toUpperCase() + value.slice(1);

function avatar(actor: NotificationActor): RowLead {
  return { type: "avatar", name: actor.name, color: actor.color };
}

const icon = (name: IconName): RowLead => ({ type: "icon", icon: name });

/** The detail of the occurrence a row is about. */
function occurrenceHref(event: NotificationOccurrence): string {
  return `/impegni/${encodeURIComponent(event.id)}?giorno=${event.occurrenceDate}`;
}

/** `venerdì` from a day key. */
function weekdayOf(dayKey: string): string {
  return formatWeekday(startOfDay(dayKey), { capitalized: false });
}

/** Today or tomorrow in words, the weekday in the next 6 days, else `giovedì 29 ottobre`. */
function dayInPhrase(dayKey: string, now: Instant): string {
  const days = daysUntilDay(dayKey, now);
  if (days === 0) return text_.dayToday;
  if (days === 1) return text_.dayTomorrow;
  if (days >= 2 && days <= 6) return weekdayOf(dayKey);
  return formatDayInSentence(dayKey, now);
}

/** Yesterday in words, else `sabato 14 novembre`. */
function whenPast(dayKey: string, days: number, now: Instant): string {
  return days === -1 ? text_.dayYesterday : formatDayInSentence(dayKey, now);
}

const ageLabel = (age: number): string => plural(text_.age, age);

/** `entro venerdì`, or `scaduto ieri` once the day is past. */
function duePhrase(dueDate: string, now: Date): string {
  if (daysUntilDay(dueDate, now) < 0) {
    return formatDeadline(startOfDay(dueDate), now, { capitalized: false });
  }
  return t(text_.dueWithin, { day: dayInPhrase(dueDate, now) });
}

function deadlineSub(days: number): string {
  if (days === 0) return text_.dueToday;
  if (days === 1) return text_.dueTomorrow;
  if (days > 1) return t(text_.dueInDays, { days });
  if (days === -1) return text_.dueYesterday;
  return t(text_.dueDaysAgo, { days: -days });
}

/** «Oggi alle 18:30, Piscina comunale»; Oggi, Domani, the weekday or the day. */
function eventSub(
  instant: string,
  place: string | null | undefined,
  now: Date,
): string {
  const dayKey = toDayKey(instant);
  const days = daysUntilDay(dayKey, now);
  const day =
    days === 0
      ? text_.today
      : days === 1
        ? text_.tomorrow
        : capitalize(dayInPhrase(dayKey, now));
  const time = formatTime(instant);
  return place?.trim()
    ? t(text_.eventAtPlace, { day, time, place: place.trim() })
    : t(text_.eventAt, { day, time });
}

/**
 * «Tocca a te»: what still waits for the reader, newest first. A thing has one
 * row even if more notifications speak of it. `removed` are the rows whose
 * action worked since the page was read.
 */
export function buildTurnRows(args: {
  notifications: readonly NotificationItem[];
  now: Date;
}): TurnRow[] {
  const { now } = args;
  const today = toDayKey(now);
  const seen = new Set<string>();
  const rows: TurnRow[] = [];
  args.notifications.forEach((item, index) => {
    const add = (
      key: string,
      row: Pick<TurnRow, "lead" | "title" | "sub" | "action"> & {
        expired?: boolean;
      },
    ) => {
      if (seen.has(key)) return;
      seen.add(key);
      rows.push({ index, notificationId: item.id, expired: false, ...row });
    };
    switch (item.kind) {
      case "recurring_todo_turn": {
        if (item.day !== today || item.isDone) return;
        const { todo } = item;
        const template = todo.time
          ? todo.anyone
            ? text_.turnAnyoneAt
            : text_.turnYoursAt
          : todo.anyone
            ? text_.turnAnyoneToday
            : text_.turnYoursToday;
        add(`r:${todo.id}`, {
          lead: todo.forMember ? avatar(todo.forMember) : icon("repeat"),
          title: todo.title,
          sub: t(template, { time: todo.time ?? "" }),
          action: { kind: "recurring", todoId: todo.id },
        });
        return;
      }
      case "deadline_reminder": {
        const { deadline } = item;
        // A due date later than the one this reminder was about means that the
        // deadline was done (it repeats) or moved: nothing to do here.
        const about = addDaysToDayKey(
          toDayKey(item.createdAt),
          item.daysBefore,
        );
        if (deadline.dueDate > about) return;
        const days = daysUntilDay(deadline.dueDate, now);
        add(`d:${deadline.id}`, {
          lead: deadline.forMember
            ? avatar(deadline.forMember)
            : icon("file-clock"),
          title: deadline.title,
          sub: deadlineSub(days),
          expired: days < 0,
          action: {
            kind: "deadline",
            deadlineId: deadline.id,
            dueDate: deadline.dueDate,
            repeats: deadline.repeats,
          },
        });
        return;
      }
      case "todo_assigned": {
        const { todo, actor } = item;
        if (todo.isDone) return;
        add(`t:${todo.id}`, {
          lead: avatar(actor),
          title: todo.title,
          sub: todo.dueDate
            ? t(text_.assignedByDue, {
                name: actor.name,
                when: duePhrase(todo.dueDate, now),
              })
            : t(text_.assignedBy, { name: actor.name }),
          action: { kind: "todo", todoId: todo.id },
        });
        return;
      }
      case "event_reminder":
      case "ride_reminder":
      case "ride_request": {
        const { event } = item;
        if (Date.parse(event.endsAt) <= now.getTime()) return;
        const leg = item.kind === "event_reminder" ? null : item.leg;
        const title =
          item.kind === "event_reminder"
            ? event.title
            : item.kind === "ride_reminder"
              ? t(
                  item.leg === "escort"
                    ? text_.rideEscortTitle
                    : text_.ridePickupTitle,
                  { title: event.title },
                )
              : t(
                  item.leg === "escort"
                    ? text_.rideRequestEscortTitle
                    : text_.rideRequestPickupTitle,
                  { title: event.title, name: item.actor.name },
                );
        add(
          `${item.kind === "ride_request" ? "q" : "e"}:${event.id}|${event.occurrenceDate}|${leg ?? ""}`,
          {
            lead:
              item.kind === "ride_request"
                ? avatar(item.actor)
                : icon(item.kind === "event_reminder" ? "bell-ring" : "car"),
            title,
            // Picking up is at the end of the event.
            sub: eventSub(
              leg === "pickup" ? event.endsAt : event.startsAt,
              event.location,
              now,
            ),
            action: { kind: "event", href: occurrenceHref(event) },
          },
        );
        return;
      }
      case "child_birthday_soon": {
        const days = daysUntilDay(item.occasionDate, now);
        if (days < 0) return;
        const params = {
          age: ageLabel(item.child.age),
          days,
          day: formatDayInSentence(item.occasionDate, now),
        };
        add(`b:${item.child.id}|${item.occasionDate}`, {
          lead: icon("cake"),
          title: t(text_.birthdayTitle, { name: item.child.name }),
          sub: t(
            days === 0
              ? text_.birthdayTodayLine
              : days === 1
                ? text_.birthdayTomorrowLine
                : text_.birthdayIn,
            params,
          ),
          action: {
            kind: "birthday",
            childId: item.child.id,
            canSnooze: item.daysBefore === 30 && !item.snoozed && days >= 24,
          },
        });
        return;
      }
    }
  });
  return rows;
}

/** The name of an occasion: its title, else the names of its members. */
function occasionWho(
  item: OccasionReminderNotification,
  members: readonly Member[],
): string {
  return (
    item.occasion.title ??
    joinNames(
      item.occasion.memberIds.flatMap((id) => {
        const member = members.find((m) => m.id === id);
        return member ? [member.name] : [];
      }),
    )
  );
}

type Context = {
  members: readonly Member[];
  meId: string | null;
  now: Date;
};

/** The text and the destination of a «da sapere» notification, or null. */
function homeRow(
  item: NotificationItem,
  context: Context,
): { lead: RowLead; parts: Part[]; href: string | null } | null {
  const { now } = context;
  switch (item.kind) {
    case "event_time_changed":
      return {
        lead: avatar(item.actor),
        parts: richParts(text_.eventMovedRow, {
          name: item.actor.name,
          title: item.event.title,
          day: dayInPhrase(item.event.occurrenceDate, now),
          time: formatTime(item.event.startsAt),
        }),
        href: occurrenceHref(item.event),
      };
    case "shopping_added":
      return {
        lead: avatar(item.actor),
        parts: richParts(
          item.itemCount === 1
            ? text_.shoppingAdded.one
            : text_.shoppingAdded.other,
          { name: item.actor.name, count: item.itemCount },
        ),
        href: null,
      };
    case "gift_taken":
      return {
        lead: icon("gift"),
        parts: richParts(text_.giftTaken, {
          giver: item.giverName,
          item: item.itemTitle,
          child: item.childName,
        }),
        href: null,
      };
    case "free_together": {
      const others = context.members
        .filter((m) => m.kind === "adult" && m.id !== context.meId)
        .map((m) => m.name);
      if (others.length === 0) return null;
      return {
        lead: icon("heart"),
        parts: richParts(text_.freeTogether, {
          day: formatEveningDay(item.eveningDate, now),
          names: joinNames([text_.you, ...others]),
          time: formatTime(item.freeFrom),
        }),
        href: null,
      };
    }
    case "member_joined":
      return {
        lead: avatar(item.actor),
        parts: richParts(text_.memberJoined, { name: item.actor.name }),
        href: null,
      };
    case "invitation_link_requested":
      return {
        lead: avatar(item.actor),
        parts: richParts(text_.invitationLinkRequested, {
          name: item.actor.name,
        }),
        // The page of the invited adult has «Manda di nuovo l'invito».
        href: `/membri/${encodeURIComponent(item.actor.memberId)}`,
      };
    case "overlap_tomorrow": {
      const [first, second] =
        item.event.startsAt <= item.otherEvent.startsAt
          ? [item.event, item.otherEvent]
          : [item.otherEvent, item.event];
      const subject = context.members.find(
        (m) => m.id === item.subjectMemberId,
      );
      // Somebody who is no longer in the Nest cannot be named: no row.
      if (item.subjectMemberId !== context.meId && !subject) return null;
      return {
        lead: icon("triangle-alert"),
        parts: richParts(
          item.subjectMemberId === context.meId
            ? text_.overlapMine
            : text_.overlapOther,
          {
            first: first.title,
            second: second.title,
            day: capitalize(dayInPhrase(toDayKey(first.startsAt), now)),
            name: subject?.name ?? "",
          },
        ),
        href: occurrenceHref(first),
      };
    }
    case "occasion_reminder": {
      const days = daysUntilDay(item.occasionDate, now);
      const { occasion } = item;
      const when =
        days < 0
          ? whenPast(item.occasionDate, days, now)
          : dayInPhrase(item.occasionDate, now);
      if (occasion.childId !== null) {
        if (!occasion.title || occasion.age === null) return null;
        const template =
          days === 0
            ? text_.birthdayTodayRow
            : days < 0
              ? text_.childBirthdayPast
              : text_.childBirthdayFuture;
        return {
          lead: icon("cake"),
          parts: richParts(template, {
            name: occasion.title,
            age: ageLabel(occasion.age),
            when,
          }),
          href: null,
        };
      }
      const who = occasionWho(item, context.members);
      if (!who) return null;
      const words = {
        birthday: [text_.rowBirthday, text_.rowTodayBirthday],
        anniversary: [text_.rowAnniversary, text_.rowTodayAnniversary],
        name_day: [text_.rowNameDay, text_.rowTodayNameDay],
        other: null,
      }[occasion.kind];
      const template = !words
        ? days < 0
          ? text_.occasionOtherPast
          : days === 0
            ? text_.occasionOtherTodayRow
            : text_.occasionOtherFuture
        : days < 0
          ? text_.occasionPast
          : days === 0
            ? text_.occasionTodayRow
            : text_.occasionFuture;
      const parts = richParts(template, {
        what: words?.[days === 0 ? 1 : 0] ?? "",
        who,
        when,
      });
      if (occasion.kind === "anniversary" && occasion.years !== null) {
        parts.push({
          kind: "text",
          text: ` ${plural(text_.yearsTogether, occasion.years)}`,
        });
      }
      return { lead: icon("cake"), parts, href: null };
    }
    default:
      return null;
  }
}

/** «Ieri, 18:40», «Lunedì, 9:15» (2 to 6 days ago), «14 dicembre, 9:15». */
export function pastWhen(instant: string, now: Date): string {
  const dayKey = toDayKey(instant);
  const days = daysUntilDay(dayKey, now);
  const time = formatTime(instant);
  if (days === -1) return t(text_.yesterdayAt, { time });
  const day =
    days >= -6
      ? formatLongDay(instant).split(" ")[0]!
      : dayAndMonth(instant, now);
  return t(text_.dayAt, { day, time });
}

/** «In casa»: the things to know of the days before today, newest first. */
export function buildHomeRows(
  args: Context & { notifications: readonly NotificationItem[] },
): HomeRow[] {
  const today = toDayKey(args.now);
  return args.notifications.flatMap((item, index) => {
    if (toDayKey(item.createdAt) >= today) return [];
    const row = homeRow(item, args);
    return row
      ? [
          {
            index,
            notificationId: item.id,
            when: pastWhen(item.createdAt, args.now),
            ...row,
          },
        ]
      : [];
  });
}

const SUMMARY_ICON: Partial<Record<NotificationItem["kind"], IconName>> = {
  gift_taken: "gift",
  free_together: "heart",
  overlap_tomorrow: "triangle-alert",
  member_joined: "user-plus",
  invitation_link_requested: "link",
};

/** The rows of «Da stamattina, in casa», in the order of the requirement. */
export function buildSummaryRows(
  args: Context & {
    notifications: readonly NotificationItem[];
    data: SummaryData;
  },
): SummaryRow[] {
  const { now, members, data } = args;
  const today = toDayKey(now);
  // A day after today is a device clock that runs behind: still today's news.
  const todays = args.notifications.filter(
    (item) => toDayKey(item.createdAt) >= today,
  );
  const rows: SummaryRow[] = [];

  const moved = new Map<string, NotificationOccurrence>();
  for (const item of todays) {
    if (item.kind === "event_time_changed" && !moved.has(item.event.id)) {
      moved.set(item.event.id, item.event);
    }
  }
  const [firstMoved] = moved.values();
  if (firstMoved && moved.size === 1) {
    rows.push({
      key: "events",
      icon: "calendar",
      text: t(text_.eventMoved, {
        title: firstMoved.title,
        time: formatTime(firstMoved.startsAt),
      }),
      href: occurrenceHref(firstMoved),
    });
  } else if (moved.size > 1) {
    rows.push({
      key: "events",
      icon: "calendar",
      text: plural(text_.eventsMoved, moved.size),
      href: "/calendario",
    });
  }

  if (data.shopping > 0) {
    rows.push({
      key: "shopping",
      icon: "shopping-cart",
      text: plural(text_.shoppingMore, data.shopping),
      href: "/casa/spesa",
    });
  }

  data.done
    .flatMap(({ memberId, count }) => {
      const member = members.find((m) => m.id === memberId);
      return member ? [{ name: member.name, count, memberId }] : [];
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.name.localeCompare(b.name, LOCALE_TAGS[DEFAULT_LOCALE]),
    )
    .forEach(({ name, count }, position) => {
      rows.push({
        key: `done-${position}`,
        icon: "list-checks",
        text: plural(text_.doneByMember, count, { name }),
        href: "/casa/da-fare",
      });
    });

  todays.forEach((item, position) => {
    if (item.kind !== "occasion_reminder") return;
    const days = daysUntilDay(item.occasionDate, now);
    const who = occasionWho(item, members);
    if (days < 0 || !who) return;
    const template = {
      birthday: text_.occasionBirthday,
      anniversary: text_.occasionAnniversary,
      name_day: text_.occasionNameDay,
      other: "{who}",
    }[item.occasion.childId !== null ? "birthday" : item.occasion.kind];
    const what = t(template, { who });
    rows.push({
      key: `occasion-${position}`,
      icon: "cake",
      text: t(
        days === 0
          ? text_.occasionTodayLine
          : days === 1
            ? text_.occasionTomorrow
            : text_.occasionInDays,
        { days, what },
      ),
      href: null,
    });
  });

  todays.forEach((item, position) => {
    const name = SUMMARY_ICON[item.kind];
    if (!name) return;
    const row = homeRow(item, args);
    if (!row) return;
    rows.push({
      key: `other-${position}`,
      icon: name,
      text: plain(row.parts),
      href: row.href,
    });
  });

  return rows;
}
