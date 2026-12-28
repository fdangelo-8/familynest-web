import { expect, test } from "@playwright/test";
import { BAR_WIDTHS, openAt200 } from "../fixtures/barra-titolo-200";
import { withFigli } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1099 (PR #1120): references of the computer bar with text at 200%, at 960,
// 1024 and 1280 px, on the wish list of a child (long title «Liste dei
// desideri») and with an idea open in the panel. Only the bar is in the shot.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(({ page }, testInfo) => {
  void page;
  test.skip(
    testInfo.project.name !== "desktop",
    "larghezza impostata dal test",
  );
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const PAGES = [
  { which: "lista", label: "lista", name: "barra-lista" },
  { which: "idea", label: "idea nel pannello", name: "barra-idea" },
] as const;

for (const { which, label, name } of PAGES) {
  for (const width of BAR_WIDTHS) {
    test(`#1099: barra al 200%, ${label}, ${width} px`, async ({
      page,
      baseURL,
    }) => {
      await withFigli(
        async (ctx) => {
          const bar = await openAt200(page, baseURL, ctx, which, width);
          await expect(bar).toHaveScreenshot(`${name}-${width}.png`);
        },
        { Mia: "2017-05-14" },
      );
    });
  }
}
