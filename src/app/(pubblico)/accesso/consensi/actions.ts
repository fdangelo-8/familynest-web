"use server";

import { cookies } from "next/headers";
import {
  AFTER_CONFIRM_COOKIE_NAME,
  clearAfterConfirmCookieOptions,
} from "@/lib/auth/after-confirm";
import { resolveDestination } from "@/lib/auth/destination";
import { getRequestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";

/**
 * After «Continua»: the consents are already written by the page with the RPCs
 * of the current account. This ends the step after a confirmation and says
 * where the person goes. `next` comes from the page, so it is checked again
 * (`resolveDestination` uses `safeNextPath`).
 */
export async function finishConsents(
  next: string | null,
): Promise<{ destination: string }> {
  const store = await cookies();
  store.set(
    AFTER_CONFIRM_COOKIE_NAME,
    "",
    clearAfterConfirmCookieOptions(await getRequestOrigin()),
  );
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return { destination: "/accesso" };
    return {
      destination: await resolveDestination(
        supabase,
        typeof next === "string" ? next : null,
      ),
    };
  } catch {
    return { destination: "/oggi" };
  }
}
