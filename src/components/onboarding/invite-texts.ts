import type { AccessPhrase } from "@/components/ui/AccessFrame/AccessFrame";
import { it } from "@/lib/i18n/messages/it";

/** Phrase of the scene of step 4. */
export function invitePhrase(): AccessPhrase {
  return {
    title: it.onboarding.scene.inviteTitle,
    lead: it.onboarding.scene.inviteText,
  };
}
