import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { addDays, romeDay } from "../fixtures/casa";
import {
  NOT_ACTIVE,
  T_I1,
  activeLink,
  activeLinksOf,
  birthIn,
  chooseBirthday,
  closeShare,
  copyDialog,
  copyLinkButton,
  createList,
  expiryOf,
  ideasOfNest,
  insertIdea,
  insertLink,
  linkSwitch,
  linksOf,
  openAdd,
  openList,
  openShare,
  publicPath,
  recordRequests,
  reservePublic,
  seedList,
  shareButton,
  fillIdea,
  submitIdea,
  toastWith,
} from "../fixtures/desideri";
import {
  dataPartOfUrl,
  failRequests,
  h1,
  openChild,
  setBirth,
  withAltraCasa,
  withFigli,
} from "../fixtures/figlio";
import { backdateGiftNotices } from "../fixtures/notifiche";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// "Lista desideri" (#32, PR #279): condividere e disattivare il link
// (CA-34 ... CA-42), la sezione nel profilo del figlio (CA-43 ... CA-45), la
// notifica «regalo preso» (CA-46 ... CA-49), la durata dei dati (CA-50, CA-51)
// e la privacy della pagina (CA-53). CA-52 («I tuoi dati») è in
// profilo-dati.spec.ts. Valgono i testi della specifica grafica dove i CA
// differiscono (decisione del coordinatore del 05/11: CA-34, CA-38, CA-41,
// CA-42). Un criterio senza «anche 1280» vale a 390 px.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const isMobile = () => test.info().project.name === "mobile";
const only390 = () =>
  test.skip(!isMobile(), "Criterio valido a 390 px (non dice «anche 1280»)");
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

const CODE_RX = /^[0-9a-f]{64}$/;
const COPIED = "Link copiato.";
const OFF = "Spento: nessuno può aprire la lista";
const ON = "Chi lo ha può aprire la lista";

/** Allows the page to write and read the clipboard. */
async function allowClipboard(context: BrowserContext) {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
}

