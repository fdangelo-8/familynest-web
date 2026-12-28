import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #1014: references of `TextField` with a unit at the end of the box (gallery,
// `?campo-suffisso=1`): empty, filled and with an error, light and dark, at 390
// and 1280 px. Only the block of the example, not the whole gallery.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function openExample(page: Page) {
  await page.clock.setFixedTime(new Date("2026-11-18T10:00:00Z"));
  await page.goto("/design-system?campo-suffisso=1");
  const example = page.getByTestId("ds-campo-suffisso");
  await waitHydrated(example);
  await expect(example.locator(".campo__suffisso")).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
  await page.mouse.move(0, 0);
  return example;
}

for (const scheme of ["light", "dark"] as const) {
  test(`#1014: campo con unità (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const example = await openExample(page);
    await expect(example).toHaveScreenshot(
      scheme === "light" ? "campo-suffisso.png" : "campo-suffisso-scuro.png",
    );
  });
}
