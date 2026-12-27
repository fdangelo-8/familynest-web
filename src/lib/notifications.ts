import type { SupabaseClient } from "@supabase/supabase-js";
import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";
import { getEventOccurrence } from "@/lib/household-events";

/**
 * The only place where pages read the notifications of the reader and mark
 * them read (issue #39, lessons of #124): a type with one variant for each
 * kind of notification, so a page cannot read a field a kind does not have.
 *
 * What is stored is only references and numbers (who receives, which kind,
 * who acted, which thing): titles and names are read here from the tables of
 * origin, with the permissions of the reader. A notification whose thing the
 * reader can no longer read, or whose person who acted is no longer in the
 * Nest, is not returned and not counted.
 */

/** How long notifications are shown (and kept by the database), in days. */
export const NOTIFICATION_DAYS = 30;
/** At most this many are shown: the most recent. */
export const NOTIFICATION_MAX = 100;

/** Who acted: the current name and colour of the member. */
export type NotificationActor = {
  memberId: string;
  name: string;
  color: MemberColor;
};

type NotificationBase = {
  id: string;
  /** ISO instant (UTC) the notification was born */
  createdAt: string;
  /** null = not read */
  readAt: string | null;
};

/** An adult assigned a thing to do to the reader. */
export type TodoAssignedNotification = NotificationBase & {
  kind: "todo_assigned";
  actor: NotificationActor;
  todo: {
    id: string;
    title: string;
    /** `YYYY-MM-DD`, or null without a date */
    dueDate: string | null;
    /** Done by anyone: the page offers only «Apri» */
    isDone: boolean;
  };
};

/** A deadline is near (30, 7, 1 days before, or the day itself). */
export type DeadlineReminderNotification = NotificationBase & {
  kind: "deadline_reminder";
  /** Which reminder: 30, 7, 1 or 0 (the day itself) */
  daysBefore: 30 | 7 | 1 | 0;
  deadline: {
    id: string;
    title: string;
    /** `YYYY-MM-DD` */
    dueDate: string;
    note: string | null;
    /** It repeats: only such a deadline can be marked done */
    repeats: boolean;
    /** «Per chi è»: the person the deadline is for (avatar), or null */
    forMember: NotificationActor | null;
  };
};

/**
 * The turn of a thing of every day (#972, A10): «Cibo di Biscotto: tocca a te».
 * Only references are stored; the title, the time and the person are read here
 * from the thing. Visible while the thing exists.
 */
export type RecurringTodoTurnNotification = NotificationBase & {
  kind: "recurring_todo_turn";
  /** The day of the turn, `YYYY-MM-DD` (Rome): the `occurrence_date` */
  day: string;
  todo: {
    id: string;
    title: string;
    /** Time of the turn, `HH:MM` (Rome), or null for «in qualsiasi momento» */
    time: string | null;
    /**
     * «Chi è libero»: nobody is on turn that day, because the thing is for
     * anyone or («Per giorno della settimana») nobody is set for that weekday;
     * every adult is reminded. Otherwise it is the reader's turn.
     */
    anyone: boolean;
    /** «Per chi è» (avatar), or null */
    forMember: NotificationActor | null;
  };
  /**
   * Already done on `day`, by anyone: the page does not offer «La faccio io».
   * The checks are kept 7 days: for an older turn it is always false.
   */
  isDone: boolean;
};

/** An evening free together, found by the job of 8:00. */
export type FreeTogetherNotification = NotificationBase & {
  kind: "free_together";
  /** The evening, `YYYY-MM-DD` (Rome) */
  eveningDate: string;
  /** ISO instant the window started when the notification was born */
  freeFrom: string;
};

/** An adult changed start or end of an event the reader sees in full. */
export type EventTimeChangedNotification = NotificationBase & {
  kind: "event_time_changed";
  actor: NotificationActor;
  /**
   * The occurrence as it is now: the changed one (one time only) or the
   * next one still to come, else the last (the whole series). The same rule
   * of the detail page, decided by the database.
   */
  event: {
    id: string;
    title: string;
    startsAt: string;
    endsAt: string;
    /** Rome day of the occurrence, `YYYY-MM-DD` (the `?giorno=` of the detail) */
    occurrenceDate: string;
    /** Place, or null */
    location: string | null;
  };
};

