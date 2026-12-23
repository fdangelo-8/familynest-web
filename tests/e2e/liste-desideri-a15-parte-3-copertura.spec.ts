import { expect, test, type Locator, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import {
  confirmDialog,
  createList,
  editDialog,
  field,
  insertIdea,
  listPath,
  toastWith,
} from "../fixtures/desideri";
import { withFigli, type FigliCtx } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A15 · Liste dei desideri, parte 3: copertura aggiuntiva del tester
// (#1012, #1015, #1016). Chiude i buchi tra i criteri e i test già nella PR:
// il «Solo per noi» non si perde nemmeno dal pannello del computer, la
// cronologia del browser (lista → A → B → Esc → un solo «Indietro»), la rete
// che cade con il pannello aperto, «Segna come ricevuto» dal pannello e la
// riga scelta di #1016 (CA-3, CA-4, CA-6, CA-7). Oggi è mercoledì 18/11/2026.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOV_18 = new Date("2026-11-18T10:00:00Z");
const BIRTHS = { Mia: "2017-05-14", Nico: "2020-02-09" };

const isMobile = () => test.info().project.name === "mobile";
const only390 = () => test.skip(!isMobile(), "Caso valido a 390 px");
const only1280 = () => test.skip(isMobile(), "Caso valido solo a 1280 px");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

const main = (page: Page) => page.getByRole("main");
const ideaLinks = (page: Page) =>
  main(page).locator(".lista-desideri__righe > li > a");
const ideaPath = (childId: string, ideaId: string) =>
  `${listPath(childId)}/${ideaId}`;
const valueRow = (page: Page, label: string) =>
  page.locator("li.riga-dato").filter({ hasText: label });
const closeOf = (panel: Locator) =>
  panel
    .getByRole("button", { name: "Chiudi", exact: true })
    .or(panel.getByRole("link", { name: "Chiudi", exact: true }));
const notice = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Sei offline." });

async function signInAt(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
  path: string,
) {
  await setClock(page, NOV_18);
  await ctx.nest.signIn(page, baseURL, "Ugo");
  await page.goto(path);
}

/** Three Christmas ideas of Mia: the third has a private note and a note. */
async function seedMia(ctx: FigliCtx) {
  const listId = await createList(ctx, ctx.mia);
  const base = Date.now() - 6 * 60_000;
  const vera = ctx.nest.members["Vera"]!;
  const ids: Record<string, string> = {};
  const specs = [
    { title: "Bracciali di perline" },
    { title: "Astuccio a tre zip" },
    { title: "Pattini a rotelle", note: "regolabili", privateNote: "N. 33" },
  ];
  for (const [index, spec] of specs.entries()) {
    ids[spec.title] = await insertIdea(ctx, listId, {
      title: spec.title,
      note: spec.note,
      privateNote: spec.privateNote,
      occasion: "christmas",
      addedBy: vera,
      createdAt: new Date(base + index * 60_000),
    });
  }
  return { listId, ids };
}

async function background(locator: Locator) {
  return locator.evaluate((el) => getComputedStyle(el).backgroundColor);
}

async function paper(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = "var(--color-carta-2)";
    document.body.append(probe);
    const value = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return value;
  });
}

// ------------------------------------------- #1012: «Solo per noi» al sicuro

