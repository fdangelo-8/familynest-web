import { expect, test, type Page } from "@playwright/test";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";
import { FIXED_NOW, userWithNest } from "../fixtures/impostazioni";
import { waitHydrated } from "../fixtures/impostazioni-ca";
import { mockNews, openNews } from "../fixtures/novita-visuale";
import { statusMessages } from "../fixtures/status";

// B5 Novità (#564): references of `/impostazioni/novita` at 390 and 1280 px,
// light and dark: full, empty, loading, offline with and without the copy,
// server error. The releases are answered from the browser (they are global
// in the database). Specification: docs/specifiche/564-novita-grafica.md.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.skip(!throwawayConfigured(), throwawaySkipReason);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

let user: ThrowawayUser | null = null;
test.afterEach(async () => {
  await user?.remove();
  user = null;
});

async function shoot(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(name, { fullPage: true });
}

const SCHEMES = ["light", "dark"] as const;
const suffix = (scheme: string) => (scheme === "dark" ? "-scuro" : "");

for (const scheme of SCHEMES) {
  test(`B5: pieno, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    user = await userWithNest(page);
    await mockNews(page, "full");
    await openNews(page);
    await expect(
      page.getByRole("heading", { level: 3, name: "Gli animali di casa" }),
    ).toBeVisible();
    await waitHydrated(page.getByRole("main"));
    await shoot(page, `novita-pieno${suffix(scheme)}.png`);
  });

  test(`B5: vuoto, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    user = await userWithNest(page);
    await mockNews(page, "empty");
    await openNews(page);
    await expect(
      page.getByRole("heading", { level: 2, name: "Ancora nessuna novità" }),
    ).toBeVisible();
    await shoot(page, `novita-vuoto${suffix(scheme)}.png`);
  });

  test(`B5: senza rete e senza copia, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    user = await userWithNest(page);
    await mockNews(page, "network");
    await openNews(page);
    await expect(statusMessages(page)).toContainText(
      "Non riusciamo a leggere le novità.",
    );
    await shoot(page, `novita-senza-rete${suffix(scheme)}.png`);
  });

  test(`B5: senza rete, con la copia, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    user = await userWithNest(page);
    await mockNews(page, "full");
    await openNews(page);
    await expect(
      page.getByRole("heading", { level: 3, name: "Gli animali di casa" }),
    ).toBeVisible();
    await page.unroute("**/rest/v1/rpc/get_news");
    await mockNews(page, "network");
    await page.reload();
    await expect(statusMessages(page)).toContainText(
      "Non riusciamo a leggere le novità.",
    );
    await expect(
      page.getByRole("heading", { level: 3, name: "Gli animali di casa" }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await shoot(page, `novita-senza-rete-copia${suffix(scheme)}.png`);
  });

  test(`B5: errore del server, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    user = await userWithNest(page);
    await mockNews(page, "server");
    await openNews(page);
    await expect(
      page.getByRole("heading", { name: "Questa pagina non si è caricata" }),
    ).toBeVisible();
    await shoot(page, `novita-errore${suffix(scheme)}.png`);
  });
}

test("B5: caricamento (scheletri), chiaro", async ({ page }) => {
  user = await userWithNest(page);
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await mockNews(page, "full", gate);
  await page.goto("/impostazioni/novita");
  await expect(
    page.getByRole("heading", { level: 1, name: "Novità", exact: true }),
  ).toBeAttached();
  await expect(
    page.locator('ol[aria-busy="true"], [aria-busy="true"]').first(),
  ).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
  await shoot(page, "novita-caricamento.png");
  release();
});
