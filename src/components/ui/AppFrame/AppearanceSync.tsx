"use client";

import { useEffect } from "react";
import {
  applyAppearance,
  readAppearanceCookie,
  type Appearance,
} from "@/lib/appearance";

/**
 * Keeps the look of the page in step with the profile (#672). The cookie
 * `familynest_aspetto` is only a copy of `profiles.appearance`, so at every
 * load of the frame the profile wins: when they differ (a choice made on
 * another device) the page is corrected and the cookie rewritten.
 * Renders nothing. `appearance` is null when the profile could not be read:
 * then nothing changes.
 */
export function AppearanceSync({
  appearance,
}: {
  appearance: Appearance | null;
}) {
  useEffect(() => {
    if (appearance === null) return;
    const onPage = document.documentElement.dataset.aspetto;
    const inCookie = readAppearanceCookie(document.cookie);
    if (onPage !== appearance || inCookie !== appearance) {
      applyAppearance(appearance);
    }
  }, [appearance]);

  return null;
}
