import { expect, test, type Page } from "@playwright/test";
import { hasTestUser, signInAs } from "../fixtures/visual-login";

// A16 · Spazi (#549): references of /spazi at 390 and 1280 px (the two
// Playwright projects).
//
// Today no space has its page (hasAppRoute is false for all of them), so the
// only state the browser can reach is «nessuno spazio visibile»: the single
// row «Il tuo Nest» (phone) or the row in the left column (computer). Tiles,
// rows, the notes, the loading skeleton and the update error need a space
// with its route (A15, A25c): they get their references with those pages.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const FIXED_NOW = new Date("2026-10-29T12:00:00+01:00");

test.beforeEach(async ({ page, context, baseURL }) => {
  test.skip(!hasTestUser("A"), "Utente A non configurato");
  await page.clock.setFixedTime(FIXED_NOW);
  const ok = await signInAs(context, baseURL!, "A");
  test.skip(!ok, "Utente di prova A non disponibile");
});

async function openSpazi(page: Page) {
  await expect(async () => {
    await page.goto("/spazi");
    await expect(
      page.getByRole("main").getByRole("link", { name: /^Il tuo Nest/ }),
    ).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("load");
  await page.mouse.move(0, 0);
}

test("A16: nessuno spazio visibile, solo «Il tuo Nest»", async ({ page }) => {
  await openSpazi(page);
  await expect(page).toHaveScreenshot("nessuno-spazio.png", { fullPage: true });
});

test("A16: nessuno spazio visibile, tema scuro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openSpazi(page);
  await expect(page).toHaveScreenshot("nessuno-spazio-scuro.png", {
    fullPage: true,
  });
});
