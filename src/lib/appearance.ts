/**
 * Look of the app (light, dark, like the system), #672 (part 1 of #623).
 *
 * The server puts `data-aspetto` on `<html>` from the cookie
 * `familynest_aspetto`, which is a copy of `profiles.appearance`: the first
 * paint is right with no script. The CSS of the dark palette is already in
 * `globals.css` (#634). The cookie holds one of three words and nothing else.
 */

import { BRAND } from "@/lib/brand";
import { applyThemeColor } from "@/lib/pwa";

export const APPEARANCES = ["chiaro", "scuro", "sistema"] as const;
export type Appearance = (typeof APPEARANCES)[number];

/** `profiles.appearance` (enum `appearance_mode`). */
export type AppearanceMode = "light" | "dark" | "system";

/** `familynest_aspetto`: the name comes from the brand (`BRAND.slug`). */
export const APPEARANCE_COOKIE = `${BRAND.slug}_aspetto`;

/** One year, in seconds. */
export const APPEARANCE_MAX_AGE = 60 * 60 * 24 * 365;

/** The look for a raw value; anything but the three words is «sistema». */
export function parseAppearance(raw: unknown): Appearance {
  return raw === "chiaro" || raw === "scuro" ? raw : "sistema";
}

/** The look for the value saved in the profile; no value is «sistema». */
export function appearanceFromMode(
  mode: AppearanceMode | null | undefined,
): Appearance {
  if (mode === "light") return "chiaro";
  if (mode === "dark") return "scuro";
  return "sistema";
}

/** The value to save in the profile for a look. */
export function appearanceToMode(appearance: Appearance): AppearanceMode {
  if (appearance === "chiaro") return "light";
  if (appearance === "scuro") return "dark";
  return "system";
}

/** The look written in the cookie string of the browser (`document.cookie`). */
export function readAppearanceCookie(cookieString: string): Appearance {
  for (const part of cookieString.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === APPEARANCE_COOKIE) {
      return parseAppearance(part.slice(index + 1).trim());
    }
  }
  return "sistema";
}

/**
 * Applies a look on the open page: `html` changes at once, the cookie keeps it
 * for the next page and the page does not reload. Browser only.
 */
export function applyAppearance(appearance: Appearance): void {
  const value = parseAppearance(appearance);
  document.documentElement.dataset.aspetto = value;
  applyThemeColor(value);
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${APPEARANCE_COOKIE}=${value}; path=/; max-age=${APPEARANCE_MAX_AGE}; samesite=lax${secure}`;
}