/** An adult added things to the shopping list. */
export type ShoppingAddedNotification = NotificationBase & {
  kind: "shopping_added";
  actor: NotificationActor;
  /** How many things were added, at least 1 */
  itemCount: number;
};

/**
 * Somebody took an idea of a wish list with «Lo regalo io» on the public page
 * (#32, #33). The person has no account: there is no actor, only the name
 * they wrote. Names and title are read with the permissions of the reader,
 * and shown only to the adults of the Nest. Always on (no preference).
 */
export type GiftTakenNotification = NotificationBase & {
  kind: "gift_taken";
  /** The name the giver wrote, as written */
  giverName: string;
  /** Title of the idea, as written */
  itemTitle: string;
  /** Name of the child whose list it is */
  childName: string;
  /** Where the row leads when the page decides so: the list of the child */
  childId: string;
};

/** The occurrence of an event as the new kinds show it. */
export type NotificationOccurrence = EventTimeChangedNotification["event"];

/** Which way of a ride: bringing (`escort`) or picking up (`pickup`). */
export type RideLeg = "escort" | "pickup";

/** An adult entered the Nest with the invitation (#511). */
export type MemberJoinedNotification = NotificationBase & {
  kind: "member_joined";
  /** Who entered */
  actor: NotificationActor;
};

/**
 * The adult the reader invited, and whose invitation has expired, asks for a
 * new link (#869, A23). The actor is that adult, still without an account: the
 * row leads to her page in «Il tuo Nest», where the invitation is sent again.
 * Only in Notifiche: no push and no evening digest.
 */
export type InvitationLinkRequestedNotification = NotificationBase & {
  kind: "invitation_link_requested";
  /** The invited adult: her id is the one of her page, `/membri/<id>` */
  actor: NotificationActor;
};

/** Before an event of the reader starts (#511). */
export type EventReminderNotification = NotificationBase & {
  kind: "event_reminder";
  event: NotificationOccurrence;
};

/** Before a ride: the evening before (`daysBefore` 1) or an hour before (0). */
export type RideReminderNotification = NotificationBase & {
  kind: "ride_reminder";
  event: NotificationOccurrence;
  leg: RideLeg;
  daysBefore: 1 | 0;
};

/** Two events of tomorrow overlap for the same person (#511). */
export type OverlapTomorrowNotification = NotificationBase & {
  kind: "overlap_tomorrow";
  event: NotificationOccurrence;
  otherEvent: NotificationOccurrence;
  /** The person who is in both: a member of the Nest, resolved by the page */
  subjectMemberId: string;
};

/** An adult asks the reader to bring or pick up (#511). */
export type RideRequestNotification = NotificationBase & {
  kind: "ride_request";
  actor: NotificationActor;
  event: NotificationOccurrence;
  leg: RideLeg;
};

/** What an occasion is, as `list_occasions` gives it for one day (#715). */
export type OccasionInfo = {
  /** A birthday of a child of the Nest (`child_member_id`), else an occasion */
  childId: string | null;
  kind: "birthday" | "anniversary" | "name_day" | "other";
  /** The title as written (the name of the child for a child), or null */
  title: string | null;
  /** Members of the occasion, in order; the page resolves the names */
  memberIds: string[];
  /** Only a child has an age (decision of #521, answer 38) */
  age: number | null;
  /** Anniversary years, or null */
  years: number | null;
};

/**
 * The reminder of an occasion: 7 days before or the day itself (#715). The
 * text is composed when the page is read, from `occasion` and `occasionDate`.
 */
export type OccasionReminderNotification = NotificationBase & {
  kind: "occasion_reminder";
  /** `YYYY-MM-DD` */
  occasionDate: string;
  occasion: OccasionInfo;
};

/** The birthday of a child is near: 30 days before, or 23 after «Dopo» (#715). */
export type ChildBirthdaySoonNotification = NotificationBase & {
  kind: "child_birthday_soon";
  /** `YYYY-MM-DD` */
  occasionDate: string;
  daysBefore: 30 | 23;
  /** «Dopo» was already chosen on this one */
  snoozed: boolean;
  child: { id: string; name: string; age: number };
};

