import type { Metadata } from "next";
import { pageTitle } from "@/lib/brand";
import { installMetadata, themeViewport } from "@/lib/pwa";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: pageTitle("Accesso"),
  ...installMetadata,
};

export const viewport = themeViewport();

// Shared by /accesso, /accesso/mail, /accesso/password-dimenticata,
// /accesso/nuova-password and /accesso/link-scaduto. Each page checks the
// session itself (a layout is not a guard). Reading the session is
// request-time data, so it sits inside <Suspense>.
export default function AccessoLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <Suspense fallback={null}>{children}</Suspense>;
}
