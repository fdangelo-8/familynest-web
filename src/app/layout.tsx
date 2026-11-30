import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { cookies } from "next/headers";
import { IconSprite } from "@/components/ui/Icon/IconSprite";
import { ToastProvider } from "@/components/ui/Toast/ToastProvider";
import { APPEARANCE_COOKIE, parseAppearance } from "@/lib/appearance";
import { BRAND, brandDescription, pageTitle } from "@/lib/brand";
import { getLocale } from "@/lib/i18n";
import "./globals.css";
import "./components.css";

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

export const metadata: Metadata = {
  title: pageTitle(),
  applicationName: BRAND.full,
  description: brandDescription(),
};

// viewport-fit=cover lets the bars use the safe areas of phones.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// The look is read from a cookie in the root layout (#672), so no page has a
// static shell any more: the segment is allowed to block. The look must be on
// <html> in the first bytes, even with JavaScript off, and an inline script
// would not do that (decision on #623, CA-9).
export const instant = false;

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // The look comes from a cookie that holds one of three words (#672): the
  // first paint is right with no script. Anything else is «sistema».
  const cookieStore = await cookies();
  const appearance = parseAppearance(cookieStore.get(APPEARANCE_COOKIE)?.value);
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
