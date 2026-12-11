import type { Metadata } from "next";
import { InfoView } from "@/components/impostazioni/InfoView";
import { it } from "@/components/impostazioni/messages/it";
import { APP_VERSION } from "@/lib/app-version";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.title, it.about),
};

export default async function Page() {
  const frame = await requireNest();
  if (frame.failed) return null;
  return <InfoView version={APP_VERSION} />;
}
