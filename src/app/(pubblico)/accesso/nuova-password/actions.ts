"use server";

import { cookies } from "next/headers";
import {
  AFTER_CONFIRM_CONSENTS,
  AFTER_CONFIRM_COOKIE_NAME,
  LINK_NEEDED_PATH,
  afterConfirmCookieOptions,
} from "@/lib/auth/after-confirm";
import { resolveDestination } from "@/lib/auth/destination";
import { clearRecoveryCookie } from "@/lib/auth/recovery";
import { cookieOptionsFor, isSharedDevice } from "@/lib/auth/shared-device";
import { getRequestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";

/**
 * Last step of «Nuova password». The page has already changed the password
 * straight with Supabase (it never passes through our server): this moves the
 * step after a confirmation on to the consents, deletes the recovery cookie
 * (HttpOnly, so only the server can) and says where the person goes. It returns
 * only a path. When the step cannot be moved on it fails, and the page offers
 * «Riprova». `next` is read only after a confirmation (a recovery ignores it)
 * and `resolveDestination` checks it again.
 */
export async function finishRecovery(
  next: string | null = null,
): Promise<{ destination: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error?.name === "AuthRetryableFetchError") throw new Error("Unreachable");
  const origin = await getRequestOrigin();
  if (error || !data.user) {
    await clearRecoveryCookie(origin);
    return { destination: "/accesso" };
  }

  // Only a session opened from a link of the mail moves the step on: the
  // database decides it.
  const advanced = await supabase.rpc("advance_after_confirm_step");
  if (advanced.error) throw new Error("After-confirm step not saved");
  await clearRecoveryCookie(origin);
  if (advanced.data === "password") return { destination: LINK_NEEDED_PATH };

  const afterConfirm = advanced.data === "consents";
  if (afterConfirm) {
    const store = await cookies();
    store.set(
      AFTER_CONFIRM_COOKIE_NAME,
      AFTER_CONFIRM_CONSENTS,
      cookieOptionsFor(
        afterConfirmCookieOptions(origin),
        isSharedDevice(store),
      ),
    );
  }
  return {
    destination: await resolveDestination(
      supabase,
      afterConfirm && typeof next === "string" ? next : null,
      { checkConsents: true },
    ),
  };
}
