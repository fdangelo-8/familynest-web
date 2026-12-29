import { expect, test, type Page } from "@playwright/test";
import { romeDay } from "../fixtures/casa";
import {
  RPC_SHARE,
  abortRequests,
  activeLinksOf,
  chooseBirthday,
  closeShare,
  copyLinkButton,
  createList,
  expiryOf,
  insertIdea,
  insertLink,
  linkSwitch,
  linksOf,
  listPath,
  nextDecember14,
  openShare,
  publicPath,
  readPublic,
  reservePublic,
  shareButton,
  shareDialog,
  toastWith,
} from "../fixtures/desideri";
import {
  h1,
  recordResponses,
  setBirth,
  withAltraCasa,
  withFigli,
  type FigliCtx,
} from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Il foglio «Condividi» della lista desideri (A15 parte 4, #1013; #548): i
// testi, l'occasione del link, l'interruttore, «Manda il link», la lista vuota,
// la privacy e la pagina pubblica di un link di Natale. L'orologio è quello
// vero, come quello del database: Mia compie gli anni il 26 dicembre, quindi il
// prossimo Natale viene sempre prima del suo compleanno (salvo il 26 stesso,
// quando la più vicina è il compleanno: CA-7 lo calcola).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const BIRTH = "2017-12-26";
const nextChristmas = () => {
  const today = romeDay();
  const thisYear = `${today.slice(0, 4)}-12-25`;
  return today <= thisYear
    ? thisYear
    : `${Number(today.slice(0, 4)) + 1}-12-25`;
};
const OFF = "Spento: nessuno può aprire la lista";
const TURNED_ON = "Link acceso: chi lo ha può aprire la lista.";

/** The occasion column of the links of the Nest. */
async function occasionsOf(ctx: FigliCtx) {
  const { data, error } = await ctx.admin
    .from("wishlist_share_links")
    .select("occasion")
    .eq("household_id", ctx.householdId);
  expect(error).toBeNull();
  return (data ?? []).map((link) => link.occasion);
}

const isMobile = () => test.info().project.name === "mobile";
const only390 = () => test.skip(!isMobile(), "Criterio valido a 390 px");
const only1280 = () => test.skip(isMobile(), "Criterio valido a 1280 px");

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const seen = (occasion: "Natale" | "Compleanno") =>
  `Il nome «Mia», l'occasione «${occasion}» e le idee regalo`;

/** Mia born on 14 May with one idea for Christmas, birthday and none. */
async function seedMia(ctx: FigliCtx, birth: string | null = BIRTH) {
  if (birth) await setBirth(ctx.admin, ctx.mia, birth);
  const listId = await createList(ctx, ctx.mia);
  await insertIdea(ctx, listId, {
    title: "Pattini a rotelle",
    occasion: "christmas",
    privateNote: "N. 33",
  });
  if (birth) {
    await insertIdea(ctx, listId, { title: "Astuccio", occasion: "birthday" });
  }
  await insertIdea(ctx, listId, { title: "Trottola", occasion: "none" });
  return listId;
}

async function open(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
  path: string = listPath(ctx.mia),
) {
  await ctx.nest.signIn(page, baseURL, "Ugo");
  await page.goto(path);
  await expect(
    page.getByRole("button", { name: "Aggiungi un'idea per Mia" }),
  ).toBeVisible();
}

/** The link of the list turned on by the adult, as the sheet does. */
async function turnOn(ctx: FigliCtx, occasion: "christmas" | "birthday") {
  const { data, error } = await ctx.nest.users["Ugo"]!.client.rpc(
    "share_wishlist",
    { p_member_id: ctx.mia, p_occasion: occasion },
  );
  const row = Array.isArray(data) ? data[0] : null;
  expect(error).toBeNull();
  return row!.code as string;
}

test.describe("il foglio «Condividi»", () => {
  test("#548 CA-29, CA-6: titolo, testi e interruttore spento, senza creare un link; l'occasione è quella della pillola", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await open(page, baseURL, ctx);
      await chooseBirthday(page);
      const sheet = await openShare(page, "Mia");
      await expect(
        sheet.getByRole("heading", { name: "Condividi la lista di Mia" }),
      ).toBeVisible();
      for (const text of [
        "Chi riceve il link la apre nel browser, senza account e senza app.",
        "Che cosa si vede",
        seen("Compleanno"),
        "Che cosa non si vede",
        "Cognome, età, scuola, taglie, chi siete voi, chi ha prenotato",
        OFF,
        "Se spegni il link smette di funzionare per tutti, subito. Le prenotazioni restano.",
      ]) {
        await expect(sheet).toContainText(text);
      }
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      expect(await linksOf(ctx)).toEqual([]);
      await closeShare(sheet);
      await expect(shareButton(page)).toBeFocused();
    });
  });

  test("foglio aperto senza fuoco su «Condividi» (tocco in Safari): alla chiusura il fuoco va su «Idee regalo»", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await open(page, baseURL, ctx);
      // A dispatched click opens the sheet and leaves the focus on the page.
      await shareButton(page).dispatchEvent("click");
      const sheet = shareDialog(page, "Mia");
      await expect(sheet).toBeVisible();
      await closeShare(sheet);
      await expect(
        page.getByRole("heading", { name: "Idee regalo" }),
      ).toBeFocused();
    });
  });

  test("CA-7: «Senza occasione» accende il link della più vicina (Natale), e la riga lo dice", async ({
    page,
    baseURL,
  }) => {
    // Il 26 dicembre Mia compie gli anni oggi: la più vicina è il compleanno.
    const birthdayToday = romeDay().slice(5) === BIRTH.slice(5);
    const nearest = birthdayToday ? "Compleanno" : "Natale";
    const day = birthdayToday ? romeDay() : nextChristmas();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await open(page, baseURL, ctx, `${listPath(ctx.mia)}?occasione=senza`);
      const sheet = await openShare(page, "Mia");
      await expect(sheet).toContainText(seen(nearest));
      await linkSwitch(sheet).click();
      await expect(toastWith(page, TURNED_ON)).toBeVisible();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      await expect(sheet).toContainText(seen(nearest));
      const links = await activeLinksOf(ctx);
      expect(links).toHaveLength(1);
      expect(Date.parse(links[0]!.expires_at)).toBe(expiryOf(day).getTime());
      expect(await occasionsOf(ctx)).toEqual([
        birthdayToday ? "birthday" : "christmas",
      ]);
    });
  });

  test("#548 CA-30: con «Natale» scelta l'interruttore accende il link di Natale, che scade il 27 dicembre alle 00:00", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await open(page, baseURL, ctx, `${listPath(ctx.mia)}?occasione=natale`);
      const sheet = await openShare(page, "Mia");
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      await linkSwitch(sheet).click();
      await expect(toastWith(page, TURNED_ON)).toBeVisible();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      const links = await activeLinksOf(ctx);
      expect(links).toHaveLength(1);
      expect(Date.parse(links[0]!.expires_at)).toBe(
        expiryOf(nextChristmas()).getTime(),
      );
      expect(await occasionsOf(ctx)).toEqual(["christmas"]);
      const { row } = await readPublic(links[0]!.code);
      expect(row!.occasion_day).toBe(25);
      expect(row!.occasion_month).toBe(12);
    });
  });

  test("CA-6: accendendo dalla pillola «Compleanno» il link è del compleanno, non della più vicina", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await open(page, baseURL, ctx);
      await chooseBirthday(page);
      const sheet = await openShare(page, "Mia");
      await linkSwitch(sheet).click();
      await expect(toastWith(page, TURNED_ON)).toBeVisible();
      await expect(sheet).toContainText(seen("Compleanno"));
      expect(await occasionsOf(ctx)).toEqual(["birthday"]);
    });
  });

  test("CA-3: con l'interruttore spento «Copia il link» lo accende per Natale e copia l'indirizzo", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await open(page, baseURL, ctx, `${listPath(ctx.mia)}?occasione=natale`);
      const sheet = await openShare(page, "Mia");
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, "Link copiato.")).toBeVisible();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      const address = await page.evaluate(() => navigator.clipboard.readText());
      const origin = new URL(baseURL as string).origin;
      expect(address).toMatch(
        new RegExp(`^${origin}/desideri/[0-9a-f]{64}$`, "u"),
      );
      const links = await activeLinksOf(ctx);
      expect(address.endsWith(links[0]!.code)).toBe(true);
      expect(Date.parse(links[0]!.expires_at)).toBe(
        expiryOf(nextChristmas()).getTime(),
      );
    });
  });

  test("#548 CA-34, CA-8: senza data di nascita il link di «Senza occasione» è di Natale", async ({
    page,
    baseURL,
  }) => {
    only390();
    await withFigli(
      async (ctx) => {
        await seedMia(ctx, null);
        await open(page, baseURL, ctx, `${listPath(ctx.mia)}?occasione=senza`);
        const sheet = await openShare(page, "Mia");
        await linkSwitch(sheet).click();
        await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
        await expect(sheet).toContainText(seen("Natale"));
        const links = await activeLinksOf(ctx);
        expect(Date.parse(links[0]!.expires_at)).toBe(
          expiryOf(nextChristmas()).getTime(),
        );
      },
      { Mia: "" },
    );
  });

  test("#548 CA-46, CA-31: un link di Natale resta tale anche aperto dalla pillola del compleanno, e «Copia il link» copia lo stesso codice", async ({
    page,
    baseURL,
  }) => {
    only390();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      const code = await turnOn(ctx, "christmas");
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await open(page, baseURL, ctx);
      await chooseBirthday(page);
      const sheet = await openShare(page, "Mia");
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      await expect(sheet).toContainText(seen("Natale"));
      await expect(sheet).toContainText("Chi lo ha può aprire la lista");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, "Link copiato.")).toBeVisible();
      const address = await page.evaluate(() => navigator.clipboard.readText());
      expect(code).toMatch(/^[0-9a-f]{64}$/u);
      const origin = new URL(baseURL as string).origin;
      expect(address).toBe(`${origin}${publicPath(code)}`);
      expect(await linksOf(ctx)).toHaveLength(1);
    });
  });

  test("#548 CA-35, CA-13: senza rete l'interruttore torna com'era, con l'errore di rete", async ({
    page,
    baseURL,
  }) => {
    only390();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await open(page, baseURL, ctx);
      const sheet = await openShare(page, "Mia");

      await page.context().setOffline(true);
      await linkSwitch(sheet).click();
      await expect(sheet.getByRole("alert")).toHaveText(
        "Non siamo riusciti ad accendere il link. Controlla la connessione e riprova.",
      );
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");

      await page.context().setOffline(false);
      await linkSwitch(sheet).click();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");

      await page.context().setOffline(true);
      await linkSwitch(sheet).click();
      await expect(sheet.getByRole("alert")).toHaveText(
        "Non siamo riusciti a spegnere il link. Controlla la connessione e riprova.",
      );
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      await page.context().setOffline(false);
      expect(await activeLinksOf(ctx)).toHaveLength(1);
    });
  });

  test("il foglio non resta bloccato se la chiamata al database lancia un'eccezione", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await open(page, baseURL, ctx);
      const sheet = await openShare(page, "Mia");
      const send = sheet.getByRole("button", {
        name: isMobile() ? "Manda il link" : "Manda il link per mail",
        exact: true,
      });
      const controls = [linkSwitch(sheet), copyLinkButton(sheet), send];
      const unlocked = async () => {
        for (const control of controls) {
          await expect(control).not.toHaveAttribute("aria-busy", "true");
          await expect(control).not.toHaveAttribute("aria-disabled", "true");
        }
      };

      // `fetch` rejects: the call of the client throws instead of answering.
      await abortRequests(page, RPC_SHARE);
      for (const control of controls) {
        // Every tap makes its own call: none is ignored after the first failure.
        const failed = page.waitForEvent("requestfailed", (request) =>
          RPC_SHARE.test(request.url()),
        );
        await control.click();
        await failed;
        await expect(sheet.getByRole("alert")).toContainText(
          "Non siamo riusciti ad accendere il link.",
        );
        await unlocked();
      }
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      await closeShare(sheet);
      await page.unrouteAll({ behavior: "ignoreErrors" });

      await openShare(page, "Mia");
      await linkSwitch(sheet).click();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");

      await abortRequests(page, /\/rest\/v1\/rpc\/disable_wishlist_share_link/);
      await linkSwitch(sheet).click();
      await expect(sheet.getByRole("alert")).toContainText(
        "Non siamo riusciti a spegnere il link.",
      );
      await unlocked();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      await closeShare(sheet);
      await page.unrouteAll({ behavior: "ignoreErrors" });
      expect(await activeLinksOf(ctx)).toHaveLength(1);
    });
  });

  test("CA-1: con idee e un link acceso non c'è «Disattiva il link» né il blocco scuro", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await turnOn(ctx, "christmas");
      await open(page, baseURL, ctx);
      await expect(
        page.getByRole("main").getByText("Pattini a rotelle"),
      ).toBeVisible();
      await expect(shareButton(page)).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Disattiva il link" }),
      ).toHaveCount(0);
      await expect(page.locator(".scheda--scura")).toHaveCount(0);
    });
  });

  test("CA-10: «Manda il link» condivide solo l'indirizzo", async ({
    page,
    baseURL,
  }) => {
    only390();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await page.addInitScript(() => {
        const calls: unknown[] = [];
        Object.assign(window, { shared: calls });
        Object.defineProperty(navigator, "share", {
          configurable: true,
          value: (data: unknown) => {
            calls.push(data);
            return Promise.resolve();
          },
        });
      });
      await open(page, baseURL, ctx);
      const sheet = await openShare(page, "Mia");
      await sheet
        .getByRole("button", { name: "Manda il link", exact: true })
        .click();
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      const shared = () =>
        page.evaluate(
          () => (window as unknown as { shared: unknown[] }).shared,
        );
      await expect.poll(async () => (await shared()).length).toBe(1);
      const links = await activeLinksOf(ctx);
      const origin = new URL(baseURL as string).origin;
      expect(await shared()).toEqual([
        { url: `${origin}${publicPath(links[0]!.code)}` },
      ]);
    });
  });

  test("#548 CA-42, CA-11: nella finestra «Manda il link per mail» apre la mail con oggetto e solo l'indirizzo", async ({
    page,
    baseURL,
  }) => {
    only1280();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await page.addInitScript(() => {
        const opened: string[] = [];
        Object.assign(window, { opened });
        document.addEventListener(
          "click",
          (event) => {
            const link = (event.target as Element).closest?.("a");
            if (!link?.href.startsWith("mailto:")) return;
            opened.push(link.href);
            event.preventDefault();
          },
          true,
        );
      });
      await open(page, baseURL, ctx);
      const sheet = await openShare(page, "Mia");
      for (const name of [
        "Copia il link",
        "Annulla",
        "Manda il link per mail",
      ]) {
        await expect(
          sheet.getByRole("button", { name, exact: true }),
        ).toBeVisible();
      }
      await sheet
        .getByRole("button", { name: "Manda il link per mail", exact: true })
        .click();
      const opened = () =>
        page.evaluate(() => (window as unknown as { opened: string[] }).opened);
      await expect.poll(async () => (await opened()).length).toBe(1);
      const links = await activeLinksOf(ctx);
      const address = `${new URL(baseURL as string).origin}${publicPath(links[0]!.code)}`;
      const mail = new URL((await opened())[0]!);
      expect(mail.pathname).toBe("");
      const query = new URLSearchParams(mail.search);
      expect(query.get("body")).toBe(address);
      expect(decodeURIComponent(mail.search)).toContain(
        "subject=La lista dei desideri di Mia&",
      );
      await sheet.getByRole("button", { name: "Annulla", exact: true }).click();
      await expect(sheet).toBeHidden();
    });
  });

  test("CA-1, CA-15: senza idee e con un link acceso c'è «Condividi»; spento il link, i comandi sono inattivi", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await setBirth(ctx.admin, ctx.mia, BIRTH);
      const listId = await createList(ctx, ctx.mia);
      await insertLink(ctx, listId, { occasion: nextDecember14() });
      await open(page, baseURL, ctx);
      await expect(
        page.getByRole("button", { name: "Disattiva il link" }),
      ).toHaveCount(0);
      await expect(page.locator(".scheda--scura")).toHaveCount(0);
      const sheet = await openShare(page, "Mia");
      await linkSwitch(sheet).click();
      await expect(toastWith(page, "Link spento.")).toBeVisible();
      for (const control of [
        linkSwitch(sheet),
        copyLinkButton(sheet),
        sheet.getByRole("button", {
          name: isMobile() ? "Manda il link" : "Manda il link per mail",
          exact: true,
        }),
      ]) {
        await expect(control).toHaveAttribute("aria-disabled", "true");
      }
      await linkSwitch(sheet).click({ force: true });
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "false");
      expect(await activeLinksOf(ctx)).toHaveLength(0);
      await closeShare(sheet);
      await expect(shareButton(page)).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Idee regalo" }),
      ).toBeFocused();
    });
  });

  test("CA-16: senza idee e senza link non c'è «Condividi»", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await open(page, baseURL, ctx);
      await expect(
        page.getByRole("heading", { name: "Ancora nessuna idea" }),
      ).toBeVisible();
      await expect(shareButton(page)).toHaveCount(0);
    });
  });

  test("#548 CA-43: nel foglio e nella finestra ogni comando ha un'area di almeno 44 px", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await open(page, baseURL, ctx);
      const sheet = await openShare(page, "Mia");
      await expect(sheet).toHaveCSS("opacity", "1");
      const names = isMobile()
        ? ["Chiudi", "Copia il link", "Manda il link"]
        : ["Chiudi", "Copia il link", "Annulla", "Manda il link per mail"];
      const controls = [
        linkSwitch(sheet),
        ...names.map((name) =>
          sheet.getByRole("button", { name, exact: true }),
        ),
      ];
      for (const control of controls) {
        await expect
          .poll(() =>
            control.evaluate((el) => {
              el.scrollIntoView({ block: "center" });
              const box = el.getBoundingClientRect();
              const cx = box.left + box.width / 2;
              const cy = box.top + box.height / 2;
              const misses: string[] = [];
              for (const dx of [-21, 0, 21]) {
                for (const dy of [-21, 0, 21]) {
                  const hit = document.elementFromPoint(cx + dx, cy + dy);
                  if (!hit || !(el === hit || el.contains(hit))) {
                    misses.push(`${el.textContent} ${dx},${dy}`);
                  }
                }
              }
              return misses;
            }),
          )
          .toEqual([]);
      }
    });
  });
});