async function clipboardOf(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

/** The code at the end of a copied address. */
function codeOf(address: string): string {
  const match = /\/desideri\/([0-9a-f]{64})$/.exec(address);
  expect(match, address).not.toBeNull();
  return match![1]!;
}

/** A second browser context, same size as the page, with its own cookies. */
async function otherContext(
  browser: Browser,
  baseURL: string | undefined,
  page: Page,
): Promise<BrowserContext> {
  return browser.newContext({
    baseURL,
    viewport: page.viewportSize() ?? undefined,
    locale: "it-IT",
    timezoneId: "Europe/Rome",
  });
}

/** What a visitor without a session sees at an address. */
async function visitorSees(
  browser: Browser,
  baseURL: string | undefined,
  page: Page,
  path: string,
): Promise<string> {
  const context = await otherContext(browser, baseURL, page);
  try {
    const visitor = await context.newPage();
    await visitor.goto(path);
    await expect(
      visitor.getByRole("heading", { level: 1 }),
      path,
    ).toBeVisible();
    return await visitor.getByRole("heading", { level: 1 }).innerText();
  } finally {
    await context.close();
  }
}

// ------------------------------------------------------------- condividere

// Dal foglio «Condividi» (A15 part 4, #1013 CA-19): i numeri «#32 CA-n» sono
// quelli dei controlli di prima, tutti ancora verificati.
test.describe("condividere e spegnere il link", () => {
  test("CA-19 (#32 CA-34): senza link il foglio ha l'interruttore spento e nessun link nasce aprendolo", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedList(ctx, ctx.mia, ["I1", "I2", "I3"]);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const sheet = await openShare(page, "Mia");
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      await expect(sheet).toContainText(OFF);
      // Only the link that is closed from the start (the reservations).
      expect(await activeLinksOf(ctx)).toHaveLength(0);
      await expect(
        page.getByRole("button", { name: "Disattiva il link" }),
      ).toHaveCount(0);
    });
  });

  test("CA-19 (#32 CA-35): «Copia il link» copia l'indirizzo pubblico con 64 caratteri, mostra il toast e accende l'interruttore", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    // The day is read once, before the birth date is set: if the test crosses
    // midnight (Rome) the birthday stays on the day it was set for, and the
    // link ends the day after it. Reading «today» at the end gave a day more.
    const today = romeDay();
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, `2016-${addDays(today, 10).slice(5)}`);
      await allowClipboard(page.context());
      await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      await chooseBirthday(page);
      const sheet = await openShare(page, "Mia");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, COPIED)).toBeVisible();

      const address = await clipboardOf(page);
      const origin = new URL(baseURL as string).origin;
      expect(address.startsWith(`${origin}/desideri/`)).toBe(true);
      expect(address.slice(`${origin}/desideri/`.length)).toMatch(CODE_RX);
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      await expect(sheet).toContainText(ON);
      const links = await activeLinksOf(ctx);
      expect(links).toHaveLength(1);
      expect(codeOf(address)).toBe(links[0]!.code);
      // The link works until the day after the birthday.
      expect(Date.parse(links[0]!.expires_at)).toBe(
        expiryOf(addDays(today, 10)).getTime(),
      );
    });
  });

  test("CA-4, CA-19 (#32 CA-36): una seconda copia, anche di U2, dà lo stesso indirizzo e resta un solo link attivo", async ({
    page,
    browser,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      await allowClipboard(page.context());
      await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const sheet = await openShare(page, "Mia");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, COPIED)).toBeVisible();
      const first = await clipboardOf(page);

      await page.evaluate(() => navigator.clipboard.writeText("altro"));
      await copyLinkButton(sheet).click();
      await expect.poll(() => clipboardOf(page)).toBe(first);

      const context = await otherContext(browser, baseURL, page);
      try {
        await allowClipboard(context);
        const vera = await context.newPage();
        await ctx.nest.signInContext(context, baseURL, "Vera");
        await vera.goto(`/figli/${ctx.mia}/lista-desideri`);
        await expect(
          vera.getByRole("heading", { name: "I desideri di Mia", exact: true }),
        ).toBeVisible();
        const hers = await openShare(vera, "Mia");
        await copyLinkButton(hers).click();
        await expect(toastWith(vera, COPIED)).toBeVisible();
        expect(await clipboardOf(vera)).toBe(first);
      } finally {
        await context.close();
      }
      expect(await activeLinksOf(ctx)).toHaveLength(1);
    });
  });

  test("CA-37: i codici di Mia e di Nina sono diversi, lunghi 64 caratteri e senza gli id", async () => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      await withAltraCasa(async (altra) => {
        const vito = altra.nest.users["Vito"]!;
        const altraScope = {
          admin: vito.admin,
          householdId: altra.nest.householdId,
        };
        await setBirth(vito.admin, altra.nina, "2016-12-14");
        const ninaList = await createList(altraScope, altra.nina);
        await insertIdea(altraScope, ninaList, { title: "Trottola" });

        const mia = await ctx.nest.users["Ugo"]!.client.rpc("share_wishlist", {
          p_member_id: ctx.mia,
        });
        const nina = await vito.client.rpc("share_wishlist", {
          p_member_id: altra.nina,
        });
        expect(mia.error).toBeNull();
        expect(nina.error).toBeNull();
        const miaLinks = await linksOf(ctx);
        const ninaLinks = await linksOf(altraScope);
        const miaCode = miaLinks.find(
          (link) => link.disabled_at === null,
        )!.code;
        const ninaCode = ninaLinks[0]!.code;
        expect(miaCode).not.toBe(ninaCode);
        for (const code of [miaCode, ninaCode]) {
          expect(code).toMatch(CODE_RX);
        }
        for (const id of [
          ctx.householdId,
          wish.listId,
          ctx.mia,
          altra.nest.householdId,
          altra.nina,
          ninaList,
        ]) {
          for (const form of [id, id.replace(/-/g, "")]) {
            expect(miaCode).not.toContain(form);
            expect(ninaCode).not.toContain(form);
          }
        }
      });
    });
  });

  test("CA-2, CA-19, #548 CA-32 (#32 CA-38): spegnere l'interruttore non chiede conferma, chiude il link, lascia le prenotazioni e il vecchio indirizzo non è più attivo", async ({
    page,
    browser,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      await allowClipboard(page.context());
      await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      await chooseBirthday(page);
      const sheet = await openShare(page, "Mia");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, COPIED)).toBeVisible();
      const path = new URL(await clipboardOf(page)).pathname;
      const items = await ideasOfNest(ctx);
      const diary = items.find((idea) => idea.title === T_I1)!.id;
      const code = codeOf(await clipboardOf(page));
      expect(await reservePublic(code, diary, "Nonna Rosa")).toBe("reserved");

      await linkSwitch(sheet).click();
      await expect(toastWith(page, "Link spento.")).toBeVisible();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      await expect(sheet).toContainText(OFF);
      expect(await activeLinksOf(ctx)).toHaveLength(0);
      const closed = (await linksOf(ctx)).find((link) => link.code === code)!;
      expect(closed.disabled_at).not.toBeNull();
      const { data: taken } = await ctx.admin
        .from("wishlist_reservations")
        .select("giver_name")
        .eq("item_id", diary);
      expect(taken).toEqual([{ giver_name: "Nonna Rosa" }]);

      expect(await visitorSees(browser, baseURL, page, path)).toBe(NOT_ACTIVE);
    });
  });

  test("CA-19, #548 CA-32 (#32 CA-39): riacceso, il link ha un codice nuovo e il vecchio resta non attivo", async ({
    page,
    browser,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      await allowClipboard(page.context());
      await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const sheet = await openShare(page, "Mia");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, COPIED)).toBeVisible();
      const old = await clipboardOf(page);

      await linkSwitch(sheet).click();
      await expect(toastWith(page, "Link spento.")).toBeVisible();
      await linkSwitch(sheet).click();
      await expect(
        toastWith(page, "Link acceso: chi lo ha può aprire la lista."),
      ).toBeVisible();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      await copyLinkButton(sheet).click();
      await expect.poll(() => clipboardOf(page)).not.toBe(old);
      const fresh = await clipboardOf(page);
      expect(fresh).toMatch(/\/desideri\/[0-9a-f]{64}$/);
      expect(codeOf(fresh)).not.toBe(codeOf(old));
      expect(
        await visitorSees(browser, baseURL, page, new URL(old).pathname),
      ).toBe(NOT_ACTIVE);
    });
  });

  test("CA-5, CA-19 (#32 CA-40): con un link scaduto l'interruttore è spento e accendendolo il codice è nuovo", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      const expired = await insertLink(ctx, wish.listId, {
        occasion: addDays(romeDay(), -3),
        expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      });
      await allowClipboard(page.context());
      await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      const sheet = await openShare(page, "Mia");
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      await expect(sheet).toContainText(OFF);
      await linkSwitch(sheet).click();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, COPIED)).toBeVisible();
      expect(codeOf(await clipboardOf(page))).not.toBe(expired.code);
      expect(await activeLinksOf(ctx)).toHaveLength(1);
    });
  });

  test("CA-14, CA-19 (#32 CA-41): con gli appunti rifiutati si apre «Il link della lista» con il campo di sola lettura e nessun toast", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: () => Promise.reject(new Error("negato")),
            readText: () => Promise.reject(new Error("negato")),
          },
        });
      });
      await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      await copyLinkButton(await openShare(page, "Mia")).click();
      const dialog = copyDialog(page);
      await expect(dialog).toBeVisible();
      const input = dialog.getByLabel("Link della lista", { exact: true });
      await expect(input).toHaveAttribute("readonly", "");
      await expect(input).toHaveValue(/\/desideri\/[0-9a-f]{64}$/);
      await expect(toastWith(page, "Link copiato")).toHaveCount(0);
      await expect(
        dialog.getByRole("button", { name: "Fatto", exact: true }),
      ).toBeVisible();
    });
  });

  test("CA-12, CA-19 (#32 CA-42): se l'accensione fallisce l'interruttore torna spento, compare l'errore e non c'è nessun link attivo", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      await allowClipboard(page.context());
      await openList(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      await failRequests(page, /\/rest\/v1\/rpc\/share_wishlist/);
      const sheet = await openShare(page, "Mia");
      const failure =
        "Non siamo riusciti ad accendere il link per un problema nostro. Riprova tra qualche minuto.";
      await linkSwitch(sheet).click();
      await expect(sheet.getByRole("alert")).toHaveText(failure);
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      // «Copia il link» turns it on first: it fails the same way and copies
      // nothing.
      await page.evaluate(() => navigator.clipboard.writeText("niente"));
      await copyLinkButton(sheet).click();
      await expect(sheet.getByRole("alert")).toHaveText(failure);
      expect(await clipboardOf(page)).toBe("niente");
      await expect(toastWith(page, COPIED)).toHaveCount(0);
      expect(await activeLinksOf(ctx)).toHaveLength(0);
      await closeShare(sheet);
      await expect(shareButton(page)).toBeFocused();
    });
  });
});

