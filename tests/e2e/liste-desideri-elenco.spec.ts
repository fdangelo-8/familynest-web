import { expect, test, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import {
  createList,
  insertIdea,
  insertLink,
  nextDecember14,
  seedList,
} from "../fixtures/desideri";
import {
  h1,
  recordResponses,
  withAltraCasa,
  withFigli,
  type FigliCtx,
} from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A15 · Liste dei desideri, parte 1 (#548, PR #964): la rotta `/liste-desideri`
// (elenco dei figli e «Le prossime occasioni»), CA-1 ... CA-7, CA-36 ... CA-40,
// CA-43 e CA-48 (parte dell'elenco). Mia e Nico sono Sofia e Tommaso dei CA:
// con Mia nata il 14/05/2017 e Nico il 09/02/2020, oggi mercoledì 18/11/2026
// (orologio fermo). La lista, l'idea e la condivisione sono nelle parti 2-4.
// Ogni test usa Nest usa e getta; l'unico dato dei seed non serve.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/liste-desideri";
const NOV_18 = new Date("2026-11-18T10:00:00Z");
const DEC_26 = new Date("2026-12-26T10:00:00Z");
const BIRTHS = { Mia: "2017-05-14", Nico: "2020-02-09" };

const isMobile = () => test.info().project.name === "mobile";
const only390 = () =>
  test.skip(!isMobile(), "Criterio valido a 390 px (non dice «anche 1280»)");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

const main = (page: Page) => page.getByRole("main");
const rowOf = (page: Page, name: string) =>
  main(page).getByRole("link", { name: new RegExp(`^${name}`) });
const occasions = (page: Page) =>
  main(page)
    .locator("section")
    .filter({
      has: page.getByRole("heading", {
        level: 2,
        name: "Le prossime occasioni",
      }),
    })
    .getByRole("listitem");

async function openElenco(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
  clock: Date = NOV_18,
) {
  await setClock(page, clock);
  await ctx.nest.signIn(page, baseURL, "Ugo");
  await page.goto(PATH);
}

/** Mia: 4 ideas, I4 taken, link on. Nico: 3 ideas, no link. */
async function seedBoth(ctx: FigliCtx) {
  const mia = await seedList(ctx, ctx.mia, ["I1", "I2", "I3", "I4"]);
  await insertLink(ctx, mia.listId, { occasion: nextDecember14() });
  const nico = await createList(ctx, ctx.nico);
  for (const title of ["Uno", "Due", "Tre"]) {
    await insertIdea(ctx, nico, { title });
  }
}

test.describe("elenco delle liste dei desideri", () => {
  test("CA-1: da Spazi, «Liste dei desideri» porta a /liste-desideri con l'h1", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto("/spazi");
      await main(page)
        .getByRole("link", { name: /^Liste dei desideri/ })
        .click();
      await expect(page).toHaveURL(/\/liste-desideri$/);
      await expect(h1(page)).toHaveText("Liste dei desideri");
    }, BIRTHS);
  });

  test("CA-2, CA-3: le righe dei figli, nell'ordine del Nest, con conti e link", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedBoth(ctx);
      await openElenco(page, baseURL, ctx);
      const rows = main(page).locator("a[href*='/lista-desideri']");
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0)).toContainText("Mia");
      await expect(rows.nth(0)).toContainText(
        isMobile()
          ? "4 idee · 1 già prenotata · condivisa con un link"
          : "4 idee · 1 già prenotata · link acceso",
      );
      await expect(rows.nth(1)).toContainText("Nico");
      await expect(rows.nth(1)).toContainText("3 idee · non ancora condivisa");
    }, BIRTHS);
  });

  test("CA-3: un figlio senza idee dice «Ancora nessuna idea»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openElenco(page, baseURL, ctx);
      await expect(rowOf(page, "Nico")).toContainText("Ancora nessuna idea");
      await expect(rowOf(page, "Mia")).toContainText("Ancora nessuna idea");
    }, BIRTHS);
  });

  test("CA-4: «Le prossime occasioni» in ordine di data", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openElenco(page, baseURL, ctx);
      const items = occasions(page);
      await expect(items).toHaveCount(3);
      // The date column, the title and the line are separate elements: no
      // space between them in the text.
      await expect(items.nth(0)).toContainText(
        /ven\s*25\s*Natale\s*Tra 5 settimane/,
      );
      await expect(items.nth(1)).toContainText(
        /mar\s*9\s*Nico compie 7 anni\s*9 febbraio/,
      );
      await expect(items.nth(2)).toContainText(
        /ven\s*14\s*Mia compie 10 anni\s*14 maggio/,
      );
      // Standing still: no link and no button inside the rows
      await expect(items.getByRole("link")).toHaveCount(0);
      await expect(items.getByRole("button")).toHaveCount(0);
    }, BIRTHS);
  });

  test("CA-5: un figlio senza data di nascita non ha il compleanno tra le occasioni", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(
      async (ctx) => {
        await openElenco(page, baseURL, ctx);
        const items = occasions(page);
        await expect(items).toHaveCount(2);
        await expect(items.nth(1)).toContainText("Mia compie 10 anni");
        await expect(items.filter({ hasText: "Nico" })).toHaveCount(0);
      },
      { ...BIRTHS, Nico: "" },
    );
  });

  test("CA-6: il 26/12 il Natale dice «sab 25» e «Tra 11 mesi» e sta dopo i compleanni", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openElenco(page, baseURL, ctx, DEC_26);
      const items = occasions(page);
      await expect(items).toHaveCount(3);
      await expect(items.nth(2)).toContainText(
        /sab\s*25\s*Natale\s*Tra 11 mesi/,
      );
    }, BIRTHS);
  });

  test("CA-7: la riga di un figlio porta alla sua lista", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openElenco(page, baseURL, ctx);
      await rowOf(page, "Mia").click();
      await expect(page).toHaveURL(
        new RegExp(`/figli/${ctx.mia}/lista-desideri$`),
      );
      // The page of the list: at 1280 px the right column has no heading with
      // the name, the «+» of the list is named after the child.
      await expect(
        page.getByRole("button", { name: "Aggiungi un'idea per Mia" }),
      ).toBeVisible();
    }, BIRTHS);
  });

  test("CA-36: durante la lettura lenta c'è lo scheletro con aria-busy", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route("**/rest/v1/household_members*", async (route) => {
        await gate;
        await route.continue();
      });
      await openElenco(page, baseURL, ctx);
      await expect(h1(page)).toHaveText("Liste dei desideri");
      await expect(
        main(page).locator('[aria-busy="true"]').first(),
      ).toBeVisible();
      await expect(
        page.getByText("Caricamento in corso").first(),
      ).toBeAttached();
      release();
      await expect(rowOf(page, "Mia")).toBeVisible();
    }, BIRTHS);
  });

  test("CA-37: se la lettura fallisce c'è l'errore, e «Riprova» mostra l'elenco", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      let fail = true;
      await page.route("**/rest/v1/wishlists*", async (route) => {
        if (fail) await route.fulfill({ status: 500, body: "{}" });
        else await route.continue();
      });
      await openElenco(page, baseURL, ctx);
      await expect(
        page.getByRole("heading", { name: "Le liste non si sono caricate" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "Controlla la connessione e riprova. Chi ha il link continua a vedere la lista e le prenotazioni restano.",
        ),
      ).toBeVisible();
      fail = false;
      await page.getByRole("button", { name: "Riprova" }).click();
      await expect(rowOf(page, "Mia")).toBeVisible();
    }, BIRTHS);
  });

  test("CA-38: senza figli c'è «Nessun figlio nel Nest» con «Vai al Nest»", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await page.route("**/rest/v1/household_members*", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: "[]",
        }),
      );
      await openElenco(page, baseURL, ctx);
      await expect(
        page.getByRole("heading", { name: "Nessun figlio nel Nest" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "Le liste dei desideri sono per i figli. Aggiungi un figlio dal Nest.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Vai al Nest" }),
      ).toHaveAttribute("href", "/nest");
      await expect(
        main(page).getByRole("heading", { name: "Le prossime occasioni" }),
      ).toHaveCount(0);
    });
  });

  test("CA-39: un altro Nest non vede i figli di questo", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedBoth(ctx);
      await withAltraCasa(async (altra) => {
        const responses = recordResponses(page);
        await altra.nest.signIn(page, baseURL, "Vito");
        await page.goto(PATH);
        await expect(rowOf(page, "Nina")).toBeVisible();
        const text = await main(page).innerText();
        expect(text).not.toMatch(/\b(Mia|Nico)\b/);
        expect(`${text}\n${await responses.text()}`).not.toMatch(
          /\b(Mia|Nico)\b/,
        );
      });
    }, BIRTHS);
  });

  test("CA-40: nessuna risposta contiene chi ha prenotato o il codice del link", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx, ctx.mia, ["I1", "I4"]);
      const link = await insertLink(ctx, wish.listId, {
        occasion: nextDecember14(),
      });
      const responses = recordResponses(page);
      await openElenco(page, baseURL, ctx);
      await expect(rowOf(page, "Mia")).toContainText("2 idee");
      const seen = await responses.text();
      expect(seen).not.toContain("Nonna Anna");
      expect(seen).not.toContain(link.code);
    }, BIRTHS);
  });

  test("CA-43: righe del figlio alte almeno 44 px", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openElenco(page, baseURL, ctx);
      for (const name of ["Mia", "Nico"]) {
        const box = await rowOf(page, name).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      }
    }, BIRTHS);
  });

  test("CA-48: senza rete compare «Sei offline.» e i figli restano visibili", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openElenco(page, baseURL, ctx);
      await expect(rowOf(page, "Mia")).toBeVisible();
      await page.context().setOffline(true);
      await expect(page.getByText("Sei offline.")).toBeVisible();
      await expect(
        page.getByText(
          "Vedi le liste com'erano; per cambiarle serve la connessione.",
        ),
      ).toBeVisible();
      await expect(rowOf(page, "Mia")).toBeVisible();
      await page.context().setOffline(false);
    }, BIRTHS);
  });
});
