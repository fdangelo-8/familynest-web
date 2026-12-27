import type { SupabaseClient } from "@supabase/supabase-js";
import { startOfDay, toDayKey } from "@/lib/datetime";
import { failureOf, type NotificationFailure } from "@/lib/notifications";
import type { Database } from "@/types/database";
import type { Member, SummaryData } from "./model";

type Client = SupabaseClient<Database>;

/** Who is reading and who is in the Nest. */
export type PageContext = {
  /** null if the signed-in user has no member row (should not happen) */
  meId: string | null;
  members: Member[];
};

/** The reads of today for the summary, or their failure. */
export type SummaryState =
  { kind: "ready"; data: SummaryData } | { kind: "error" };

/** The Nest members and the one of the reader. Null when it cannot be read. */
export async function readContext(client: Client): Promise<PageContext | null> {
  try {
    const { data: session } = await client.auth.getSession();
    const userId = session.session?.user.id;
    if (!userId) return null;
    const { data, error } = await client
      .from("household_members")
      .select("id, name, color, kind, user_id")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    if (error || !data) return null;
    return {
      meId: data.find((member) => member.user_id === userId)?.id ?? null,
      members: data.map((member) => ({
        id: member.id,
        name: member.name,
        color: member.color,
        kind: member.kind,
      })),
    };
  } catch {
    return null;
  }
}

/**
 * «Da stamattina»: from 00:00 of today in Rome, the things somebody else added
 * to the shopping list (only how many) and did among the things to do the
 * reader can see. A failed read fails the whole summary, never a part of it.
 */
export async function readSummary(
  client: Client,
  context: PageContext,
  now: Date,
): Promise<SummaryState> {
  if (context.meId === null) return { kind: "error" };
  const since = startOfDay(toDayKey(now)).toISOString();
  try {
    const [shopping, todos] = await Promise.all([
      client
        .from("shopping_items")
        .select("id", { count: "exact", head: true })
        .gte("created_at", since)
        .neq("added_by_member_id", context.meId),
      client
        .from("todos")
        .select("done_by_member_id")
        .gte("done_at", since)
        .neq("done_by_member_id", context.meId),
    ]);
    if (shopping.error || todos.error || !todos.data) return { kind: "error" };
    const done = new Map<string, number>();
    for (const row of todos.data) {
      if (row.done_by_member_id) {
        done.set(
          row.done_by_member_id,
          (done.get(row.done_by_member_id) ?? 0) + 1,
        );
      }
    }
    return {
      kind: "ready",
      data: {
        shopping: shopping.count ?? 0,
        done: [...done].map(([memberId, count]) => ({ memberId, count })),
      },
    };
  } catch {
    return { kind: "error" };
  }
}

export type ActionResult =
  | { kind: "done"; undo: () => Promise<NotificationFailure | null> }
  /** Somebody else did it after the page opened: nothing was written */
  | { kind: "already" }
  /** Deleted after the page opened */
  | { kind: "gone" }
  | { kind: "failed"; failure: NotificationFailure };

const failed = (status: number): ActionResult => ({
  kind: "failed",
  failure: failureOf(status),
});

/** A write of «Annulla»: null = done, else why it failed. */
async function undoWith(
  write: () => PromiseLike<{ error: unknown; status: number }>,
): Promise<NotificationFailure | null> {
  try {
    const { error, status } = await write();
    return error ? failureOf(status) : null;
  } catch {
    return "network";
  }
}

/**
 * «Fatto»: marks a thing to do as done with the time of the tap, only if it
 * is still to do (the database keeps the first time and author anyway). No
 * `.select()` after the write: when nothing changed, it reads the thing
 * apart to tell «already done» from «gone».
 */
export async function completeTodo(
  client: Client,
  todoId: string,
): Promise<ActionResult> {
  const undo = () =>
    undoWith(() =>
      client.from("todos").update({ done_at: null }).eq("id", todoId),
    );
  try {
    const { error, count, status } = await client
      .from("todos")
      .update({ done_at: new Date().toISOString() }, { count: "exact" })
      .eq("id", todoId)
      .is("done_at", null);
    if (error) return failed(status);
    if ((count ?? 0) > 0) return { kind: "done", undo };
    const read = await client
      .from("todos")
      .select("done_at")
      .eq("id", todoId)
      .maybeSingle();
    if (read.error) return failed(read.status);
    if (!read.data) return { kind: "gone" };
    return read.data.done_at
      ? { kind: "already" }
      : { kind: "failed", failure: "server" };
  } catch {
    return { kind: "failed", failure: "network" };
  }
}

/**
 * «Fatta» of a deadline that repeats: `complete_deadline` moves it to its next
 * date and gives back the one it had, which «Annulla» puts back.
 */
export async function completeDeadline(
  client: Client,
  deadlineId: string,
  dueDate: string,
): Promise<ActionResult> {
  try {
    const read = await client
      .from("deadlines")
      .select("due_date")
      .eq("id", deadlineId)
      .maybeSingle();
    if (read.error) return failed(read.status);
    if (!read.data) return { kind: "gone" };
    if (read.data.due_date !== dueDate) return { kind: "already" };
    const { data, error, status } = await client.rpc("complete_deadline", {
      p_deadline_id: deadlineId,
    });
    if (error) {
      return error.code === "42501" ? { kind: "gone" } : failed(status);
    }
    const previous = data;
    return {
      kind: "done",
      undo: () =>
        undoWith(() =>
          client.rpc("undo_complete_deadline", {
            p_deadline_id: deadlineId,
            p_due_date: previous,
          }),
        ),
    };
  } catch {
    return { kind: "failed", failure: "network" };
  }
}

/** «La faccio io»: the thing of every day is done today by the reader. */
export async function completeRecurring(
  client: Client,
  todoId: string,
  day: string,
): Promise<ActionResult> {
  const set = (done: boolean) =>
    client.rpc("set_recurring_todo_done", {
      p_todo_id: todoId,
      p_done: done,
    });
  try {
    const read = await client
      .from("recurring_todo_checks")
      .select("todo_id")
      .eq("todo_id", todoId)
      .eq("done_on", day);
    if (read.error) return failed(read.status);
    if (read.data.length > 0) return { kind: "already" };
    const { error, status } = await set(true);
    if (error) {
      // The database answers `42501` for a thing that is not there any more.
      return error.code === "42501" ? { kind: "gone" } : failed(status);
    }
    return { kind: "done", undo: () => undoWith(() => set(false)) };
  } catch {
    return { kind: "failed", failure: "network" };
  }
}
