import { createClient } from "@supabase/supabase-js";
import { test as plain, type Locator, type Page } from "@playwright/test";
import {
  alertColor,
  alerts,
  busy,
  colorOf,
  column,
  CORS,
  expect,
  filterGroup,
  isMobileProject,
  setClock,
  switcher,
  switcherVoice,
  test,
  type CasaNest,
} from "../fixtures/casa";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";

// Casa · Scadenze (#24): one test for every acceptance criterion (CA-1 ... CA-28)
// plus the extras that follow from the decisions of the issue («Solo io» of
// 30/10, deadlines overdue by more than 60 days counted in months).
//
// Written before the page exists. Roles and texts are those of the requirement
// and of the designer's specification; what depends on the implementation is
// resolved against the code of the PR. Every test that touches data uses its own throwaway Nest
// (fixtures/casa.ts); the seed users A, B, B2 and C are not written.
//
// [OR] criteria: the browser clock is fixed at martedì 20 ottobre 2026, 15:52
// Europe/Rome (the dates of the data are absolute). The page writes nothing, so
// the clock can keep running.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/casa/scadenze";
/** martedì 20 ottobre 2026, 15:52 a Roma (CEST, UTC+2) */
const TODAY = new Date("2026-10-20T13:52:00Z");

// ------------------------------------------------------------------ locators

const col = (page: Page) => column(page, "Scadenze");
const rows = (page: Page) => col(page).locator("li");
const titles = (scope: Locator) => scope.locator(".riga-lista__titolo");
const rowOf = (page: Page, title: string) =>
  rows(page).filter({
    has: page.locator(".riga-lista__titolo", { hasText: title }),
  });
const dayOf = (page: Page, title: string) =>
  rowOf(page, title).locator(".riga-lista__data-numero");
const weekdayOf = (page: Page, title: string) =>
  rowOf(page, title).locator(".riga-lista__data-giorno");
const infoOf = (page: Page, title: string) =>
  rowOf(page, title).locator(".riga-lista__info");
const whenOf = (page: Page, title: string) =>
  infoOf(page, title).locator("span:not([aria-hidden])").first();
const avatarOf = (page: Page, title: string) =>
  rowOf(page, title).locator(".avatar");
const groupOf = (page: Page, group: "overdue" | "soon" | "later") =>
  col(page).locator(`[data-group="${group}"]`);
const columnCount = (page: Page) => col(page).locator(".titolo-gruppo__conto");
const newButton = (page: Page) =>
  col(page).getByRole("button", { name: "Nuova scadenza" });
/** Titles in order: a title may carry the hidden «, riguarda X» after it. */
async function expectTitles(scope: Locator, expected: readonly string[]) {
  await expect(titles(scope)).toHaveCount(expected.length);
  await expect(titles(scope)).toContainText([...expected]);
}
const emptyTitle = (page: Page) =>
  col(page).getByText("Nessuna scadenza", { exact: true });
const EMPTY_TEXT =
  "Documenti, bollo, assicurazioni, abbonamenti: aggiungili e vedi sempre quanto manca.";

const CARTA = "Rinnovo carta d'identità di Sofia";
const BISCOTTO = "Assicurazione di Biscotto";
const BOLLO = "Bollo dell'auto";
const CASA = "Assicurazione della casa";

/** Dati di base (DS) of the issue, created by Marco in Casa D'Angelo. */
async function seedBase(casa: CasaNest): Promise<void> {
  await casa.deadline("Marco", {
    title: CARTA,
    due: "2026-11-03",
    note: "Serve per la gita",
    forMember: "Sofia",
  });
  await casa.deadline("Marco", {
    title: BISCOTTO,
    due: "2026-11-20",
    forMember: "Biscotto",
    assignee: "Laura",
  });
  await casa.deadline("Marco", {
    title: BOLLO,
    due: "2026-12-07",
    assignee: "Marco",
  });
  await casa.deadline("Marco", {
    title: CASA,
    due: "2027-01-20",
    assignee: "Marco",
  });
}

