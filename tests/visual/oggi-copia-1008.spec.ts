import { expect, test } from "@playwright/test";
import { toastOf } from "../fixtures/aggiungi";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";
import {
  isPhone,
  openFailed,
  openFromCopy,
  openSlow,
} from "./oggi-copia-helpers";

// Oggi drawn from the copy of the phone (A1d #1008, specification 534 grafica
// §10): the page «Senza rete» on /oggi and on another address, and Oggi with a
// slow or failed reading, at 390 and 1280 px (projects), light and dark,
// reduced motion. The references are generated in the CI container (workflow
// visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
  // The page «Senza rete» is given by the service worker.
  serviceWorkers: "allow",
});

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

for (const dark of [false, true]) {
  const suffix = dark ? "-scuro" : "";

  test(`senza rete, dalla copia${suffix}`, async ({ page, context }) => {
    await openFromCopy(page, context, { dark });
    await expect(page).toHaveScreenshot(`senza-rete${suffix}.png`);
  });

  test(`senza rete, pagina intera${suffix}`, async ({ page, context }) => {
    await openFromCopy(page, context, { dark });
    // A tall window: the whole page with the bar at its bottom.
    const width = page.viewportSize()!.width;
    const height = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    await page.setViewportSize({ width, height: height + 200 });
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`senza-rete-intera${suffix}.png`);
  });

  test(`senza rete, altro indirizzo${suffix}`, async ({ page, context }) => {
    await openFromCopy(page, context, { dark, path: "/calendario" });
    await expect(page).toHaveScreenshot(`altro-indirizzo${suffix}.png`);
  });

  test(`copia con la rete lenta${suffix}`, async ({ page }) => {
    await openSlow(page, { dark });
    await expect(page).toHaveScreenshot(`rete-lenta${suffix}.png`);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test(`copia con la lettura fallita${suffix}`, async ({ page }) => {
    await openFailed(page, { dark });
    await expect(page).toHaveScreenshot(`lettura-fallita${suffix}.png`);
  });
}

test("senza rete, spunta: serve la rete", async ({ page, context }) => {
  await openFromCopy(page, context);
  const box = page.getByRole("checkbox").first();
  await box.scrollIntoViewIfNeeded();
  await box.click();
  await expect(toastOf(page)).toContainText("Serve la rete");
  await page.mouse.move(0, 0);
  await expect(toastOf(page)).toHaveScreenshot("serve-la-rete.png");
});

test("senza rete, cima raccolta", async ({ page, context }) => {
  test.skip(!isPhone(page), "solo telefono");
  await openFromCopy(page, context);
  await page.evaluate(() => window.scrollTo(0, 250));
  await expect(page.getByTestId("testata-raccolta")).toBeVisible();
  await expect(page).toHaveScreenshot("cima-raccolta.png");
});

test("senza rete, finestra di 1040 px", async ({ page, context }) => {
  test.skip(isPhone(page), "solo computer");
  await openFromCopy(page, context, { size: [1040, 800] });
  await expect(page).toHaveScreenshot("senza-rete-1040.png");
});
