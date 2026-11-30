import type { Metadata } from "next";
import { pageTitle } from "@/lib/brand";
import { SpacesPage } from "@/components/spazi/SpacesPage";
import { it } from "@/lib/i18n/messages/it";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.shell.spaces),
};

export default async function Page() {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  // The frame already shows its own error: nothing to read here.
  if (frame.failed) return null;

  // Names and counts are read in the browser, and only when a space that
  // needs them has its page: nothing personal is in the HTML.
  return <SpacesPage />;
}