async function open(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
  options: { who?: string; time?: Date; path?: string; ready?: Locator } = {},
): Promise<void> {
  const { who = "Marco", time = TODAY, path = PATH } = options;
  await setClock(page, time);
  await casa.signIn(page, baseURL, who);
  await page.goto(path);
  await expect(options.ready ?? col(page)).toBeVisible({ timeout: 20_000 });
  await expect(busy(page)).toHaveCount(0);
}

// ------------------------------------------------------- access and structure

plain.describe("accesso", () => {
  plain(
    "CA-1: senza sessione /casa/scadenze porta a /accesso",
    async ({ page }) => {
      await page.goto(PATH);
      await expect(page).toHaveURL(/\/accesso$/);
    },
  );

  plain(
    "CA-2: l'utente C, senza Nest, viene portato su /onboarding",
    async ({ page, baseURL }) => {
      plain.skip(!usersConfigured("C"), skipReason("C"));
      await signInAs(page.context(), baseURL as string, "C");
      await page.goto(PATH);
      await expect(page).toHaveURL(/\/onboarding$/);
    },
  );
});

test.describe("struttura", () => {
  test("CA-3: titolo della scheda, un solo h1, selettore, voce Casa attiva e nessun filtro (mobile)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il selettore c'è solo su mobile (390 px)");
    await open(page, baseURL, casa);
    await expect(page).toHaveTitle("FamilyNest · Casa · Scadenze");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Casa");
    await expect(switcher(page).locator(".selettore__voce")).toHaveText([
      /^Spesa/,
      /^Da fare/,
      /^Scadenze/,
    ]);
    await expect(
      switcher(page).getByRole("button", { name: /^Scadenze/ }),
    ).toHaveAttribute("aria-pressed", "true");
    // The navigation sets aria-current="page" only on the exact link of the
    // entry (/casa/spesa) and "true" on the other Casa pages (getNavAriaCurrent,
    // src/lib/app-routes.ts, checked by layout.spec.ts).
    await expect(
      page
        .getByRole("navigation", { name: "Navigazione principale" })
        .locator('[aria-current="true"]'),
    ).toHaveText(/Casa/);
    await expect(filterGroup(page)).toHaveCount(0);
  });

  test("CA-4: dal selettore si va a Spesa e a Da fare (mobile)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il selettore c'è solo su mobile (390 px)");
    await open(page, baseURL, casa);
    await switcher(page)
      .getByRole("link", { name: /^Spesa/ })
      .click();
    await expect(page).toHaveURL(/\/casa\/spesa$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/casa\/scadenze$/);
    await expect(col(page)).toBeVisible();
    await switcher(page)
      .getByRole("link", { name: /^Da fare/ })
      .click();
    await expect(page).toHaveURL(/\/casa\/da-fare$/);
  });

  test("CA-5: su desktop le voci di Casa (Scadenze scelta), una sola colonna e nessun selettore (#541)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await open(page, baseURL, casa);
    const nav = page.getByRole("navigation", { name: "Sezioni di Casa" });
    await expect(nav.getByRole("link", { name: /^Spesa/ })).toBeVisible();
    await expect(nav.getByRole("link", { name: /^Da fare/ })).toBeVisible();
    await expect(nav.getByRole("link", { name: /^Scadenze/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(column(page, "Spesa")).toHaveCount(0);
    await expect(column(page, "Da fare")).toHaveCount(0);
    await expect(
      col(page).getByRole("heading", { level: 2, name: /^Scadenze/ }),
    ).toBeVisible();
    await expect(switcher(page)).toHaveCount(0);
  });

  test("CA-5 (parte): in una finestra larga ma bassa (1280×500) vale il telefono e il selettore porta alle altre sezioni", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await page.setViewportSize({ width: 1280, height: 500 });
    await open(page, baseURL, casa);
    await expect(
      page.getByRole("navigation", { name: "Sezioni di Casa" }),
    ).toBeHidden();
    await expect(switcher(page)).toBeVisible();
    await switcher(page)
      .getByRole("link", { name: /^Spesa/ })
      .click();
    await expect(page).toHaveURL(/\/casa\/spesa$/);
  });

  test("CA-5 (parte): su desktop il filtro per persona non c'è più (#541)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await open(page, baseURL, casa);
    await expect(filterGroup(page)).toHaveCount(0);
  });

  test("CA-6 (parte): su desktop la colonna «Scadenze» di /casa/scadenze ha le 4 righe e non dice «In arrivo»", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await seedBase(casa);
    await open(page, baseURL, casa);
    await expect(rows(page)).toHaveCount(4);
    await expect(col(page)).not.toContainText("In arrivo");
  });

  test("CA-6 (parte): in /casa/spesa e /casa/da-fare la voce «Scadenze» di Casa porta alla colonna con le 4 righe (#541)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await seedBase(casa);
    const nav = page.getByRole("navigation", { name: "Sezioni di Casa" });
    await open(page, baseURL, casa, { path: "/casa/spesa", ready: nav });
    await expect(col(page)).toHaveCount(0);
    await nav.getByRole("link", { name: /^Scadenze/ }).click();
    await expect(page).toHaveURL(/\/casa\/scadenze$/);
    await expect(rows(page)).toHaveCount(4);
    await expect(col(page)).not.toContainText("In arrivo");
    await page.goto("/casa/da-fare");
    await expect(col(page)).toHaveCount(0);
  });

  test("CA-7 (parte): la voce «Scadenze» del selettore di /casa/scadenze mostra 4 (mobile)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il selettore c'è solo su mobile (390 px)");
    await seedBase(casa);
    await open(page, baseURL, casa);
    await expect(
      switcherVoice(page, "Scadenze").locator(".selettore__conteggio"),
    ).toHaveText("4");
  });

  test("CA-7 (parte): la voce «Scadenze» mostra 4 anche in /casa/spesa e /casa/da-fare (mobile)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il selettore c'è solo su mobile (390 px)");
    await seedBase(casa);
    await open(page, baseURL, casa);
    for (const path of ["/casa/spesa", "/casa/da-fare"]) {
      await page.goto(path);
      await expect(switcher(page)).toBeVisible();
      await expect(
        switcherVoice(page, "Scadenze").locator(".selettore__conteggio"),
      ).toHaveText("4");
    }
  });
});

