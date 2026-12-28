import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { AfterConfirmStep } from "./after-confirm";

/**
 * The step after the confirmation of the address, as the database keeps it
 * (#1105): the only proof that a step is open or over. `"error"` when it cannot
 * be read, so that every caller has to decide what that means.
 */
export async function readAfterConfirmStep(
  supabase: SupabaseClient<Database>,
): Promise<AfterConfirmStep | "none" | "error"> {
  try {
    const { data, error } = await supabase.rpc("get_after_confirm_step");
    return error || !data ? "error" : data;
  } catch {
    return "error";
  }
}
