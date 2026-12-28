import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { isSharedDevice } from "./shared-device";
import {
  SHARED_SESSION_EXPIRED_PATH,
  isSharedSessionExpired,
} from "./shared-session-limit";

/**
 * For the session check of the pages of the app: on a shared phone a session
 * older than 12 hours goes to the route that closes it (a page cannot write
 * cookies). A token that cannot be read for a technical error changes nothing.
 */
export async function enforceSharedSessionLimit(
  supabase: SupabaseClient<Database>,
): Promise<void> {
  if (!isSharedDevice(await cookies())) return;
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return;
  if (isSharedSessionExpired(data.claims.amr, Date.now())) {
    redirect(SHARED_SESSION_EXPIRED_PATH);
  }
}
