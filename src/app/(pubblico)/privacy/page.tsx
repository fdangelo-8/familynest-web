import type { Metadata } from "next";
import { LegalPage } from "@/components/accesso/LegalPage";
import { it as texts } from "@/components/legale/messages/it";
import { pageTitle } from "@/lib/brand";
import { themeViewport } from "@/lib/pwa";

export const metadata: Metadata = {
  title: pageTitle(texts.privacy.title),
};

// The installed app opens this page from `/accesso` (#148).
export const viewport = themeViewport();

// Visible to everyone, with or without a session.
export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
