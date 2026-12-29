/**
 * Who the queue belongs to: the Nest and the member of the session (#691).
 * Kept only in memory, read once with the signed-in client while the network is
 * there, so that something can be queued when it is gone.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type QueueIdentity = { householdId: string; meId: string };

export type IdentityRead =
  | { status: "ok"; identity: QueueIdentity }
  /** No answer, or a server error: try again later */
  | { status: "retry" }
  /** No session, or no Nest any more */
  | { status: "gone" };

let known: QueueIdentity | null = null;

export function knownQueueIdentity(): QueueIdentity | null {
  return known;
}

export function forgetQueueIdentity(): void {
  known = null;
}

export async function readQueueIdentity(
  supabase: SupabaseClient<Database>,
): Promise<IdentityRead> {
  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) {
      // Offline, an expired token cannot be renewed: that is not a lost session.
      return sessionError || !navigator.onLine
        ? { status: "retry" }
        : { status: "gone" };
    }
    const household = await supabase.rpc("current_household_id");
    if (household.error) return { status: "retry" };
    if (!household.data) return { status: "gone" };
    const me = await supabase
      .from("household_members")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();
    if (me.error) return { status: "retry" };
    if (!me.data) return { status: "gone" };
    known = { householdId: household.data, meId: me.data.id };
    return { status: "ok", identity: known };
  } catch {
    return { status: "retry" };
  }
}
