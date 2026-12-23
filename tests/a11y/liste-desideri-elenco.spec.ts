import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import { withFigli } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A15 · Liste dei desideri, parte 1 (#548): un solo h1 e nessuna violazione
// serious o critical sull'elenco `/liste-desideri`, a 390 e a 1280 px, in
// chiaro e al buio.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .options({ runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })
    .analyze();
  return results.violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
}

for (const scheme of ["light", "dark"] as const) {
  test(`/liste-desideri (${scheme}): un solo h1 e axe senza violazioni gravi`, async ({
    page,
    baseURL,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    await withFigli(
      async (ctx) => {
        await page.emulateMedia({ colorScheme: scheme });
        await setClock(page, new Date("2026-11-18T10:00:00Z"));
        await ctx.nest.signIn(page, baseURL, "Ugo");
        await page.goto("/liste-desideri");
        await expect(page.getByRole("link", { name: /^Mia/ })).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        expect(await seriousViolations(page)).toEqual([]);
      },
      { Mia: "2017-05-14", Nico: "2020-02-09" },
    );
  });
}

// #1015 CA-8: senza rete, a 1280 px, un solo avviso «Sei offline.» sopra le
// due colonne e nessuna violazione grave.
test("/liste-desideri senza rete a 1280 px: un solo avviso e axe senza violazioni gravi", async ({
  page,
  baseURL,
}, info) => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.skip(info.project.name === "mobile", "solo a 1280 px");
  await withFigli(
    async (ctx) => {
      await setClock(page, new Date("2026-11-18T10:00:00Z"));
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto("/liste-desideri");
      await expect(page.getByRole("link", { name: /^Mia/ })).toBeVisible();
      await page.context().setOffline(true);
      const notices = page
        .getByRole("status")
        .filter({ hasText: "Sei offline." });
      await expect(notices).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      expect(await seriousViolations(page)).toEqual([]);
      await page.context().setOffline(false);
    },
    { Mia: "2017-05-14", Nico: "2020-02-09" },
  );
});
