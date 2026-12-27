import { expect, test } from "@playwright/test";

// #1033: the gallery section of the fading rows and of the initial focus of
// `ChoiceGroup` (`?righe-presenza=1`). Runs on both projects.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-20T15:00:00+02:00"));
  await page.goto("/design-system?righe-presenza=1");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("#righe-presenza")).toBeVisible();
});

test("#1033: righe della sezione in dissolvenza, ferme", async ({ page }) => {
  await expect(page.locator("#righe-presenza")).toHaveScreenshot(
    "righe-presenza.png",
  );
});

test("#1033: foglio con il fuoco sulla scheda scelta", async ({ page }) => {
  // Opened from the keyboard, so the focus ring is drawn
  await page.getByRole("button", { name: "Apri la scelta" }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Svuota la lista" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("radio", { name: "Svuota tutta la lista" }),
  ).toBeFocused();
  await expect(page).toHaveScreenshot("foglio-fuoco-scelta.png");
});
