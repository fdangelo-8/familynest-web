import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { appearanceFromMode, type Appearance } from "@/lib/appearance";
import { countUnreadNotifications } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import { enforceAfterConfirmStep } from "@/lib/auth/enforce-after-confirm";
import { enforceSharedSessionLimit } from "@/lib/auth/enforce-shared-limit";
import type { NestMember, NestPreferences, NestSelf } from "@/lib/nest-types";
import { narrowVisibility } from "@/lib/visibility";

export type NestFrameData = NestPreferences & {
  /** null when the data could not be read (technical error) */
  nestName: string | null;
  /** First 4 members; the name is set only for the first 3 */
  members: NestMember[];
  me: NestSelf | null;
  /**
   * The Nest and the member of the session: Oggi shows the copy of the phone
   * only when it is theirs (#1008). Not part of what the frame displays.
   */
  self: { householdId: string; meId: string } | null;
  /** Unread notifications the bell shows; 0 when they could not be read (no error) */
  unreadNotifications: number;
  /** Look saved in the profile; null when it could not be read (#672) */
  appearance: Appearance | null;
  failed: boolean;
};

const FAILED: NestFrameData = {
  nestName: null,
  members: [],
  me: null,
  self: null,
  unreadNotifications: 0,
  appearance: null,
  startLens: "io",
  defaultVisibility: "private",
  failed: true,
};

/**
 * Checks the session on the server and reads what the app frame needs.
 * No valid session -> /accesso, no Nest -> /onboarding (redirects throw).
 */
async function loadNestFrame(): Promise<NestFrameData> {
  // Request-time data: never prerendered, even when env variables are missing.
  await connection();
  const supabase = await createClient();

  // Verifies the token with the auth server, not only the cookie.
  const { data: userData, error: userError } = await supabase.auth.getUser();
  // A network failure towards the auth server is a technical error, not a missing session.
  if (userError?.name === "AuthRetryableFetchError") return FAILED;
  if (userError || !userData.user) redirect("/accesso");
  await enforceSharedSessionLimit(supabase);
  await enforceAfterConfirmStep(supabase);
  const userId = userData.user.id;

  const { data: householdId, error: householdError } = await supabase.rpc(
    "current_household_id",
  );
  if (householdError) return FAILED;
  if (!householdId) redirect("/onboarding");

  const [household, members, profile, unread] = await Promise.all([
    supabase
      .from("households")
      .select("name")
      .eq("id", householdId)
      .maybeSingle(),
    supabase
      .from("household_members")
      .select("id, name, color, user_id")
      .eq("household_id", householdId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("profiles")
      .select("start_lens, default_event_visibility, appearance")
      .eq("id", userId)
      .maybeSingle(),
    // The bell: a failed read only means a bell without number.
    countUnreadNotifications(supabase),
  ]);

  if (household.error || !household.data || members.error) return FAILED;

  const preferences: NestPreferences =
    profile.error || !profile.data
      ? { startLens: "io", defaultVisibility: "private" }
      : {
          startLens: profile.data.start_lens,
          defaultVisibility: narrowVisibility(
            profile.data.default_event_visibility,
          ),
        };

  const me = members.data.find((m) => m.user_id === userId);
  return {
    nestName: household.data.name,
    // Minimization: only what the frame displays is sent to the browser.
    members: members.data.slice(0, 4).map((m, index) => ({
      name: index < 3 ? m.name : null,
      color: m.color,
    })),
    me: me ? { name: me.name, color: me.color } : null,
    self: me ? { householdId, meId: me.id } : null,
    unreadNotifications: unread.ok ? unread.count : 0,
    // A failed read leaves the look as it is (cookie or «sistema»): no error.
    appearance:
      profile.error || !profile.data
        ? null
        : appearanceFromMode(profile.data.appearance),
    // A failed read of the preferences never breaks the frame, and never
    // widens what others see: start from «Io» and from «Solo io».
    startLens: preferences.startLens,
    defaultVisibility: preferences.defaultVisibility,
    failed: false,
  };
}

/**
 * Session and Nest check, shared by the layout and the pages (deduplicated
 * per request with cache()).
 *
 * IMPORTANT: the layout is NOT a guard for the content of a page: Next runs
 * the page segment even when the layout redirects. Every page of the (app)
 * area must `await requireNest()` BEFORE reading any data. Reads always use
 * the signed-in user's session, so RLS applies.
 */
export const requireNest = cache(loadNestFrame);
