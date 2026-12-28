import { it } from "@/lib/i18n/messages/it";
import type { Database } from "@/types/database";

export type Living = "solo" | "coppia" | "famiglia" | "coinquilini";

export type Choice = {
  value: Living;
  title: string;
  line: string;
  /** Drawing of the card (`ChoiceGroup figure`) */
  figure: Living;
};

const text = it.onboarding.living;

export const CHOICES: readonly Choice[] = (
  ["solo", "coppia", "famiglia", "coinquilini"] as const
).map((value) => ({ value, ...text[value], figure: value }));

export function isLiving(value: unknown): value is Living {
  return CHOICES.some((c) => c.value === value);
}

type HouseholdType = Database["public"]["Enums"]["household_type"];

/** The answer of step 1 that a saved Nest type comes from (and back). */
export const LIVING_BY_TYPE: Record<HouseholdType, Living> = {
  single: "solo",
  couple: "coppia",
  family_with_children: "famiglia",
  roommates: "coinquilini",
};
