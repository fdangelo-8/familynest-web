import type { Metadata } from "next";
import { NewsView } from "@/components/impostazioni/NewsView";
import { it } from "@/components/impostazioni/messages/it";
import { pageTitle } from "@/lib/brand";
import { it as texts } from "@/lib/i18n/messages/it";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.title, texts.news.title),
};

export default async function Page() {
  const frame = await requireNest();
  if (frame.failed) return null;
  return <NewsView />;
}
