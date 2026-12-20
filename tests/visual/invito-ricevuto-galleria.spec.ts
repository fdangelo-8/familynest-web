import { expect, test, type Page } from "@playwright/test";

// Shared pieces for «Invito ricevuto» (A22 #555, #879), CA-2: one reference per
// gallery section, light and dark, at 390 and 1280 px (projects mobile and
// desktop). Clock fixed, motion off (the empty seat stays still).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const FIXED_NOW = new Date("2026-10-20T15:00:00+02:00");

const SECTIONS: ReadonlyArray<readonly [string, string]> = [
  ["ds-tetto", "tetto"],
  ["ds-pulsanti-notte", "pulsanti-notte"],
  ["ds-oppure", "oppure"],
  ["ds-messaggio-invito", "messaggio-invito"],
  ["ds-colori-grandi", "colori-grandi"],
  ["ds-tacche-centro", "tacche-centro"],
];

async function open(page: Page, aspetto: "chiaro" | "scuro") {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.goto("/design-system/invito-ricevuto");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1")).toHaveText("Invito ricevuto");
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  test.describe(`galleria invito ricevuto, tema ${aspetto}`, () => {
    for (const [testId, name] of SECTIONS) {
      test(`sezione ${testId}`, async ({ page }) => {
        await open(page, aspetto);
        const section = page.getByTestId(testId);
        await section.scrollIntoViewIfNeeded();
        await page.mouse.move(0, 0);
        await expect(section).toHaveScreenshot(`${name}-${aspetto}.png`);
      });
    }
  });
}
