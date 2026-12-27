import {
  expect,
  test,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test";
import { romeDay, setClock } from "../fixtures/casa";
import {
  T_I1,
  T_I4,
  abortRequests,
  activeLink,
  addTrigger,
  confirmDialog,
  createList,
  dayText,
  editDialog,
  field,
  holdRequests,
  ideaRow,
  ideasOfNest,
  insertIdea,
  insertLink,
  insertReservation,
  listPath,
  reservationsOf,
  reservePublic,
  seedList,
  toastWith,
} from "../fixtures/desideri";
import {
  setBirth,
  withAltraCasa,
  withFigli,
  type FigliCtx,
} from "../fixtures/figlio";
import { backdateGiftNotices } from "../fixtures/notifiche";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A15 · Liste dei desideri, parte 3 (#548, #1012): la pagina dell'idea, il
// pannello del computer, «Modifica l'idea», «Elimina l'idea», «Segna come
// ricevuto», `?occasione=` e le righe della lista come collegamenti. Marco è
// Ugo, Laura è Vera, Sofia è Mia (nata il 14/05/2017); oggi è mercoledì
// 18/11/2026 (orologio fermo). Ogni test usa un Nest usa e getta. Un criterio
// senza «anche 1280» vale a 390 px.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOV_18 = new Date("2026-11-18T10:00:00Z");
const TODAY = "2026-11-18" as const;
const BIRTHS = { Mia: "2017-05-14", Nico: "2020-02-09" };
const MINUTE = 60_000;

const isMobile = () => test.info().project.name === "mobile";
const only390 = () =>
  test.skip(!isMobile(), "Criterio valido a 390 px (non dice «anche 1280»)");
const only1280 = () => test.skip(isMobile(), "Criterio valido solo a 1280 px");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

const main = (page: Page) => page.getByRole("main");
const ideaPath = (childId: string, ideaId: string) =>
  `${listPath(childId)}/${ideaId}`;
const modify = (page: Page) =>
  page.getByRole("button", { name: "Modifica", exact: true });
const pill = (page: Page, name: string) =>
  main(page).getByRole("button", { name, exact: true });
const ideasHeading = (page: Page) =>
  page.getByRole("heading", { level: 2, name: /^Idee regalo/ });
const valueRow = (page: Page, label: string) =>
  page.locator("li.riga-dato").filter({ hasText: label });

const RPC_UPDATE = /\/rest\/v1\/rpc\/update_wishlist_item/;

async function signInAt(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
  path: string,
  who = "Ugo",
) {
  await setClock(page, NOV_18);
  await ctx.nest.signIn(page, baseURL, who);
  await page.goto(path);
}

/** Sofia of `cb1-24`: Christmas ideas, «Pattini a rotelle» taken by nonna Anna. */
async function seedSofia(ctx: FigliCtx) {
  const listId = await createList(ctx, ctx.mia);
  const base = Date.now() - 6 * 60 * MINUTE;
  const vera = ctx.nest.members["Vera"]!;
  const ugo = ctx.nest.members["Ugo"]!;
  const specs = [
    { title: "Bracciali di perline", note: "Per Giulia", by: vera },
    { title: "Astuccio a tre zip", price: 2200, by: ugo },
    {
      title: "Pattini a rotelle",
      privateNote: "N. 33",
      note: "regolabili",
      price: 4500,
      by: vera,
      url: "https://www.negozio.example/pattini",
      shop: "Decathlon",
    },
  ];
  const ids: Record<string, string> = {};
  for (const [index, spec] of specs.entries()) {
    ids[spec.title] = await insertIdea(ctx, listId, {
      title: spec.title,
      note: spec.note,
      privateNote: spec.privateNote,
      price: spec.price,
      url: spec.url,
      shop: spec.shop,
      occasion: "christmas",
      addedBy: spec.by,
      createdAt: new Date(base + index * MINUTE),
    });
  }
  ids["Quaderno a quadretti"] = await insertIdea(ctx, listId, {
    title: "Quaderno a quadretti",
    occasion: "birthday",
    addedBy: ugo,
    createdAt: new Date(base + 10 * MINUTE),
  });
  const link = await insertLink(ctx, listId, {
    occasion: "2026-12-25",
    closed: true,
  });
  const takenAt = new Date(Date.now() - 2 * 60 * MINUTE);
  await insertReservation(
    ctx,
    ids["Pattini a rotelle"]!,
    link.id,
    "nonna Anna",
    takenAt,
  );
  // «Pattini a rotelle» is the third idea: its time of insertion
  return { listId, ids, takenAt, addedAt: new Date(base + 2 * MINUTE) };
}

async function openNotifications(page: Page) {
  await page.goto("/notifiche");
  await expect(
    page.getByRole("heading", { level: 1, name: "Notifiche" }),
  ).toBeVisible();
}

// ------------------------------------------------ la pagina, modifica, elimina

test.describe("la pagina dell'idea", () => {
  test("#548 CA-19 ... CA-28: idea libera e prenotata, con i valori, «Apri» e le azioni", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids, takenAt, addedAt } = await seedSofia(ctx);
      await signInAt(
        page,
        baseURL,
        ctx,
        ideaPath(ctx.mia, ids["Pattini a rotelle"]!),
      );
      await expect(
        page.getByRole("heading", { level: 1, name: "Pattini a rotelle" }),
      ).toBeVisible();
      await expect(page.getByText("Per Mia · Natale")).toBeVisible();
      const taken = dayText(romeDay(takenAt), TODAY);
      await expect(
        page.getByText(
          `Prenotato da nonna Anna il ${taken}, dal link. Lo vedete solo tu e Vera: chi apre la lista legge soltanto «Già prenotato».`,
        ),
      ).toBeVisible();
      await expect(valueRow(page, "Solo per noi")).toContainText("N. 33");
      await expect(valueRow(page, "Solo per noi")).toContainText(
        "Non si vede dal link.",
      );
      await expect(valueRow(page, "Nota")).toContainText("regolabili");
      await expect(valueRow(page, "Costa")).toContainText("circa 45 €");
      await expect(valueRow(page, "Dove")).toContainText("Decathlon");
      const open = page.getByRole("link", {
        name: "Apri Decathlon, si apre in una nuova scheda",
      });
      await expect(open).toHaveAttribute(
        "href",
        "https://www.negozio.example/pattini",
      );
      await expect(open).toHaveAttribute("target", "_blank");
      await expect(open).toHaveAttribute("rel", "noopener noreferrer nofollow");
      await expect(valueRow(page, "Aggiunta")).toContainText(
        `da Vera, il ${dayText(romeDay(addedAt), TODAY)}`,
      );
      await expect(
        page.getByText(
          "Se elimini un'idea già prenotata, chi l'ha prenotata non riceve niente: avvisalo tu.",
        ),
      ).toBeVisible();

      // Un'idea libera: nessun riquadro «Prenotato da», solo le righe con un valore.
      await page.goto(ideaPath(ctx.mia, ids["Astuccio a tre zip"]!));
      await expect(
        page.getByRole("heading", { level: 1, name: "Astuccio a tre zip" }),
      ).toBeVisible();
      await expect(page.getByText(/^Prenotato da/)).toHaveCount(0);
      await expect(valueRow(page, "Solo per noi")).toHaveCount(0);
      await expect(valueRow(page, "Nota")).toHaveCount(0);
      await expect(valueRow(page, "Dove")).toHaveCount(0);
      await expect(valueRow(page, "Aggiunta")).toContainText("da te, il");
    }, BIRTHS);
  });

  test("CA-1: cambiare la nota chiude il foglio, aggiorna la riga e mostra «Modifiche salvate»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      await signInAt(page, baseURL, ctx, ideaPath(ctx.mia, wish.ids.I1!));
      await expect(
        page.getByRole("heading", { level: 1, name: T_I1 }),
      ).toBeVisible();
      await modify(page).click();
      const dialog = editDialog(page);
      await expect(dialog).toBeVisible();
      await field(dialog, "Nota").fill("quello blu");
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(valueRow(page, "Nota")).toContainText("quello blu");
      await expect(toastWith(page, "Modifiche salvate")).toBeVisible();
      await expect(modify(page)).toBeFocused();
    });
  });

  test("CA-2: titolo vuoto: «Scrivi che cosa vorrebbe Mia.», fuoco sul campo, nulla cambia", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      await signInAt(page, baseURL, ctx, ideaPath(ctx.mia, wish.ids.I1!));
      await modify(page).click();
      const dialog = editDialog(page);
      await expect(dialog).toBeVisible();
      await field(dialog, "Che cosa").fill("");
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(
        dialog.getByText("Scrivi che cosa vorrebbe Mia."),
      ).toBeVisible();
      await expect(dialog).toBeVisible();
      await expect(field(dialog, "Che cosa")).toBeFocused();
      const rows = await ideasOfNest(ctx);
      expect(rows.map((row) => row.title)).toContain(T_I1);
    });
  });

  test("CA-3: «Elimina l'idea» e conferma portano alla lista con l'avviso, senza la riga, con un'idea in meno", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      await signInAt(page, baseURL, ctx, ideaPath(ctx.mia, wish.ids.I1!));
      await page
        .getByRole("button", { name: "Elimina l'idea", exact: true })
        .click();
      const confirm = confirmDialog(page, `Eliminare «${T_I1}»?`);
      await expect(confirm).toBeVisible();
      await expect(confirm).toContainText(
        "Sparisce anche dalla pagina condivisa.",
      );
      await confirm
        .getByRole("button", { name: "Elimina", exact: true })
        .click();
      await expect(confirm).toBeHidden();
      await expect(page).toHaveURL(/\/lista-desideri\?occasione=compleanno$/);
      await expect(
        toastWith(page, `«${T_I1}» è stata eliminata.`),
      ).toBeVisible();
      await expect(ideaRow(page, T_I1)).toHaveCount(0);
      await expect(
        page.getByRole("heading", { level: 2, name: /^Idee regalo 4$/ }),
      ).toBeVisible();

      const rows = await ideasOfNest(ctx);
      expect(rows.map((row) => row.id)).not.toContain(wish.ids.I1);
      const { data: photos } = await ctx.admin
        .from("wishlist_item_photos")
        .select("item_id")
        .eq("item_id", wish.ids.I1!);
      expect(photos ?? []).toEqual([]);
    });
  });

  test("CA-4: eliminare un'idea presa dice chi l'aveva presa e toglie prenotazione e notifica", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    test.setTimeout(60_000);
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      await backdateGiftNotices(
        ctx.admin,
        ctx.householdId,
        new Date(NOV_18.getTime() - 86_400_000),
      );
      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await openNotifications(page);
      const notice = (name: string) =>
        page.getByTestId("notifica").filter({ hasText: name });
      await page.goto(ideaPath(ctx.mia, wish.ids.I4!));
      await page
        .getByRole("button", { name: "Elimina l'idea", exact: true })
        .click();
      const confirm = confirmDialog(page, `Eliminare «${T_I4}»?`);
      await expect(confirm).toContainText(
        "Sparisce anche dalla pagina condivisa. Nonna Anna aveva detto che la regalava.",
      );
      await confirm
        .getByRole("button", { name: "Elimina", exact: true })
        .click();
      await expect(confirm).toBeHidden();
      await expect(ideaRow(page, T_I4)).toHaveCount(0);
      await expect
        .poll(async () => reservationsOf(ctx, wish.ids.I4!))
        .toEqual([]);

      await openNotifications(page);
      await expect(notice("Zia Carla")).toHaveCount(1);
      await expect(notice("Nonna Anna")).toHaveCount(0);
    });
  });

  test("CA-5: eliminando l'idea dalla sua pagina la notifica «regalo preso» sparisce", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    test.setTimeout(60_000);
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx, ctx.mia, ["I1", "I2", "I3"]);
      const link = await activeLink(wish);
      await reservePublic(link.code, wish.ids.I1!, "Nonna Rosa");
      await backdateGiftNotices(
        ctx.admin,
        ctx.householdId,
        new Date(NOV_18.getTime() - 86_400_000),
      );
      const gift = page.getByTestId("notifica").filter({
        hasText: `Nonna Rosa regala ${T_I1} a Mia.`,
      });

      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await openNotifications(page);
      await expect(gift).toHaveCount(1);

      await page.goto(ideaPath(ctx.mia, wish.ids.I1!));
      await page
        .getByRole("button", { name: "Elimina l'idea", exact: true })
        .click();
      const confirm = confirmDialog(page, `Eliminare «${T_I1}»?`);
      await confirm
        .getByRole("button", { name: "Elimina", exact: true })
        .click();
      await expect(confirm).toBeHidden();
      await expect(
        toastWith(page, `«${T_I1}» è stata eliminata.`),
      ).toBeVisible();

      await openNotifications(page);
      await expect(page.getByText("Nonna Rosa")).toHaveCount(0);
      // Nessuna notifica «regalo preso» nel Nest: la campanella non ha nulla da contare.
      const { count } = await ctx.admin
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("household_id", ctx.householdId)
        .eq("kind", "gift_taken");
      expect(count).toBe(0);
    });
  });
});

