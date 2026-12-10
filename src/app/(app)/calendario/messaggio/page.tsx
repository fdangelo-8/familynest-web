import type { Metadata } from "next";
import { MessagePage } from "@/components/settimana-messaggio/MessagePage";
import { it } from "@/components/settimana-messaggio/messages/it";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  title: pageTitle(it.title),
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Same line as /calendario (#330): the page reads its week from the query.
  await searchParams;
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  // The frame already shows its own error: nothing to read here.
  if (frame.failed) return null;

  // The week, the clock and the events are the browser's: the page owns its
  // loading and error states, and the HTML carries no event data.
  return <MessagePage />;
}