// ------------------------------------------------- sezione nel profilo

test.describe("«I suoi desideri» nel profilo del figlio", () => {
  test("CA-43: «I suoi desideri» nel profilo, senza nomi di chi ha preso le idee, porta alla lista (anche 1280)", async ({
    page,
    baseURL,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
      // The new profile (#547) has no «Lista desideri» section: the chip
      // «I suoi desideri» leads to the list.
      const link = page.getByRole("link", { name: "I suoi desideri" });
      await expect(link).toHaveAttribute(
        "href",
        `/figli/${ctx.mia}/lista-desideri`,
      );
      await expect(page.getByText("Nonna Anna")).toHaveCount(0);
      await expect(page.getByText("Zia Carla")).toHaveCount(0);
      await link.click();
      // At 1280 px the right column has no heading with the name of the child.
      await expect(
        page.getByRole("button", { name: "Aggiungi un'idea per Mia" }),
      ).toBeVisible();
    });
  });

  test("CA-44: con un link attivo e per Nico senza idee il profilo ha sempre «I suoi desideri»", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(
      async (ctx) => {
        const wish = await seedList(ctx);
        await activeLink(wish);
        await openChild(page, baseURL, ctx, "Ugo", ctx.mia, "Mia");
        await expect(
          page.getByRole("link", { name: "I suoi desideri" }),
        ).toHaveAttribute("href", `/figli/${ctx.mia}/lista-desideri`);

        await page.goto(`/figli/${ctx.nico}`);
        await expect(h1(page)).toHaveText("Nico");
        await expect(
          page.getByRole("link", { name: "I suoi desideri" }),
        ).toHaveAttribute("href", `/figli/${ctx.nico}/lista-desideri`);
      },
      { Nico: "" },
    );
  });

  test("CA-45: nel profilo vuoto di Nico «I suoi desideri» sta sopra «Completa il profilo» con il link alla lista", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await openChild(page, baseURL, ctx, "Ugo", ctx.nico, "Nico");
      const complete = page.getByText("Completa il profilo di Nico");
      await expect(complete).toBeVisible();
      const wishes = page.getByRole("link", { name: "I suoi desideri" });
      await expect(wishes).toBeVisible();
      await expect(wishes).toHaveAttribute(
        "href",
        `/figli/${ctx.nico}/lista-desideri`,
      );
      const completeBox = await complete.boundingBox();
      const wishesBox = await wishes.boundingBox();
      expect(wishesBox!.y).toBeLessThan(completeBox!.y);
    });
  });
});