// ------------------------------------------------------ rows, order and texts

test.describe("righe, ordine e testi", () => {
  test("CA-8: senza scadute ci sono i gruppi per data, con le quattro righe in ordine", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedBase(casa);
    await open(page, baseURL, casa);
    await expect(col(page).getByRole("heading", { level: 3 })).toHaveText([
      "Entro un mese",
      "Più avanti",
    ]);
    await expect(groupOf(page, "overdue")).toHaveCount(0);
    await expectTitles(col(page), [CARTA, BISCOTTO, BOLLO, CASA]);
    const expected: [string, string, string, string][] = [
      [CARTA, "mar", "3", "Tra 14 giorni"],
      [BISCOTTO, "ven", "20", "20 novembre"],
      [BOLLO, "lun", "7", "7 dicembre"],
      [CASA, "mer", "20", "20 gennaio 2027"],
    ];
    for (const [title, weekday, day, info] of expected) {
      await expect(weekdayOf(page, title)).toHaveText(weekday);
      await expect(dayOf(page, title)).toHaveText(day);
      await expect(infoOf(page, title)).toHaveText(info);
    }
  });

  test("CA-9: senza scadute nessuna riga è in rosso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedBase(casa);
    await open(page, baseURL, casa);
    await expect(col(page).locator(".riga-lista__allerta")).toHaveCount(0);
    const red = await alertColor(page);
    for (const title of [CARTA, BISCOTTO, BOLLO, CASA]) {
      expect(await colorOf(infoOf(page, title))).not.toBe(red);
    }
  });

  test("CA-10: parole, giorni e soglie dei gruppi", async ({
    page,
    baseURL,
    casa,
  }) => {
    const dates = [
      ["Prima scadenza", "2026-10-21"],
      ["Seconda scadenza", "2026-11-03"],
      ["Terza scadenza", "2026-11-04"],
      ["Quarta scadenza", "2026-12-18"],
      ["Quinta scadenza", "2026-12-19"],
      ["Sesta scadenza", "2026-12-20"],
    ] as const;
    for (const [title, due] of dates)
      await casa.deadline("Marco", { title, due });
    await open(page, baseURL, casa);
    await expectTitles(
      col(page),
      dates.map(([title]) => title),
    );
    const expected = [
      "Domani",
      "Tra 14 giorni",
      "4 novembre",
      "18 dicembre",
      "19 dicembre",
      "20 dicembre",
    ];
    for (const [index, info] of expected.entries()) {
      await expect(infoOf(page, dates[index]![0])).toHaveText(info);
    }
    await expectTitles(groupOf(page, "soon"), [
      "Prima scadenza",
      "Seconda scadenza",
      "Terza scadenza",
    ]);
    await expectTitles(groupOf(page, "later"), [
      "Quarta scadenza",
      "Quinta scadenza",
      "Sesta scadenza",
    ]);
  });

  test("CA-11: le scadute stanno in «Scadute» sopra gli altri gruppi, in rosso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.deadline("Marco", { title: "Oggi scade", due: "2026-10-20" });
    await casa.deadline("Marco", { title: "Scaduta ieri", due: "2026-10-19" });
    await casa.deadline("Marco", {
      title: "Scaduta da cinque",
      due: "2026-10-15",
    });
    await casa.deadline("Marco", { title: "Lontana", due: "2026-12-01" });
    await open(page, baseURL, casa);
    await expectTitles(col(page), [
      "Scaduta da cinque",
      "Scaduta ieri",
      "Oggi scade",
      "Lontana",
    ]);
    await expect(col(page).getByRole("heading", { level: 3 })).toHaveText([
      "Scadute",
      "Entro un mese",
      "Più avanti",
    ]);
    await expectTitles(groupOf(page, "overdue"), [
      "Scaduta da cinque",
      "Scaduta ieri",
    ]);
    await expectTitles(groupOf(page, "soon"), ["Oggi scade"]);
    await expect(infoOf(page, "Scaduta da cinque")).toHaveText(
      "Scaduta da 5 giorni",
    );
    await expect(infoOf(page, "Scaduta ieri")).toHaveText("Scaduta ieri");
    await expect(infoOf(page, "Oggi scade")).toHaveText("Oggi");
    const red = await alertColor(page);
    for (const title of ["Scaduta da cinque", "Scaduta ieri"]) {
      expect(await colorOf(whenOf(page, title))).toBe(red);
    }
    expect(await colorOf(infoOf(page, "Oggi scade"))).not.toBe(red);
  });

  test("CA-11: con sole scadute c'è solo «Scadute»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.deadline("Marco", { title: "Scaduta ieri", due: "2026-10-19" });
    await casa.deadline("Marco", {
      title: "Scaduta da cinque",
      due: "2026-10-15",
    });
    await open(page, baseURL, casa);
    await expect(col(page).getByRole("heading", { level: 3 })).toHaveText([
      "Scadute",
    ]);
    await expectTitles(groupOf(page, "overdue"), [
      "Scaduta da cinque",
      "Scaduta ieri",
    ]);
    await expect(columnCount(page)).toHaveText("2");
    await expect(emptyTitle(page)).toHaveCount(0);
  });

  test("CA-11: una scadenza con data di oggi sta in «Entro un mese», senza «Scadute»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.deadline("Marco", { title: "Oggi scade", due: "2026-10-20" });
    await open(page, baseURL, casa);
    await expect(col(page).getByRole("heading", { level: 3 })).toHaveText([
      "Entro un mese",
    ]);
    await expect(groupOf(page, "overdue")).toHaveCount(0);
    await expectTitles(groupOf(page, "soon"), ["Oggi scade"]);
    await expect(infoOf(page, "Oggi scade")).toHaveText("Oggi");
  });

  test("CA-12: a mezzanotte e mezza in Italia il conto dei giorni è quello di Roma", async ({
    page,
    baseURL,
    casa,
  }) => {
    // mercoledì 21 ottobre 2026, 00:30 a Roma: in UTC è ancora il 20 ottobre.
    await casa.deadline("Marco", { title: CARTA, due: "2026-11-03" });
    await open(page, baseURL, casa, {
      time: new Date("2026-10-20T22:30:00Z"),
    });
    await expect(infoOf(page, CARTA)).toHaveText("Tra 13 giorni");
  });

  test("CA-13: a pari data la più vecchia per creazione sta sopra", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.deadline("Marco", { title: "Prima creata", due: "2026-12-07" });
    await casa.deadline("Marco", {
      title: "Seconda creata",
      due: "2026-12-07",
    });
    await open(page, baseURL, casa);
    await expectTitles(col(page), ["Prima creata", "Seconda creata"]);
  });

  test("CA-14: il cerchio è di chi riguarda la scadenza, non di chi se ne occupa; senza, niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.deadline("Marco", {
      title: "Rinnovo abbonamento del bus",
      due: "2026-11-30",
      assignee: "Sofia",
      forMember: "Tommaso",
    });
    await casa.deadline("Marco", {
      title: "Rinnovo del domino",
      due: "2026-11-30",
    });
    await open(page, baseURL, casa);
    await expect(infoOf(page, "Rinnovo abbonamento del bus")).toHaveText(
      "30 novembre",
    );
    await expect(avatarOf(page, "Rinnovo abbonamento del bus")).toHaveText("T");
    await expect(rowOf(page, "Rinnovo abbonamento del bus")).toContainText(
      ", riguarda Tommaso",
    );
    await expect(infoOf(page, "Rinnovo del domino")).toHaveText("30 novembre");
    await expect(avatarOf(page, "Rinnovo del domino")).toHaveCount(0);
  });

  test("CA-15: le righe sono collegamenti alla pagina della scadenza; l'unico bottone è «Nuova scadenza»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedBase(casa);
    await open(page, baseURL, casa);
    for (const title of [CARTA, BISCOTTO, BOLLO, CASA]) {
      const link = col(page).getByRole("link").filter({ hasText: title });
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute(
        "href",
        /^\/casa\/scadenze\/[0-9a-f-]{36}$/,
      );
    }
    await expect(col(page).getByRole("link")).toHaveCount(4);
    await expect(col(page).getByRole("button")).toHaveCount(1);
    await expect(newButton(page)).toBeVisible();
  });

  test("Extra: scaduta da tanto si conta in giorni, «Scaduta da 92 giorni»", async ({
    page,
    baseURL,
    casa,
  }) => {
    // 20 luglio 2026 (lunedì) -> 92 giorni prima di oggi.
    await casa.deadline("Marco", {
      title: "Rinnovare il passaporto",
      due: "2026-07-20",
    });
    await open(page, baseURL, casa);
    await expect(weekdayOf(page, "Rinnovare il passaporto")).toHaveText("lun");
    await expect(dayOf(page, "Rinnovare il passaporto")).toHaveText("20");
    await expect(infoOf(page, "Rinnovare il passaporto")).toHaveText(
      "Scaduta da 92 giorni",
    );
    expect(await colorOf(whenOf(page, "Rinnovare il passaporto"))).toBe(
      await alertColor(page),
    );
  });
});

