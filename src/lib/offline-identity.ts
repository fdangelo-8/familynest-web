/**
 * Who the queue belongs to: the Nest and the member of the session (#691).
 * Kept only in memory, read once with the signed-in client while the network is
 * there, so that something can be queued when it is gone.
 */

// Two helpers of the library, taken one by one: the index would bring the
// whole client into the offline page.
import { stringFromBase64URL } from "@supabase/ssr/dist/main/utils/base64url";
import { combineChunks } from "@supabase/ssr/dist/main/utils/chunker";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/** The browser client writes the session as `base64-<JSON>` cookies. */
const BASE64_PREFIX = "base64-";

function cookieValue(name: string): string | null {
  for (const part of document.cookie.split(";")) {
    const index = part.indexOf("=");
    if (index < 0 || part.slice(0, index).trim() !== name) continue;
    return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
}

/**
 * The user (`auth.uid`) of the session saved in this browser, read without the
 * network and without renewing it (#1192): an expired token is still the same
 * person. Null when there is no session or it cannot be read. It says who the
 * device data belongs to, never what that person may do.
 */
export async function savedSessionUserId(): Promise<string | null> {
  try {
    const host = new URL(getPublicEnv().supabaseUrl).hostname;
    // The storage key of the library.
    const key = `sb-${host.split(".")[0]}-auth-token`;
    const saved = await combineChunks(key, cookieValue);
    if (!saved) return null;
    const session = JSON.parse(
      saved.startsWith(BASE64_PREFIX)
        ? stringFromBase64URL(saved.slice(BASE64_PREFIX.length))
        : saved,
    ) as { user?: { id?: unknown } } | null;
    const id = session?.user?.id;
    return typeof id === "string" && id ? id : null;
  } catch {
    return null;
  }
}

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