// ------------------------------------------------------------- notifica

test.describe("notifica «regalo preso»", () => {
  async function openNotifications(page: Page) {
    await page.goto("/notifiche");
    await expect(
      page.getByRole("heading", { level: 1, name: "Notifiche" }),
    ).toBeVisible();
  }

  const giftRow = (page: Page) =>
    page
      .getByTestId("notifica")
      .filter({ hasText: `Nonna Rosa regala ${T_I1} a Mia.` });

  test("CA-46: quando qualcuno prende un'idea gli adulti del Nest trovano la notifica non letta con l'icona, il grassetto e nessun bottone", async ({
    page,
    browser,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx, ctx.mia, ["I1", "I2", "I3"]);
      const link = await activeLink(wish);
      expect(await reservePublic(link.code, wish.ids.I1!, "Nonna Rosa")).toBe(
        "reserved",
      );
      await backdateGiftNotices(
        ctx.admin,
        ctx.householdId,
        new Date(Date.now() - 86_400_000),
      );

      await ctx.nest.signIn(page, baseURL, "Ugo");
      await openNotifications(page);
      const row = giftRow(page);
      await expect(row).toHaveCount(1);
      await expect(row).toHaveClass(/\bnotifica--da-leggere\b/);
      await expect(row.locator("svg use[href='#i-gift']")).toHaveCount(1);
      await expect(row.locator("b")).toHaveText(["Nonna Rosa", T_I1]);
      await expect(row.getByRole("button")).toHaveCount(0);
      await expect(row.getByRole("link")).toHaveCount(0);

      const context = await otherContext(browser, baseURL, page);
      try {
        const vera = await context.newPage();
        await ctx.nest.signInContext(context, baseURL, "Vera");
        await openNotifications(vera);
        await expect(giftRow(vera)).toHaveCount(1);
      } finally {
        await context.close();
      }
    });
  });

  test("CA-47: V non vede la notifica e Casa Altra non ne ha", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx, ctx.mia, ["I1", "I2", "I3"]);
      const link = await activeLink(wish);
      await reservePublic(link.code, wish.ids.I1!, "Nonna Rosa");
      await withAltraCasa(async (altra) => {
        await altra.nest.signIn(page, baseURL, "Vito");
        await openNotifications(page);
        await expect(page.getByText("Nonna Rosa")).toHaveCount(0);
        const { count, error } = await altra.nest.users["Vito"]!.admin.from(
          "notifications",
        )
          .select("id", { count: "exact", head: true })
          .eq("household_id", altra.nest.householdId)
          .eq("kind", "gift_taken");
        expect(error).toBeNull();
        expect(count).toBe(0);
      });
    });
  });

  test("CA-48: la riga salvata non contiene il nome di chi regala né il titolo", async () => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx, ctx.mia, ["I1", "I2", "I3"]);
      const link = await activeLink(wish);
      await reservePublic(link.code, wish.ids.I1!, "Nonna Rosa");
      const { data, error } = await ctx.admin
        .from("notifications")
        .select("*")
        .eq("household_id", ctx.householdId)
        .eq("kind", "gift_taken");
      expect(error).toBeNull();
      expect((data ?? []).length).toBeGreaterThan(0);
      const text = JSON.stringify(data);
      expect(text).not.toContain("Nonna Rosa");
      expect(text).not.toContain("Diario segreto");
    });
  });

  // A15 (#548, #1004): il foglio «Modifica l'idea» arriva con la parte 3; fin
  // lì l'idea si elimina dal client dell'adulto (la stessa funzione che userà
  // il foglio), non dalla pagina.
  test("CA-49: eliminando l'idea la notifica sparisce", async ({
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
        new Date(Date.now() - 86_400_000),
      );

      await ctx.nest.signIn(page, baseURL, "Ugo");
      await openNotifications(page);
      await expect(giftRow(page)).toHaveCount(1);

      const removed = await ctx.nest.users["Ugo"]!.client.rpc(
        "delete_wishlist_item",
        { p_item_id: wish.ids.I1! },
      );
      expect(removed.error).toBeNull();

      await openNotifications(page);
      await expect(page.getByText("Nonna Rosa")).toHaveCount(0);
      const { count } = await ctx.admin
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("household_id", ctx.householdId)
        .eq("kind", "gift_taken");
      expect(count).toBe(0);
    });
  });
});

