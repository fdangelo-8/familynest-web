import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  CalendarStep,
  type CalendarCounts,
  type CalendarNotice,
} from "@/components/onboarding/CalendarStep";
import { CalendarSkeleton } from "@/components/onboarding/CalendarSkeleton";
import {
  importedEvents,
  type Imported,
} from "@/components/onboarding/imported";
import {
  INVITE_PATH,
  PEOPLE_PATH,
  READY_PATH,
} from "@/components/onboarding/invite-routes";
import { nestSetupRole } from "@/components/onboarding/nest-setup";
import { OnboardingError } from "@/components/onboarding/OnboardingError";
import { requireUser } from "@/lib/auth/require-user";
import { pageTitle } from "@/lib/brand";
import { LINK_RESULT_COOKIE, parseLinkResult } from "@/lib/calendar-sync/oauth";
import { PROVIDER_IDS, type ProviderId } from "@/lib/calendar-sync/types";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: pageTitle(it.onboarding.calendar.title),
};

/** Count of one provider; null while it is not known. */
function countOf(
  imported: Imported | null,
  provider: ProviderId,
): number | null {
  if (!imported || imported.unsynced.has(provider)) return null;
  return imported.counts.get(provider) ?? 0;
}

async function Calendar() {
  // No session -> /accesso.
  const { userId, failed } = await requireUser();
  if (failed || !userId) return <OnboardingError />;

  const supabase = await createClient();
  const household = await supabase.rpc("current_household_id");
  if (household.error) return <OnboardingError />;
  // Signed in but no Nest yet: back to step 1.
  if (!household.data) redirect("/onboarding");

  const [nest, members, role, accounts, jar] = await Promise.all([
    supabase
      .from("households")
      .select("household_type")
      .eq("id", household.data)
      .maybeSingle(),
    supabase
      .from("household_members")
      .select("kind, user_id")
      .eq("household_id", household.data),
    nestSetupRole(supabase, userId, household.data),
    // The rules of the table show each adult only their own accounts.
    supabase.from("calendar_accounts").select("provider"),
    cookies(),
  ]);
  if (
    nest.error ||
    !nest.data ||
    members.error ||
    role === "error" ||
    accounts.error
  ) {
    return <OnboardingError />;
  }

  // The role is decided here, never by an address parameter: whoever is not
  // the creator of the Nest joined with an invitation (never the role).
  const isCreator = role === "creator";
  const single = nest.data.household_type === "single";
  const hasAdultToInvite = members.data.some(
    (member) => member.kind === "adult" && member.user_id === null,
  );
  const next = isCreator
    ? !single && hasAdultToInvite
      ? INVITE_PATH
      : READY_PATH
    : "/oggi";
  const steps = isCreator
    ? { current: 3, total: single ? 3 : 4 }
    : // Invited: colour and calendar (#555 §3.5).
      { current: 2, total: 2 };

  const linked = PROVIDER_IDS.filter((provider) =>
    accounts.data.some((account) => account.provider === provider),
  );
  // Not awaited: the page shows «Collegato» at once and the number follows.
  const counts: Promise<CalendarCounts> | null = linked.length
    ? importedEvents(supabase).then((imported) => ({
        google: countOf(imported, "google"),
        outlook: countOf(imported, "outlook"),
        icloud: countOf(imported, "icloud"),
      }))
    : null;

  const result = parseLinkResult(jar.get(LINK_RESULT_COOKIE)?.value);
  const notice: CalendarNotice | null = result
    ? { provider: result.provider, result: result.result }
    : null;

  return (
    <CalendarStep
      linked={linked}
      counts={counts}
      steps={steps}
      backHref={isCreator ? PEOPLE_PATH : null}
      next={next}
      notice={notice}
    />
  );
}

// Reading the session is request-time data, so it sits inside <Suspense>.
export default function CalendarPage() {
  return (
    <Suspense fallback={<CalendarSkeleton />}>
      <Calendar />
    </Suspense>
  );
}
