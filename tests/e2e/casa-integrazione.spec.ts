import { type Page } from "@playwright/test";
import {
  addDays,
  alerts,
  CORS,
  expect,
  isMobileProject,
  romeDay,
  switcher,
  switcherVoice,
  test,
  type CasaNest,
} from "../fixtures/casa";

// Casa · integrazione delle tre pagine (#128, rifatta da #541): Spesa, Da fare
// e Scadenze sono tre pagine con la stessa cornice (CasaLayout). Su 1280 px la
// cornice ha le voci di Casa e una sola colonna; su 390 px c'è il selettore di
// sezione con i numeri. Questi test verificano la parte che le unisce.
//
// Dati: ogni test usa il proprio Nest usa e getta (fixtures/casa.ts). Le date
// dei dati sono relative a oggi (Europe/Rome), nessun orologio fisso.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

type Section = "spesa" | "da-fare" | "scadenze";
const PAGES: { section: Section; path: string; label: string }[] = [
  { section: "spesa", path: "/casa/spesa", label: "Spesa" },
  { section: "da-fare", path: "/casa/da-fare", label: "Da fare" },
  { section: "scadenze", path: "/casa/scadenze", label: "Scadenze" },
];

const SHOPPING = ["Latte", "Pane"];
const TODOS = ["Chiamare l'idraulico", "Ritirare il pacco", "Pagare la mensa"];
const DEADLINES = ["Bollo dell'auto", "Assicurazione della casa"];

const TABLE: Record<Section, RegExp> = {
  spesa: /\/rest\/v1\/shopping_items/,
  "da-fare": /\/rest\/v1\/todos/,
  scadenze: /\/rest\/v1\/deadlines/,
};

// ------------------------------------------------------------------ helpers

/** The page is drawn: the h1 of the page (never the first `main` seen). */
async function waitForTitle(page: Page): Promise<void> {
  await expect(
    page.getByRole("heading", { level: 1, name: "Casa" }),
  ).toBeVisible({ timeout: 20_000 });
}

/**
 * After a full load (`goto`): the title, then one `main` only. With React
 * streaming a second, hidden copy of the page may exist for a moment: role
 * queries ignore it, `getByText` and `getByTestId` find both (#1287). Not for
 * client navigation, where Next may keep the previous page hidden.
 */
async function waitForPage(page: Page): Promise<void> {
  await waitForTitle(page);
  await expect(page.locator("main")).toHaveCount(1);
}

async function signInAndOpen(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who: string,
  path: string,
): Promise<void> {
  await nest.signIn(page, baseURL, who);
  await page.goto(path);
}

async function seedD(casa: CasaNest): Promise<void> {
  const today = romeDay();
  await casa.shopping("Marco", SHOPPING);
  for (const [index, title] of TODOS.entries()) {
    await casa.todo("Marco", {
      title,
      assignee: "Marco",
      due: addDays(today, 2 + index),
    });
  }
  await casa.deadline("Marco", {
    title: DEADLINES[0]!,
    due: addDays(today, 20),
    assignee: "Marco",
  });
  await casa.deadline("Marco", {
    title: DEADLINES[1]!,
    due: addDays(today, 60),
    assignee: "Marco",
  });
}

/** The rows of the page, by section. */
const OWN_ROWS: Record<Section, string[]> = {
  spesa: SHOPPING,
  "da-fare": TODOS,
  scadenze: DEADLINES,
};
const OTHER_ROWS = (section: Section): string[] =>
  PAGES.filter((p) => p.section !== section).flatMap(
    (p) => OWN_ROWS[p.section],
  );

/** Makes the REST reads of one table fail with a database error. */
async function failList(page: Page, section: Section): Promise<void> {
  await page.route(TABLE[section], (route) => {
    const request = route.request();
    if (request.method() !== "GET") return route.continue();
    return route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "boom internal detail" }),
    });
  });
}

// ------------------------------------------------- one column and voices, desktop