// ------------------------------------------------ durata dei dati

test.describe("durata dei dati e cancellazione", () => {
  test("CA-50: la pulizia a X+29 non cancella nulla, a X+31 toglie prese, idee prese e link ma lascia le altre idee", async () => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      const { data: before } = await ctx.admin.rpc("run_wishlist_cleanup", {
        p_household_id: ctx.householdId,
        p_today: addDays(wish.occasionDay, 29),
      });
      expect(before).toBe(0);
      expect(await ideasOfNest(ctx)).toHaveLength(5);
      expect(await linksOf(ctx)).toHaveLength(1);

      const { data: after } = await ctx.admin.rpc("run_wishlist_cleanup", {
        p_household_id: ctx.householdId,
        p_today: addDays(wish.occasionDay, 31),
      });
      expect(after).toBe(1);
      const left = await ideasOfNest(ctx);
      expect(left.map((idea) => idea.title).sort()).toEqual(
        [
          "Biglietti per il musical",
          "Diario segreto con lucchetto",
          "Set di acquerelli con pennelli",
        ].sort(),
      );
      expect(await linksOf(ctx)).toEqual([]);
      const { data: reservations } = await ctx.admin
        .from("wishlist_reservations")
        .select("giver_name")
        .eq("household_id", ctx.householdId);
      expect(reservations ?? []).toEqual([]);
    });
  });

  test("CA-51: togliere Mia dal Nest cancella lista, idee, link, prenotazioni e notifiche, e il vecchio indirizzo non è più attivo", async ({
    page,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      const link = await activeLink(wish);
      await reservePublic(link.code, wish.ids.I1!, "Nonna Rosa");

      const removed = await ctx.admin
        .from("household_members")
        .delete()
        .eq("id", ctx.mia);
      expect(removed.error).toBeNull();

      expect(await ideasOfNest(ctx)).toEqual([]);
      expect(await linksOf(ctx)).toEqual([]);
      for (const table of [
        "wishlists",
        "wishlist_item_photos",
        "wishlist_reservations",
      ]) {
        const { data } = await ctx.admin
          .from(table)
          .select("household_id")
          .eq("household_id", ctx.householdId);
        expect(data ?? [], table).toEqual([]);
      }
      const { count } = await ctx.admin
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("household_id", ctx.householdId)
        .eq("kind", "gift_taken");
      expect(count).toBe(0);

      await page.goto(publicPath(link.code));
      await expect(h1(page)).toHaveText(NOT_ACTIVE);
    });
  });
});