export type NotificationItem =
  | TodoAssignedNotification
  | OccasionReminderNotification
  | ChildBirthdaySoonNotification
  | DeadlineReminderNotification
  | RecurringTodoTurnNotification
  | FreeTogetherNotification
  | EventTimeChangedNotification
  | ShoppingAddedNotification
  | GiftTakenNotification
  | MemberJoinedNotification
  | InvitationLinkRequestedNotification
  | EventReminderNotification
  | RideReminderNotification
  | OverlapTomorrowNotification
  | RideRequestNotification;

/** «<giver> regala <title> a <child>.» : the words of a `gift_taken` row. */
export function giftTakenParts(item: GiftTakenNotification): {
  giverName: string;
  verb: string;
  itemTitle: string;
  connector: string;
  childName: string;
} {
  return {
    giverName: item.giverName,
    verb: " regala ",
    itemTitle: item.itemTitle,
    connector: " a ",
    childName: item.childName,
  };
}

/** Where a `gift_taken` notification leads: the wish list of the child. */
export function giftTakenHref(item: GiftTakenNotification): string {
  return `/figli/${item.childId}/lista-desideri`;
}

export type NotificationKind = NotificationItem["kind"];

/** Why a call failed: no connection, or the server answered with an error. */
export type NotificationFailure = "network" | "server";

export type ListNotificationsResult =
  /** Newest first (at equal time, by id, newest first) */
  | { ok: true; notifications: NotificationItem[] }
  /** No detail on purpose: it could carry titles and names. */
  | { ok: false; reason: NotificationFailure };

/**
 * `status` 0: no answer arrived (network); so does a browser that knows it is
 * offline. Any other answer, with an error, is the server's.
 */
export function failureOf(status: number): NotificationFailure {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "network";
  }
  return status === 0 ? "network" : "server";
}

class OccurrenceReadFailed extends Error {}

const DAYS_BEFORE = [30, 7, 1, 0] as const;

/**
 * Kinds that need the occurrence of an event, read apart. A plain string, not
 * the generated enum: the code works with the database before and after the
 * kinds of #511 exist; an unknown kind is dropped.
 */
const OCCURRENCE_KINDS = [
  "event_time_changed",
  "event_reminder",
  "ride_reminder",
  "overlap_tomorrow",
  "ride_request",
] as const;

/** Columns that only exist with the kinds of #511: read only when one is there. */
const EXTRA_COLUMNS =
  "id, ride_leg, other_event_id, other_occurrence_date, subject_member_id";

type ExtraRaw = {
  id: string;
  ride_leg: string | null;
  other_event_id: string | null;
  other_occurrence_date: string | null;
  subject_member_id: string | null;
};

type RawNotification = {
  id: string;
  kind: string;
  created_at: string;
  read_at: string | null;
  event_id: string | null;
  occurrence_date: string | null;
  days_before: number | null;
  evening_date: string | null;
  free_from: string | null;
  item_count: number | null;
  occasion_id: string | null;
  recurring_todo_id?: string | null;
  birthday_member_id: string | null;
  occasion_date: string | null;
  snoozed_at: string | null;
  actor: { id: string; name: string; color: MemberColor } | null;
  todo: {
    id: string;
    title: string;
    due_date: string | null;
    done_at: string | null;
  } | null;
  deadline: {
    id: string;
    title: string;
    due_date: string;
    note: string | null;
    recurrence?: string;
    for_member: { id: string; name: string; color: MemberColor } | null;
  } | null;
  recurring_todo?: {
    id: string;
    title: string;
    time_slot: string;
    at_time: string | null;
    rotation: string;
    for_member: { id: string; name: string; color: MemberColor } | null;
  } | null;
  reservation: {
    giver_name: string;
    item: {
      title: string;
      wishlist: {
        child: { id: string; name: string } | null;
      } | null;
    } | null;
  } | null;
};