test.describe("privacy e isolamento", () => {
  test("CA-17: aprendo lista e foglio nessuna risposta contiene il codice del link né chi ha prenotato", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      const code = await turnOn(ctx, "christmas");
      const { data: item } = await ctx.admin
        .from("wishlist_items")
        .select("id")
        .eq("household_id", ctx.householdId)
        .eq("title", "Pattini a rotelle")
        .single();
      const { row } = await readPublic(code);
      expect(row!.status).toBe("active");
      expect(await reservePublic(code, item!.id, "Nonna Rosa")).toBe(
        "reserved",
      );
      const responses = recordResponses(page);
      await open(page, baseURL, ctx);
      const sheet = await openShare(page, "Mia");
      await expect(linkSwitch(sheet)).toHaveAttribute("aria-checked", "true");
      const bodies = await responses.text();
      expect(bodies).not.toContain(code);
      expect(bodies).not.toContain("Nonna Rosa");
    });
  });

  test("CA-18: un altro Nest non può accendere né spegnere il link", async () => {
    only390();
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      await turnOn(ctx, "christmas");
      const before = await linksOf(ctx);
      await withAltraCasa(async (altra) => {
        const vito = altra.nest.users["Vito"]!.client;
        const on = await vito.rpc("share_wishlist", {
          p_member_id: ctx.mia,
          p_occasion: "christmas",
        });
        expect(on.error).not.toBeNull();
        const off = await vito.rpc("disable_wishlist_share_link", {
          p_member_id: ctx.mia,
        });
        expect(off.error).not.toBeNull();
      });
      expect(await linksOf(ctx)).toEqual(before);
    });
  });
});

