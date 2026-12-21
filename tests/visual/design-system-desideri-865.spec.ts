import { expect, test } from "@playwright/test";

// #865: section #liste-desideri of the gallery (shared pieces of A15), at 390
// and 1280 px (projects mobile and desktop), in light and dark.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

for (const aspetto of ["chiaro", "scuro"] as const) {
  test(`#865: sezione Liste desideri, tema ${aspetto}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-10-20T15:00:00+02:00"));
    await page.emulateMedia({
      colorScheme: aspetto === "scuro" ? "dark" : "light",
      reducedMotion: "reduce",
    });
    await page.goto("/design-system");
    await page.evaluate((value) => {
      document.documentElement.setAttribute("data-aspetto", value);
    }, aspetto);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("h1")).toHaveText("Design system");
    const section = page.locator("#liste-desideri");
    await section.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect(section).toHaveScreenshot(`liste-desideri-${aspetto}.png`);
  });
}
