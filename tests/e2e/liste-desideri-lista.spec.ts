import { expect, test, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import {
  abortServerActions,
  createList,
  ideasOfNest,
  insertIdea,
  insertLink,
  insertReservation,
  listPath,
} from "../fixtures/desideri";
import { h1, withFigli, type FigliCtx } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A15 · Liste dei desideri, parte 2 (#548, #1004): la lista di un figlio con le
// pillole delle occasioni, le righe, la lista vuota, il foglio «Nuova idea» e
// le due colonne del computer. CA-5 (la lista), CA-8 ... CA-18, CA-41, CA-43,
// CA-47, CA-48. Mia e Nico sono Sofia e Tommaso dei CA: Mia nata il 14/05/2017,
// Nico il 09/02/2020, oggi mercoledì 18/11/2026 (orologio fermo). Ogni test
// usa un Nest usa e getta. Un criterio senza «anche 1280» vale a 390 px.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOV_18 = new Date("2026-11-18T10:00:00Z");
const BIRTHS = { Mia: "2017-05-14", Nico: "2020-02-09" };
const MINUTE = 60_000;

const isMobile = () => test.info().project.name === "mobile";
const only390 = () =>
  test.skip(!isMobile(), "Criterio valido a 390 px (non dice «anche 1280»)");
const only1280 = () => test.skip(isMobile(), "Criterio valido solo a 1280 px");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

const main = (page: Page) => page.getByRole("main");
const pill = (page: Page, name: string) =>
  main(page).getByRole("button", { name, exact: true });
const rows = (page: Page) => main(page).locator(".lista-desideri__righe > li");

/** Sofia of `cb1-24`: five ideas for Christmas, «Pattini a rotelle» taken. */
async function seedSofia(ctx: FigliCtx) {
  const listId = await createList(ctx, ctx.mia);
  const base = Date.now() - 6 * 60 * MINUTE;
  const vera = ctx.nest.members["Vera"]!;
  const ugo = ctx.nest.members["Ugo"]!;
  const specs = [
    { title: "Scatola di perline", note: "Per fare i braccialetti", by: vera },
    {
      title: "Astuccio a tre zip",
      note: "Quello con i gatti",
      price: 2200,
      by: ugo,
    },
    {
      title: "Body da danza rosa",
      note: "Taglia 134, maniche lunghe",
      by: vera,
    },
    {
      title: "«Il giardino segreto»",
      note: "Edizione illustrata",
      price: 1600,
      by: ugo,
    },
    {
      title: "Pattini a rotelle",
      privateNote: "N. 33",
      note: "regolabili",
      price: 4500,
      by: vera,
    },
  ];
  const ids: Record<string, string> = {};
  for (const [index, spec] of specs.entries()) {
    ids[spec.title] = await insertIdea(ctx, listId, {
      title: spec.title,
      note: spec.note,
      privateNote: spec.privateNote,
      price: spec.price,
      occasion: "christmas",
      addedBy: spec.by,
      createdAt: new Date(base + index * MINUTE),
    });
  }
  await insertIdea(ctx, listId, {
    title: "Quaderno a quadretti",
    occasion: "birthday",
    addedBy: ugo,
    createdAt: new Date(base + 10 * MINUTE),
  });
  const link = await insertLink(ctx, listId, {
    occasion: "2026-12-25",
    closed: true,
  });
  await insertReservation(
    ctx,
    ids["Pattini a rotelle"]!,
    link.id,
    "nonna Anna",
    new Date(base + 20 * MINUTE),
  );
  return { listId, ids };
}

async function openLista(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
  childId: string,
  clock: Date = NOV_18,
) {
  await setClock(page, clock);
  await ctx.nest.signIn(page, baseURL, "Ugo");
  await page.goto(listPath(childId));
}

test.describe("la lista di un figlio", () => {
  test("CA-8: pillole in ordine, «Natale» scelta e sottotitolo con la data", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await expect(h1(page)).toHaveText("I desideri di Mia");
      await expect(
        page.getByText("Natale · venerdì 25 dicembre"),
      ).toBeVisible();
      const group = main(page).getByRole("group", { name: "Occasione" });
      await expect(group.getByRole("button")).toHaveText([
        "Natale",
        "Compleanno, 14 maggio",
        "Senza occasione",
      ]);
      await expect(pill(page, "Natale")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(pill(page, "Senza occasione")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    }, BIRTHS);
  });

  test("CA-9: scegliere «Compleanno» mostra solo le sue idee, il suo numero e il suo sottotitolo", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await expect(rows(page)).toHaveCount(5);
      await expect(
        main(page).getByRole("heading", { level: 2, name: /^Idee regalo 5$/ }),
      ).toBeVisible();
      await pill(page, "Compleanno, 14 maggio").click();
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toContainText("Quaderno a quadretti");
      await expect(
        main(page).getByRole("heading", { level: 2, name: /^Idee regalo 1$/ }),
      ).toBeVisible();
      await expect(
        page.getByText("Compleanno · venerdì 14 maggio"),
      ).toBeVisible();
    }, BIRTHS);
  });

  test("CA-10 e CA-47: righe con «Solo per noi», nota, prezzo, autore, «Prenotato» e le icone dal titolo (anche 1280)", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await expect(rows(page)).toHaveCount(5);
      const first = rows(page).nth(0);
      await expect(first).toContainText("Pattini a rotelle");
      await expect(first).toContainText(
        "N. 33, regolabili · circa 45 € · idea di Vera",
      );
      await expect(first).toContainText("Prenotato");
      await expect(rows(page).nth(1)).toContainText("idea tua");
      await expect(rows(page).nth(1)).not.toContainText("Prenotato");
      // L'icona della riga viene dal titolo (spec §5).
      const icons = await rows(page)
        .locator("svg use")
        .evaluateAll((uses) => uses.map((use) => use.getAttribute("href")));
      // Dalla parte 3 ogni riga è un collegamento e ha la freccia a destra.
      expect(
        icons.filter(
          (href) => href?.startsWith("#i-") && href !== "#i-chevron-right",
        ),
      ).toEqual([
        "#i-volleyball",
        "#i-book",
        "#i-shirt",
        "#i-backpack",
        "#i-star",
      ]);
      // Il nome di chi ha prenotato non è mai nella pagina.
      await expect(main(page)).not.toContainText("nonna Anna");
    }, BIRTHS);
  });

  test("CA-11: la nota sulle prenotate c'è solo se la pillola ne ha una", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      const note = page.getByText(
        "«Prenotato» vuol dire che qualcuno ci sta già pensando. Tocca l'idea per vedere chi.",
      );
      await expect(note).toBeVisible();
      await pill(page, "Compleanno, 14 maggio").click();
      await expect(note).toHaveCount(0);
    }, BIRTHS);
  });

  test("CA-12: lista senza idee, niente pillole né «Condividi», sottotitolo del compleanno e riquadro", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openLista(page, baseURL, ctx, ctx.nico);
      await expect(h1(page)).toHaveText("I desideri di Nico");
      await expect(
        page.getByText("Compleanno · martedì 9 febbraio"),
      ).toBeVisible();
      await expect(
        main(page).getByRole("group", { name: "Occasione" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: /^Condividi/ }),
      ).toHaveCount(0);
      await expect(
        main(page).getByRole("heading", { name: "Ancora nessuna idea" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "La lista resta in casa finché non la condividi tu con un link.",
        ),
      ).toBeVisible();
    }, BIRTHS);
  });

  test("CA-13: una pillola senza idee dice «Nessuna idea per questa occasione.» e «Condividi» resta", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await pill(page, "Senza occasione").click();
      await expect(
        page.getByText("Nessuna idea per questa occasione."),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Condividi la lista" }),
      ).toBeVisible();
    }, BIRTHS);
  });

  test("CA-5: senza data di nascita non c'è la pillola «Compleanno»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(
      async (ctx) => {
        const listId = await createList(ctx, ctx.nico);
        await insertIdea(ctx, listId, {
          title: "Trenino",
          occasion: "christmas",
        });
        await openLista(page, baseURL, ctx, ctx.nico);
        await expect(
          main(page)
            .getByRole("group", { name: "Occasione" })
            .getByRole("button"),
        ).toHaveText(["Natale", "Senza occasione"]);
      },
      { Mia: "2017-05-14", Nico: null as unknown as string },
    );
  });
});

