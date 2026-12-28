import type { AccessPhrase } from "@/components/ui/AccessFrame/AccessFrame";
import { it } from "@/lib/i18n/messages/it";

// The three phrases of the scene (#553 R§3).

const scene = it.systemPages.expired.scene;

export const HOME_PHRASE: AccessPhrase = {
  title: [it.claim.first, it.claim.second],
  lead: scene.accessLead,
};

export const LOST_PHRASE: AccessPhrase = {
  title: scene.lostTitle,
  lead: scene.lostLead,
};

export const ALMOST_PHRASE: AccessPhrase = {
  title: it.accessoA20.almostTitle,
  lead: it.accessoA20.almostLead,
};