// ------------------------------------------------- «Solo io» (decisione 30/10)

test.describe("«Solo io»", () => {
  test("Extra: una scadenza «Solo io» ha «solo tu» e il lucchetto", async ({
    page,
    baseURL,
    casa,
  }) => {
    // No numbered CA for «Solo io» (decision of Francesco, 30/10).
    await casa.deadline("Marco", {
      title: "Rinnovo del passaporto",
      due: "2027-01-12",
      priv: true,
      assignee: "Marco",
    });
    await open(page, baseURL, casa);
    await expect(infoOf(page, "Rinnovo del passaporto")).toHaveText(
      "12 gennaio 2027 · solo tu",
    );
    await expect(
      rowOf(page, "Rinnovo del passaporto").getByTestId("lucchetto"),
    ).toHaveCount(1);
    await expect(avatarOf(page, "Rinnovo del passaporto")).toHaveCount(0);
  });

  test("Extra: la «Solo io» di Giulia non si vede e non si conta per Paolo", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await bianchi.deadline("Giulia", {
      title: "Rinnovo riservato",
      due: "2026-10-25",
      priv: true,
    });
    await open(page, baseURL, bianchi, {
      who: "Paolo",
      ready: emptyTitle(page),
    });
    await expect(page.getByText("Rinnovo riservato")).toHaveCount(0);
    if (isMobileProject()) {
      await expect(
        switcherVoice(page, "Scadenze").locator(".selettore__conteggio"),
      ).toHaveCount(0);
    } else {
      await expect(columnCount(page)).toHaveCount(0);
    }
  });
});

