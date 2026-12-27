/**
 * Reads and writes of the deadlines (A9, #542), with the session of the
 * signed-in user: RLS decides what is visible, so the «Solo io» deadlines of
 * the others never arrive. On a failure only the fact is kept: the error
 * object can carry the whole row in `details`, so it is never read, shown or
 * logged.
 */

import type { DeadlineRecurrence } from "@/lib/deadline-recurrence";
import { createClient } from "@/lib/supabase/client";

export type DeadlineValues = {
  title: string;
  /** `YYYY-MM-DD` */
  dueDate: string;
  assigneeIds: string[];
  forMemberId: string | null;
  isPrivate: boolean;
  /** Days before (0 = the day itself) */
  reminders: number[];
  recurrence: DeadlineRecurrence;
  /** Only with `every_n_days` */
  intervalDays: number | null;
  note: string | null;
};

export type DeadlineRecord = DeadlineValues & {
  id: string;
  createdById: string | null;
};

export type ReadDeadline =
  | { status: "found"; record: DeadlineRecord }
  | { status: "gone" }
  | { status: "failed" };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readDeadline(id: string): Promise<ReadDeadline> {
  if (!ID.test(id)) return { status: "gone" };
  try {
    const supabase = createClient();
    const [deadline, assignees] = await Promise.all([
      supabase
        .from("deadlines")
        .select(
          "id, title, due_date, note, for_member_id, is_private, created_by_member_id, reminder_days, recurrence, recurrence_interval_days",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("deadline_assignees")
        .select("member_id")
        .eq("deadline_id", id)
        .order("created_at", { ascending: true })
        .order("member_id", { ascending: true }),
    ]);
    if (deadline.error || assignees.error) return { status: "failed" };
    const row = deadline.data;
    if (!row) return { status: "gone" };
    return {
      status: "found",
      record: {
        id: row.id,
        title: row.title,
        dueDate: row.due_date,
        assigneeIds: assignees.data.map((assignee) => assignee.member_id),
        forMemberId: row.for_member_id,
        isPrivate: row.is_private,
        createdById: row.created_by_member_id,
        reminders: row.reminder_days,
        recurrence: row.recurrence,
        intervalDays: row.recurrence_interval_days,
        note: row.note,
      },
    };
  } catch {
    return { status: "failed" };
  }
}

/** The arguments `create_deadline` and `update_deadline` share. */
function rpcValues(values: DeadlineValues) {
  return {
    p_title: values.title,
    p_due_date: values.dueDate,
    p_assignee_member_ids: values.assigneeIds,
    // The functions take null as «none»; the generated types do not know it.
    p_note: values.note as string,
    p_for_member_id: values.forMemberId as string,
    p_is_private: values.isPrivate,
    p_reminder_days: values.reminders,
    p_recurrence: values.recurrence,
    p_recurrence_interval_days: (values.recurrence === "every_n_days"
      ? values.intervalDays
      : null) as number,
  };
}

export async function createDeadline(
  values: DeadlineValues,
): Promise<"ok" | "failed"> {
  try {
    const { error } = await createClient().rpc(
      "create_deadline",
      rpcValues(values),
    );
    return error ? "failed" : "ok";
  } catch {
    return "failed";
  }
}

/** `gone` (`P0002`): not there any more for this user. */
export async function updateDeadline(
  id: string,
  values: DeadlineValues,
): Promise<"ok" | "gone" | "failed"> {
  try {
    const { error } = await createClient().rpc("update_deadline", {
      p_deadline_id: id,
      ...rpcValues(values),
    });
    if (!error) return "ok";
    return error.code === "P0002" ? "gone" : "failed";
  } catch {
    return "failed";
  }
}

/** A deadline already gone counts as removed. */
export async function deleteDeadline(id: string): Promise<"ok" | "failed"> {
  try {
    const { error } = await createClient()
      .from("deadlines")
      .delete()
      .eq("id", id);
    return error ? "failed" : "ok";
  } catch {
    return "failed";
  }
}

/** Moves a deadline that repeats to `dueDate`; gives back the day it had. */
export async function completeDeadline(
  id: string,
  dueDate: string,
): Promise<{ status: "ok"; previous: string } | { status: "failed" }> {
  try {
    const { data, error } = await createClient().rpc("complete_deadline", {
      p_deadline_id: id,
      p_due_date: dueDate,
    });
    return error || !data
      ? { status: "failed" }
      : { status: "ok", previous: data };
  } catch {
    return { status: "failed" };
  }
}

export async function undoCompleteDeadline(
  id: string,
  dueDate: string,
): Promise<"ok" | "failed"> {
  try {
    const { error } = await createClient().rpc("undo_complete_deadline", {
      p_deadline_id: id,
      p_due_date: dueDate,
    });
    return error ? "failed" : "ok";
  } catch {
    return "failed";
  }
}
