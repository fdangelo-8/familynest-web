import { expect, test, type Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import { setClock } from "../fixtures/casa";
import {
  IDEAS,
  anonClient,
  createList,
  disableButton,
  insertIdea,
  insertLink,
  ideasOfNest,
  listPath,
  nextDecember14,
  seedList,
  shareBlock,
} from "../fixtures/desideri";
import {
  LOAD_ERROR,
  NOT_FOUND,
  SOFIA,
  h1,
  pageText,
  recordResponses,
  withAltraCasa,
  withFigli,
  type FigliCtx,
} from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// "Lista desideri" (#32, /figli/<id>/lista-desideri): accesso e isolamento
// (CA-1 ... CA-7) e, dopo A15 (#548, #1004), i casi del contenuto che hanno
// ancora senso nella nuova lista: lo stesso contenuto per un'altra adulta
// (CA-13), il figlio senza data di nascita (CA-14), la lista vuota con un link
// attivo (CA-18) e un solo comando per aggiungere a 960 e 1100 px (CA-12b). Il
// resto del contenuto nuovo (pillole, righe, foglio «Nuova idea», due colonne)
// è in liste-desideri-lista.spec.ts. L'aggiunta e la modifica delle idee
// sono in lista-desideri-aggiungi.spec.ts; la condivisione, la sezione nel
// profilo, la notifica, la durata dei dati e la privacy in
// lista-desideri-condividi.spec.ts. Utenti del seed A, B, C solo in lettura;
// ogni test che scrive usa i propri Nest usa e getta (U = Ugo, U2 = Vera,
// V = Vito), cancellati alla fine. Un criterio senza «anche 1280» vale a 390
// px: a 1280 è saltato.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOV_18 = new Date("2026-11-18T10:00:00Z");

/** Mia is born 14/05/2017: on 18/11/2026 the first occasion is Christmas. */
const withMia = (body: (ctx: FigliCtx) => Promise<void>) =>
  withFigli(body, { Mia: "2017-05-14" });

const isMobile = () => test.info().project.name === "mobile";
const only390 = () =>
  test.skip(!isMobile(), "Criterio valido a 390 px (non dice «anche 1280»)");
const only1280 = () => test.skip(isMobile(), "Criterio valido solo a 1280 px");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);
const needsSeed = (...keys: ("A" | "B" | "C")[]) =>
  test.skip(!usersConfigured(...keys), skipReason(...keys));

/** The page the server sent, as the browser receives it (no scripts run). */
async function htmlOf(page: Page, path: string): Promise<string> {
  const response = await page.request.get(path);
  return response.text();
}

// ---------------------------------------------------- accesso e isolamento

test.describe("accesso e isolamento", () => {
  test("CA-1: senza sessione la lista porta a /accesso", async ({ page }) => {
    only390();
    await page.goto(listPath(SOFIA));
    await expect(page).toHaveURL(/\/accesso/);
  });

  test("CA-2: C, senza Nest, arriva a /onboarding", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsSeed("C");
    await signInAs(page.context(), baseURL as string, "C");
    await page.goto(listPath(SOFIA));
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test("CA-3: B non vede la lista di Sofia: «Qui non c'è niente» e nessun dato nell'HTML", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsSeed("A", "B");
    await signInAs(page.context(), baseURL as string, "B");
    await page.goto(listPath(SOFIA));
    await expect(h1(page)).toHaveText(NOT_FOUND);
    const html = await htmlOf(page, listPath(SOFIA));
    expect(html).not.toMatch(/\bSofia\b/);
    expect(html).not.toMatch(/Casa D(?:'|&#x27;|’)Angelo/);
  });

  test("CA-4: animale, adulto (anche sé stessi), id non valido e id casuale: «Qui non c'è niente», mai l'errore di caricamento", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      await ctx.nest.signIn(page, baseURL, "Ugo");
      const paths = [
        listPath(ctx.fido),
        listPath(ctx.nest.members["Ugo"]!),
        "/figli/abc/lista-desideri",
        listPath("c7d2a4e0-5b1f-4c3a-9e8d-123456789abc"),
      ];
      for (const path of paths) {
        await page.goto(path);
        await expect(h1(page), path).toHaveText(NOT_FOUND);
        await expect(page.getByText(LOAD_ERROR), path).toHaveCount(0);
      }
    });
  });

  test("CA-5: V non vede la lista di Mia: «Qui non c'è niente», né HTML né risposte di rete con i suoi dati", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      await seedList(ctx);
      await withAltraCasa(async (altra) => {
        const responses = recordResponses(page);
        await altra.nest.signIn(page, baseURL, "Vito");
        await page.goto(listPath(ctx.mia));
        await expect(h1(page)).toHaveText(NOT_FOUND);
        const html = await htmlOf(page, listPath(ctx.mia));
        const seen = `${html}\n${await responses.text()}`;
        expect(seen).not.toMatch(/\bMia\b/);
        expect(seen).not.toContain("Diario segreto");
        expect(seen).not.toContain("Nonna Anna");
        expect(await pageText(page)).not.toMatch(/\bMia\b/);
      });
    });
  });

  test("CA-6: V, con la propria sessione, non legge né scrive la lista di Mia", async () => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      const wish = await seedList(ctx);
      const link = await insertLink(ctx, wish.listId, {
        occasion: nextDecember14(),
      });
      await withAltraCasa(async (altra) => {
        const vito = altra.nest.users["Vito"]!.client;

        for (const table of [
          "wishlists",
          "wishlist_items",
          "wishlist_item_photos",
          "wishlist_share_links",
          "wishlist_reservations",
        ]) {
          const read = await vito.from(table).select("household_id");
          expect(read.data ?? [], table).toEqual([]);
        }

        const add = await vito.rpc("add_wishlist_item", {
          p_member_id: ctx.mia,
          p_title: "Intrusa",
        });
        expect(add.error?.code).toBe("42501");
        const share = await vito.rpc("share_wishlist", {
          p_member_id: ctx.mia,
        });
        expect(share.error?.code).toBe("42501");
        const disable = await vito.rpc("disable_wishlist_share_link", {
          p_member_id: ctx.mia,
        });
        expect(disable.error?.code).toBe("42501");
        const remove = await vito.rpc("delete_wishlist_item", {
          p_item_id: wish.ids.I1!,
        });
        expect(remove.error).not.toBeNull();

        const insert = await vito.from("wishlist_items").insert({
          household_id: ctx.householdId,
          wishlist_id: wish.listId,
          title: "Intrusa",
        });
        expect(insert.error).not.toBeNull();
        const direct = await vito
          .from("wishlist_items")
          .delete()
          .eq("id", wish.ids.I1!);
        expect(direct.error).not.toBeNull();
      });

      const items = await ideasOfNest(ctx);
      expect(items.map((item) => item.title).sort()).toEqual(
        Object.values(IDEAS)
          .map((idea) => idea.title)
          .sort(),
      );
      const { data: links } = await ctx.admin
        .from("wishlist_share_links")
        .select("id, disabled_at")
        .eq("id", link.id);
      expect(links).toEqual([{ id: link.id, disabled_at: null }]);
    });
  });

  test("CA-7: un client senza sessione non legge né scrive la lista", async () => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      const wish = await seedList(ctx);
      const link = await insertLink(ctx, wish.listId, {
        occasion: nextDecember14(),
      });
      const anon = anonClient();
      const seen: unknown[] = [];
      for (const table of [
        "wishlists",
        "wishlist_items",
        "wishlist_item_photos",
        "wishlist_share_links",
        "wishlist_reservations",
      ]) {
        const read = await anon.from(table).select("household_id");
        seen.push(read.data, read.error?.message);
        expect(read.data ?? [], table).toEqual([]);
      }
      const insert = await anon.from("wishlist_reservations").insert({
        household_id: ctx.householdId,
        item_id: wish.ids.I1,
        share_link_id: link.id,
        giver_name: "Intrusa",
      });
      expect(insert.error).not.toBeNull();
      const text = JSON.stringify(seen);
      expect(text).not.toContain("Diario segreto");
      expect(text).not.toContain("Nonna Anna");
      expect(text).not.toContain(link.code);
      const { data: reservations } = await ctx.admin
        .from("wishlist_reservations")
        .select("giver_name")
        .eq("household_id", ctx.householdId);
      expect((reservations ?? []).length).toBe(2);
    });
  });
});