// ------------------------------------------------------ desktop column, filter

test.describe("colonna desktop e filtri", () => {
  test("CA-16: accanto al titolo c'è il numero delle scadenze, e cresce con quelle nuove", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await seedBase(casa);
    await open(page, baseURL, casa);
    await expect(columnCount(page)).toHaveText("4");
    await casa.deadline("Marco", { title: "Scaduta ieri", due: "2026-10-19" });
    await casa.deadline("Marco", { title: "Scade oggi", due: "2026-10-20" });
    await page.goto(PATH);
    await expect(rows(page)).toHaveCount(6);
    await expect(columnCount(page)).toHaveText("6");
  });

  test("CA-17: il filtro per persona non c'è più (#541): la colonna «Scadenze» mostra sempre tutte le righe", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await seedBase(casa);
    await open(page, baseURL, casa);
    await expect(filterGroup(page)).toHaveCount(0);
    await expectTitles(col(page), [CARTA, BISCOTTO, BOLLO, CASA]);
    await expect(columnCount(page)).toHaveText("4");
  });

  test("CA-18: niente campo «Aggiungi una scadenza…» e niente avviso «Ti avvisiamo…»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedBase(casa);
    await open(page, baseURL, casa);
    await expect(
      page.getByRole("textbox", { name: "Aggiungi una scadenza…" }),
    ).toHaveCount(0);
    await expect(col(page)).not.toContainText("Aggiungi una scadenza…");
    await expect(
      page.getByText("Ti avvisiamo 30, 7 e 1 giorno prima.", { exact: false }),
    ).toHaveCount(0);
  });
});

