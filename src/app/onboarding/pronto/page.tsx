import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  importedEvents,
  type Imported,
} from "@/components/onboarding/imported";
import { nestSetupRole } from "@/components/onboarding/nest-setup";
import { splitName } from "@/components/onboarding/names";
import { OnboardingError } from "@/components/onboarding/OnboardingError";
import {
  ReadyLoading,
  ReadyScreen,
  type ReadyFact,
} from "@/components/onboarding/ReadyScreen";
import { requireUser } from "@/lib/auth/require-user";
import { pageTitle } from "@/lib/brand";
import { PROVIDER_IDS } from "@/lib/calendar-sync/types";
import { plural, t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/server";

const text = it.onboarding.ready;

export const metadata: Metadata = {
  title: pageTitle(text.pageTitle),
};

/** «12 impegni arrivati da Google e Outlook»; null with nothing to say. */
function importedText(imported: Imported | null): string | null {
  if (!imported) return null;
  const providers = PROVIDER_IDS.filter((provider) =>
    imported.counts.has(provider),
  );
  const total = providers.reduce(
    (sum, provider) => sum + (imported.counts.get(provider) ?? 0),
    0,
  );
  const names = providers.map((provider) =>
    provider === "icloud"
      ? it.calendariCollegati.icloud.service
      : it.onboarding.calendar.providerNames[provider],
  );
  const last = names.pop();
  if (total === 0 || !last) return null;
  // «Google», «Google e Outlook», «Google, Outlook e iCloud»
  const sources = names.length
    ? t(text.sourcesJoin, { first: names.join(", "), last })
    : last;
  return plural(text.imported, total, { sources });
}

/** True while `expiresAt` (UTC) is after the moment the page is opened. */
function isStillValid(expiresAt: string): boolean {
  return Date.parse(expiresAt) > Date.now();
}

/** Line about the invitations still valid; null when there are none. */
function invitesText(names: string[]): string | null {
  const [first, second] = names;
  if (!first) return null;
  if (!second) return t(text.inviteOne, { name: first });
  if (names.length === 2) return t(text.inviteTwo, { first, second });
  return t(text.inviteMany, { count: names.length });
}

async function Ready() {
  // No session -> /accesso.
  const { userId, failed } = await requireUser();
  if (failed || !userId) return <OnboardingError />;

  const supabase = await createClient();
  const household = await supabase.rpc("current_household_id");
  if (household.error) return <OnboardingError />;
  // Signed in but no Nest yet: back to step 1.
  if (!household.data) redirect("/onboarding");

  const [nest, members, invitations, profile, imported, role] =
    await Promise.all([
      supabase
        .from("households")
        .select("name")
        .eq("id", household.data)
        .maybeSingle(),
      supabase
        .from("household_members")
        .select("id, name, color, kind, user_id")
        .eq("household_id", household.data)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("invitations")
        .select("member_id, expires_at")
        .eq("household_id", household.data)
        .eq("status", "pending"),
      supabase
        .from("profiles")
        .select("display_name")
        .eq("id", userId)
        .maybeSingle(),
      importedEvents(supabase),
      nestSetupRole(supabase, userId, household.data),
    ]);
  if (
    nest.error ||
    members.error ||
    invitations.error ||
    profile.error ||
    role === "error" ||
    !nest.data
  ) {
    return <OnboardingError />;
  }

  // Only the creator of the Nest sets it up.
  if (role !== "creator") redirect("/oggi");

  // An invitation counts while it is pending and not expired.
  const invited = new Set(
    invitations.data
      .filter((invitation) => isStillValid(invitation.expires_at))
      .map((invitation) => invitation.member_id),
  );
  const waiting = members.data.filter(
    (member) => member.kind === "adult" && member.user_id === null,
  );

  const facts: ReadyFact[] = [];
  const events = importedText(imported);
  if (events) facts.push({ icon: "calendar", text: events });
  const invites = invitesText(
    waiting.filter((member) => invited.has(member.id)).map((m) => m.name),
  );
  if (invites) facts.push({ icon: "user-plus", text: invites });
  facts.push({ icon: "sparkles", text: text.tip });

  // The name of the Nest is said only with a surname (R§7).
  const title = splitName(profile.data?.display_name).surname
    ? t(text.title, { nest_name: nest.data.name })
    : text.titleNoSurname;

  // Only names, colours and kinds reach the browser: no ids, no account ids.
  return (
    <ReadyScreen
      title={title}
      facts={facts}
      people={members.data.map((member) => ({
        name: member.name,
        color: member.color,
        kind: member.kind,
        pending: member.kind === "adult" && member.user_id === null,
      }))}
    />
  );
}

// Reading the session is request-time data, so it sits inside <Suspense>.
export default function ReadyPage() {
  return (
    <Suspense fallback={<ReadyLoading />}>
      <Ready />
    </Suspense>
  );
}
