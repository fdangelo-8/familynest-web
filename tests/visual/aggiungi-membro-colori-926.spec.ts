import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #926: the sheet «Aggiungi una persona o un animale» (AddMemberSheet) with
// colours already taken, light and dark theme, at 390 px (project mobile) and
// 1280 px (project desktop). The taken circles show the initial of whoever has
// the colour (#913); spec 546, line 76. The gallery example (`ds-aggiungi-figlio`)
// has Corallo taken by Marco, so the initial «M» is visible in the reference.
// The sheet is captured as the dialog element, so the reference does not depend
// on the page behind the veil.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-29T12:00:00+01:00"));
});

async function openSheet(page: Page) {
  await page.goto("/design-system");
  await waitHydrated(page.getByTestId("ds-riga-persona"));
  await page.evaluate(() => document.fonts.ready);
  await page.getByTestId("ds-aggiungi-figlio").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await waitForAnimationsToEnd(page);
  const taken = dialog.getByRole("radio", { name: "Corallo, già di Marco" });
  await expect(taken).toBeDisabled();
  await expect(taken.locator(".scelta-colore__pallino")).toHaveText("M");
  await dialog.getByLabel("Nome").blur();
  await page.mouse.move(0, 0);
  return dialog;
}

test.describe("AddMemberSheet con colori già presi", () => {
  test("tema chiaro", async ({ page }) => {
    const dialog = await openSheet(page);
    await expect(dialog).toHaveScreenshot("foglio-colori-presi.png");
  });

  test.describe("tema scuro", () => {
    test.use({ colorScheme: "dark" });

    test("tema scuro", async ({ page }) => {
      const dialog = await openSheet(page);
      await expect(dialog).toHaveScreenshot("scuro-foglio-colori-presi.png");
    });
  });
});
