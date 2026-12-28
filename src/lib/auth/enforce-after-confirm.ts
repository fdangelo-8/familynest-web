import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { readAfterConfirmStep } from "./after-confirm-step";
import { consentsPath } from "./consents-path";
import { RECOVERY_PATH } from "./recovery-cookie";

/**
 * Guard of the step after a confirmation, shared by the session checks of the
 * protected pages (`requireUser`, `loadNestFrame`): while the step is open the
 * person is sent back to it. It fails closed: when the step cannot be read the
 * page is not shown (the error page offers «Riprova»).
 *
 * No `next` is carried: a server page does not know its own address, and the
 * step ends on the usual destination of a sign-in.
 */
export async function enforceAfterConfirmStep(
  supabase: SupabaseClient<Database>,
): Promise<void> {
  const step = await readAfterConfirmStep(supabase);
  if (step === "error") throw new Error("After-confirm step unavailable");
  if (step === "password") redirect(RECOVERY_PATH);
  if (step === "consents") redirect(consentsPath(null));
}