test.describe("#1012: modificare non cancella mai «Solo per noi»", () => {
  test("CA-6 (computer): dal pannello a 1280 px cambiare titolo e nota lascia «Solo per noi» e occasione nel database", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedMia(ctx);
      const id = ids["Pattini a rotelle"]!;
      await signInAt(page, baseURL, ctx, ideaPath(ctx.mia, id));
      const panel = page.locator(".pannello");
      await expect(
        panel.getByRole("heading", { level: 2, name: "Pattini a rotelle" }),
      ).toBeVisible();
      await panel
        .getByRole("button", { name: "Modifica", exact: true })
        .click();
      const dialog = editDialog(page);
      await expect(dialog).toBeVisible();
      await expect(field(dialog, "Solo per noi")).toHaveValue("N. 33");
      await field(dialog, "Che cosa").fill("Pattini a rotelle rosa");
      await field(dialog, "Nota").fill("misura 34");
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(toastWith(page, "Modifiche salvate")).toBeVisible();
      await expect
        .poll(async () => {
          const { data } = await ctx.admin
            .from("wishlist_items")
            .select("title, note, private_note, occasion")
            .eq("id", id)
            .single();
          return data;
        })
        .toEqual({
          title: "Pattini a rotelle rosa",
          note: "misura 34",
          private_note: "N. 33",
          occasion: "christmas",
        });
    }, BIRTHS);
  });

  test("CA-6 (database): a 390 px cambiare solo la nota lascia titolo, «Solo per noi» e occasione nel database", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedMia(ctx);
      const id = ids["Pattini a rotelle"]!;
      await signInAt(page, baseURL, ctx, ideaPath(ctx.mia, id));
      await page.getByRole("button", { name: "Modifica", exact: true }).click();
      const dialog = editDialog(page);
      await expect(dialog).toBeVisible();
      await field(dialog, "Nota").fill("misura 34");
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(valueRow(page, "Solo per noi")).toContainText("N. 33");
      await expect
        .poll(async () => {
          const { data } = await ctx.admin
            .from("wishlist_items")
            .select("title, note, private_note, occasion")
            .eq("id", id)
            .single();
          return data;
        })
        .toEqual({
          title: "Pattini a rotelle",
          note: "misura 34",
          private_note: "N. 33",
          occasion: "christmas",
        });
    }, BIRTHS);
  });
});

// ------------------------------------------- #1012: cronologia e pannello

test.describe("#1012: cronologia del browser sul computer", () => {
  test("lista → A → B → Esc: la cronologia torna com'era e un solo «Indietro» lascia la lista", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const links = ideaLinks(page);
      await expect(links).toHaveCount(3);
      const before = await page.evaluate(() => history.length);

      await links.nth(0).click();
      await expect(links.nth(0)).toHaveAttribute("aria-current", "true");
      const urlA = page.url();
      await links.nth(1).click();
      await expect(links.nth(1)).toHaveAttribute("aria-current", "true");
      expect(page.url()).not.toBe(urlA);
      await expect(links.nth(0)).not.toHaveAttribute("aria-current", /.+/);

      await page.keyboard.press("Escape");
      await expect(page.locator(".pannello")).toBeHidden();
      await expect(page).toHaveURL(
        new RegExp(`${listPath(ctx.mia)}(\\?occasione=natale)?$`),
      );
      await expect(links.nth(1)).toBeFocused();
      // Opening and closing leaves no extra entry that a «Back» would walk.
      await expect
        .poll(() => page.evaluate(() => history.length))
        .toBeLessThanOrEqual(before + 1);

      await page.goBack();
      await expect
        .poll(() => new URL(page.url()).pathname)
        .not.toContain("lista-desideri");
    }, BIRTHS);
  });

  test("lista → A → «Chiudi»: l'indirizzo torna alla lista e un solo «Indietro» la lascia", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const links = ideaLinks(page);
      await expect(links).toHaveCount(3);
      await links.nth(2).click();
      const panel = page.locator(".pannello");
      await expect(panel).toBeVisible();
      await closeOf(panel).click();
      await expect(panel).toBeHidden();
      await expect(page).toHaveURL(
        new RegExp(`${listPath(ctx.mia)}(\\?occasione=natale)?$`),
      );
      await expect(links.nth(2)).toBeFocused();
      await page.goBack();
      await expect
        .poll(() => new URL(page.url()).pathname)
        .not.toContain("lista-desideri");
    }, BIRTHS);
  });
});

test.describe("#1012 e #1015: la rete cade con l'idea aperta", () => {
  test("a 1280 px senza rete «Chiudi» riporta alla lista leggibile, con un solo avviso e senza errore", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const links = ideaLinks(page);
      await expect(links).toHaveCount(3);
      await links.nth(0).click();
      const panel = page.locator(".pannello");
      await expect(panel).toBeVisible();
      await page.context().setOffline(true);
      await expect(notice(page)).toHaveCount(1);
      await closeOf(panel).click();
      await expect(panel).toBeHidden();
      await expect(links.nth(0)).toBeFocused();
      await expect(links).toHaveCount(3);
      await expect(notice(page)).toHaveCount(1);
      await expect(
        page.getByRole("heading", { name: "Le liste non si sono caricate" }),
      ).toHaveCount(0);
      await expect(
        page.getByText("Bracciali di perline", { exact: false }).first(),
      ).toBeVisible();
    }, BIRTHS);
  });

  test("a 390 px senza rete la freccia dell'idea riporta alla lista con le idee e un solo avviso", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const links = ideaLinks(page);
      await expect(links).toHaveCount(3);
      await main(page)
        .getByRole("link", { name: /^Bracciali di perline/ })
        .click();
      await expect(
        page.getByRole("heading", { level: 1, name: "Bracciali di perline" }),
      ).toBeVisible();
      await page.context().setOffline(true);
      await expect(notice(page)).toHaveCount(1);
      await page.getByRole("link", { name: "Indietro" }).click();
      await expect(links).toHaveCount(3);
      await expect(notice(page)).toHaveCount(1);
      await expect(
        page.getByRole("heading", { name: "Le liste non si sono caricate" }),
      ).toHaveCount(0);
    }, BIRTHS);
  });
});

