import type { AccessPhrase } from "@/components/ui/AccessFrame/AccessFrame";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import type { Database } from "@/types/database";

const text = it.onboarding;

/** Line above the title of step 2 (R§3). */
export function peopleAbove(
  householdType: Database["public"]["Enums"]["household_type"],
): string {
  return householdType === "family_with_children"
    ? text.people.familyAbove
    : text.people.homeAbove;
}

/** Phrase of the scene of step 2: the name of the Nest only with a surname. */
export function peoplePhrase(nestName: string | null): AccessPhrase {
  return {
    title: nestName
      ? t(text.scene.peopleTitle, { nest_name: nestName })
      : text.scene.peopleTitleNoSurname,
    lead: text.scene.peopleText,
  };
}
