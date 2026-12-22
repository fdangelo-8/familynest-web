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
  isAdmin: boolean;
  householdId: string;
};

/** What the counts need of a thing to do: nothing about its title. */
export type OpenTodo = {
  id: string;
  isPrivate: boolean;
  createdById: string | null;
  /** The people it is for (the old column and the table of the assignees) */
  assigneeIds: string[];
};

export type Household = {
  firstShoppingAt: string | null;
  starterCompletedAt: string | null;
  /** Provider of the first calendar account of the person, if any */
  calendarProvider: "google" | "outlook" | null;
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
  shoppingCount: number;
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
      .select("id, is_admin")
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
    isAdmin: me.data.is_admin,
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

async function readTodos(client: Client): Promise<OpenTodo[]> {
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
    const [people, events, todos, shoppingCount, household, invites, welcomed] =
      await Promise.all([
        readPeople(client),
        readEvents(client, todayKey),
        readTodos(client),
        readShoppingCount(client),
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
        shoppingCount,
        household,
        invites,
        welcome: welcomed.status === "error" ? { status: "none" } : welcomed,
      },
    };
  } catch (error) {
    // Anything that is not a failure with a known answer is a lost connection.
    return {
      ok: false,
      reason:
        error instanceof ReadFailed && error.message === "server"
          ? "server"
          : "network",
    };
  }
}
