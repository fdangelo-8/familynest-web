import type { Metadata } from "next";
import { DeadlinePage } from "@/components/casa-scadenze/DeadlinePage";
import { pageTitle } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = {
  // The title of the deadline is not here: it would end up in the history.
  title: pageTitle("Scadenza"),
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  // The frame already shows its own error: nothing to read here.
  if (frame.failed || frame.nestName === null) return null;

  const { id } = await params;

  // The deadline is read in the browser: the HTML of the server has no data
  // of it, only its address.
  return <DeadlinePage deadlineId={id} />;
}
