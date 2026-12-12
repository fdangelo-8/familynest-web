import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";

/**
 * The steps of the list «Per cominciare» that a page completes (issue #794,
 * B3 #562). `calendar` is not here on purpose: the database writes it when a
 * calendar is linked, and `complete_join_step` refuses it from the page.
 */
export type PageJoinStep = "notifications" | "week";

/**
 * Tells the database that the signed-in member did one of the steps of the
 * list. Fire and forget: it never throws, shows nothing, logs nothing and does
 * not retry. With any error (network, server, no list) it ends in silence and
 * the next time the person does the same thing it tries again. Whoever has no
 * list (created the Nest, or was already there) can call it: nothing is written.
 *
 * Pages call it with the step only and do not wait for it; `client` exists so
 * that tests can pass their own session.
 */
export async function completeJoinStep(
  step: PageJoinStep,
  client?: SupabaseClient<Database>,
): Promise<void> {
  try {
    const supabase = client ?? createClient();
    await supabase.rpc("complete_join_step", { p_step: step });
  } catch {
    // On purpose: the page does not change whatever happens here.
  }
}
