import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { IconSprite } from "@/components/ui/Icon/IconSprite";
import { ToastProvider } from "@/components/ui/Toast/ToastProvider";
import type { Appearance } from "@/lib/appearance";
import { BRAND, brandDescription, pageTitle } from "@/lib/brand";
import { getLocale } from "@/lib/i18n";
import "@/app/globals.css";
import "@/app/components.css";

// The document (`<html>` and `<body>`) is written once, here, and used by the
// two root layouts (#672): `(pubblico)` (no account: fixed look «sistema»,
// static pages) and `(app)` and `onboarding` (signed in: the look comes from a
// cookie, see `AccountDocument`).

// Fonts are downloaded at build time and served from the app domain:
// the browser never contacts Google (privacy, decision D-1).
// Figtree is a variable font (no `weight`), with the adjusted fallback font
// and preload left on (#196).
const figtree = Figtree({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-figtree",
  // The adjusted fallback face is written in `globals.css` (Next's own is a
  // bit narrower than Figtree and made /oggi change lines on arrival, #196).
  adjustFontFallback: false,
  fallback: ["Figtree Fallback"],
});

export const rootMetadata: Metadata = {
  title: pageTitle(),
  applicationName: BRAND.full,
  description: brandDescription(),
};

// viewport-fit=cover lets the bars use the safe areas of phones.
export const rootViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export function RootDocument({
  appearance,
  children,
}: Readonly<{ appearance: Appearance; children: React.ReactNode }>) {
  return (
    <html
      lang={getLocale()}
      className={figtree.variable}
      data-aspetto={appearance}
    >
      <body>
        <IconSprite />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