// ------------------------------------------------ salvataggio completo

test.describe("salvataggio completo («Solo per noi» e occasione)", () => {
  async function openEdit(page: Page, ctx: FigliCtx, baseURL?: string) {
    const { ids } = await seedSofia(ctx);
    await signInAt(
      page,
      baseURL,
      ctx,
      ideaPath(ctx.mia, ids["Pattini a rotelle"]!),
      "Ugo",
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Pattini a rotelle" }),
    ).toBeVisible();
    await modify(page).click();
    const dialog = editDialog(page);
    await expect(dialog).toBeVisible();
    return { dialog, id: ids["Pattini a rotelle"]! };
  }

  test("CA-6: cambiando solo il titolo la richiesta porta nota, occasione e «Solo per noi»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { dialog } = await openEdit(page, ctx, baseURL);
      await field(dialog, "Che cosa").fill("Pattini a rotelle rosa");
      const request = page.waitForRequest(
        (r) => RPC_UPDATE.test(r.url()) && r.method() === "POST",
      );
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      const body = (await request).postDataJSON() as Record<string, unknown>;
      expect(body["p_note"]).toBe("regolabili");
      expect(body["p_occasion"]).toBe("christmas");
      expect(body["p_private_note"]).toBe("N. 33");
      await expect(dialog).toBeHidden();

      await page.reload();
      await expect(
        page.getByRole("heading", { level: 1, name: "Pattini a rotelle rosa" }),
      ).toBeVisible();
      await expect(valueRow(page, "Solo per noi")).toContainText("N. 33");
      await expect(valueRow(page, "Nota")).toContainText("regolabili");
      await expect(page.getByText("Per Mia · Natale")).toBeVisible();
    }, BIRTHS);
  });

  test("CA-7: svuotando «Solo per noi» la richiesta porta la chiave con null e il campo sparisce", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { dialog, id } = await openEdit(page, ctx, baseURL);
      await field(dialog, "Solo per noi").fill("");
      const request = page.waitForRequest(
        (r) => RPC_UPDATE.test(r.url()) && r.method() === "POST",
      );
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      const body = (await request).postDataJSON() as Record<string, unknown>;
      expect(Object.keys(body)).toContain("p_private_note");
      expect(body["p_private_note"]).toBeNull();
      await expect(dialog).toBeHidden();
      await expect(valueRow(page, "Solo per noi")).toHaveCount(0);
      const { data } = await ctx.admin
        .from("wishlist_items")
        .select("private_note, note, occasion")
        .eq("id", id)
        .single();
      expect(data).toEqual({
        private_note: null,
        note: "regolabili",
        occasion: "christmas",
      });
    }, BIRTHS);
  });

  test("CA-8: il foglio ha in ordine «Che cosa», la pillola «Natale» premuta, «Nota» e «Solo per noi»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { dialog } = await openEdit(page, ctx, baseURL);
      const boxes = dialog.getByRole("textbox");
      await expect(boxes).toHaveCount(3);
      for (const [index, [name, value]] of [
        ["Che cosa", "Pattini a rotelle"],
        ["Nota", "regolabili"],
        ["Solo per noi", "N. 33"],
      ].entries()) {
        await expect(boxes.nth(index)).toHaveAccessibleName(name!);
        await expect(boxes.nth(index)).toHaveValue(value!);
      }
      const group = dialog.getByRole("group", { name: "Occasione" });
      await expect(
        group.getByRole("button", { name: "Natale" }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(
        group.getByRole("button", { name: "Compleanno" }),
      ).toHaveAttribute("aria-pressed", "false");
    }, BIRTHS);
  });

  test("CA-9: senza rete «Salva» lascia il foglio aperto con l'avviso e i campi scritti", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { dialog, id } = await openEdit(page, ctx, baseURL);
      await field(dialog, "Nota").fill("rosa");
      await abortRequests(page, RPC_UPDATE);
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(
        dialog.getByText(
          "Non siamo riusciti a salvare. Controlla la connessione e riprova.",
        ),
      ).toBeVisible();
      await expect(dialog).toBeVisible();
      await expect(field(dialog, "Nota")).toHaveValue("rosa");
      const { data } = await ctx.admin
        .from("wishlist_items")
        .select("note")
        .eq("id", id)
        .single();
      expect(data?.note).toBe("regolabili");
    }, BIRTHS);
  });

  test("CA-10: idea eliminata da Laura mentre Marco modifica: «Salva» porta alla lista con «Questa idea non c'è più.»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { dialog, id } = await openEdit(page, ctx, baseURL);
      const removed = await ctx.nest.users["Vera"]!.client.rpc(
        "delete_wishlist_item",
        { p_item_id: id },
      );
      expect(removed.error).toBeNull();
      await field(dialog, "Nota").fill("rosa");
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(toastWith(page, "Questa idea non c'è più.")).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${listPath(ctx.mia)}(\\?|$)`));
      await expect(ideasHeading(page)).toBeVisible();
    }, BIRTHS);
  });
});

// ------------------------------------------------ righe, fuoco e pannello

test.describe("righe, fuoco e pannello", () => {
  test("CA-11: ogni riga è un collegamento all'idea e la prenotata ha il nome «Pattini a rotelle, prenotata»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedSofia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const links = main(page).locator(".lista-desideri__righe > li > a");
      await expect(links).toHaveCount(3);
      const hrefs = await links.evaluateAll((items) =>
        items.map((item) => item.getAttribute("href")),
      );
      for (const href of hrefs) {
        expect(href).toMatch(
          new RegExp(`^${listPath(ctx.mia)}/[0-9a-f-]{36}$`),
        );
      }
      expect(hrefs).toContain(ideaPath(ctx.mia, ids["Pattini a rotelle"]!));
      const reserved = links.filter({ hasText: "Pattini a rotelle" });
      await expect(reserved).toHaveAccessibleName(
        "Pattini a rotelle, prenotata",
      );
      await expect(
        main(page).getByRole("link", {
          name: "Pattini a rotelle, prenotata",
          exact: true,
        }),
      ).toBeVisible();
    }, BIRTHS);
  });

  test("CA-12: a 1280 px l'idea si apre nel pannello, la barra resta, Esc riporta alla lista e il fuoco sulla riga", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedSofia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const row = main(page).getByRole("link", {
        name: "Pattini a rotelle, prenotata",
        exact: true,
      });
      await row.click();
      await expect(page).toHaveURL(
        new RegExp(`${ideaPath(ctx.mia, ids["Pattini a rotelle"]!)}`),
      );
      await expect(row).toHaveAttribute("aria-current", "true");
      await expect(
        page.getByRole("button", { name: "Condividi la lista" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Nuova idea/ }),
      ).toBeVisible();
      const panel = page.locator(".pannello");
      await expect(
        panel.getByRole("heading", { level: 2, name: "Pattini a rotelle" }),
      ).toBeVisible();
      await expect(
        panel.getByRole("button", {
          name: "Segna come ricevuto",
          exact: true,
        }),
      ).toBeVisible();

      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(page).toHaveURL(
        new RegExp(`${listPath(ctx.mia)}(\\?occasione=natale)?$`),
      );
      await expect(row).toBeFocused();
      await expect(row).not.toHaveAttribute("aria-current", /.+/);
    }, BIRTHS);
  });

  test("a 1280 px aprire e chiudere due idee non aggiunge voci: un solo «Indietro» lascia la lista", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const links = main(page).locator(".lista-desideri__righe > li > a");
      await expect(links).toHaveCount(3);
      for (const index of [0, 1]) {
        await links.nth(index).click();
        await expect(page).toHaveURL(
          new RegExp(`${listPath(ctx.mia)}/[0-9a-f-]{36}`),
        );
        await page.keyboard.press("Escape");
        await expect(page).toHaveURL(
          new RegExp(`${listPath(ctx.mia)}(\\?occasione=natale)?$`),
        );
        await expect(links.nth(index)).toBeFocused();
      }
      await page.goBack();
      await expect(page).not.toHaveURL(/lista-desideri/);
    }, BIRTHS);
  });

  test("a 1280 px con il pannello aperto: titolo su una riga accanto ai comandi, «Segna come ricevuto» su una riga, pannello a tutta altezza", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedSofia(ctx);
      await signInAt(
        page,
        baseURL,
        ctx,
        ideaPath(ctx.mia, ids["Pattini a rotelle"]!),
      );
      const panel = page.locator(".pannello");
      await expect(
        panel.getByRole("heading", { level: 2, name: "Pattini a rotelle" }),
      ).toBeVisible();
      const box = async (locator: Locator) => {
        const found = await locator.boundingBox();
        if (!found) throw new Error("Elemento senza riquadro");
        return found;
      };

      // Title of the bar: one line (a line is under 40 px), wide enough for the
      // words, on the same row as «Condividi la lista» and «Nuova idea».
      const title = page.locator(".barra-alto__titolo");
      const titleBox = await box(title);
      expect(titleBox.height).toBeLessThan(40);
      expect(titleBox.width).toBeGreaterThan(150);
      for (const name of ["Condividi la lista", /^Nuova idea/]) {
        const other = await box(page.getByRole("button", { name }));
        expect(
          Math.abs(
            other.y + other.height / 2 - (titleBox.y + titleBox.height / 2),
          ),
        ).toBeLessThan(24);
        expect(other.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);
      }

      // The three buttons of the footer on one row, «Segna come ricevuto» too.
      const received = panel.getByRole("button", {
        name: "Segna come ricevuto",
        exact: true,
      });
      const edit = panel.getByRole("button", { name: "Modifica", exact: true });
      const receivedBox = await box(received);
      const editBox = await box(edit);
      // One line: as high as «Modifica», which is one line.
      expect(receivedBox.height).toBeCloseTo(editBox.height, 0);
      // Every button of the footer ends at or before the right edge of the
      // content of the panel (the body's padding box edge, where «Apri» ends).
      const bodyBox = await box(panel.locator(".pannello__corpo"));
      const bodyPadding = await panel
        .locator(".pannello__corpo")
        .evaluate((el) => parseFloat(getComputedStyle(el).paddingRight));
      const contentRight = bodyBox.x + bodyBox.width - bodyPadding;
      const openBox = await box(panel.getByRole("link", { name: /^Apri / }));
      expect(openBox.x + openBox.width).toBeLessThanOrEqual(contentRight + 1);
      for (const button of [
        panel.getByRole("button", { name: "Elimina", exact: true }),
        edit,
        received,
      ]) {
        const found = await box(button);
        expect(found.x + found.width).toBeLessThanOrEqual(contentRight + 1);
      }
      expect(receivedBox.x + receivedBox.width).toBeGreaterThan(
        contentRight - 12,
      );

      // The panel is as high as the window and does not move when the page
      // scrolls (sticky), the footer is at the bottom of the window.
      const viewport = page.viewportSize()!;
      const panelBox = await box(panel);
      expect(panelBox.y).toBe(0);
      expect(panelBox.height).toBe(viewport.height);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const scrolled = await box(panel);
      expect(scrolled.y).toBe(0);
      expect(scrolled.height).toBe(viewport.height);
      const rail = await box(page.locator(".barra-laterale"));
      expect(rail.height).toBe(viewport.height);
    }, BIRTHS);
  });

  test("a 1280 px cambiare l'altezza della finestra non ricarica l'idea né chiude il dialogo", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedSofia(ctx);
      await signInAt(
        page,
        baseURL,
        ctx,
        ideaPath(ctx.mia, ids["Pattini a rotelle"]!),
      );
      const panel = page.locator(".pannello");
      await expect(
        panel.getByRole("heading", { level: 2, name: "Pattini a rotelle" }),
      ).toBeVisible();
      await panel.getByRole("button", { name: "Elimina", exact: true }).click();
      const confirm = confirmDialog(page, "Eliminare «Pattini a rotelle»?");
      await expect(confirm).toBeVisible();

      const reads: string[] = [];
      page.on("request", (request) => {
        if (request.url().includes("/rest/v1/")) reads.push(request.url());
      });
      await page.evaluate(() => {
        (window as unknown as { __marker: string }).__marker = "same-page";
      });
      for (const height of [1400, 700, 800, 1350]) {
        await page.setViewportSize({ width: 1280, height });
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(done)),
        );
        await expect(confirm).toBeVisible();
        await expect(
          panel.getByRole("heading", { level: 2, name: "Pattini a rotelle" }),
        ).toBeVisible();
        await expect(panel.getByText("Prenotato da nonna Anna")).toBeVisible();
      }
      // The same document (no reload) and no new reading of the database.
      expect(
        await page.evaluate(
          () => (window as unknown as { __marker?: string }).__marker,
        ),
      ).toBe("same-page");
      expect(reads).toEqual([]);
    }, BIRTHS);
  });

  test("a 1280 px lista, idea A, idea B, Esc: torna la lista, il fuoco è sulla riga B e un solo «Indietro» lascia la lista", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const links = main(page).locator(".lista-desideri__righe > li > a");
      await expect(links).toHaveCount(3);
      await links.nth(0).click();
      await expect(links.nth(0)).toHaveAttribute("aria-current", "true");
      await links.nth(1).click();
      await expect(links.nth(1)).toHaveAttribute("aria-current", "true");
      await expect(links.nth(0)).not.toHaveAttribute("aria-current", /.+/);
      await page.keyboard.press("Escape");
      await expect(page.locator(".pannello")).toBeHidden();
      await expect(page).toHaveURL(
        new RegExp(`${listPath(ctx.mia)}(\\?occasione=natale)?$`),
      );
      await expect(links.nth(1)).toBeFocused();
      await page.goBack();
      await expect(page).not.toHaveURL(/lista-desideri/);
    }, BIRTHS);
  });

  test("a 1280 px senza rete: la lista resta con un solo «Sei offline.» e, chiuso il pannello, non si rilegge", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const links = main(page).locator(".lista-desideri__righe > li > a");
      await expect(links).toHaveCount(3);
      let listReads = 0;
      page.on("request", (request) => {
        if (/\/rest\/v1\/wishlists\?/.test(request.url())) listReads += 1;
      });
      await links.first().click();
      await expect(page.locator(".pannello")).toBeVisible();
      await page.context().setOffline(true);
      const notices = page
        .getByRole("status")
        .filter({ hasText: "Sei offline." });
      await expect(notices).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(page.locator(".pannello")).toBeHidden();
      await expect(links).toHaveCount(3);
      await expect(notices).toHaveCount(1);
      await expect(
        page.getByRole("heading", { name: "Le liste non si sono caricate" }),
      ).toHaveCount(0);
      expect(listReads).toBe(0);
    }, BIRTHS);
  });

  test("CA-13: «Aggiungi» mostra «Idea aggiunta» e porta il fuoco sul link della riga nuova", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      await expect(addTrigger(page)).toBeVisible();
      await addTrigger(page).click();
      const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
      await expect(dialog).toBeVisible();
      await field(dialog, "Che cosa").fill("Scatola di perline");
      await dialog
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      await expect(toastWith(page, "Idea aggiunta")).toBeVisible();
      await expect(dialog).toHaveCount(0);
      await expect(
        main(page).getByRole("link", { name: "Scatola di perline" }),
      ).toBeFocused();
    }, BIRTHS);
  });
});

// ------------------------------------------------ ?occasione=

test.describe("«?occasione=» della lista", () => {
  test("CA-14: «?occasione=compleanno» sceglie «Compleanno, 14 maggio» e «?occasione=senza» «Senza occasione»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await signInAt(
        page,
        baseURL,
        ctx,
        `${listPath(ctx.mia)}?occasione=compleanno`,
      );
      await expect(pill(page, "Compleanno, 14 maggio")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(
        page.getByText("Compleanno · venerdì 14 maggio"),
      ).toBeVisible();
      await page.goto(`${listPath(ctx.mia)}?occasione=senza`);
      await expect(pill(page, "Senza occasione")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }, BIRTHS);
  });

  test("CA-15: senza data di nascita «?occasione=compleanno» e «?occasione=pasqua» danno «Natale», senza errori", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await setBirth(ctx.admin, ctx.nico, null);
      const listId = await createList(ctx, ctx.nico);
      await insertIdea(ctx, listId, {
        title: "Trenino",
        occasion: "christmas",
      });
      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      for (const value of ["compleanno", "pasqua"]) {
        await page.goto(`${listPath(ctx.nico)}?occasione=${value}`);
        await expect(pill(page, "Natale")).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        await expect(main(page).getByRole("alert")).toHaveCount(0);
      }
    }, BIRTHS);
  });

  test("CA-16: scegliere «Senza occasione» aggiorna l'indirizzo senza una voce nuova nella cronologia", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      await expect(pill(page, "Senza occasione")).toBeVisible();
      const before = await page.evaluate(() => window.history.length);
      await pill(page, "Senza occasione").click();
      await expect(page).toHaveURL(/\?occasione=senza$/);
      expect(await page.evaluate(() => window.history.length)).toBe(before);
    }, BIRTHS);
  });

  test("CA-17: dall'idea del compleanno la freccia riporta alla lista con «Compleanno, 14 maggio» premuta", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await signInAt(
        page,
        baseURL,
        ctx,
        `${listPath(ctx.mia)}?occasione=compleanno`,
      );
      await main(page)
        .getByRole("link", { name: "Quaderno a quadretti" })
        .click();
      await expect(
        page.getByRole("heading", { level: 1, name: "Quaderno a quadretti" }),
      ).toBeVisible();
      await page.getByRole("link", { name: "Indietro" }).click();
      await expect(pill(page, "Compleanno, 14 maggio")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }, BIRTHS);
  });

  test("CA-18: segnata come ricevuta, l'idea di Natale riporta alla lista con «?occasione=natale», «Natale» premuta e il fuoco su «Idee regalo»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedSofia(ctx);
      await signInAt(
        page,
        baseURL,
        ctx,
        ideaPath(ctx.mia, ids["Astuccio a tre zip"]!),
      );
      await page
        .getByRole("button", { name: "Segna come ricevuto", exact: true })
        .click();
      const confirm = confirmDialog(
        page,
        "Segnare «Astuccio a tre zip» come ricevuto?",
      );
      await expect(confirm).toContainText(
        "Sparisce dalla lista e dalla pagina condivisa.",
      );
      await confirm
        .getByRole("button", { name: "Segna come ricevuto", exact: true })
        .click();
      await expect(page).toHaveURL(/\/lista-desideri\?occasione=natale$/);
      await expect(
        toastWith(page, "«Astuccio a tre zip» è segnato come ricevuto."),
      ).toBeVisible();
      await expect(pill(page, "Natale")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(ideasHeading(page)).toBeFocused();
    }, BIRTHS);
  });
});

// ------------------------------------------------ stati, privacy e isolamento

test.describe("stati, privacy e isolamento", () => {
  test("CA-19: con la lettura rallentata c'è lo scheletro con «aria-busy» e «Modifica» inattivo", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedSofia(ctx);
      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      const held = await holdRequests(page, /\/rest\/v1\/wishlist_items\?/);
      await page.goto(ideaPath(ctx.mia, ids["Pattini a rotelle"]!));
      await expect(page.locator("[aria-busy='true']").first()).toBeVisible();
      await expect(modify(page)).toHaveAttribute("aria-disabled", "true");
      held.release();
      await expect(
        page.getByRole("heading", { level: 1, name: "Pattini a rotelle" }),
      ).toBeVisible();
    }, BIRTHS);
  });

  test("CA-20: con la lettura dell'idea che fallisce c'è «L'idea non si è caricata»; «Riprova» la mostra", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const { ids } = await seedSofia(ctx);
      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      const failing = /\/rest\/v1\/wishlist_items\?/;
      await page.route(failing, async (route) => {
        if (route.request().method() === "GET") {
          await route.fulfill({
            status: 500,
            headers: {
              "access-control-allow-origin": "*",
              "content-type": "application/json",
            },
            body: JSON.stringify({ message: "boom" }),
          });
          return;
        }
        await route.fallback();
      });
      try {
        await page.goto(ideaPath(ctx.mia, ids["Pattini a rotelle"]!));
        await expect(
          page.getByRole("heading", { name: "L'idea non si è caricata" }),
        ).toBeVisible();
        const retry = page.getByRole("button", {
          name: "Riprova",
          exact: true,
        });
        await expect(retry).toBeVisible();
        await page.unroute(failing);
        await retry.click();
        await expect(
          page.getByRole("heading", { level: 1, name: "Pattini a rotelle" }),
        ).toBeVisible();
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    }, BIRTHS);
  });

  test("CA-21: l'idea di Nonna Anna non porta il nome di Zia Carla né il codice; la lista non porta «Nonna Anna»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      const link = await activeLink(wish);
      const seen: string[] = [];
      page.on("response", (response: Response) => {
        const url = response.url();
        const type = response.request().resourceType();
        if (type !== "fetch" && type !== "xhr" && type !== "document") return;
        void response
          .text()
          .then((text) => seen.push(`${url}\n${text}`))
          .catch(() => undefined);
      });
      await setClock(page, NOV_18);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto(ideaPath(ctx.mia, wish.ids.I4!));
      await expect(
        page.getByRole("heading", { level: 1, name: T_I4 }),
      ).toBeVisible();
      await expect(page.getByText(/Prenotato da Nonna Anna/)).toBeVisible();
      await expect.poll(() => seen.length).toBeGreaterThan(0);
      const first = seen.join("\n");
      expect(first).not.toContain("Zia Carla");
      expect(first).not.toContain(link.code);

      // The list is read once, by the layout, and stays while the idea is open:
      // that read must not carry the name; the page of the list shows none.
      await page.getByRole("link", { name: "Indietro" }).click();
      await expect(ideasHeading(page)).toBeVisible();
      const listReads = seen.filter((entry) =>
        /\/rest\/v1\/wishlists\?/.test(entry.split("\n")[0] ?? ""),
      );
      expect(listReads.length).toBeGreaterThan(0);
      expect(listReads.join("\n")).not.toContain("Nonna Anna");
      await expect(main(page)).not.toContainText("Nonna Anna");
    });
  });

  test("PS-6: a 1280 px il + è un cerchio al filo, trasparente a riposo e carta-2 al passaggio", async ({
    page,
    baseURL,
  }) => {
    only1280();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedSofia(ctx);
      await signInAt(page, baseURL, ctx, listPath(ctx.mia));
      const plus = page.locator(".btn-icona--filo");
      await expect(plus).toBeVisible();
      await expect(plus).toBeEnabled();
      await expect(plus).not.toHaveAttribute("aria-disabled", "true");
      await expect(plus).toHaveClass(/btn-icona--filo/);
      const background = (locator: Locator) =>
        locator.evaluate((el) => getComputedStyle(el).backgroundColor);
      const rest = await background(plus);
      expect(rest).toBe("rgba(0, 0, 0, 0)");
      const paper = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.backgroundColor = "var(--color-carta-2)";
        document.body.append(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      });
      await plus.hover();
      await expect.poll(() => background(plus)).toBe(paper);
    }, BIRTHS);
  });

  test("CA-22: un adulto di un altro Nest non cambia né elimina le idee di questo", async () => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      await withAltraCasa(async (altra) => {
        const vito = altra.nest.users["Vito"]!.client;
        const updated = await vito.rpc("update_wishlist_item", {
          p_item_id: wish.ids.I1!,
          p_title: "Cambiata",
          p_note: null,
          p_occasion: "none",
          p_private_note: null,
        });
        expect(updated.error).not.toBeNull();
        const removed = await vito.rpc("delete_wishlist_item", {
          p_item_id: wish.ids.I1!,
        });
        expect(removed.error).not.toBeNull();
        const rows = await ideasOfNest(ctx);
        expect(rows.map((row) => row.title)).toContain(T_I1);
        expect(rows).toHaveLength(5);
      });
    });
  });
});