test.describe("cornice di Casa (desktop)", () => {
  for (const { path, section, label } of PAGES) {
    test(`CA-6: /casa/${path.split("/").pop()} ha le voci di Casa e solo la sua colonna, senza «In arrivo»`, async ({
      page,
      baseURL,
      casa,
    }) => {
      test.skip(isMobileProject(), "Le voci di Casa ci sono solo a 1280 px");
      await seedD(casa);
      await signInAndOpen(page, baseURL, casa, "Marco", path);
      await waitForPage(page);
      await expect(
        page.getByRole("heading", { level: 1, name: "Casa" }),
      ).toHaveCount(1);
      const nav = page.getByRole("navigation", { name: "Sezioni di Casa" });
      for (const voice of PAGES) {
        await expect(
          nav.getByRole("link", { name: new RegExp(`^${voice.label}`) }),
        ).toBeVisible();
      }
      await expect(
        nav.getByRole("link", { name: new RegExp(`^${label}`) }),
      ).toHaveAttribute("aria-current", "page");
      for (const text of OWN_ROWS[section]) {
        await expect(page.getByText(text, { exact: true })).toHaveCount(1);
      }
      for (const text of OTHER_ROWS(section)) {
        await expect(page.getByText(text, { exact: true })).toHaveCount(0);
      }
      await expect(page.getByText("In arrivo")).toHaveCount(0);
      await expect(switcher(page)).toHaveCount(0);
    });
  }
});

// ------------------------------------------------------ switcher numbers, mobile

test.describe("numeri del selettore (mobile)", () => {
  for (const { path } of PAGES) {
    test(`CA-7: in /casa/${path.split("/").pop()} il selettore mostra i numeri di Spesa, Da fare e Scadenze`, async ({
      page,
      baseURL,
      casa,
    }) => {
      test.skip(!isMobileProject(), "Il selettore c'è solo su mobile (390 px)");
      await seedD(casa);
      await signInAndOpen(page, baseURL, casa, "Marco", path);
      await waitForPage(page);
      await expect(switcher(page)).toBeVisible();
      await expect(
        switcherVoice(page, "Spesa").locator(".selettore__conteggio"),
      ).toHaveText(String(SHOPPING.length));
      await expect(
        switcherVoice(page, "Da fare").locator(".selettore__conteggio"),
      ).toHaveText(String(TODOS.length));
      await expect(
        switcherVoice(page, "Scadenze").locator(".selettore__conteggio"),
      ).toHaveText(String(DEADLINES.length));
    });
  }

  test("CA-7: i numeri non cambiano passando da una pagina all'altra dal selettore", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il selettore c'è solo su mobile (390 px)");
    await seedD(casa);
    await signInAndOpen(page, baseURL, casa, "Marco", "/casa/spesa");
    await waitForPage(page);
    for (const { label, path } of PAGES.slice(1)) {
      await switcherVoice(page, label).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await waitForTitle(page);
      await expect(
        switcherVoice(page, "Spesa").locator(".selettore__conteggio"),
      ).toHaveText(String(SHOPPING.length));
      await expect(
        switcherVoice(page, "Da fare").locator(".selettore__conteggio"),
      ).toHaveText(String(TODOS.length));
      await expect(
        switcherVoice(page, "Scadenze").locator(".selettore__conteggio"),
      ).toHaveText(String(DEADLINES.length));
    }
  });
});

// ------------------------------------------------------------------- errors

test.describe("errori delle liste", () => {
  for (const { path, section } of PAGES) {
    test(`CA-27: in /casa/${path.split("/").pop()} se si rompe un'altra lista la pagina si legge lo stesso`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await seedD(casa);
      const broken = PAGES.find((p) => p.section !== section)!.section;
      await failList(page, broken);
      await signInAndOpen(page, baseURL, casa, "Marco", path);
      await waitForPage(page);
      for (const text of OWN_ROWS[section]) {
        await expect(page.getByText(text, { exact: true })).toHaveCount(1);
      }
      await expect(page.getByText("boom internal detail")).toHaveCount(0);
    });
  }
});

// ------------------------------------------------- other's «Solo io» in the lists

