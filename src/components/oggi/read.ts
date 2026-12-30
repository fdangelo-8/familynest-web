import type { SupabaseClient } from "@supabase/supabase-js";
import {
  keyEvents,
  type KeyedEvent,
  type Member,
} from "@/components/calendario/model";
import { addDaysToDayKey, getWeekStartKey, startOfDay } from "@/lib/datetime";
import { listCalendarEvents } from "@/lib/household-events";
import { readMemberWelcome, type MemberWelcome } from "@/lib/welcome";
import type { Database } from "@/types/database";

/**
 * Everything Oggi (#534, A1a) reads in the browser, with the signed-in session
 * (RLS applies: the «Solo io» of the others never arrive). All or nothing: if
 * one part fails the whole reading fails (`{ ok: false }`), nothing is shown
 * half-way. No error text or detail is ever kept (it could carry titles).
 */

export type Client = SupabaseClient<Database>;

/** Days read after today: tomorrow and «I prossimi giorni» (today plus 7). */
export const READ_DAYS = 8;
// (`READ_DAYS` counts from today: the reading ends before today plus 8 days.)

export type People = {
  /** In the order of the Nest */
  members: Member[];
  meId: string;
  /** The person who created the Nest: the starter list is theirs */
  isCreator: boolean;
  householdId: string;
};

/** A thing to do still open: what the counts and the box «Le mie cose» show. */
export type OpenTodo = {
  id: string;
  title: string;
  isPrivate: boolean;
  createdById: string | null;
  /** `YYYY-MM-DD`, a day without time */
  dueDate: string | null;
  forId: string | null;
  createdAt: string;
  /** The people it is for (the old column and the table of the assignees) */
  assigneeIds: string[];
};

/** A thing still to buy: what the box «Spesa» shows. */
export type OpenShoppingItem = {
  id: string;
  name: string;
  quantity: string | null;
  createdAt: string;
  assigneeIds: string[];
};

/** A deadline from today on: what the box «Scadenze» shows. */
export type OpenDeadline = {
  id: string;
  title: string;
  /** `YYYY-MM-DD` */
  dueDate: string;
  isPrivate: boolean;
  forId: string | null;
  recurrence: Database["public"]["Enums"]["deadline_recurrence"];
  intervalDays: number | null;
  assigneeIds: string[];
};

/** Boxes the person can put in Oggi (the others of the database are hidden). */
export type HomeTile = "my_things" | "shopping" | "deadlines";
export type TileSize = Database["public"]["Enums"]["today_tile_size"];

/** One place of the layout: «La giornata» (`day`) and the three boxes. */
export type LayoutEntry = {
  tile: "day" | HomeTile;
  enabled: boolean;
  size: TileSize;
};

export type Household = {
  firstShoppingAt: string | null;
  starterCompletedAt: string | null;
  /** Provider of the first calendar account of the person, if any */
  calendarProvider: "google" | "outlook" | "icloud" | null;
  hasLinkedCalendar: boolean;
};

export type InviteEntry = {
  memberId: string;
  status: "pending" | "accepted";
  expiresAt: string;
};

export type OggiData = {
  people: People;
  events: KeyedEvent[];
  todos: OpenTodo[];
  shopping: OpenShoppingItem[];
  /** Same number as `shopping.length` (the count of the top) */
  shoppingCount: number;
  deadlines: OpenDeadline[];
  /** The layout of the person: the enabled ones first, in order */
  layout: LayoutEntry[];
  household: Household;
  invites: InviteEntry[];
  welcome: MemberWelcome;
};

/** `network`: no answer arrived or the browser is offline; `server` the rest. */
export type ReadFailure = "network" | "server";

export type OggiRead =
  { ok: true; data: OggiData } | { ok: false; reason: ReadFailure };

class ReadFailed extends Error {}

/**
 * `status` 0 (no answer) or an offline browser is the network; any other
 * answer is the server's. `null`: the helper did not tell the status, only the
 * browser can say.
 */
function failure(status: number | null): ReadFailed {
  const offline =
    typeof navigator !== "undefined" && navigator.onLine === false;
  return new ReadFailed(offline || status === 0 ? "network" : "server");
}

async function readPeople(client: Client): Promise<People> {
  const { data: session } = await client.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new ReadFailed("server");
  const [members, me, household] = await Promise.all([
    client
      .from("household_members")
      .select("id, name, color, kind")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    client
      .from("household_members")
      .select("id, created_at, joined_at")
      .eq("user_id", userId)
      .maybeSingle(),
    client.rpc("current_household_id"),
  ]);
  for (const result of [members, me, household]) {
    if (result.error) throw failure(result.status);
  }
  if (!members.data || !me.data || !household.data) {
    throw new ReadFailed("server");
  }
  return {
    members: members.data,
    meId: me.data.id,
    // Same rule as `nestSetupRole`: whoever created the Nest joined when the
    // row was written; who came with an invitation joined later.
    isCreator:
      me.data.joined_at !== null &&
      Date.parse(me.data.joined_at) <= Date.parse(me.data.created_at),
    householdId: household.data,
  };
}