const COLUMNS = `
  id, kind, created_at, read_at, event_id, occurrence_date, days_before,
  evening_date, free_from, item_count,
  occasion_id, recurring_todo_id, birthday_member_id, occasion_date, snoozed_at,
  actor:household_members!notifications_actor_fkey(id, name, color),
  todo:todos!notifications_todo_fkey(id, title, due_date, done_at),
  deadline:deadlines!notifications_deadline_fkey(
    id, title, due_date, note, recurrence,
    for_member:household_members!deadlines_for_member_fkey(id, name, color)
  ),
  recurring_todo:recurring_todos!notifications_recurring_todo_fkey(
    id, title, time_slot, at_time, rotation,
    for_member:household_members!recurring_todos_for_member_fkey(id, name, color)
  ),
  reservation:wishlist_reservations!notifications_wishlist_reservation_fkey(
    giver_name,
    item:wishlist_items!wishlist_reservations_item_fkey(
      title,
      wishlist:wishlists!wishlist_items_wishlist_fkey(
        child:household_members!wishlists_member_fkey(id, name)
      )
    )
  )
`;

function toActor(raw: RawNotification["actor"]): NotificationActor | null {
  return raw ? { memberId: raw.id, name: raw.name, color: raw.color } : null;
}

type OccasionRow =
  Database["public"]["Functions"]["list_occasions"]["Returns"][number];

/**
 * The origin of an occasion and its day: the same key for the notification
 * (`occasion_id` or `birthday_member_id`, `occasion_date`) and for the row of
 * `list_occasions` (`occasion_id` or `child_member_id`, `occurs_on`).
 */
function occasionKey(
  occasionId: string | null | undefined,
  childId: string | null | undefined,
  day: string | null | undefined,
): string | null {
  if (!day) return null;
  if (occasionId) return `o:${occasionId}|${day}`;
  if (childId) return `c:${childId}|${day}`;
  return null;
}

const isOccasionKind = (kind: string): boolean =>
  kind === "occasion_reminder" || kind === "child_birthday_soon";

/**
 * One call to `list_occasions` for all the occasion notifications, over the
 * days they cover. The types say `string` and `number` for columns that can be
 * null: they are read as nullable.
 */
async function readOccasions(
  rows: readonly RawNotification[],
  client?: SupabaseClient<Database>,
): Promise<
  | { ok: true; found: Map<string, OccasionRow> }
  | { ok: false; reason: NotificationFailure }
> {
  const days = rows
    .filter((raw) => isOccasionKind(raw.kind))
    .map((raw) => raw.occasion_date)
    .filter((day): day is string => day !== null)
    .sort();
  const found = new Map<string, OccasionRow>();
  const first = days[0];
  const last = days[days.length - 1];
  if (first === undefined || last === undefined) return { ok: true, found };
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error, status } = await supabase.rpc("list_occasions", {
      p_from: first,
      p_to: last,
    });
    if (error) return { ok: false, reason: failureOf(status) };
    if (!Array.isArray(data)) return { ok: false, reason: "server" };
    for (const row of data) {
      const key = occasionKey(
        row.occasion_id,
        row.child_member_id,
        row.occurs_on,
      );
      if (key) found.set(key, row);
    }
    return { ok: true, found };
  } catch {
    return { ok: false, reason: "network" };
  }
}

const OCCASION_KIND_VALUES = [
  "birthday",
  "anniversary",
  "name_day",
  "other",
] as const satisfies readonly OccasionInfo["kind"][];

/**
 * The time of the turn of a thing of every day, `HH:MM`, as the database
 * decides it (`private.recurring_todo_clock`): Mattina 08:00, Sera 19:00,
 * «Alle» its time (seconds dropped); «In qualsiasi momento», or a time that is
 * not a time, is null. A wall-clock time in Rome: it never moves with the
 * change to summer time, because no instant is computed from it here.
 */
export function recurringTodoClock(
  timeSlot: string,
  atTime: string | null,
): string | null {
  if (timeSlot === "morning") return "08:00";
  if (timeSlot === "evening") return "19:00";
  if (timeSlot !== "at" || atTime === null) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/.exec(
    atTime,
  );
  return match ? `${match[1]}:${match[2]}` : null;
}