test.describe("#1012: dal pannello a 1280 px", () => {
  test("CA-18 (computer): «Segna come ricevuto» chiude il pannello, ha «?occasione=natale» e il fuoco su «Idee regalo»", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedMia(ctx);
      await signInAt(
        page,
        baseURL,
        ctx,
        ideaPath(ctx.mia, ids["Astuccio a tre zip"]!),
      );
      const panel = page.locator(".pannello");
      await panel
        .getByRole("button", { name: "Segna come ricevuto", exact: true })
        .click();
      const confirm = confirmDialog(
        page,
        "Segnare «Astuccio a tre zip» come ricevuto?",
      );
      await confirm
        .getByRole("button", { name: "Segna come ricevuto", exact: true })
        .click();
      await expect(panel).toBeHidden();
      await expect(page).toHaveURL(/\/lista-desideri\?occasione=natale$/);
      await expect(
        toastWith(page, "«Astuccio a tre zip» è segnato come ricevuto."),
      ).toBeVisible();
      await expect(
        main(page).getByRole("button", { name: "Natale", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(
        page.getByRole("heading", { level: 2, name: /^Idee regalo/ }),
      ).toBeFocused();
      await expect(ideaLinks(page)).toHaveCount(2);
    }, BIRTHS);
  });
});

// ------------------------------------------- #1016: la riga scelta

test.describe("#1016: ListRow current", () => {
  test("CA-3 e CA-4: in galleria la prima riga ha il fondo carta-2, la seconda solo al passaggio", async ({
    page,
  }) => {
    only1280();
    await page.goto("/design-system");
    const rows = page
      .getByTestId("ds-riga-corrente")
      .locator(".riga-lista--avatar");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveClass(/riga-lista--corrente/);
    await expect(rows.nth(1)).not.toHaveClass(/riga-lista--corrente/);
    await expect(rows.nth(0)).toHaveAttribute("aria-current", "true");
    const carta = await paper(page);
    await expect.poll(() => background(rows.nth(0))).toBe(carta);
    await page.mouse.move(0, 0);
    await expect.poll(() => background(rows.nth(1))).not.toBe(carta);
    await rows.nth(1).hover();
    await expect.poll(() => background(rows.nth(1))).toBe(carta);
  });

  test("CA-5 e CA-7: su /liste-desideri la riga del primo figlio ha aria-current «true», l'altra nessun attributo né classe", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await signInAt(page, baseURL, ctx, "/liste-desideri");
      const mia = main(page).getByRole("link", { name: /^Mia/ });
      const nico = main(page).getByRole("link", { name: /^Nico/ });
      await expect(mia).toHaveAttribute("aria-current", "true");
      await expect(mia).toHaveClass(/riga-lista--corrente/);
      await expect(nico).not.toHaveAttribute("aria-current", /.*/);
      await expect(nico).not.toHaveClass(/riga-lista--corrente/);
      await expect(main(page).locator("[aria-current='page']")).toHaveCount(0);
    }, BIRTHS);
  });

  test("CA-6 e CA-7: su /figli/<id di Nico>/lista-desideri la riga di Nico ha aria-current «page», le altre nessuno", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.nico));
      const nico = main(page).getByRole("link", { name: /^Nico/ });
      const mia = main(page).getByRole("link", { name: /^Mia/ });
      await expect(nico).toHaveAttribute("aria-current", "page");
      await expect(nico).toHaveClass(/riga-lista--corrente/);
      await expect(mia).not.toHaveAttribute("aria-current", /.*/);
      await expect(mia).not.toHaveClass(/riga-lista--corrente/);
      await expect(main(page).locator("[aria-current='page']")).toHaveCount(1);
    }, BIRTHS);
  });
});
