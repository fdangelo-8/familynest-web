import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { notFound } from "next/navigation";
import { InvitoRicevutoDemo } from "./InvitoRicevutoDemo";

export const metadata: Metadata = {
  title: `Design system · Invito ricevuto · ${BRAND.full}`,
  robots: "noindex",
};

/**
 * Verification page of the pieces shared for «Invito ricevuto» (A22, #879):
 * roof of the house, buttons on night, «oppure», message of whoever invites,
 * large colour choice, centered steps. Same rules as the gallery: not found
 * in production, reads no data.
 */
export default function InvitoRicevutoDemoPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <InvitoRicevutoDemo />;
}