test.describe("«Solo io» di un altro", () => {
  const PRIVATE_TODO = "Regalo per Paolo";
  const SHARED_TODO = "Portare fuori la spazzatura";
  const PRIVATE_DEADLINE = "Visita privata";
  const SHARED_DEADLINE = "Revisione della caldaia";

  async function seedBianchi(bianchi: CasaNest): Promise<void> {
    const today = romeDay();
    await bianchi.todo("Giulia", {
      title: PRIVATE_TODO,
      priv: true,
      assignee: "Giulia",
      due: addDays(today, 2),
    });
    await bianchi.todo("Giulia", {
      title: SHARED_TODO,
      assignee: "Giulia",
      due: addDays(today, 3),
    });
    await bianchi.deadline("Giulia", {
      title: PRIVATE_DEADLINE,
      due: addDays(today, 5),
      priv: true,
      assignee: "Giulia",
    });
    await bianchi.deadline("Giulia", {
      title: SHARED_DEADLINE,
      due: addDays(today, 40),
      assignee: "Giulia",
    });
    await bianchi.shopping("Giulia", ["Caffè"]);
  }

  for (const { path } of PAGES) {
    test(`Extra: in /casa/${path.split("/").pop()} Paolo non vede le «Solo io» di Giulia e non le conta`, async ({
      page,
      baseURL,
      bianchi,
    }) => {
      await seedBianchi(bianchi);
      await signInAndOpen(page, baseURL, bianchi, "Paolo", path);
      await waitForPage(page);
      if (isMobileProject()) {
        await expect(switcher(page)).toBeVisible();
        // Only the shared rows are counted: 1 to buy, 1 thing to do, 1 deadline.
        for (const label of ["Spesa", "Da fare", "Scadenze"]) {
          await expect(
            switcherVoice(page, label).locator(".selettore__conteggio"),
          ).toHaveText("1");
        }
      }
      await expect(page.getByText(PRIVATE_TODO)).toHaveCount(0);
      await expect(page.getByText(PRIVATE_DEADLINE)).toHaveCount(0);
    });
  }

  test("Extra: Giulia vede le sue «Solo io» nelle sue pagine, con il lucchetto", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await seedBianchi(bianchi);
    await signInAndOpen(page, baseURL, bianchi, "Giulia", "/casa/scadenze");
    await waitForPage(page);
    await expect(page.getByText(PRIVATE_DEADLINE)).toHaveCount(1);
    await expect(page.getByTestId("lucchetto")).toHaveCount(1);
    await page.goto("/casa/da-fare");
    await waitForPage(page);
    await expect(page.getByText(PRIVATE_TODO)).toHaveCount(1);
  });
});

// ------------------------------------------------------------ isolation, empty

test.describe("isolamento e stato vuoto", () => {
  test("Isolamento: Giulia (Casa Bianchi) non vede in nessuna pagina ciò che crea Marco (Casa D'Angelo)", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    test.skip(isMobileProject(), "Caso a 1280 px");
    await seedD(casa);
    await signInAndOpen(page, baseURL, bianchi, "Giulia", "/casa/da-fare");
    await waitForPage(page);
    // Wait for Giulia's own empty list first: asserting an absence on a page
    // that is still loading would pass without proving anything.
    await expect(page.getByText("Casa Bianchi", { exact: true })).toBeVisible();
    await expect(page.getByTestId("da-fare-vuoto")).toBeVisible();
    for (const text of TODOS) {
      await expect(page.getByText(text, { exact: true })).toHaveCount(0);
    }
    await page.goto("/casa/scadenze");
    await waitForPage(page);
    // Scoped to the column: the entry of the navigation says it too.
    await expect(
      page
        .getByRole("region", { name: "Scadenze" })
        .getByText("Nessuna scadenza", { exact: true }),
    ).toBeVisible();
    for (const text of DEADLINES) {
      await expect(page.getByText(text, { exact: true })).toHaveCount(0);
    }
    await page.goto("/casa/spesa");
    await waitForPage(page);
    await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
    // «Latte» and «Pane» are also suggestions in «Le più comuni»: on the whole
    // page only the occurrences inside that group are accepted.
    const common = page.getByRole("group", { name: "Le più comuni" });
    for (const text of SHOPPING) {
      await expect(page.getByText(text, { exact: true })).toHaveCount(
        await common.getByText(text, { exact: true }).count(),
      );
    }
    await expect(page.getByText("Casa D'Angelo")).toHaveCount(0);
  });

  test("Isolamento: i numeri del selettore di Giulia non contano i dati di Casa D'Angelo (mobile)", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    test.skip(!isMobileProject(), "Il selettore c'è solo su mobile (390 px)");
    await seedD(casa);
    await signInAndOpen(page, baseURL, bianchi, "Giulia", "/casa/scadenze");
    await waitForPage(page);
    for (const label of ["Spesa", "Da fare", "Scadenze"]) {
      await expect(
        switcherVoice(page, label).locator(".selettore__conteggio"),
      ).toHaveCount(0);
    }
  });

  test("Stato vuoto: senza dati nessuna pagina dice «In arrivo» e non c'è errore", async ({
    page,
    baseURL,
    casa,
  }) => {
    await signInAndOpen(page, baseURL, casa, "Marco", "/casa/scadenze");
    await waitForPage(page);
    await expect(
      page
        .getByRole("region", { name: "Scadenze" })
        .getByText("Nessuna scadenza", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("In arrivo")).toHaveCount(0);
    await expect(alerts(page)).toHaveCount(0);
  });
});
