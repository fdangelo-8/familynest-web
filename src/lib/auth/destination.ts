import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { INVITE_COLOR_PATH, readInviteToken } from "@/lib/invitations";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { AFTER_CONFIRM_COOKIE_NAME, afterConfirmStep } from "./after-confirm";
import { readAfterConfirmStep } from "./after-confirm-step";
import { consentsPath, requiredConsentsMissing } from "./consents-path";
import { RECOVERY_PATH } from "./recovery-cookie";
import { safeNextPath } from "./safe-next";

/**
 * Where a signed-in person goes: a safe `next` if the route asked for one,
 * otherwise /oggi when they have a Nest. Without a Nest they go to
 * /invito/colore when the invitation cookie is there (they came from an
 * invitation link), and to /onboarding when it is not.
 * On a technical error it goes to /oggi, whose layout checks everything again.
 */
export async function resolveDestination(
  supabase: SupabaseClient<Database>,
  next?: string | null,
  options: { checkConsents?: boolean } = {},
): Promise<string> {
  const safeNext = safeNextPath(next);
  // #553 C3: someone without the two required consents goes to
  // `/accesso/consensi`, keeping the safe `next`. Only at sign-in, not at every
  // page. If reading them fails the check is made again at the next sign-in.
  // The five ways in of A20 turn it on. After the confirmation of the address
  // (CA-S14b) the password comes first and then the consents, even if they are
  // already given: whoever holds the mailbox has to see them.
  if (options.checkConsents) {
    let step = await readAfterConfirmStep(supabase);
    if (step === "error") {
      // Only a hint of where to go: the step page and the guard of the
      // protected pages read the database again.
      try {
        const store = await cookies();
        step =
          afterConfirmStep(store.get(AFTER_CONFIRM_COOKIE_NAME)?.value) ??
          "none";
      } catch {
        // No request context for cookies: same as no cookie.
      }
    }
    if (step === "password") {
      // The safe `next` goes along: it is used again after the consents.
      return safeNext
        ? `${RECOVERY_PATH}?next=${encodeURIComponent(safeNext)}`
        : RECOVERY_PATH;
    }
    if (step === "consents") return consentsPath(safeNext);
    const { data: consents, error: consentsError } =
      await supabase.rpc("get_my_consents");
    if (!consentsError && requiredConsentsMissing(consents)) {
      return consentsPath(safeNext);
    }
  }
  if (safeNext) return safeNext;
  const { data: householdId, error } = await supabase.rpc(
    "current_household_id",
  );
  if (error) return "/oggi";
  if (householdId) return "/oggi";
  try {
    if (readInviteToken(await cookies())) return INVITE_COLOR_PATH;
  } catch {
    // No request context for cookies: same as no cookie.
  }
  return "/onboarding";
}

/**
 * For the sign-in pages: someone with a valid session goes straight to their
 * destination. A technical error while reading the session shows the page as
 * for a visitor without a session.
 */
export async function redirectIfSignedIn(
  options: { stayWithOpenStep?: boolean } = {},
): Promise<void> {
  await connection();
  let destination: string | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user) {
      // «Password dimenticata» stays open while the step is: its link is what
      // a session opened in another way still needs.
      if (options.stayWithOpenStep) {
        const step = await readAfterConfirmStep(supabase);
        if (step === "password" || step === "consents") return;
      }
      destination = await resolveDestination(supabase, null, {
        checkConsents: true,
      });
    }
  } catch {
    destination = null;
  }
  // redirect() throws: it must stay outside the try block.
  if (destination) redirect(destination);
}