test.describe("nuova idea", () => {
  test("CA-14: da «Compleanno» una nuova idea è la prima della pillola e dice «idea tua»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await pill(page, "Compleanno, 14 maggio").click();
      await page
        .getByRole("button", { name: "Aggiungi un'idea per Mia" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
      await expect(dialog).toBeVisible();
      await dialog
        .getByLabel("Che cosa", { exact: true })
        .fill("Scatola di perline");
      await dialog
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(pill(page, "Compleanno, 14 maggio")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(rows(page).first()).toContainText("Scatola di perline");
      await expect(rows(page).first()).toContainText("idea tua");
    }, BIRTHS);
  });

  test("CA-15: senza nome e senza link il foglio resta aperto con l'errore e nulla si aggiunge", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      const before = (await ideasOfNest(ctx)).length;
      await page
        .getByRole("button", { name: "Aggiungi un'idea per Mia" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
      await dialog
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      await expect(
        dialog.getByText("Scrivi che cosa vorrebbe Mia."),
      ).toBeVisible();
      await expect(
        dialog.getByLabel("Che cosa", { exact: true }),
      ).toBeFocused();
      expect((await ideasOfNest(ctx)).length).toBe(before);
    }, BIRTHS);
  });

  test("CA-16: nome, nota e «Solo per noi» tengono al massimo 80 caratteri", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await page
        .getByRole("button", { name: "Aggiungi un'idea per Mia" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
      for (const label of ["Che cosa", "Nota", "Solo per noi"]) {
        const field = dialog.getByLabel(label, { exact: true });
        await field.pressSequentially("a".repeat(81));
        expect((await field.inputValue()).length).toBe(80);
      }
    }, BIRTHS);
  });

  test("CA-17: con 50 idee un'altra non si aggiunge e compare «Puoi aggiungere fino a 50 idee.»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    test.setTimeout(120_000);
    await withFigli(async (ctx) => {
      const listId = await createList(ctx, ctx.mia);
      for (let index = 0; index < 50; index += 1) {
        await insertIdea(ctx, listId, {
          title: `Idea ${index + 1}`,
          occasion: "christmas",
          createdAt: new Date(Date.now() - (60 - index) * MINUTE),
        });
      }
      await openLista(page, baseURL, ctx, ctx.mia);
      await page
        .getByRole("button", { name: "Aggiungi un'idea per Mia" })
        .click();
      await expect(
        page.getByText("Puoi aggiungere fino a 50 idee."),
      ).toBeVisible();
      await expect(
        page.getByRole("dialog", { name: "Nuova idea per Mia" }),
      ).toHaveCount(0);
      expect((await ideasOfNest(ctx)).length).toBe(50);
    }, BIRTHS);
  });

  test("CA-18: senza rete il foglio resta aperto con l'errore e i campi restano scritti", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await expect(rows(page)).toHaveCount(5);
      await abortServerActions(page, /\/figli\//);
      await page
        .getByRole("button", { name: "Aggiungi un'idea per Mia" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
      await dialog
        .getByLabel("Che cosa", { exact: true })
        .fill("Scatola di perline");
      await dialog
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      await expect(
        dialog.getByText(
          "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
        ),
      ).toBeVisible();
      await expect(dialog.getByLabel("Che cosa", { exact: true })).toHaveValue(
        "Scatola di perline",
      );
      // Nothing was saved.
      expect((await ideasOfNest(ctx)).length).toBe(6);
    }, BIRTHS);
  });

  test("limite dal server: la 50ª idea entra, la 51ª no, l'avviso sta nel foglio che resta aperto", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    test.setTimeout(120_000);
    await withFigli(async (ctx) => {
      const listId = await createList(ctx, ctx.mia);
      for (let index = 0; index < 49; index += 1) {
        await insertIdea(ctx, listId, {
          title: `Idea ${index + 1}`,
          occasion: "christmas",
          createdAt: new Date(Date.now() - (60 - index) * MINUTE),
        });
      }
      await openLista(page, baseURL, ctx, ctx.mia);
      await page
        .getByRole("button", { name: "Aggiungi un'idea per Mia" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
      await expect(dialog).toBeVisible();
      // Another adult adds the 50th idea while the sheet is open.
      await insertIdea(ctx, listId, {
        title: "Idea 50",
        occasion: "christmas",
      });
      await dialog.getByLabel("Che cosa", { exact: true }).fill("Una in più");
      await dialog
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      await expect(
        dialog.getByText("Puoi aggiungere fino a 50 idee."),
      ).toBeVisible();
      await expect(dialog).toBeVisible();
      expect((await ideasOfNest(ctx)).length).toBe(50);
    }, BIRTHS);
  });

  test("il prezzo scritto male dà l'errore sul campo e si salva con la virgola", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await page
        .getByRole("button", { name: "Aggiungi un'idea per Mia" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
      await dialog.getByLabel("Che cosa", { exact: true }).fill("Puzzle");
      await dialog.getByLabel("Costa circa", { exact: true }).fill("tanto");
      await dialog
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      await expect(
        dialog.getByText("Scrivi solo il numero, per esempio 45 o 24,90."),
      ).toBeVisible();
      await dialog.getByLabel("Costa circa", { exact: true }).fill("24,90");
      await dialog
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(rows(page).first()).toContainText("circa 24,90 €");
    }, BIRTHS);
  });
});

