import type { Metadata } from "next";
import { loadNest } from "@/components/nest/data";
import { NestError } from "@/components/nest/NestError";
import { NestView } from "@/components/nest/NestView";
import { pageTitle, yourNest } from "@/lib/brand";
import { requireNest } from "@/lib/nest-frame";

export const metadata: Metadata = { title: pageTitle(yourNest()) };

export default async function Page() {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  const data = frame.failed ? null : await loadNest(frame).catch(() => null);
  if (!data) return <NestError />;
  return <NestView data={data} />;
}
