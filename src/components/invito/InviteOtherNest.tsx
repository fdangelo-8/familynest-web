"use client";

import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { brandText } from "@/lib/brand";
import { it } from "@/lib/i18n/messages/it";

/**
 * Signed in with another Nest than the one of the invitation: the form of the
 * system pages. Nothing of the Nest of the invitation is shown.
 */
export function InviteOtherNest() {
  const texts = it.invito.otherNest;
  return (
    <SystemPage
      eyebrow={texts.eyebrow}
      title={brandText(texts.title)}
      text={brandText(texts.text)}
      primary={{ label: texts.action, href: "/oggi" }}
      halves={{
        phrase: {
          title: [`${it.claim.first} `, it.claim.second],
          lead: it.systemPages.expired.scene.accessLead,
        },
        icon: "users",
      }}
    />
  );
}
