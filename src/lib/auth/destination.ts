import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { INVITE_COLOR_PATH, readInviteToken } from "@/lib/invitations";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { consentsPath, requiredConsentsMissing } from "./consents-path";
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
  // Off by default until the page and the consents of the test users exist:
  // the pages of A20 turn it on.
  if (options.checkConsents) {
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
export async function redirectIfSignedIn(): Promise<void> {
  await connection();
  let destination: string | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user) destination = await resolveDestination(supabase);
  } catch {
    destination = null;
  }
  // redirect() throws: it must stay outside the try block.
  if (destination) redirect(destination);
}
