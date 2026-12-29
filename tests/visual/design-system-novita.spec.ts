import { expect, test, type Page } from "@playwright/test";

// B5 shared pieces (#781): section #novita of the gallery and the sheet
// «Che cosa c'è di nuovo», at 390 and 1280 px (projects mobile and desktop).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

/**
 * The page must be hydrated before a click. On the computer the line under the
 * title of the bar («BarSubtitle · riga lunga») is written by an effect and
 * makes the page 20 px taller (#1055): a click while that happens is retried by
 * Playwright with another scroll alignment, and the page behind the sheet ends
 * up somewhere else in the picture (#1207).
 */
async function galleryReady(page: Page) {
  if (page.viewportSize()!.width >= 900) {
    const long = page.getByTestId("ds-barra-sottotitolo-lungo");
    await expect(long.locator(".barra-alto__sotto")).toBeVisible();
  }
  await page.waitForFunction(() => {
    const open = document.querySelector(
      '[data-testid="ds-novita-foglio-apri"]',
    );
    return Object.keys(open ?? {}).some((key) =>
      key.startsWith("__reactFiber$"),
    );
  });
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-20T15:00:00+02:00"));
  await page.goto("/design-system");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1")).toHaveText("Design system");
  await galleryReady(page);
});

test("#781: sezione Novità", async ({ page }) => {
  await expect(page.locator("#novita")).toHaveScreenshot("novita-sezione.png");
});

test("#781: foglio «Che cosa c'è di nuovo»", async ({ page }) => {
  await page.getByTestId("ds-novita-foglio-apri").click();
  const dialog = page.getByRole("dialog", { name: "Che cosa c'è di nuovo" });
  await expect(dialog).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot("novita-foglio.png");
});
