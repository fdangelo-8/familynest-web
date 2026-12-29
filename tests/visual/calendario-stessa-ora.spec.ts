import { expect, test as base } from "@playwright/test";
import type { CasaNest } from "../fixtures/casa";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { shoot } from "./calendario-settimana-helpers";
import {
  buildDrawnNest,
  chooseDay,
  MONTH_PATH,
  openDrawn,
  WEEK_PATH,
} from "./calendario-stessa-ora-helpers";

// Contour «Alla stessa ora» (ap1-24, #1188): Month and Week at 390 and 1280 px
// (projects), light and dark, with the data of the drawing. At 1280 the Week is
// the one of the computer. References: CI container (workflow visual-baseline).

const test = base.extend<object, { drawn: CasaNest }>({
  drawn: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildDrawnNest();
      try {
        await provide(nest);
      } finally {
        await cleanup();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],
});

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(180_000);
});

for (const scheme of ["light", "dark"] as const) {
  test(`mese, il giorno della tavola (${scheme})`, async ({
    page,
    baseURL,
    drawn,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await openDrawn(page, baseURL, drawn, MONTH_PATH);
    await chooseDay(page, 19);
    await waitForAnimationsToEnd(page);
    await shoot(page, `mese-tavola-${scheme}.png`);
  });

  test(`settimana con i dati della tavola (${scheme})`, async ({
    page,
    baseURL,
    drawn,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await openDrawn(page, baseURL, drawn, WEEK_PATH);
    await expect(
      page.getByText("Porti Tommaso a calcio").first(),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, `settimana-tavola-${scheme}.png`);
  });
}

test("mese, due contorni di persone diverse", async ({
  page,
  baseURL,
  drawn,
}) => {
  await openDrawn(page, baseURL, drawn, MONTH_PATH);
  await chooseDay(page, 26);
  await expect(
    page.getByTestId("giorno-scelto").getByTestId("sovrapposti"),
  ).toHaveCount(2);
  await waitForAnimationsToEnd(page);
  await shoot(page, "mese-due-contorni.png");
});
