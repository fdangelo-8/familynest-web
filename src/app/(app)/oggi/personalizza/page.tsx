import type { Metadata } from "next";
import { it } from "@/components/oggi/messages/it";
import { PersonalizePage } from "@/components/oggi/PersonalizePage";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.customizeBrowserTitle),
};

export default async function Page() {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  // The frame already shows its own error: nothing to read here.
  if (frame.failed) return null;

  // The layout and the counts are read in the browser with the session of the
  // person: the HTML carries nothing of the Nest.
  return <PersonalizePage />;
}