// --------------------------------------------------------------- empty state

test.describe("stato vuoto", () => {
  test("CA-19: senza scadenze (mobile): messaggio, «+», niente gruppi né numero", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Caso a 390 px");
    await open(page, baseURL, casa, { ready: emptyTitle(page) });
    await expect(emptyTitle(page)).toBeVisible();
    await expect(page.getByText(EMPTY_TEXT)).toBeVisible();
    await expect(newButton(page)).toBeVisible();
    await expect(col(page).getByRole("heading", { level: 3 })).toHaveCount(0);
    await expect(
      switcherVoice(page, "Scadenze").locator(".selettore__conteggio"),
    ).toHaveCount(0);
    await expect(page.getByText(/vaccini|certificati/i)).toHaveCount(0);
  });

  test("CA-20: senza scadenze (desktop): stesso messaggio, senza «urgente»", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await open(page, baseURL, casa, { ready: emptyTitle(page) });
    await expect(col(page)).toContainText("Nessuna scadenza");
    await expect(col(page)).toContainText(EMPTY_TEXT);
    await expect(col(page)).not.toContainText(/urgent[ei]/);
    await expect(newButton(page)).toBeVisible();
  });

  test("CA-21: «Nuova scadenza» apre il foglio sopra l'elenco", async ({
    page,
    baseURL,
    casa,
  }) => {
    await open(page, baseURL, casa, { ready: emptyTitle(page) });
    await newButton(page).click();
    await expect(
      page.getByRole("dialog", { name: "Nuova scadenza" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/casa\/scadenze$/);
  });
});

// ----------------------------------------------------------------- isolation