async function readEvents(client: Client, todayKey: string) {
  // `list_calendar_events` also says who picks up (the lens «Io», `isInvolved`)
  // From Monday of this week (the starter step «un impegno questa settimana»
  // counts the days already gone) up to a week after today.
  const result = await listCalendarEvents(
    startOfDay(getWeekStartKey(todayKey)),
    startOfDay(addDaysToDayKey(todayKey, READ_DAYS)),
    client,
    { keepLocation: true },
  );
  if (!result.ok) throw failure(null);
  return keyEvents(result.events);
}

export async function readTodos(client: Client): Promise<OpenTodo[]> {
  const { data, error, status } = await client
    .from("todos")
    .select(
      "id, title, is_private, created_by_member_id, assignee_member_id, due_date, for_member_id, created_at, todo_assignees(member_id)",
    )
    .is("done_at", null);
  if (error) throw failure(status);
  if (!data) throw new ReadFailed("server");
  return data.map((row) => {
    const ids = new Set<string>();
    if (row.assignee_member_id) ids.add(row.assignee_member_id);
    for (const assignee of row.todo_assignees ?? []) {
      ids.add(assignee.member_id);
    }
    return {
      id: row.id,
      title: row.title,
      isPrivate: row.is_private,
      createdById: row.created_by_member_id,
      dueDate: row.due_date,
      forId: row.for_member_id,
      createdAt: row.created_at,
      assigneeIds: [...ids],
    };
  });
}

/** The things to buy, in the order they were put on the list. */
export async function readShopping(
  client: Client,
): Promise<OpenShoppingItem[]> {
  const { data, error, status } = await client
    .from("shopping_items")
    .select(
      "id, name, quantity, created_at, shopping_item_assignees(member_id)",
    )
    .is("checked_at", null)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw failure(status);
  if (!data) throw new ReadFailed("server");
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    createdAt: row.created_at,
    assigneeIds: (row.shopping_item_assignees ?? []).map(
      (link) => link.member_id,
    ),
  }));
}

/** The deadlines from today on (`todayKey`, Rome), by date. */
export async function readDeadlines(
  client: Client,
  todayKey: string,
): Promise<OpenDeadline[]> {
  const { data, error, status } = await client
    .from("deadlines")
    .select(
      "id, title, due_date, is_private, for_member_id, recurrence, recurrence_interval_days, deadline_assignees(member_id)",
    )
    .gte("due_date", todayKey)
    .order("due_date", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw failure(status);
  if (!data) throw new ReadFailed("server");
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    dueDate: row.due_date,
    isPrivate: row.is_private,
    forId: row.for_member_id,
    recurrence: row.recurrence,
    intervalDays: row.recurrence_interval_days,
    assigneeIds: (row.deadline_assignees ?? []).map((link) => link.member_id),
  }));
}

const HOME_TILES: readonly string[] = ["my_things", "shopping", "deadlines"];

/**
 * The layout of the person (`get_today_layout`): «La giornata» and the three
 * boxes. `pets` and `birthdays` are dropped: they are in neither Oggi nor
 * «Personalizza Oggi» (decision of 20/12). The enabled ones come first, in
 * their order.
 */
export async function readLayout(client: Client): Promise<LayoutEntry[]> {
  const { data, error, status } = await client.rpc("get_today_layout");
  if (error) throw failure(status);
  if (!data || data.length === 0) throw new ReadFailed("server");
  const entries: LayoutEntry[] = [];
  for (const row of data) {
    if (row.tile !== "day" && !HOME_TILES.includes(row.tile)) continue;
    entries.push({
      tile: row.tile as LayoutEntry["tile"],
      enabled: row.enabled,
      size: row.size,
    });
  }
  // «La giornata» is always in, first.
  const day = entries.find((entry) => entry.tile === "day");
  if (!day) throw new ReadFailed("server");
  return [
    { ...day, enabled: true },
    ...entries.filter((entry) => entry.tile !== "day"),
  ];
}

async function readHousehold(client: Client): Promise<Household> {
  const [household, accounts] = await Promise.all([
    client
      .from("households")
      .select("first_shopping_item_at, starter_list_completed_at")
      .maybeSingle(),
    // The policies give back only the person's own accounts; nothing but the
    // provider of the first one leaves this function.
    client
      .from("calendar_accounts")
      .select("provider")
      .order("created_at", { ascending: true })
      .limit(1),
  ]);
  if (household.error) throw failure(household.status);
  if (accounts.error) throw failure(accounts.status);
  if (!household.data || !accounts.data) throw new ReadFailed("server");
  return {
    firstShoppingAt: household.data.first_shopping_item_at,
    starterCompletedAt: household.data.starter_list_completed_at,
    calendarProvider: accounts.data[0]?.provider ?? null,
    hasLinkedCalendar: accounts.data.length > 0,
  };
}