const DAY_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** ISO weekday (1 = Monday … 7 = Sunday) of a calendar date `YYYY-MM-DD`. */
function isoWeekday(day: string): number {
  const [year, month, date] = day.split("-").map(Number);
  const weekday = new Date(
    Date.UTC(year ?? 0, (month ?? 1) - 1, date),
  ).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/** The key a check of a thing of every day is found by. */
function checkKey(todoId: string, day: string): string {
  return `${todoId}|${day}`;
}

/** An occasion notification joined with its row of `list_occasions`, or null. */
function toOccasionItem(
  raw: RawNotification,
  found: ReadonlyMap<string, OccasionRow>,
): NotificationItem | null {
  const day = raw.occasion_date;
  const row = found.get(
    occasionKey(raw.occasion_id, raw.birthday_member_id, day) ?? "",
  );
  if (!row || day === null) return null;
  const base = { id: raw.id, createdAt: raw.created_at, readAt: raw.read_at };
  const isChild = !row.occasion_id && !!row.child_member_id;
  const age =
    typeof row.age === "number" && Number.isFinite(row.age) ? row.age : null;
  const title = row.title?.trim() ? row.title : null;
  // A child is shown with an age: without one the row is not shown.
  if (isChild && (age === null || age < 1 || !title)) return null;
  if (raw.kind === "child_birthday_soon") {
    if (!isChild || !row.child_member_id || age === null || !title) return null;
    if (raw.days_before !== 30 && raw.days_before !== 23) return null;
    return {
      ...base,
      kind: "child_birthday_soon",
      occasionDate: day,
      daysBefore: raw.days_before,
      snoozed: raw.snoozed_at !== null,
      child: { id: row.child_member_id, name: title, age },
    };
  }
  const kind = OCCASION_KIND_VALUES.find((value) => value === row.kind);
  if (!kind) return null;
  return {
    ...base,
    kind: "occasion_reminder",
    occasionDate: day,
    occasion: {
      childId: isChild ? row.child_member_id : null,
      kind,
      title,
      memberIds: Array.isArray(row.member_ids) ? row.member_ids : [],
      age: isChild ? age : null,
      years: typeof row.years === "number" && row.years >= 1 ? row.years : null,
    },
  };
}

/**
 * Reduces a row to its variant, or to null when the fields of its kind are
 * not all there (the database guarantees them; a row that is not provably
 * complete is dropped, never shown half).
 */
function toItem(raw: RawNotification): NotificationItem | null {
  const base = {
    id: raw.id,
    createdAt: raw.created_at,
    readAt: raw.read_at,
  };
  switch (raw.kind) {
    case "todo_assigned": {
      const actor = toActor(raw.actor);
      if (!actor || !raw.todo) return null;
      return {
        ...base,
        kind: "todo_assigned",
        actor,
        todo: {
          id: raw.todo.id,
          title: raw.todo.title,
          dueDate: raw.todo.due_date,
          isDone: raw.todo.done_at !== null,
        },
      };
    }
    case "deadline_reminder": {
      const days = DAYS_BEFORE.find((value) => value === raw.days_before);
      if (days === undefined || !raw.deadline) return null;
      return {
        ...base,
        kind: "deadline_reminder",
        daysBefore: days,
        deadline: {
          id: raw.deadline.id,
          title: raw.deadline.title,
          dueDate: raw.deadline.due_date,
          note: raw.deadline.note,
          repeats:
            !!raw.deadline.recurrence && raw.deadline.recurrence !== "none",
          forMember: toActor(raw.deadline.for_member ?? null),
        },
      };
    }
    case "free_together":
      if (raw.evening_date === null || raw.free_from === null) return null;
      return {
        ...base,
        kind: "free_together",
        eveningDate: raw.evening_date,
        freeFrom: raw.free_from,
      };
    case "shopping_added": {
      const actor = toActor(raw.actor);
      if (!actor || raw.item_count === null || raw.item_count < 1) return null;
      return {
        ...base,
        kind: "shopping_added",
        actor,
        itemCount: raw.item_count,
      };
    }
    case "gift_taken": {
      // Gone without a message when the idea or the reservation is gone.
      const child = raw.reservation?.item?.wishlist?.child;
      if (!raw.reservation || !raw.reservation.item || !child) return null;
      return {
        ...base,
        kind: "gift_taken",
        giverName: raw.reservation.giver_name,
        itemTitle: raw.reservation.item.title,
        childName: child.name,
        childId: child.id,
      };
    }
    case "member_joined": {
      const actor = toActor(raw.actor);
      return actor ? { ...base, kind: "member_joined", actor } : null;
    }
    case "invitation_link_requested": {
      const actor = toActor(raw.actor);
      return actor
        ? { ...base, kind: "invitation_link_requested", actor }
        : null;
    }
    // The occurrence is read separately (see `listNotifications`); an unknown
    // kind is dropped.
    default:
      return null;
  }
}

/**
 * The notifications of the reader: the ones of the last 30 days, the 100 most
 * recent, newest first. The database decides what the reader may see (their
 * own, of their Nest, whose thing they can still read); this function drops
 * the ones whose actor or occurrence it cannot show.
 *
 * - Never throws: a failure gives `{ ok: false, reason }`, to be shown as the
 *   error of the page (never with technical details).
 * - `now` is only for the 30 days window; tests pass a fixed one.
 * - Without `client` it uses the browser client; server code passes the one
 *   from `@/lib/supabase/server`.
 * - Opening the page marks the shown ones read with `markNotificationsRead`.
 */
export async function listNotifications(
  client?: SupabaseClient<Database>,
  now: Date = new Date(),
): Promise<ListNotificationsResult> {
  const since = new Date(
    now.getTime() - NOTIFICATION_DAYS * 86_400_000,
  ).toISOString();

  let rows: RawNotification[];
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error, status } = await supabase
      .from("notifications")
      .select(COLUMNS)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(NOTIFICATION_MAX);
    if (error) return { ok: false, reason: failureOf(status) };
    if (!Array.isArray(data)) return { ok: false, reason: "server" };
    rows = data as unknown as RawNotification[];
  } catch {
    return { ok: false, reason: "network" };
  }

  // Cambi d'orario: the current occurrence of each event, one read each.
  const occurrences = new Map<
    string,
    Promise<EventTimeChangedNotification["event"] | null | "failed">
  >();
  const readOccurrence = (eventId: string, day: string | null) => {
    const key = `${eventId}|${day ?? ""}`;
    let found = occurrences.get(key);
    if (!found) {
      // `ok: true` with no occurrence = «cannot be shown»; `ok: false` = the
      // read failed, and the whole list fails with it (never an incomplete list).
      found = getEventOccurrence(eventId, day, client).then((result) => {
        if (!result.ok) return "failed" as const;
        return result.occurrence
          ? {
              id: result.occurrence.id,
              title: result.occurrence.title,
              startsAt: result.occurrence.startsAt,
              endsAt: result.occurrence.endsAt,
              occurrenceDate: result.occurrence.occurrenceDate,
              location: result.occurrence.location,
            }
          : null;
      });
      occurrences.set(key, found);
    }
    return found;
  };

  // The columns of the kinds of #511 are read only when such a row is there,
  // so the list also works on a database that does not have them yet.
  const extras = new Map<string, ExtraRaw>();
  const needsExtra = rows
    .filter(
      (raw) =>
        raw.kind === "ride_reminder" ||
        raw.kind === "ride_request" ||
        raw.kind === "overlap_tomorrow",
    )
    .map((raw) => raw.id);
  if (needsExtra.length > 0) {
    try {
      const supabase = client ?? createBrowserClient();
      const { data, error, status } = await supabase
        .from("notifications")
        .select(EXTRA_COLUMNS as string)
        .in("id", needsExtra);
      if (error) return { ok: false, reason: failureOf(status) };
      if (!Array.isArray(data)) return { ok: false, reason: "server" };
      for (const row of data as unknown as ExtraRaw[]) extras.set(row.id, row);
    } catch {
      return { ok: false, reason: "network" };
    }
  }

  // Birthdays and occasions: one read for all of them. If it fails, the whole
  // list fails (never a list with a part missing).
  const occasions = await readOccasions(rows, client);
  if (!occasions.ok) return { ok: false, reason: occasions.reason };

  // Things of every day: which turns are already done on their day, and for
  // «Per giorno della settimana» whether somebody is on turn that day. Reads
  // only the turns that will be shown (same rules as the row); if a read
  // fails, the whole list fails.
  const turns = rows.flatMap((raw) =>
    raw.kind === "recurring_todo_turn" &&
    raw.recurring_todo &&
    raw.occurrence_date !== null &&
    DAY_KEY.test(raw.occurrence_date)
      ? [{ todo: raw.recurring_todo, day: raw.occurrence_date }]
      : [],
  );
  const checked = new Set<string>();
  const weekdayPeople = new Set<string>();
  if (turns.length > 0) {
    try {
      const supabase = client ?? createBrowserClient();
      const todoIds = [...new Set(turns.map(({ todo }) => todo.id))];
      const days = [...new Set(turns.map(({ day }) => day))];
      const weekdayIds = [
        ...new Set(
          turns
            .filter(({ todo }) => todo.rotation === "weekday")
            .map(({ todo }) => todo.id),
        ),
      ];
      const [checks, people] = await Promise.all([
        supabase
          .from("recurring_todo_checks")
          .select("todo_id, done_on")
          .in("todo_id", todoIds)
          .in("done_on", days),
        weekdayIds.length === 0
          ? Promise.resolve(null)
          : supabase
              .from("recurring_todo_members")
              .select("todo_id, weekday")
              .in("todo_id", weekdayIds),
      ]);
      if (checks.error) return { ok: false, reason: failureOf(checks.status) };
      if (!Array.isArray(checks.data)) return { ok: false, reason: "server" };
      for (const row of checks.data) {
        checked.add(checkKey(row.todo_id, row.done_on));
      }
      if (people) {
        if (people.error) {
          return { ok: false, reason: failureOf(people.status) };
        }
        if (!Array.isArray(people.data)) return { ok: false, reason: "server" };
        for (const row of people.data) {
          if (row.weekday !== null) {
            weekdayPeople.add(checkKey(row.todo_id, String(row.weekday)));
          }
        }
      }
    } catch {
      return { ok: false, reason: "network" };
    }
  }

  let items: (NotificationItem | null)[];
  try {
    items = await Promise.all(
      rows.map(async (raw): Promise<NotificationItem | null> => {
        if (isOccasionKind(raw.kind))
          return toOccasionItem(raw, occasions.found);
        if (raw.kind === "recurring_todo_turn") {
          const todo = raw.recurring_todo;
          const day = raw.occurrence_date;
          if (!todo || day === null || !DAY_KEY.test(day)) return null;
          return {
            id: raw.id,
            createdAt: raw.created_at,
            readAt: raw.read_at,
            kind: "recurring_todo_turn",
            day,
            todo: {
              id: todo.id,
              title: todo.title,
              time: recurringTodoClock(todo.time_slot, todo.at_time),
              anyone:
                todo.rotation === "anyone" ||
                (todo.rotation === "weekday" &&
                  !weekdayPeople.has(
                    checkKey(todo.id, String(isoWeekday(day))),
                  )),
              forMember: toActor(todo.for_member ?? null),
            },
            isDone: checked.has(checkKey(todo.id, day)),
          };
        }
        if (!(OCCURRENCE_KINDS as readonly string[]).includes(raw.kind)) {
          return toItem(raw);
        }
        if (raw.event_id === null) return null;
        const base = {
          id: raw.id,
          createdAt: raw.created_at,
          readAt: raw.read_at,
        };
        const event = await readOccurrence(raw.event_id, raw.occurrence_date);
        if (event === "failed") throw new OccurrenceReadFailed();
        if (!event) return null;
        const extra = extras.get(raw.id);
        const leg =
          extra?.ride_leg === "escort" || extra?.ride_leg === "pickup"
            ? extra.ride_leg
            : null;
        switch (raw.kind) {
          case "event_time_changed": {
            const actor = toActor(raw.actor);
            return actor
              ? { ...base, kind: "event_time_changed", actor, event }
              : null;
          }
          case "event_reminder":
            return { ...base, kind: "event_reminder", event };
          case "ride_reminder":
            if (
              leg === null ||
              (raw.days_before !== 0 && raw.days_before !== 1)
            ) {
              return null;
            }
            return {
              ...base,
              kind: "ride_reminder",
              event,
              leg,
              daysBefore: raw.days_before,
            };
          case "ride_request": {
            const actor = toActor(raw.actor);
            return actor && leg
              ? { ...base, kind: "ride_request", actor, event, leg }
              : null;
          }
          case "overlap_tomorrow": {
            if (
              !extra?.other_event_id ||
              !extra.subject_member_id ||
              !extra.other_occurrence_date
            ) {
              return null;
            }
            const otherEvent = await readOccurrence(
              extra.other_event_id,
              extra.other_occurrence_date,
            );
            if (otherEvent === "failed") throw new OccurrenceReadFailed();
            if (!otherEvent) return null;
            return {
              ...base,
              kind: "overlap_tomorrow",
              event,
              otherEvent,
              subjectMemberId: extra.subject_member_id,
            };
          }
          default:
            return null;
        }
      }),
    );
  } catch (error) {
    if (!(error instanceof OccurrenceReadFailed)) throw error;
    // The read of an occurrence does not say why it failed.
    const offline =
      typeof navigator !== "undefined" && navigator.onLine === false;
    return { ok: false, reason: offline ? "network" : "server" };
  }

  return {
    ok: true,
    notifications: items.filter((item): item is NotificationItem => !!item),
  };
}

