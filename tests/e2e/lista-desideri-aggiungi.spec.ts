import { expect, test, type Locator, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import {
  SHOP_ORIGIN,
  UNREADABLE_LINK,
  createList,
  ideasOfNest,
  insertIdea,
  listPath,
  shopHits,
  startCounter,
  startShop,
} from "../fixtures/desideri";
import { h1, withFigli, type FigliCtx } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// "Lista desideri" (#32), aggiungere un'idea con il foglio «Nuova idea» di A15
// (#548, #1004; CA-19 ... CA-30 della #32 portati sul nuovo foglio). La
// modifica e l'eliminazione di un'idea (CA-31 ... CA-33 della #32) tornano con
// la pagina dell'idea, nella parte 3 di A15: finché le righe non portano a
// nessuna pagina non c'è da dove aprirle. Le prove nuove di A15 (pillole,
// righe, limite di 50, rete, prezzo) sono in liste-desideri-lista.spec.ts.
// L'origine di prova dei negozi (SHOP_LINK_TEST_ORIGIN) non è impostata dai
// workflow: dove serve, il test è saltato con il motivo scritto e c'è
// l'aggiunta a mano (idea scritta più link). Un criterio senza «anche 1280»
// vale a 390 px.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOV_18 = new Date("2026-11-18T10:00:00Z");

const isMobile = () => test.info().project.name === "mobile";
const only390 = () =>
  test.skip(!isMobile(), "Criterio valido a 390 px (non dice «anche 1280»)");
const only1280 = () => test.skip(isMobile(), "Criterio valido solo a 1280 px");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);
const needsShop = () =>
  test.skip(
    !SHOP_ORIGIN,
    "SHOP_LINK_TEST_ORIGIN non è impostata dal workflow: l'aggiunta da link si prova a mano (idea scritta più link)",
  );

const LINK_ERROR =
  "Questo indirizzo non si apre: copialo dalla pagina del negozio e incollalo qui.";
const NAME_ERROR = "Scrivi che cosa vorrebbe Mia.";

/** Nests of the test where Mia (born 14/05/2017) has a birthday occasion. */
const withMia = (body: (ctx: FigliCtx) => Promise<void>) =>
  withFigli(body, { Mia: "2017-05-14" });

const rows = (page: Page) =>
  page.getByRole("main").locator(".lista-desideri__righe > li");
const field = (scope: Locator, label: string) =>
  scope.getByLabel(label, { exact: true });
const submit = (dialog: Locator) =>
  dialog.getByRole("button", { name: "Aggiungi", exact: true });