// ------------------------------------------------ contenuto (nuova lista)

test.describe("contenuto della lista", () => {
  test("CA-13: Vera, non amministratrice, vede le stesse idee", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      const list = await createList(ctx, ctx.mia);
      for (const title of ["Pattini", "Diario"]) {
        await insertIdea(ctx, list, { title, occasion: "christmas" });
      }
      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Vera");
      await page.goto(listPath(ctx.mia));
      await expect(h1(page)).toHaveText("I desideri di Mia");
      const rows = page
        .getByRole("main")
        .locator(".lista-desideri__righe > li");
      await expect(rows).toHaveCount(2);
    });
  });

  test("CA-14: Nico senza data di nascita: nessun «Condividi» e il blocco dice che serve la data", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(
      async (ctx) => {
        const list = await createList(ctx, ctx.nico);
        await insertIdea(ctx, list, {
          title: "Monopattino",
          occasion: "christmas",
        });
        await setClock(page, NOV_18);
        await ctx.nest.signIn(page, baseURL, "Ugo");
        await page.goto(listPath(ctx.nico));
        await expect(h1(page)).toHaveText("I desideri di Nico");
        await expect(shareBlock(page)).toContainText(
          "Per condividere serve la data del compleanno.",
        );
        await expect(
          page.getByRole("button", { name: /^Condividi/ }),
        ).toHaveCount(0);
      },
      { Nico: "" },
    );
  });

  test("CA-18: senza idee ma con un link attivo c'è il riquadro vuoto e il blocco con «Disattiva il link»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      const list = await createList(ctx, ctx.mia);
      await insertLink(ctx, list, { occasion: nextDecember14() });
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto(listPath(ctx.mia));
      await expect(page.getByText("Ancora nessuna idea")).toBeVisible();
      await expect(disableButton(page)).toBeVisible();
    });
  });

  for (const width of [960, 1100]) {
    test(`CA-12b: a ${width} px c'è un solo comando per aggiungere nella pagina e uno nella barra`, async ({
      page,
      baseURL,
    }) => {
      only1280();
      needsThrowaway();
      await page.setViewportSize({ width, height: 800 });
      await withMia(async (ctx) => {
        const list = await createList(ctx, ctx.mia);
        await insertIdea(ctx, list, {
          title: "Pattini",
          occasion: "christmas",
        });
        await setClock(page, NOV_18);
        await ctx.nest.signIn(page, baseURL, "Ugo");
        await page.goto(listPath(ctx.mia));
        await expect(page.getByText("Pattini")).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Aggiungi un'idea per Mia" }),
        ).toHaveCount(1);
        await expect(
          page
            .getByRole("button", { name: /^Nuova idea/ })
            .locator("visible=true"),
        ).toHaveCount(1);
      });
    });
  }
});