// ------------------------------------------------------- privacy

test.describe("privacy della pagina", () => {
  test("CA-53: nessun indirizzo di richiesta contiene nomi, titoli o il codice, e la pagina non va in cache condivisa", async ({
    page,
    baseURL,
  }) => {
    only390();
    needsThrowaway();
    await withFigli(async (ctx) => {
      await seedList(ctx);
      await setBirth(ctx.admin, ctx.mia, birthIn(10));
      await allowClipboard(page.context());
      const urls = recordRequests(page);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      const response = await page.goto(`/figli/${ctx.mia}/lista-desideri`);
      await expect(h1(page)).toHaveText("I desideri di Mia");
      const cache = response?.headers()["cache-control"] ?? "";
      expect(cache).toMatch(/private|no-store/);

      const dialog = await openAdd(page);
      await fillIdea(dialog, { idea: "Corso di pattinaggio" });
      await submitIdea(dialog).click();
      await expect(dialog).toBeHidden();
      const sheet = await openShare(page, "Mia");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, COPIED)).toBeVisible();
      const code = codeOf(await clipboardOf(page));

      for (const url of urls) {
        const part = dataPartOfUrl(url);
        if (part === null) continue;
        expect(part, url).not.toMatch(
          /\bMia\b|Diario|Corso|pattinaggio|Nonna|Zia/,
        );
        expect(part, url).not.toContain(code);
      }
      expect(await activeLinksOf(ctx)).toHaveLength(1);
    });
  });
});
