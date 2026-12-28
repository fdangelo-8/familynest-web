import type { ConsentItem } from "@/components/ui/ConsentGroup/ConsentGroup";
import { it } from "@/lib/i18n/messages/it";

/** The three ticks of «Crea il tuo account» and of the consents page. */
export type ConsentChoices = {
  terms: boolean;
  adult: boolean;
  news: boolean;
};

export const NO_CONSENTS: ConsentChoices = {
  terms: false,
  adult: false,
  news: false,
};

/** Ids of the published versions; null while no document is published. */
export type LegalVersions = {
  terms: string | null;
  privacy: string | null;
};

export function legalVersions(
  rows: ReadonlyArray<{ document: string; version_id: string }> | null,
): LegalVersions {
  const versionOf = (document: string) =>
    rows?.find((row) => row.document === document)?.version_id ?? null;
  return { terms: versionOf("terms"), privacy: versionOf("privacy") };
}

export function consentItems(
  choices: ConsentChoices,
  onChange: (next: ConsentChoices) => void,
  disabled = false,
): ReadonlyArray<ConsentItem> {
  const t = it.accesso;
  return [
    {
      id: "accesso-consenso-termini",
      checked: choices.terms,
      onChange: (terms) => onChange({ ...choices, terms }),
      title: t.consentTerms,
      links: [
        { label: t.consentPrivacyLink, href: "/privacy" },
        { label: t.consentTermsLink, href: "/termini" },
      ],
      disabled,
    },
    {
      id: "accesso-consenso-adulto",
      checked: choices.adult,
      onChange: (adult) => onChange({ ...choices, adult }),
      title: t.consentAdult,
      note: t.consentAdultNote,
      disabled,
    },
    {
      id: "accesso-consenso-novita",
      checked: choices.news,
      onChange: (news) => onChange({ ...choices, news }),
      title: t.consentNews,
      note: t.consentNewsNote,
      disabled,
    },
  ];
}
