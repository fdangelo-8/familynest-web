import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { setClock } from "../fixtures/casa";
import { createList, insertIdea, listPath } from "../fixtures/desideri";
import { withFigli } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A15 · Liste dei desideri, parte 2 (#548, #1004): un solo h1 e nessuna
// violazione serious o critical sulla lista di un figlio (con idee, vuota e
// con il foglio «Nuova idea» aperto), a 390 e a 1280 px, in chiaro e al buio.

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
  test(`lista di un figlio (${scheme}): un solo h1, axe senza violazioni gravi, anche con il foglio aperto`, async ({
    page,
    baseURL,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    await withFigli(
      async (ctx) => {
        const listId = await createList(ctx, ctx.mia);
        await insertIdea(ctx, listId, {
          title: "Pattini a rotelle",
          note: "regolabili",
          price: 4500,
          occasion: "christmas",
        });
        await insertIdea(ctx, listId, {
          title: "Quaderno",
          occasion: "birthday",
        });
        await page.emulateMedia({ colorScheme: scheme });
        await setClock(page, new Date("2026-11-18T10:00:00Z"));
        await ctx.nest.signIn(page, baseURL, "Ugo");
        await page.goto(listPath(ctx.mia));
        await expect(page.getByText("Pattini a rotelle")).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        expect(await seriousViolations(page)).toEqual([]);

        await page
          .getByRole("button", { name: "Aggiungi un'idea per Mia" })
          .click();
        await expect(
          page.getByRole("dialog", { name: "Nuova idea per Mia" }),
        ).toBeVisible();
        // «Visible» is true from the first frame of the entrance: the window
        // of a computer fades in, and axe would measure blended colours.
        await waitForAnimationsToEnd(page);
        expect(await seriousViolations(page)).toEqual([]);
      },
      { Mia: "2017-05-14", Nico: "2020-02-09" },
    );
  });

  test(`lista vuota (${scheme}): un solo h1 e axe senza violazioni gravi`, async ({
    page,
    baseURL,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    await withFigli(
      async (ctx) => {
        await page.emulateMedia({ colorScheme: scheme });
        await setClock(page, new Date("2026-11-18T10:00:00Z"));
        await ctx.nest.signIn(page, baseURL, "Ugo");
        await page.goto(listPath(ctx.nico));
        // At 1280 px the rows of the children say it too: the heading is one.
        await expect(
          page.getByRole("heading", { name: "Ancora nessuna idea" }),
        ).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        expect(await seriousViolations(page)).toEqual([]);
      },
      { Mia: "2017-05-14", Nico: "2020-02-09" },
    );
  });
}
