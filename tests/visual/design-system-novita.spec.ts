import { expect, test } from "@playwright/test";

// B5 shared pieces (#781): section #novita of the gallery and the sheet
// «Che cosa c'è di nuovo», at 390 and 1280 px (projects mobile and desktop).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-20T15:00:00+02:00"));
  await page.goto("/design-system");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1")).toHaveText("Design system");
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
