"use server";

import { cookies } from "next/headers";
import {
  AFTER_CONFIRM_COOKIE_NAME,
  LINK_NEEDED_PATH,
  clearAfterConfirmCookieOptions,
} from "@/lib/auth/after-confirm";
import { resolveDestination } from "@/lib/auth/destination";
import { RECOVERY_PATH } from "@/lib/auth/recovery-cookie";
import { getRequestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";

/**
 * After «Continua»: the consents are already written by the page with the RPCs
 * of the current account. This ends the step after a confirmation and says
 * where the person goes. When the step cannot be ended it fails, and the page
 * offers «Riprova». `next` comes from the page, so it is checked again
 * (`resolveDestination` uses `safeNextPath`).
 */
export async function finishConsents(
  next: string | null,
): Promise<{ destination: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error?.name === "AuthRetryableFetchError") throw new Error("Unreachable");
  if (error || !data.user) return { destination: "/accesso" };

  const finished = await supabase.rpc("finish_after_confirm_step");
  if (finished.error) throw new Error("After-confirm step not saved");
  // A session that was not opened from a link of the mail: the step stays.
  if (finished.data === "consents") return { destination: LINK_NEEDED_PATH };
  if (finished.data === "password") return { destination: RECOVERY_PATH };

  const store = await cookies();
  store.set(
    AFTER_CONFIRM_COOKIE_NAME,
    "",
    clearAfterConfirmCookieOptions(await getRequestOrigin()),
  );
  return {
    destination: await resolveDestination(
      supabase,
      typeof next === "string" ? next : null,
    ),
  };
}
