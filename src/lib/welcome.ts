import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysToDayKey, startOfDay, toDayKey } from "@/lib/datetime";
import type { Database } from "@/types/database";

/**
 * The only place where pages read the welcome of a member who has just joined
 * with an invitation (issue #30, decision of 29/10): it calls
 * `current_member_welcome()` and tells apart, in the type, «no welcome» from a
 * welcome with or without the name of who invited. It returns nothing else.
 */
export type MemberWelcome =
  /** No welcome to show (no row: not invited, or more than 24 hours ago) */
  | { status: "none" }
  /** Welcome, with the name of who invited */
  | { status: "named"; inviterName: string }
  /** Welcome, but the person who invited left the Nest */
  | { status: "unnamed" }
  /** The function could not be read */
  | { status: "error" };

/** Reads the welcome of the signed-in member. Never throws. */
export async function readMemberWelcome(
  client: SupabaseClient<Database>,
): Promise<MemberWelcome> {
  let rows: unknown;
  try {
    const supabase = client;
    const { data, error } = await supabase.rpc("current_member_welcome");
    if (error || !Array.isArray(data)) return { status: "error" };
    rows = data;
  } catch {
    return { status: "error" };
  }

  const first = (rows as unknown[])[0];
  if (first === undefined) return { status: "none" };
  if (typeof first !== "object" || first === null) return { status: "error" };

  // The generated type says `string`, but the name is null when the inviter left.
  const name = (first as { inviter_name?: unknown }).inviter_name;
  if (typeof name === "string" && name.trim() !== "") {
    return { status: "named", inviterName: name };
  }
  if (name === null || name === undefined || name === "") {
    return { status: "unnamed" };
  }
  return { status: "error" };
}

/** An adult with an account who joined the Nest after the reader. */
export type JoinedAdult = { id: string; name: string; joined_at: string };

export type JoinedAdults =
  { status: "ok"; adults: JoinedAdult[] } | { status: "error" };

/**
 * Adults with an account who joined the Nest after the reader and until the end
 * of the Rome day after their `joined_at` (issue #794, B3 #562): the content of
 * the «In casa» notice. Newest first, only `id`, `name` and `joined_at`
 * (`user_id` is only a filter and never comes back). Dismissals and the limit
 * of two notices are the job of the Oggi page. Never throws.
 */
export async function readJoinedAdults(
  client: SupabaseClient<Database>,
  now: Date = new Date(),
): Promise<JoinedAdults> {
  try {
    const { data: auth, error: authError } = await client.auth.getUser();
    const userId = auth?.user?.id;
    if (authError || !userId) return { status: "error" };

    const { data: mine, error: mineError } = await client
      .from("household_members")
      .select("joined_at")
      .eq("user_id", userId)
      .limit(1);
    if (mineError || !Array.isArray(mine)) return { status: "error" };
    const readerJoinedAt = mine[0]?.joined_at;
    // No row or no date: nobody can have joined after.
    if (!readerJoinedAt) return { status: "ok", adults: [] };

    // Visible until the end of the Rome day after `joined_at`, so `joined_at`
    // must be on or after 00:00 of Rome yesterday.
    const oldest = startOfDay(addDaysToDayKey(toDayKey(now), -1));
    const { data, error } = await client
      .from("household_members")
      .select("id, name, joined_at")
      .not("user_id", "is", null)
      .neq("user_id", userId)
      .gt("joined_at", readerJoinedAt)
      .gte("joined_at", oldest.toISOString())
      .order("joined_at", { ascending: false });
    if (error || !Array.isArray(data)) return { status: "error" };

    const adults: JoinedAdult[] = [];
    for (const row of data) {
      if (row.joined_at === null) continue;
      adults.push({ id: row.id, name: row.name, joined_at: row.joined_at });
    }
    return { status: "ok", adults };
  } catch {
    return { status: "error" };
  }
}