test.describe("isolamento tra Nest", () => {
  test("CA-22: Marco non vede la scadenza di Casa Bianchi e il selettore non la conta", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    await seedBase(casa);
    await bianchi.deadline("Giulia", {
      title: "Revisione della caldaia",
      due: "2026-11-10",
    });
    await open(page, baseURL, casa);
    await expect(rows(page)).toHaveCount(4);
    await expect(page.getByText("Revisione della caldaia")).toHaveCount(0);
    if (isMobileProject()) {
      await expect(
        switcherVoice(page, "Scadenze").locator(".selettore__conteggio"),
      ).toHaveText("4");
    }
  });

  test("CA-23: via API Marco non legge, non modifica, non cancella e non crea nel Nest di Giulia", async ({
    casa,
    bianchi,
  }) => {
    const foreignId = await bianchi.deadline("Giulia", {
      title: "Revisione della caldaia",
      due: "2026-11-10",
    });
    const marco = casa.users["Marco"]!.client;
    const read = await marco.from("deadlines").select("id").eq("id", foreignId);
    expect(read.error).toBeNull();
    expect(read.data).toHaveLength(0);
    const changed = await marco
      .from("deadlines")
      .update({ title: "Cambiata" }, { count: "exact" })
      .eq("id", foreignId);
    expect(changed.count ?? 0).toBe(0);
    const removed = await marco
      .from("deadlines")
      .delete({ count: "exact" })
      .eq("id", foreignId);
    expect(removed.count ?? 0).toBe(0);
    const created = await marco.from("deadlines").insert({
      household_id: bianchi.householdId,
      title: "Intrusa",
      due_date: "2026-11-11",
    });
    expect(created.error).not.toBeNull();
    expect((await bianchi.deadlineRows()).map((r) => r.title)).toEqual([
      "Revisione della caldaia",
    ]);

    // A visitor without a session reads nothing.
    const anonymous = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const anon = await anonymous.from("deadlines").select("id");
    expect(anon.data ?? []).toHaveLength(0);
  });

  test("CA-24: Marco non può creare una scadenza che riguarda Leo o di cui si occupa Anna", async ({
    casa,
    bianchi,
  }) => {
    const marco = casa.users["Marco"]!.client;
    const forLeo = await marco.from("deadlines").insert({
      title: "Per Leo",
      due_date: "2026-11-11",
      for_member_id: bianchi.members["Leo"],
    });
    expect(forLeo.error).not.toBeNull();
    const byAnna = await marco.from("deadlines").insert({
      title: "Da Anna",
      due_date: "2026-11-11",
      assignee_member_id: bianchi.members["Anna"],
    });
    expect(byAnna.error).not.toBeNull();
    expect(await casa.deadlineRows()).toHaveLength(0);
    expect(await bianchi.deadlineRows()).toHaveLength(0);
  });
});

// ------------------------------------------------------- loading and errors

