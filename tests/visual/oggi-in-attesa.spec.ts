import { expect, test } from "@playwright/test";
import { shoot } from "./calendario-in-attesa-helpers";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "./calendario-settimana-helpers";
import {
  goOfflineWithQueue,
  isPhone,
  LATER_TITLE,
  NEXT,
  openOggi,
  TOMORROW_TITLE,
  withOggi,
} from "./oggi-in-attesa-helpers";

// #1204 (#1199): Oggi without network at 390 and 1280 px (projects), light and
// dark: the rows «In attesa di connessione» with the notice of the queue
// (installed app) and the notice without queue (browser tab). The references
// are generated in the CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.skip(!throwawayConfigured(), throwawaySkipReason);

for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test.describe(`Oggi senza rete, tema ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
    });

    test("righe in attesa e avviso con la coda", async ({ page, baseURL }) => {
      await withOggi(async (nest) => {
        await openOggi(page, baseURL, nest);
        await goOfflineWithQueue(page, nest);
        await expect(page.getByText("Senza rete.").first()).toBeVisible();
        await expect(page.getByText(NEXT, { exact: true })).toBeVisible();
        await expect(
          page.getByText(TOMORROW_TITLE, { exact: true }),
        ).toBeVisible();
        // Friday is in «I prossimi giorni», which only the computer has.
        await expect(page.getByText(LATER_TITLE, { exact: true })).toHaveCount(
          isPhone(page) ? 0 : 1,
        );
        await shoot(page, `oggi-in-attesa${suffix}.png`);
      });
    });

    test("avviso senza coda, nella scheda del browser", async ({
      page,
      baseURL,
    }) => {
      await withOggi(async (nest) => {
        await openOggi(page, baseURL, nest, false);
        await page.context().setOffline(true);
        await expect(
          page.getByText("per aggiungere aspetta che torni."),
        ).toBeVisible();
        await shoot(page, `oggi-senza-coda${suffix}.png`);
      });
    });
  });
}

// Looked at once from the artifact, not kept as a reference.
test("testo al 200%", async ({ page, baseURL }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await withOggi(async (nest) => {
    await openOggi(page, baseURL, nest);
    await goOfflineWithQueue(page, nest);
    await shoot(page, "oggi-200.png");
  });
});