/** Opens the list of Mia (Christmas chosen) and the sheet «Nuova idea». */
async function openSheet(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
): Promise<Locator> {
  await setClock(page, NOV_18);
  await ctx.nest.signIn(page, baseURL, "Ugo");
  await page.goto(listPath(ctx.mia));
  await expect(
    page.getByRole("button", { name: "Aggiungi un'idea per Mia" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Aggiungi un'idea per Mia" }).click();
  const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("aggiungere un'idea", () => {
  test("CA-19: il foglio ha i campi vuoti senza «name», l'occasione e il fuoco su «Che cosa» (a 1280 anche «Annulla»)", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withMia(async (ctx) => {
      const dialog = await openSheet(page, baseURL, ctx);
      await expect(
        dialog.getByRole("heading", { level: 2, name: "Nuova idea per Mia" }),
      ).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "Chiudi", exact: true }),
      ).toBeVisible();
      for (const label of [
        "Che cosa",
        "Nota",
        "Solo per noi",
        "Costa circa",
        "Dove si compra",
      ]) {
        const input = field(dialog, label);
        await expect(input, label).toHaveValue("");
        expect(await input.getAttribute("name"), label).toBeNull();
      }
      await expect(field(dialog, "Che cosa")).toBeFocused();
      await expect(
        dialog.getByText("La vede anche chi apre la lista dal link."),
      ).toBeVisible();
      await expect(
        dialog.getByText("Taglia e numero di scarpe. Non si vede dal link."),
      ).toBeVisible();
      // Le occasioni del foglio: «Compleanno» c'è perché Mia ha la data.
      const group = dialog.getByRole("group", { name: "Occasione" });
      await expect(group.getByRole("button")).toHaveText([
        "Natale",
        "Compleanno",
        "Senza occasione",
      ]);
      await expect(submit(dialog)).toBeVisible();
      if (!isMobile()) {
        await expect(
          dialog.getByRole("button", { name: "Annulla", exact: true }),
        ).toBeVisible();
      }
    });
  });

  test("CA-20 (aggiunta a mano): idea con occasione, nota, «Solo per noi», prezzo e link: riga completa e dati salvati", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    test.setTimeout(60_000);
    await withMia(async (ctx) => {
      const dialog = await openSheet(page, baseURL, ctx);
      await field(dialog, "Che cosa").fill("Diario segreto con lucchetto");
      await dialog.getByRole("button", { name: "Natale" }).click();
      await field(dialog, "Nota").fill("Lo vuole tanto");
      await field(dialog, "Solo per noi").fill("N. 33");
      await field(dialog, "Costa circa").fill("24,90");
      await field(dialog, "Dove si compra").fill(
        "https://negozio.example/diario",
      );
      await submit(dialog).click();
      await expect(dialog).toBeHidden({ timeout: 30_000 });

      await expect(rows(page).first()).toContainText(
        "Diario segreto con lucchetto",
      );
      await expect(rows(page).first()).toContainText(
        "N. 33, Lo vuole tanto · circa 24,90 € · idea tua",
      );
      const saved = await ideasOfNest(ctx);
      expect(saved).toHaveLength(1);
      expect(saved[0]!.url).toBe("https://negozio.example/diario");
      expect(saved[0]!.note).toBe("Lo vuole tanto");
      expect(saved[0]!.price_cents).toBe(2490);
      const { data } = await ctx.admin
        .from("wishlist_items")
        .select("occasion, private_note")
        .eq("id", saved[0]!.id)
        .single();
      expect(data).toEqual({ occasion: "christmas", private_note: "N. 33" });
    });
  });

  test("CA-21: solo il nome: riga senza riga sotto, con l'icona al posto della foto", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      const dialog = await openSheet(page, baseURL, ctx);
      await field(dialog, "Che cosa").fill("Corso di pattinaggio");
      await submit(dialog).click();
      await expect(dialog).toBeHidden();
      await expect(rows(page).first()).toContainText("Corso di pattinaggio");
      await expect(rows(page).first()).toContainText("idea tua");
      await expect(rows(page).first().locator("img")).toHaveCount(0);
      await expect(rows(page).first().locator("svg")).not.toHaveCount(0);
    });
  });

  test("CA-24: «ciao» come indirizzo: «Questo indirizzo non si apre…», il fuoco è sul campo e nulla è salvato", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      const dialog = await openSheet(page, baseURL, ctx);
      await field(dialog, "Che cosa").fill("Diario");
      await field(dialog, "Dove si compra").fill("ciao");
      await submit(dialog).click();
      await expect(dialog.getByText(LINK_ERROR)).toBeVisible();
      await expect(field(dialog, "Dove si compra")).toBeFocused();
      await expect(dialog).toBeVisible();
      expect(await ideasOfNest(ctx)).toEqual([]);
    });
  });

  test("CA-26: indirizzi interni o vietati senza nome non salvano nulla e il server di prova non riceve richieste", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    test.setTimeout(120_000);
    const counter = await startCounter();
    try {
      await withMia(async (ctx) => {
        const dialog = await openSheet(page, baseURL, ctx);
        const links = [
          `http://127.0.0.1:${counter.port}/x`,
          `http://localhost:${counter.port}/x`,
          `http://[::1]:${counter.port}/x`,
          "http://169.254.169.254/latest/meta-data/",
          "http://10.0.0.1/",
        ];
        for (const link of links) {
          await field(dialog, "Dove si compra").fill(link);
          await submit(dialog).click();
          await expect(dialog.getByText(NAME_ERROR), link).toBeVisible({
            timeout: 30_000,
          });
          expect(await ideasOfNest(ctx), link).toEqual([]);
        }
        expect(counter.count()).toBe(0);
      });
    } finally {
      await counter.close();
    }
  });

  test("CA-29: due tocchi di seguito su «Aggiungi» salvano una sola idea", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withMia(async (ctx) => {
      const dialog = await openSheet(page, baseURL, ctx);
      await field(dialog, "Che cosa").fill("Corso di pattinaggio");
      await submit(dialog).click({ clickCount: 2 });
      await expect(dialog).toBeHidden();
      await expect(rows(page)).toHaveCount(1);
      const saved = await ideasOfNest(ctx);
      expect(saved.map((row) => row.title)).toEqual(["Corso di pattinaggio"]);
    });
  });

  test("CA-30: a 1280 px «Annulla» ed Esc chiudono senza salvare e la riapertura parte da campi vuoti", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withMia(async (ctx) => {
      let dialog = await openSheet(page, baseURL, ctx);
      await field(dialog, "Che cosa").fill("Corso di pattinaggio");
      await dialog
        .getByRole("button", { name: "Annulla", exact: true })
        .click();
      await expect(dialog).toBeHidden();
      expect(await ideasOfNest(ctx)).toEqual([]);

      await page
        .getByRole("button", { name: "Aggiungi un'idea per Mia" })
        .click();
      dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
      await expect(field(dialog, "Che cosa")).toHaveValue("");
      await field(dialog, "Che cosa").fill("Corso di pattinaggio");
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      expect(await ideasOfNest(ctx)).toEqual([]);
    });
  });
});

