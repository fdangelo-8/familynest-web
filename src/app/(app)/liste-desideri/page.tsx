import type { Metadata } from "next";
import { pageTitle } from "@/lib/brand";
import { WishlistsPage } from "@/components/liste-desideri/WishlistsPage";
import { it } from "@/lib/i18n/messages/it";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.shell.wishlistsTitle),
};

export default async function Page() {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  // The frame already shows its own error: nothing to read here.
  if (frame.failed) return null;

  // Children and counts are read in the browser: nothing of them is in the HTML.
  return <WishlistsPage />;
}
