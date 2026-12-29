import type { Metadata } from "next";
import { LegalPage } from "@/components/accesso/LegalPage";
import { brandText, messages, pageTitle } from "@/lib/brand";
import { themeViewport } from "@/lib/pwa";

export const metadata: Metadata = {
  title: pageTitle("Termini d'uso"),
};

// The installed app opens this page from `/accesso` (#148).
export const viewport = themeViewport();

// Visible to everyone, with or without a session.
export default function TerminiPage() {
  return (
    <LegalPage
      title="Termini d'uso"
      icon="book-open"
      soonText={brandText(messages.accesso.termsSoon)}
    />
  );
}