async function readInvites(client: Client): Promise<InviteEntry[]> {
  // Only the administrators can read invitations: for the others it is empty.
  const { data, error, status } = await client
    .from("invitations")
    .select("member_id, status, expires_at")
    .in("status", ["pending", "accepted"]);
  if (error) throw failure(status);
  if (!data) throw new ReadFailed("server");
  return data.flatMap((row) =>
    row.status === "pending" || row.status === "accepted"
      ? [
          {
            memberId: row.member_id,
            status: row.status,
            expiresAt: row.expires_at,
          },
        ]
      : [],
  );
}

/**
 * Reads all the parts at once. `welcome` is only read when the page does not
 * know it yet; a welcome that cannot be read is «none», it never fails the page.
 */
export async function readOggi(
  client: Client,
  todayKey: string,
  welcome: MemberWelcome | null,
): Promise<OggiRead> {
  try {
    const [
      people,
      events,
      todos,
      shopping,
      deadlines,
      layout,
      household,
      invites,
      welcomed,
    ] = await Promise.all([
      readPeople(client),
      readEvents(client, todayKey),
      readTodos(client),
      readShopping(client),
      readDeadlines(client, todayKey),
      readLayout(client),
      readHousehold(client),
      readInvites(client),
      welcome && welcome.status !== "error"
        ? Promise.resolve(welcome)
        : readMemberWelcome(client),
    ]);
    return {
      ok: true,
      data: {
        people,
        events,
        todos,
        shopping,
        shoppingCount: shopping.length,
        deadlines,
        layout,
        household,
        invites,
        welcome: welcomed.status === "error" ? { status: "none" } : welcomed,
      },
    };
  } catch (error) {
    return { ok: false, reason: failureReason(error) };
  }
}

/** Anything that is not a failure with a known answer is a lost connection. */
function failureReason(error: unknown): ReadFailure {
  return error instanceof ReadFailed && error.message === "server"
    ? "server"
    : "network";
}

/** What «Personalizza Oggi» needs: the layout and the numbers of the boxes. */
export type PersonalizeData = {
  layout: LayoutEntry[];
  meId: string;
  todos: TodoCountRow[];
  shoppingCount: number;
  deadlines: DeadlineCountRow[];
};

/** What is needed to count the things to do: no title, no name. */
export type TodoCountRow = Pick<
  OpenTodo,
  "id" | "isPrivate" | "createdById" | "assigneeIds"
>;
export type DeadlineCountRow = Pick<OpenDeadline, "id" | "isPrivate">;

async function readTodoCounts(client: Client): Promise<TodoCountRow[]> {
  const { data, error, status } = await client
    .from("todos")
    .select(
      "id, is_private, created_by_member_id, assignee_member_id, todo_assignees(member_id)",
    )
    .is("done_at", null);
  if (error) throw failure(status);
  if (!data) throw new ReadFailed("server");
  return data.map((row) => {
    const ids = new Set<string>();
    if (row.assignee_member_id) ids.add(row.assignee_member_id);
    for (const assignee of row.todo_assignees ?? []) {
      ids.add(assignee.member_id);
    }
    return {
      id: row.id,
      isPrivate: row.is_private,
      createdById: row.created_by_member_id,
      assigneeIds: [...ids],
    };
  });
}

async function readShoppingCount(client: Client): Promise<number> {
  const { data, error, status } = await client
    .from("shopping_items")
    .select("id")
    .is("checked_at", null);
  if (error) throw failure(status);
  if (!data) throw new ReadFailed("server");
  return data.length;
}

async function readDeadlineCounts(
  client: Client,
  todayKey: string,
): Promise<DeadlineCountRow[]> {
  const { data, error, status } = await client
    .from("deadlines")
    .select("id, is_private")
    .gte("due_date", todayKey);
  if (error) throw failure(status);
  if (!data) throw new ReadFailed("server");
  return data.map((row) => ({ id: row.id, isPrivate: row.is_private }));
}

export type PersonalizeRead =
  { ok: true; data: PersonalizeData } | { ok: false; reason: ReadFailure };

/**
 * Reads the layout and the counts of the boxes (all or nothing). Only the
 * person of the session is read: no name of the others.
 */
export async function readPersonalize(
  client: Client,
  todayKey: string,
): Promise<PersonalizeRead> {
  try {
    const { data: session } = await client.auth.getSession();
    const userId = session.session?.user.id;
    if (!userId) throw new ReadFailed("server");
    const [layout, me, todos, shopping, deadlines] = await Promise.all([
      readLayout(client),
      client
        .from("household_members")
        .select("id")
        .eq("user_id", userId)
        .maybeSingle(),
      readTodoCounts(client),
      readShoppingCount(client),
      readDeadlineCounts(client, todayKey),
    ]);
    if (me.error) throw failure(me.status);
    if (!me.data) throw new ReadFailed("server");
    return {
      ok: true,
      data: {
        layout,
        meId: me.data.id,
        todos,
        shoppingCount: shopping,
        deadlines,
      },
    };
  } catch (error) {
    return { ok: false, reason: failureReason(error) };
  }
}
