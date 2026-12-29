import type { Page } from "@playwright/test";
import { expect, pauseClock, test } from "../fixtures/casa";
import { toastOf } from "../fixtures/aggiungi";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  LONG_TITLE,
  openDay,
  openWithEntry,
  saveOffline,
  saveWithFullQueue,
  setBrowserFontSize,
} from "../fixtures/dati-sul-telefono-visuale";

// F7b (#691): what is seen of the data kept on the phone, at 390 and 1280 px
// (projects), light and dark: the toast of the event saved without network,
// the sheet with the queue full, the toasts of an entry refused or expired, and
// two toasts with the text at 200%. The day under the toast is hidden: it has
// its own references. Throwaway Nest, clock of Tuesday 20 October 2026. The
// references are generated in the CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

/** The page has drawn what the last change asked for. */
async function shoot(page: Page, name: string) {
  // The page is hidden, the sheet (in `main` or not) is not.
  await page.addStyleTag({
    content: "main:not(:has([role=dialog])) { visibility: hidden; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(name);
}

/** The toast stays on screen: from here on the clock does not move. */
async function shootToast(page: Page, name: string) {
  await pauseClock(page);
  await expect(toastOf(page)).toBeVisible();
  await shoot(page, name);
}

for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test.describe(`Dati sul telefono, tema ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    test("salvato senza rete (ap1-43)", async ({ page, baseURL, casa }) => {
      await openDay(page, baseURL, casa);
      await saveOffline(page);
      await shootToast(page, `salvato${suffix}.png`);
    });

    test("coda piena, nel foglio", async ({ page, baseURL, casa }) => {
      await openDay(page, baseURL, casa);
      await saveWithFullQueue(page, casa);
      // The people and the rows are those of the sheet with no network
      await shoot(page, `coda-piena${suffix}.png`);
    });

    test("voce rifiutata dal server", async ({ page, baseURL, casa }) => {
      await openDay(page, baseURL, casa);
      await openWithEntry(page, casa, "refused");
      await shootToast(page, `rifiutata${suffix}.png`);
    });

    test("voce più vecchia di 7 giorni", async ({ page, baseURL, casa }) => {
      await openDay(page, baseURL, casa);
      await openWithEntry(page, casa, "expired");
      await shootToast(page, `scaduta${suffix}.png`);
    });

    test("salvato senza rete, testo al 200%", async ({
      page,
      baseURL,
      casa,
    }) => {
      await setBrowserFontSize(page, 32);
      await openDay(page, baseURL, casa);
      await saveOffline(page);
      await shootToast(page, `salvato-200${suffix}.png`);
    });

    test("voce rifiutata, titolo lungo e testo al 200%", async ({
      page,
      baseURL,
      casa,
    }) => {
      await setBrowserFontSize(page, 32);
      await openDay(page, baseURL, casa);
      await openWithEntry(page, casa, "refused", LONG_TITLE);
      await shootToast(page, `rifiutata-200${suffix}.png`);
    });
  });
}
