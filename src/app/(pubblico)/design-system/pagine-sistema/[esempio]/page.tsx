import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { PaginaSistemaDemo } from "../PaginaSistemaDemo";
import {
  SYSTEM_PAGE_EXAMPLES,
  isSystemPageExample,
} from "../examples";

export const metadata: Metadata = {
  title: `Design system · Pagine di sistema · ${BRAND.full}`,
  robots: "noindex",
};

export function generateStaticParams() {
  return SYSTEM_PAGE_EXAMPLES.map((esempio) => ({ esempio }));
}

/**
 * One system page of the gallery, whole, as in the app (a page is one `main`,
 * so the examples are one per address). Same rules as the gallery: not found in
 * production, reads no data.
 */
export default async function SystemPageExamplePage({
  params,
}: {
  params: Promise<{ esempio: string }>;
}) {
  if (process.env.VERCEL_ENV === "production") notFound();
  const { esempio } = await params;
  if (!isSystemPageExample(esempio)) notFound();
  return <PaginaSistemaDemo example={esempio} />;
}