// Le prove che usano il negozio di prova (porta fissa, un solo server per
// worker) girano nello stesso worker, una dopo l'altra, ma senza fermarsi al
// primo errore.
test.describe("aggiungere da un link (negozio di prova)", () => {
  test.describe.configure({ mode: "default" });

  test("CA-20: da link del negozio di prova: nome, prezzo e foto copiata (con l'origine di prova)", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    needsShop();
    const shop = await startShop();
    try {
      await withMia(async (ctx) => {
        const dialog = await openSheet(page, baseURL, ctx);
        await field(dialog, "Dove si compra").fill(`${SHOP_ORIGIN}/diario`);
        await field(dialog, "Nota").fill("Lo vuole tanto");
        await submit(dialog).click();
        await expect(dialog).toBeHidden();
        await expect(rows(page).first()).toContainText(
          "Diario segreto con lucchetto",
        );
        await expect(rows(page).first()).toContainText(
          "Lo vuole tanto · circa 18 € · idea tua",
        );
        const saved = await ideasOfNest(ctx);
        const { data: photoRows } = await ctx.admin
          .from("wishlist_item_photos")
          .select("content_type")
          .eq("item_id", saved[0]!.id);
        expect(
          photoRows,
          `foto copiata nel database; richieste al negozio: ${JSON.stringify(shopHits)}`,
        ).toHaveLength(1);
        expect(saved[0]!.url).toBe(`${SHOP_ORIGIN}/diario`);
        expect(saved[0]!.price_cents).toBe(1800);
      });
    } finally {
      shop.close();
    }
  });

  test("CA-22: link, nome e prezzo scritti: valgono il nome e il prezzo scritti, con il negozio del link (con l'origine di prova)", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    needsShop();
    const shop = await startShop();
    try {
      await withMia(async (ctx) => {
        const dialog = await openSheet(page, baseURL, ctx);
        await field(dialog, "Che cosa").fill("Diario per Mia");
        await field(dialog, "Costa circa").fill("20");
        await field(dialog, "Dove si compra").fill(`${SHOP_ORIGIN}/diario`);
        await submit(dialog).click();
        await expect(dialog).toBeHidden();
        await expect(rows(page).first()).toContainText("Diario per Mia");
        await expect(rows(page).first()).toContainText("circa 20 €");
        const saved = await ideasOfNest(ctx);
        expect(saved[0]!.shop_name).toBe("Feltrinelli");
      });
    } finally {
      shop.close();
    }
  });

  test("CA-25: link che non si legge con il nome scritto: l'idea si salva con il link, senza prezzo", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    test.setTimeout(90_000);
    const link = SHOP_ORIGIN ? `${SHOP_ORIGIN}/vuota` : UNREADABLE_LINK;
    const shop = SHOP_ORIGIN ? await startShop() : null;
    try {
      await withMia(async (ctx) => {
        const dialog = await openSheet(page, baseURL, ctx);
        await field(dialog, "Dove si compra").fill(link);
        await submit(dialog).click();
        // Senza nome e con un link che non si legge: l'errore è sul nome.
        await expect(dialog.getByText(NAME_ERROR)).toBeVisible({
          timeout: 30_000,
        });
        await expect(field(dialog, "Che cosa")).toBeFocused();
        await expect(field(dialog, "Dove si compra")).toHaveValue(link);
        expect(await ideasOfNest(ctx)).toEqual([]);

        await field(dialog, "Che cosa").fill("Diario");
        await submit(dialog).click();
        await expect(dialog).toBeHidden({ timeout: 30_000 });
        await expect(rows(page).first()).toContainText("Diario");
        await expect(rows(page).first()).not.toContainText("circa");
        const saved = await ideasOfNest(ctx);
        expect(saved).toHaveLength(1);
        expect(saved[0]!.title).toBe("Diario");
        expect(saved[0]!.url).toBe(link);
      });
    } finally {
      shop?.close();
    }
  });
});

test("la lista con idee già scritte mostra la nuova in cima e le altre sotto", async ({
  page,
  baseURL,
}) => {
  only390();
  needsThrowaway();
  // Mia è nata il 14/05/2017: a novembre l'occasione più vicina è Natale.
  await withMia(async (ctx) => {
    const list = await createList(ctx, ctx.mia);
    await insertIdea(ctx, list, {
      title: "Vecchia idea",
      occasion: "christmas",
      createdAt: new Date(Date.now() - 3_600_000),
    });
    const dialog = await openSheet(page, baseURL, ctx);
    await field(dialog, "Che cosa").fill("Nuova idea di prova");
    await submit(dialog).click();
    await expect(dialog).toBeHidden();
    await expect(h1(page)).toHaveText("I desideri di Mia");
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).nth(0)).toContainText("Nuova idea di prova");
    await expect(rows(page).nth(1)).toContainText("Vecchia idea");
  });
});
