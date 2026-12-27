import { expect, test, type Page } from "@playwright/test";
import { hasTestUser, signInAs } from "../fixtures/visual-login";

// A16 · Spazi (#549): references of /spazi at 390 and 1280 px (the two
// Playwright projects).
//
// Since A15 (#548) «Liste dei desideri» has its page, so Nest A sees its tile.
// «Il tuo Nest» is in the page on the phone and only in the sidebar on a
// computer. The screenshot names are the original ones of A16.
//
// The test must wait for the tile, which exists only after the read (#1051):
// the server always draws the phone shape, so before hydration a computer also
// has the row «Il tuo Nest» in the page, for a moment.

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
  const main = page.getByRole("main");
  await expect(async () => {
    await page.goto("/spazi");
    await expect(
      main.getByRole("link", { name: /^Liste dei desideri/ }),
    ).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
  await expect(main.getByRole("link", { name: /^Il tuo Nest/ })).toHaveCount(
    test.info().project.name === "mobile" ? 1 : 0,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("load");
  await page.mouse.move(0, 0);
}

test("A16: /spazi con «Liste dei desideri»", async ({ page }) => {
  await openSpazi(page);
  await expect(page).toHaveScreenshot("nessuno-spazio.png", { fullPage: true });
});

test("A16: /spazi con «Liste dei desideri», tema scuro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openSpazi(page);
  await expect(page).toHaveScreenshot("nessuno-spazio-scuro.png", {
    fullPage: true,
  });
});
