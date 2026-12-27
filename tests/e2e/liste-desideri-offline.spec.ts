import { expect, test, type Locator, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import { createList, insertIdea, listPath } from "../fixtures/desideri";
import { withFigli, type FigliCtx } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A15 · Liste dei desideri, correzione #1015: «Sei offline.» una volta sola,
// sopra le due colonne a 1280 px e in cima alla pagina a 390 px, su
// `/liste-desideri` e su `/figli/<id>/lista-desideri`. Marco è Ugo, Sofia è
// Mia (con idee), Tommaso è Nico (senza idee); oggi è mercoledì 18/11/2026.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOV_18 = new Date("2026-11-18T10:00:00Z");
const BIRTHS = { Mia: "2017-05-14", Nico: "2020-02-09" };

const isMobile = () => test.info().project.name === "mobile";
const only390 = () =>
  test.skip(!isMobile(), "Criterio valido a 390 px (non dice «anche 1280»)");
const only1280 = () => test.skip(isMobile(), "Criterio valido solo a 1280 px");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

const notice = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Sei offline." });
const leftColumn = (page: Page) => page.locator(".colonne-desideri__sinistra");
const rightColumn = (page: Page) => page.locator(".colonne-desideri__destra");
const ideaRows = (page: Page) =>
  page.getByRole("main").locator(".lista-desideri__righe > li");

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error("Elemento senza riquadro");
  return found;
}

async function seed(ctx: FigliCtx) {
  const listId = await createList(ctx, ctx.mia);
  await insertIdea(ctx, listId, {
    title: "Pattini a rotelle",
    occasion: "christmas",
  });
  await insertIdea(ctx, listId, {
    title: "Astuccio a tre zip",
    occasion: "christmas",
  });
}

async function open(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
  path: string,
) {
  await setClock(page, NOV_18);
  await ctx.nest.signIn(page, baseURL, "Ugo");
  await page.goto(path);
}

/** The notice is one, above both columns and as wide as the two together. */
async function expectAboveColumns(page: Page) {
  await expect(notice(page)).toHaveCount(1);
  await expect(notice(page)).toBeVisible();
  const alert = await box(notice(page));
  const left = await box(leftColumn(page));
  const right = await box(rightColumn(page));
  expect(alert.y + alert.height).toBeLessThanOrEqual(
    Math.min(left.y, right.y) + 1,
  );
  expect(alert.x).toBeLessThanOrEqual(left.x + 1);
  expect(alert.x + alert.width).toBeGreaterThanOrEqual(
    right.x + right.width - 1,
  );
}

test.describe("«Sei offline.» sopra le due colonne", () => {
  test("CA-1: su /liste-desideri a 1280 px l'avviso è uno e sta sopra le due colonne", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seed(ctx);
      await open(page, baseURL, ctx, "/liste-desideri");
      await expect(ideaRows(page)).toHaveCount(2);
      await page.context().setOffline(true);
      await expectAboveColumns(page);
      await expect(page.getByRole("main")).toContainText("Sei offline.");
    }, BIRTHS);
  });

  test("CA-2: su /figli/<id>/lista-desideri a 1280 px vale lo stesso", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seed(ctx);
      await open(page, baseURL, ctx, listPath(ctx.mia));
      await expect(ideaRows(page)).toHaveCount(2);
      await page.context().setOffline(true);
      await expectAboveColumns(page);
    }, BIRTHS);
  });

  test("CA-3: a 390 px c'è un solo avviso e sta sopra l'h1", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seed(ctx);
      await open(page, baseURL, ctx, listPath(ctx.mia));
      const title = page.getByRole("heading", {
        level: 1,
        name: "I desideri di Mia",
      });
      await expect(title).toBeVisible();
      await page.context().setOffline(true);
      await expect(notice(page)).toHaveCount(1);
      const alert = await box(notice(page));
      const heading = await box(title);
      expect(alert.y + alert.height).toBeLessThanOrEqual(heading.y + 1);
    }, BIRTHS);
  });

  test("CA-4 e CA-5: tornata la rete l'avviso sparisce; con l'avviso figli e idee restano visibili", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seed(ctx);
      await open(page, baseURL, ctx, "/liste-desideri");
      await expect(ideaRows(page)).toHaveCount(2);
      const children = page.locator(".liste-desideri__figli > li");
      const before = await children.allInnerTexts();
      const ideas = await ideaRows(page).allInnerTexts();

      await page.context().setOffline(true);
      await expect(notice(page)).toHaveCount(1);
      await expect(ideaRows(page)).toHaveCount(2);
      await expect(children).toHaveCount(before.length);

      await page.context().setOffline(false);
      await expect(notice(page)).toHaveCount(0);
      await expect.poll(() => children.allInnerTexts()).toEqual(before);
      await expect.poll(() => ideaRows(page).allInnerTexts()).toEqual(ideas);
    }, BIRTHS);
  });

  test("CA-6: con la lettura delle liste che fallisce (500) c'è l'errore e non «Sei offline.»", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seed(ctx);
      await page.route("**/rest/v1/wishlists*", async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        return route.fulfill({
          status: 500,
          headers: {
            "access-control-allow-origin": "*",
            "content-type": "application/json",
          },
          body: JSON.stringify({ message: "boom" }),
        });
      });
      try {
        await open(page, baseURL, ctx, "/liste-desideri");
        await expect(
          page.getByRole("heading", { name: "Le liste non si sono caricate" }),
        ).toBeVisible();
        await expect(notice(page)).toHaveCount(0);
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    }, BIRTHS);
  });

  test("CA-7: con una lista vuota (Tommaso senza idee) l'avviso sta sopra le due colonne", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await open(page, baseURL, ctx, listPath(ctx.nico));
      await expect(
        page.getByRole("heading", { name: "Ancora nessuna idea" }),
      ).toBeVisible();
      await page.context().setOffline(true);
      await expectAboveColumns(page);
    }, BIRTHS);
  });
});
