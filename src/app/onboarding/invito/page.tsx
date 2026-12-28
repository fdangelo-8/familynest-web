import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache, Suspense } from "react";
import { InviteSkeleton } from "@/components/onboarding/InviteSkeleton";
import { InviteStep } from "@/components/onboarding/InviteStep";
import { READY_PATH } from "@/components/onboarding/invite-routes";
import { nestSetupRole } from "@/components/onboarding/nest-setup";
import { OnboardingError } from "@/components/onboarding/OnboardingError";
import { requireUser } from "@/lib/auth/require-user";
import { pageTitle } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Promise<{ persona?: string | string[] }>;

/** `?persona=n`: position of the adult; anything else means the first. */
function positionOf(raw: string | string[] | undefined, total: number) {
  if (typeof raw !== "string" || !/^\d{1,3}$/.test(raw)) return 1;
  const value = Number(raw);
  return value >= 1 && value <= total ? value : 1;
}

/** The adults added at step 2 who have no account yet, once per request. */
const loadAdults = cache(async () => {
  const { userId, failed } = await requireUser();
  if (failed || !userId) return { status: "error" } as const;

  const supabase = await createClient();
  const household = await supabase.rpc("current_household_id");
  if (household.error) return { status: "error" } as const;
  if (!household.data) return { status: "no-nest" } as const;

  const [members, role] = await Promise.all([
    supabase
      .from("household_members")
      .select("id, name")
      .eq("household_id", household.data)
      .eq("kind", "adult")
      .is("user_id", null)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    nestSetupRole(supabase, userId, household.data),
  ]);
  if (members.error || role === "error") return { status: "error" } as const;
  // Only the creator of the Nest invites.
  if (role !== "creator") return { status: "not-creator" } as const;
  return { status: "ok", adults: members.data } as const;
});

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { persona } = await searchParams;
  const loaded = await loadAdults();
  const adult =
    loaded.status === "ok"
      ? loaded.adults[positionOf(persona, loaded.adults.length) - 1]
      : undefined;
  return adult
    ? { title: pageTitle(t(it.onboarding.invite.title, { name: adult.name })) }
    : {};
}

async function Invite({ searchParams }: { searchParams: SearchParams }) {
  const { persona } = await searchParams;
  const loaded = await loadAdults();
  if (loaded.status === "error") return <OnboardingError />;
  // Signed in but no Nest yet: back to step 1.
  if (loaded.status === "no-nest") redirect("/onboarding");
  if (loaded.status === "not-creator") redirect("/oggi");

  // Nobody to invite: straight on, nothing is created.
  const position = positionOf(persona, loaded.adults.length);
  const adult = loaded.adults[position - 1];
  if (!adult) redirect(READY_PATH);

  return (
    <InviteStep
      key={adult.id}
      memberId={adult.id}
      name={adult.name}
      position={position}
      hasNext={position < loaded.adults.length}
    />
  );
}

// Reading the session is request-time data, so it sits inside <Suspense>.
export default function InvitePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<InviteSkeleton />}>
      <Invite searchParams={searchParams} />
    </Suspense>
  );
}
