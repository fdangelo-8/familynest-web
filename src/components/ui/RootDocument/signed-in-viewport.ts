import type { Viewport } from "next";
import { cookies } from "next/headers";
import { APPEARANCE_COOKIE, parseAppearance } from "@/lib/appearance";
import { themeViewport } from "@/lib/pwa";
import { rootViewport } from "./RootDocument";

/**
 * Viewport of the pages with an account: `theme-color` follows the look of the
 * cookie, as `data-aspetto` does (see `AccountDocument`).
 */
export async function signedInViewport(): Promise<Viewport> {
  const store = await cookies();
  const appearance = parseAppearance(store.get(APPEARANCE_COOKIE)?.value);
  return { ...rootViewport, ...themeViewport(appearance) };
}