export type CountNotificationsResult =
  { ok: true; count: number } | { ok: false; reason: NotificationFailure };

/**
 * How many notifications the page would show are not read (the number of the
 * bell): those of the last 30 days that the reader can still see, among the
 * 100 most recent. Decided by the database.
 *
 * Never throws. The bell shows no number when this fails, and no error.
 */
export async function countUnreadNotifications(
  client?: SupabaseClient<Database>,
): Promise<CountNotificationsResult> {
  try {
    const supabase = client ?? createBrowserClient();
    const { data, error, status } = await supabase.rpc(
      "count_unread_notifications",
    );
    if (error) return { ok: false, reason: failureOf(status) };
    if (typeof data !== "number" || !Number.isFinite(data) || data < 0) {
      return { ok: false, reason: "server" };
    }
    return { ok: true, count: Math.floor(data) };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type MarkReadResult =
  { ok: true } | { ok: false; reason: NotificationFailure };

/** The database accepts at most this many ids in one call. */
const MARK_READ_MAX = 200;

/**
 * Marks as read the notifications with these ids. Only ids travel; the
 * database marks only the reader's own. An empty list does nothing and
 * succeeds; more than 200 ids go in several calls.
 *
 * Never throws: «Segna tutte come lette» tells `network` from `server` to
 * choose its message.
 */
export async function markNotificationsRead(
  ids: readonly string[],
  client?: SupabaseClient<Database>,
): Promise<MarkReadResult> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return { ok: true };
  try {
    const supabase = client ?? createBrowserClient();
    for (let start = 0; start < unique.length; start += MARK_READ_MAX) {
      const { error, status } = await supabase.rpc("mark_notifications_read", {
        p_ids: unique.slice(start, start + MARK_READ_MAX),
      });
      if (error) return { ok: false, reason: failureOf(status) };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type SnoozeResult =
  | "ok"
  /** The database refuses: already put off, or too late (`55000`) */
  | "not_snoozable"
  | NotificationFailure;

/**
 * «Dopo» on the alert of 30 days before a birthday of a child (#715): the
 * alert comes back one week later. Only the id travels; the database decides
 * who may and when. Never throws.
 */
export async function snoozeChildBirthdayAlert(
  id: string,
  client?: SupabaseClient<Database>,
): Promise<SnoozeResult> {
  try {
    const supabase = client ?? createBrowserClient();
    const { error, status } = await supabase.rpc(
      "snooze_child_birthday_alert",
      {
        p_notification_id: id,
      },
    );
    if (!error) return "ok";
    // `55000` is the answer of the database, whatever the status says.
    if (error.code === "55000") return "not_snoozable";
    return failureOf(status);
  } catch {
    return "network";
  }
}