test.describe("caricamento ed errori", () => {
  test("CA-25: durante la lettura rallentata: selettore senza numeri e contenitore aria-busy (mobile)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Caso a 390 px");
    await seedBase(casa);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/rest\/v1\/deadlines/, async (route) => {
      await gate;
      await route.continue();
    });
    await setClock(page, TODAY);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    await expect(busy(page)).toHaveCount(1);
    await expect(busy(page)).toContainText("Caricamento in corso");
    await expect(switcher(page)).toBeVisible();
    await expect(switcher(page).locator(".selettore__conteggio")).toHaveCount(
      0,
    );
    await expect(rows(page)).toHaveCount(0);
    await expect(emptyTitle(page)).toHaveCount(0);
    release();
    await expect(rows(page)).toHaveCount(4, { timeout: 20_000 });
    await expect(busy(page)).toHaveCount(0);
  });

  test("CA-26: se la lettura fallisce l'errore sta nella colonna; «Riprova» a lettura tornata mostra la lista (mobile)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Caso a 390 px");
    await seedBase(casa);
    await page.route(/\/rest\/v1\/deadlines/, async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({
          code: "XX000",
          message: "boom internal detail",
        }),
      });
    });
    await setClock(page, TODAY);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    const error = alerts(page);
    await expect(
      col(page).getByRole("alert").filter({ hasText: /\S/ }),
    ).toContainText(
      "Non riusciamo a caricare le scadenze. Controlla la connessione e riprova.",
    );
    await expect(error.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(error).not.toContainText("boom");
    await expect(error).not.toContainText("XX000");
    await expect(page.getByText(CARTA)).toHaveCount(0);
    await page.unroute(/\/rest\/v1\/deadlines/);
    await error.getByRole("button", { name: "Riprova" }).click();
    await expect(rows(page)).toHaveCount(4, { timeout: 20_000 });
    await expect(alerts(page)).toHaveCount(0);
    // The button is gone: the focus goes to the title of the column.
    await expect(
      col(page).getByRole("heading", { level: 2, name: /^Scadenze/ }),
    ).toBeFocused();
  });

  test("CA-27: su desktop se falliscono solo le scadenze, la colonna mostra l'errore e «Riprova» rimette la lista", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await seedBase(casa);
    await page.route(/\/rest\/v1\/deadlines/, async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({
          code: "XX000",
          message: "boom internal detail",
        }),
      });
    });
    await open(page, baseURL, casa, { ready: col(page) });
    const error = col(page).getByRole("alert").filter({ hasText: /\S/ });
    await expect(error).toContainText(
      "Non riusciamo a caricare le scadenze. Controlla la connessione e riprova.",
    );
    await expect(error).not.toContainText("boom");
    await page.unroute(/\/rest\/v1\/deadlines/);
    await error.getByRole("button", { name: "Riprova" }).click();
    await expect(rows(page)).toHaveCount(4, { timeout: 20_000 });
    // The button is gone: the focus goes to the title of the column.
    await expect(
      col(page).getByRole("heading", { level: 2, name: /^Scadenze/ }),
    ).toBeFocused();
  });

  test("CA-27 (parte): in /casa/spesa su desktop se falliscono solo le scadenze, la Spesa resta usabile e nessun errore le riguarda (#541)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await seedBase(casa);
    await casa.shopping("Marco", ["Latte", "Pane"]);
    await page.route(/\/rest\/v1\/deadlines/, async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({
          code: "XX000",
          message: "boom internal detail",
        }),
      });
    });
    await open(page, baseURL, casa, {
      path: "/casa/spesa",
      ready: column(page, "Spesa"),
    });
    await expect(titles(column(page, "Spesa"))).toHaveText(["Latte", "Pane"]);
    await expect(
      page.getByRole("navigation", { name: "Sezioni di Casa" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Non riusciamo a caricare le scadenze. Controlla la connessione e riprova.",
      ),
    ).toHaveCount(0);
    await page.unroute(/\/rest\/v1\/deadlines/);
  });

  test("CA-28: offline a pagina caricata le righe restano e non compare nessun avviso (mobile)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Caso a 390 px");
    await seedBase(casa);
    await open(page, baseURL, casa);
    await expect(rows(page)).toHaveCount(4);
    await page.context().setOffline(true);
    await expect(rows(page)).toHaveCount(4);
    await expect(alerts(page)).toHaveCount(0);
    await page.context().setOffline(false);
  });
});

// The line under «Scadenze» in the entries of Casa (designer, #541). The clock
// is fixed at 20 ottobre 2026.
test.describe("riga sotto «Scadenze» nelle voci di Casa", () => {
  const CASES: ReadonlyArray<{
    name: string;
    dues: string[];
    text: string;
  }> = [
    { name: "oggi", dues: ["2026-10-20"], text: "La prossima è oggi" },
    { name: "domani", dues: ["2026-10-21"], text: "La prossima è domani" },
    {
      name: "tra 6 giorni",
      dues: ["2026-10-26"],
      text: "La prossima tra 6 giorni",
    },
    {
      name: "una scaduta (vince su La prossima)",
      dues: ["2026-10-10", "2026-10-26"],
      text: "1 scaduta",
    },
    {
      name: "tre scadute",
      dues: ["2026-10-01", "2026-10-05", "2026-10-10", "2026-11-01"],
      text: "3 scadute",
    },
    { name: "nessuna scadenza", dues: [], text: "Nessuna scadenza" },
  ];

  for (const item of CASES) {
    test(`${item.name}: «${item.text}», colore inchiostro-2`, async ({
      page,
      baseURL,
      casa,
    }) => {
      test.skip(isMobileProject(), "Caso a 1280 px");
      for (const [index, due] of item.dues.entries()) {
        await casa.deadline("Marco", { title: `Scadenza ${index + 1}`, due });
      }
      await open(page, baseURL, casa);
      const sub = page
        .getByRole("navigation", { name: "Sezioni di Casa" })
        .getByRole("link", { name: /^Scadenze/ })
        .locator(".casa-voce__sotto");
      await expect(sub).toHaveText(item.text);
      const ink2 = await page.evaluate(() => {
        const probe = document.createElement("span");
        probe.style.color = "var(--color-inchiostro-2)";
        document.body.appendChild(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      });
      expect(await colorOf(sub)).toBe(ink2);
    });
  }
});