test.describe("la pagina pubblica di un link di Natale", () => {
  test("CA-9, #548 CA-33, CA-44: «Il Natale di Mia», le idee di Natale e senza occasione, l'aiuto su Natale", async ({
    page,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      const code = await turnOn(ctx, "christmas");
      const { data: item } = await ctx.admin
        .from("wishlist_items")
        .select("id")
        .eq("household_id", ctx.householdId)
        .eq("title", "Trottola")
        .single();
      expect(await reservePublic(code, item!.id, "Nonna Rosa")).toBe(
        "reserved",
      );
      const responses = recordResponses(page);
      await page.goto(publicPath(code));
      await expect(h1(page).locator("visible=true")).toHaveText(
        "Il Natale di Mia",
      );
      for (const title of ["Pattini a rotelle", "Trottola"]) {
        await expect(
          page.getByText(title).locator("visible=true"),
        ).toBeVisible();
      }
      await expect(page.getByText("Astuccio")).toHaveCount(0);
      await page
        .getByRole("button", { name: "Lo regalo io" })
        .locator("visible=true")
        .first()
        .click();
      await expect(page.getByRole("dialog")).toContainText(
        "Lo vedono solo gli adulti di casa, Mia no. Lo cancelliamo 30 giorni dopo Natale.",
      );
      const bodies = await responses.text();
      expect(bodies).toContain("Pattini a rotelle");
      for (const secret of ["N. 33", "Solo per noi", "Nonna Rosa"]) {
        expect(bodies).not.toContain(secret);
      }
    });
  });

  test("#548 CA-44: con un link del compleanno l'h1 e l'aiuto restano sul compleanno", async ({
    page,
  }) => {
    await withFigli(async (ctx) => {
      await seedMia(ctx);
      const code = await turnOn(ctx, "birthday");
      await page.goto(publicPath(code));
      await expect(h1(page).locator("visible=true")).toHaveText(
        "Il compleanno di Mia",
      );
      await page
        .getByRole("button", { name: "Lo regalo io" })
        .locator("visible=true")
        .first()
        .click();
      await expect(page.getByRole("dialog")).toContainText(
        "Lo cancelliamo 30 giorni dopo il compleanno.",
      );
    });
  });
});

// The sheet is found by its name also in the helpers of other specs.
test("il foglio non c'è finché non lo si chiede", async ({ page, baseURL }) => {
  only390();
  await withFigli(async (ctx) => {
    await seedMia(ctx);
    await open(page, baseURL, ctx);
    await expect(shareDialog(page, "Mia")).toHaveCount(0);
  });
});
