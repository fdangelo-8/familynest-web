import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { nestSetupRole } from "@/components/onboarding/nest-setup";
import { nestNameFor, splitName } from "@/components/onboarding/names";
import { OnboardingError } from "@/components/onboarding/OnboardingError";
import { PeopleSkeleton } from "@/components/onboarding/PeopleSkeleton";
import { PeopleStep, type Person } from "@/components/onboarding/PeopleStep";
import { requireUser } from "@/lib/auth/require-user";
import { brandText, pageTitle } from "@/lib/brand";
import { formatAge } from "@/lib/datetime";
import { it } from "@/lib/i18n/messages/it";
import { memberInitials } from "@/lib/member-initials";
import { createClient } from "@/lib/supabase/server";

const text = it.onboarding.people;

export const metadata: Metadata = {
  title: pageTitle(brandText(text.title)),
};

/** Line under a face (R§3): you, adult, age of a child, species of a pet. */
function infoOf(
  member: {
    kind: "adult" | "child" | "pet";
    birth_date: string | null;
    user_id: string | null;
  },
  userId: string,
  species: "dog" | "cat" | "other" | null | undefined,
): string {
  if (member.user_id === userId) return text.you;
  if (member.kind === "adult") {
    return member.user_id ? text.adult : text.adultInvite;
  }
  if (member.kind === "child") {
    return member.birth_date ? formatAge(member.birth_date) : text.child;
  }
  return species === "dog" ? text.dog : species === "cat" ? text.cat : text.pet;
}

async function People() {
  // No session -> /accesso.
  const { userId, failed } = await requireUser();
  if (failed || !userId) return <OnboardingError />;

  const supabase = await createClient();
  const household = await supabase.rpc("current_household_id");
  if (household.error) return <OnboardingError />;
  // Signed in but no Nest yet: back to step 1.
  if (!household.data) redirect("/onboarding");

  const [nest, members, pets, profile, role] = await Promise.all([
    supabase
      .from("households")
      .select("household_type")
      .eq("id", household.data)
      .maybeSingle(),
    supabase
      .from("household_members")
      .select("id, name, color, kind, birth_date, user_id, created_at")
      .eq("household_id", household.data)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("pet_profiles")
      .select("member_id, species")
      .eq("household_id", household.data),
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle(),
    nestSetupRole(supabase, userId, household.data),
  ]);
  if (
    nest.error ||
    members.error ||
    pets.error ||
    profile.error ||
    role === "error" ||
    !nest.data
  ) {
    return <OnboardingError />;
  }

  // Only the creator of the Nest sets it up.
  if (role !== "creator") redirect("/oggi");

  const species = new Map(
    pets.data.map((pet) => [pet.member_id, pet.species] as const),
  );
  const householdId = household.data;
  const initials = memberInitials(
    members.data.map((member) => ({
      id: member.id,
      householdId,
      name: member.name,
      createdAt: member.created_at,
    })),
  );
  // Account ids and emails never reach the browser: only these flags.
  const people: Person[] = members.data.map((member) => ({
    id: member.id,
    name: member.name,
    color: member.color,
    kind: member.kind,
    birthDate: member.birth_date,
    hasAccount: member.user_id !== null,
    info: infoOf(member, userId, species.get(member.id)),
    initials: initials.get(member.id),
  }));
  const displayName = profile.data?.display_name;

  return (
    <PeopleStep
      householdType={nest.data.household_type}
      people={people}
      surname={splitName(displayName).surname ? nestNameFor(displayName) : null}
    />
  );
}

// Reading the session is request-time data, so it sits inside <Suspense>.
export default function PeoplePage() {
  return (
    <Suspense fallback={<PeopleSkeleton />}>
      <People />
    </Suspense>
  );
}
