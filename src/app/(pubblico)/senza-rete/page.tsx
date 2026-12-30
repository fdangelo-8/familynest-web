import type { Metadata } from "next";
import { OfflinePage } from "@/components/offline/OfflinePage";
import { pageTitle } from "@/lib/brand";
import { installMetadata, themeViewport } from "@/lib/pwa";
import { it } from "./messages/it";

export const metadata: Metadata = {
  title: pageTitle(it.documentTitle),
  robots: "noindex",
  ...installMetadata,
};
export const viewport = themeViewport();

// Static, with no session: the service worker keeps it and shows it when a
// page cannot be loaded (#148). Nothing links here.
export default function SenzaRetePage() {
  return <OfflinePage />;
}
