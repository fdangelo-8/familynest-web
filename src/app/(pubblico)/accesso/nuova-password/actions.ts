"use server";

import { cookies } from "next/headers";
import {
  AFTER_CONFIRM_CONSENTS,
  AFTER_CONFIRM_COOKIE_NAME,
  afterConfirmCookieOptions,
  afterConfirmStep,
} from "@/lib/auth/after-confirm";
import { resolveDestination } from "@/lib/auth/destination";
import { clearRecoveryCookie } from "@/lib/auth/recovery";
import { cookieOptionsFor, isSharedDevice } from "@/lib/auth/shared-device";
import { getRequestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";

/**
 * Last step of «Nuova password». The page has already changed the password
 * straight with Supabase (it never passes through our server): this deletes
 * the recovery cookie (HttpOnly, so only the server can), moves the step after
 * a confirmation on to the consents, and says where the person goes. It
 * returns only a path. `next` is read only after a confirmation (a recovery
 * ignores it) and `resolveDestination` checks it again.
 */
export async function finishRecovery(
  next: string | null = null,
): Promise<{ destination: string }> {
  const origin = await getRequestOrigin();
  await clearRecoveryCookie(origin);
  const store = await cookies();
  const step = afterConfirmStep(store.get(AFTER_CONFIRM_COOKIE_NAME)?.value);
  if (step === "password") {
    store.set(
      AFTER_CONFIRM_COOKIE_NAME,
      AFTER_CONFIRM_CONSENTS,
      cookieOptionsFor(
        afterConfirmCookieOptions(origin),
        isSharedDevice(store),
      ),
    );
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return { destination: "/accesso" };
    return {
      destination: await resolveDestination(
        supabase,
        step === "password" && typeof next === "string" ? next : null,
        { checkConsents: true },
      ),
    };
  } catch {
    return { destination: "/oggi" };
  }
}
