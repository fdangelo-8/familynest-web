import type { AccessPhrase } from "@/components/ui/AccessFrame/AccessFrame";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { claimLead } from "./invite-text";

/**
 * Phrase of the scene on the left half of a computer, the same on the welcome
 * page and on the colour page: who waits and where, nothing else of the Nest.
 * The space at the end of the first line keeps the two lines readable as one
 * sentence.
 */
export function invitePhrase(
  inviterName: string | null,
  nestName: string,
): AccessPhrase {
  return {
    title: [
      `${claimLead(inviterName)} `,
      t(it.invito.inHouseSentence, { house: nestName }),
    ],
    lead: it.invito.sceneLine,
  };
}
