import { expect, test, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import {
  createList,
  insertIdea,
  insertLink,
  nextDecember14,
  seedList,
} from "../fixtures/desideri";
import { withFigli, type FigliCtx } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A15 · Liste dei desideri, parte 1 (#548, PR #964): references of the list of
// the children `/liste-desideri` at 390 and 1280 px (the two Playwright
// projects): normal, dark, loading, read error, Nest without children, offline.
// Mia and Nico have fixed birth dates and the clock is pinned, so «Le prossime
// occasioni» is the same on every run. Names under 40 characters (PR #732).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const NOV_18 = new Date("2026-11-18T10:00:00Z");
const BIRTHS = { Mia: "2017-05-14", Nico: "2020-02-09" };

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const main = (page: Page) => page.getByRole("main");

async function seedBoth(ctx: FigliCtx) {
  const mia = await seedList(ctx, ctx.mia, ["I1", "I2", "I3", "I4"]);
  await insertLink(ctx, mia.listId, { occasion: nextDecember14() });
  const nico = await createList(ctx, ctx.nico);
  for (const title of ["Uno", "Due", "Tre"]) {
    await insertIdea(ctx, nico, { title });
  }
}

async function open(page: Page, baseURL: string | undefined, ctx: FigliCtx) {
  await setClock(page, NOV_18);
  await ctx.nest.signIn(page, baseURL, "Ugo");
  await page.goto("/liste-desideri");
}

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("load");
  await page.mouse.move(0, 0);
}

for (const scheme of ["light", "dark"] as const) {
  test(`A15: elenco con due figli e le prossime occasioni (${scheme})`, async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedBoth(ctx);
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, baseURL, ctx);
      await expect(
        main(page).getByRole("link", { name: /^Mia/ }),
      ).toBeVisible();
      await expect(
        main(page).getByRole("heading", { name: "Le prossime occasioni" }),
      ).toBeVisible();
      await settle(page);
      await expect(page).toHaveScreenshot(
        scheme === "dark" ? "elenco-scuro.png" : "elenco.png",
        { fullPage: true },
      );
    }, BIRTHS);
  });
}

test("A15: elenco in caricamento (scheletro)", async ({ page, baseURL }) => {
  await withFigli(async (ctx) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/rest/v1/household_members*", async (route) => {
      await gate;
      await route.continue();
    });
    await open(page, baseURL, ctx);
    await expect(
      main(page).locator('[aria-busy="true"]').first(),
    ).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("elenco-caricamento.png", {
      fullPage: true,
    });
    release();
    await expect(main(page).getByRole("link", { name: /^Mia/ })).toBeVisible();
  }, BIRTHS);
});

test("A15: elenco con errore di lettura", async ({ page, baseURL }) => {
  await withFigli(async (ctx) => {
    await page.route("**/rest/v1/wishlists*", (route) =>
      route.fulfill({ status: 500, body: "{}" }),
    );
    await open(page, baseURL, ctx);
    await expect(
      page.getByRole("heading", { name: "Le liste non si sono caricate" }),
    ).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("elenco-errore.png", {
      fullPage: true,
    });
  }, BIRTHS);
});

test("A15: Nest senza figli", async ({ page, baseURL }) => {
  await withFigli(async (ctx) => {
    await page.route("**/rest/v1/household_members*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "[]",
      }),
    );
    await open(page, baseURL, ctx);
    await expect(
      page.getByRole("heading", { name: "Nessun figlio nel Nest" }),
    ).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("elenco-senza-figli.png", {
      fullPage: true,
    });
  });
});

test("A15: elenco senza rete", async ({ page, baseURL }) => {
  await withFigli(async (ctx) => {
    await seedBoth(ctx);
    await open(page, baseURL, ctx);
    await expect(main(page).getByRole("link", { name: /^Mia/ })).toBeVisible();
    // The right column must be read before the network goes: otherwise the
    // picture catches its skeleton (runs 51214222028 and 51214233165).
    if ((page.viewportSize()?.width ?? 0) >= 900) {
      await expect(
        main(page).getByText("Nessuna idea per questa occasione."),
      ).toBeVisible();
    }
    await page.context().setOffline(true);
    await expect(page.getByText("Sei offline.")).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("elenco-offline.png", {
      fullPage: true,
    });
    await page.context().setOffline(false);
  }, BIRTHS);
});
