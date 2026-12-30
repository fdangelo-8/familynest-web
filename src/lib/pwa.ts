/**
 * What makes the web app installable (#148, F7a; graphic specification
 * `docs/specifiche/148-app-installabile-grafica.md` §1-§4). The colours are
 * written here as values because a manifest and a `meta` cannot read the CSS
 * variables: each one repeats a token of `globals.css`.
 *
 * The manifest and the `apple-*` metas are NOT in the root document: they are
 * put by the layouts of the pages that can be installed, never on the public
 * wish list (`/desideri`, D2).
 */

import type { Metadata, Viewport } from "next";
import type { Appearance } from "@/lib/appearance";
import { BRAND } from "@/lib/brand";

export const MANIFEST_PATH = "/manifest.webmanifest";
/** The page the service worker answers with when the network is missing. */
export const OFFLINE_PATH = "/senza-rete";

/** `--color-notte`: splash of the system and status bar before the page. */
export const APP_BACKGROUND_COLOR = "#0B2A31";

/** `--color-carta` in the light and in the dark look. */
export const THEME_COLOR_LIGHT = "#FFFFFF";
export const THEME_COLOR_DARK = "#0F1819";

export const ICON_PATHS_APP = {
  any192: "/icons/icon-192.png",
  any512: "/icons/icon-512.png",
  maskable512: "/icons/icon-maskable-512.png",
  apple: "/icons/apple-touch-icon.png",
} as const;

/** Metadata of the pages that can be installed. */
export const installMetadata: Metadata = {
  manifest: MANIFEST_PATH,
  icons: {
    apple: [{ url: ICON_PATHS_APP.apple, sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: BRAND.full,
    // `default` (decision of Francesco, 10/12): the bar takes the page colour.
    statusBarStyle: "default",
  },
};

/** The two `content` of `theme-color` for a look: (light, dark). */
export function themeColorsFor(appearance: Appearance): {
  light: string;
  dark: string;
} {
  if (appearance === "chiaro") {
    return { light: THEME_COLOR_LIGHT, dark: THEME_COLOR_LIGHT };
  }
  if (appearance === "scuro") {
    return { light: THEME_COLOR_DARK, dark: THEME_COLOR_DARK };
  }
  return { light: THEME_COLOR_LIGHT, dark: THEME_COLOR_DARK };
}

export function themeViewport(appearance: Appearance = "sistema"): Viewport {
  const colors = themeColorsFor(appearance);
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: colors.light },
      { media: "(prefers-color-scheme: dark)", color: colors.dark },
    ],
  };
}

/**
 * Rewrites the `theme-color` of the open page when the look changes without a
 * reload (#634, row on #623). Browser only; pages without the metas are left
 * as they are.
 */
export function applyThemeColor(appearance: Appearance): void {
  const colors = themeColorsFor(appearance);
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    const media = meta.getAttribute("media") ?? "";
    meta.setAttribute(
      "content",
      media.includes("dark") ? colors.dark : colors.light,
    );
  }
}