test.describe("computer e stati", () => {
  test("CA-41: a 1280 px i figli, le occasioni e la lista del primo figlio stanno insieme", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto("/liste-desideri");
      await expect(
        main(page).getByRole("link", { name: /^Mia/ }),
      ).toHaveAttribute("aria-current", "true");
      await expect(main(page).locator("[aria-current='page']")).toHaveCount(0);
      await expect(
        main(page).getByRole("heading", { name: "Le prossime occasioni" }),
      ).toBeVisible();
      await expect(pill(page, "Natale")).toBeVisible();
      await expect(rows(page)).toHaveCount(5);
      await expect(
        page.getByRole("button", { name: "Condividi la lista" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Nuova idea/ }),
      ).toBeVisible();
      // Un solo h1, quello della pagina, che non si vede.
      await expect(h1(page)).toHaveCount(1);
      await expect(h1(page)).toHaveText("Liste dei desideri");
    }, BIRTHS);
  });

  test("errore di lettura a 1280 px: «Nuova idea» resta in barra, inattiva, e c'è «Riprova»", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await page.route("**/rest/v1/wishlists*", async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        return route.fulfill({
          status: 500,
          headers: { "access-control-allow-origin": "*" },
          contentType: "application/json",
          body: JSON.stringify({ message: "boom" }),
        });
      });
      try {
        await openLista(page, baseURL, ctx, ctx.mia);
        await expect(
          page.getByRole("heading", { name: "Le liste non si sono caricate" }),
        ).toBeVisible();
        const add = page.getByRole("button", { name: "Nuova idea" });
        await expect(add).toBeVisible();
        await expect(add).toHaveAttribute("aria-disabled", "true");
        // One centred error, at most 480 px wide, no columns, one «Riprova»,
        // no second alert about the children (spec §5, mockup 10).
        await expect(page.locator(".colonne-desideri")).toHaveCount(0);
        await expect(
          page.getByText("Non riusciamo a caricare i figli."),
        ).toHaveCount(0);
        const retry = page.getByRole("button", { name: "Riprova" });
        await expect(retry).toHaveCount(1);
        // The frame of the error: centred in the page, at most 480 px.
        const frame = await page
          .getByRole("heading", { name: "Le liste non si sono caricate" })
          .evaluate((el) => {
            const box = el.closest(".errore-pagina")?.getBoundingClientRect();
            const area = document
              .getElementById("contenuto")
              ?.getBoundingClientRect();
            return box && area
              ? {
                  width: box.width,
                  off: box.x + box.width / 2 - (area.x + area.width / 2),
                }
              : null;
          });
        expect(frame).not.toBeNull();
        expect(frame!.width).toBeLessThanOrEqual(480);
        expect(Math.abs(frame!.off)).toBeLessThan(2);
        // «Riprova» reads everything again: the columns come back.
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await retry.click();
        await expect(
          page.getByRole("button", { name: "Aggiungi un'idea per Mia" }),
        ).toBeVisible();
        await expect(page.locator(".colonne-desideri")).toHaveCount(1);
        // The error is gone: the focus goes to the ideas.
        await expect(
          page.getByRole("heading", { name: "Idee regalo" }),
        ).toBeFocused();
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    }, BIRTHS);
  });

  test("errore di lettura a 390 px: dopo «Riprova» il fuoco va su «Idee regalo»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await page.route("**/rest/v1/wishlists*", async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        return route.fulfill({
          status: 500,
          headers: { "access-control-allow-origin": "*" },
          contentType: "application/json",
          body: JSON.stringify({ message: "boom" }),
        });
      });
      try {
        await openLista(page, baseURL, ctx, ctx.mia);
        await expect(
          page.getByRole("heading", { name: "Le liste non si sono caricate" }),
        ).toBeVisible();
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await page.getByRole("button", { name: "Riprova" }).click();
        await expect(rows(page)).toHaveCount(5);
        await expect(
          page.getByRole("heading", { name: "Idee regalo" }),
        ).toBeFocused();
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    }, BIRTHS);
  });

  test("errore di lettura dei figli a 1280 px: la colonna di sinistra dice cosa non va e «Riprova» la riempie", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await page.route("**/rest/v1/wishlist_share_links*", async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        return route.fulfill({
          status: 500,
          headers: { "access-control-allow-origin": "*" },
          contentType: "application/json",
          body: JSON.stringify({ message: "boom" }),
        });
      });
      try {
        await openLista(page, baseURL, ctx, ctx.mia);
        const notice = page
          .getByRole("alert")
          .filter({ hasText: "Non riusciamo a caricare i figli." });
        await expect(notice).toBeVisible();
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await notice.getByRole("button", { name: "Riprova" }).click();
        await expect(
          main(page).getByRole("link", { name: /^Mia/ }),
        ).toBeVisible();
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    }, BIRTHS);
  });

  test("il «+» tondo a 1280 px cambia fondo al passaggio del mouse e da premuto", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      const plus = page.getByRole("button", {
        name: "Aggiungi un'idea per Mia",
      });
      await expect(plus).toBeVisible();
      const background = () =>
        plus.evaluate((el) => getComputedStyle(el).backgroundColor);
      const paper2 = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.background = "var(--color-carta-2)";
        document.body.appendChild(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      });
      const rest = await background();
      expect(rest).not.toBe(paper2);
      await plus.hover();
      await expect.poll(background).toBe(paper2);
      await page.mouse.move(0, 0);
      await expect.poll(background).toBe(rest);
      await plus.hover();
      await page.mouse.down();
      await expect.poll(background).toBe(paper2);
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }, BIRTHS);
  });

  test("CA-43: i comandi della lista hanno un'area di tocco di almeno 44 px (anche 1280)", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await expect(rows(page)).toHaveCount(5);
      const names = ["Aggiungi un'idea per Mia", "Condividi la lista"];
      if (!isMobile()) names.push("Nuova idea");
      for (const name of names) {
        // The area of touch is measured with `elementFromPoint` (LEZIONI): the
        // points of a 44 px square centred on the control hit the control.
        const button = page.getByRole("button", { name }).first();
        await button.evaluate((el) => el.scrollIntoView({ block: "center" }));
        const bad = await button.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const cx = box.left + box.width / 2;
          const cy = box.top + box.height / 2;
          const misses: string[] = [];
          for (const dx of [-21, 0, 21]) {
            for (const dy of [-21, 0, 21]) {
              const hit = document.elementFromPoint(cx + dx, cy + dy);
              if (
                !hit ||
                !(el === hit || el.contains(hit) || hit.contains(el))
              ) {
                misses.push(`${dx},${dy}`);
              }
            }
          }
          return misses;
        });
        expect(bad, name).toEqual([]);
      }
    }, BIRTHS);
  });

  test("CA-48: senza rete compare «Sei offline.» e le idee restano visibili (anche 1280)", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await openLista(page, baseURL, ctx, ctx.mia);
      await expect(rows(page)).toHaveCount(5);
      await page.context().setOffline(true);
      await expect(page.getByText("Sei offline.")).toBeVisible();
      await expect(
        page.getByText(
          "Vedi le liste com'erano; per cambiarle serve la connessione.",
        ),
      ).toBeVisible();
      await expect(rows(page)).toHaveCount(5);
      await page.context().setOffline(false);
    }, BIRTHS);
  });
});
