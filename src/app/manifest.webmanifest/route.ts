/*
 * The web app manifest (#148). A route and not the `app/manifest.ts` file of
 * Next.js: that one links itself on every page, `/desideri` included (D2).
 */

import { BRAND, brandDescription } from "@/lib/brand";
import { APP_BACKGROUND_COLOR, ICON_PATHS_APP } from "@/lib/pwa";

export function GET(): Response {
  const manifest = {
    name: BRAND.full,
    short_name: BRAND.full,
    description: brandDescription(),
    lang: "it",
    id: "/",
    start_url: "/oggi",
    scope: "/",
    display: "standalone",
    theme_color: APP_BACKGROUND_COLOR,
    background_color: APP_BACKGROUND_COLOR,
    icons: [
      {
        src: ICON_PATHS_APP.any192,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: ICON_PATHS_APP.any512,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: ICON_PATHS_APP.maskable512,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8" },
  });
}
