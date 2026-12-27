import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import {
  alerts,
  busy,
  column,
  CORS,
  expect,
  isMobileProject,
  setClock,
  switcher,
  test,
  type CasaNest,
} from "../fixtures/casa";
import { waitForAnimationsToEnd } from "../fixtures/animations";

// Casa · Scadenze (#24): axe in every state, one h1 and the order of the
// headings, what screen readers read in a row, touch areas (mobile) and
// keyboard order (the rows are not controls).
//
// Written before the page exists: roles and texts are those of the
// requirement and of the designer's specification; implementation details are
// resolved against the code of the PR. Every test has its own throwaway Nest (fixtures/casa.ts).
// Clock fixed at martedì 20 ottobre 2026, 15:52 Europe/Rome.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/casa/scadenze";
const TODAY = new Date("2026-10-20T13:52:00Z");

const CARTA = "Rinnovo carta d'identità di Sofia";
const BISCOTTO = "Assicurazione di Biscotto";
const BOLLO = "Bollo dell'auto";
const CASA = "Assicurazione della casa";

const col = (page: Page) => column(page, "Scadenze");
const rowOf = (page: Page, title: string) =>
  col(page)
    .locator("li")
    .filter({ has: page.locator(".riga-lista__titolo", { hasText: title }) });

async function seed(casa: CasaNest) {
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
  ready: Locator = col(page),
  path = PATH,
) {
  await setClock(page, TODAY);
  await casa.signIn(page, baseURL, "Marco");
  await page.goto(path);
  await expect(ready).toBeVisible({ timeout: 20_000 });
  await expect(busy(page)).toHaveCount(0);
}

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target.join(" ")),
    }));
}

async function hasTouchArea(target: Locator, size = 44) {
  return target.evaluate((el, s) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const half = s / 2 - 1;
    const points = [
      [cx - half, cy - half],
      [cx + half, cy - half],
      [cx - half, cy + half],
      [cx + half, cy + half],
      [cx, cy],
    ];
    return points.every(([x, y]) => {
      const hit = document.elementFromPoint(x!, y!);
      return hit !== null && (hit === el || el.contains(hit));
    });
  }, size);
}

const failRead = async (page: Page) =>
  page.route(/\/rest\/v1\/deadlines/, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "boom" }),
    });
  });

// --- axe, every state -----------------------------------------------------

test.describe("axe", () => {
  test("normale", async ({ page, baseURL, casa }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("con scadute, di oggi e «Solo io»", async ({ page, baseURL, casa }) => {
    await seed(casa);
    await casa.deadline("Marco", {
      title: "Scaduta da cinque",
      due: "2026-10-15",
    });
    await casa.deadline("Marco", { title: "Scade oggi", due: "2026-10-20" });
    await casa.deadline("Marco", {
      title: "Rinnovo del passaporto",
      due: "2027-01-12",
      priv: true,
      assignee: "Marco",
    });
    await open(page, baseURL, casa);
    await expect(col(page).locator("li")).toHaveCount(7);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("vuoto", async ({ page, baseURL, casa }) => {
    await open(
      page,
      baseURL,
      casa,
      page
        .getByRole("region", { name: "Scadenze" })
        .getByText("Nessuna scadenza", { exact: true }),
    );
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("caricamento", async ({ page, baseURL, casa }) => {
    await seed(casa);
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
    expect(await seriousViolations(page)).toEqual([]);
    release();
    await expect(col(page)).toBeVisible({ timeout: 20_000 });
  });

  test("errore di lettura nella colonna", async ({ page, baseURL, casa }) => {
    await seed(casa);
    await failRead(page);
    await setClock(page, TODAY);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    await expect(
      col(page).getByRole("alert").filter({ hasText: /\S/ }),
    ).toContainText("Non riusciamo a caricare le scadenze");
    expect(await seriousViolations(page)).toEqual([]);
  });
});

// --- structure and what the screen reader reads -------------------------------

test.describe("struttura e lettura delle righe", () => {
  test("un solo h1; l'h2 «Scadenze» col numero e un h3 per gruppo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(col(page).getByRole("heading", { level: 3 })).toHaveText([
      "Entro un mese",
      "Più avanti",
    ]);
    await expect(
      col(page).getByRole("heading", { level: 2, name: "Scadenze 4" }),
    ).toBeVisible();
  });

  test("con scadute: h3 «Scadute» per primo, un elenco per gruppo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await casa.deadline("Marco", {
      title: "Scaduta da cinque",
      due: "2026-10-15",
    });
    await open(page, baseURL, casa);
    await expect(col(page).getByRole("heading", { level: 3 })).toHaveText([
      "Scadute",
      "Entro un mese",
      "Più avanti",
    ]);
    await expect(col(page).getByRole("list")).toHaveCount(3);
  });

  test("le righe sono elementi di una lista", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(col(page).getByRole("list")).toHaveCount(2);
    await expect(col(page).getByRole("listitem")).toHaveCount(4);
  });

  test("«riguarda <nome>» è scritto per i lettori di schermo e il cerchio è decorativo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await expect(rowOf(page, CARTA)).toContainText("riguarda Sofia");
    await expect(rowOf(page, BISCOTTO)).toContainText("riguarda Biscotto");
    await expect(rowOf(page, BOLLO)).not.toContainText("riguarda");
    await expect(rowOf(page, CARTA).locator(".avatar")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  test("il lucchetto di una «Solo io» è decorativo e «solo tu» è scritto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.deadline("Marco", {
      title: "Rinnovo del passaporto",
      due: "2027-01-12",
      priv: true,
      assignee: "Marco",
    });
    await open(page, baseURL, casa);
    // Specification section 2: the icon inside the lock is aria-hidden.
    await expect(
      rowOf(page, "Rinnovo del passaporto")
        .getByTestId("lucchetto")
        .locator("svg"),
    ).toHaveAttribute("aria-hidden", "true");
    await expect(
      rowOf(page, "Rinnovo del passaporto").getByTestId("lucchetto"),
    ).toHaveText("");
    await expect(
      rowOf(page, "Rinnovo del passaporto").locator(".riga-lista__info"),
    ).toContainText("solo tu");
  });
});

// --- the sheet and the page of a deadline (A9) --------------------------------

test.describe("foglio e pagina di una scadenza", () => {
  test("foglio «Nuova scadenza» e foglio di una scelta: axe e fuoco dentro", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await col(page).getByRole("button", { name: "Nuova scadenza" }).click();
    const dialog = page.getByRole("dialog", { name: "Nuova scadenza" });
    await expect(
      dialog.getByLabel("Che cosa scade", { exact: true }),
    ).toBeFocused();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
    for (let i = 0; i < 16; i += 1) {
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true);
    }

    await dialog.getByRole("button", { name: "Cambia Avviso" }).click();
    const sub = page.getByRole("dialog", { name: "Avviso", exact: true });
    await expect(sub).toBeVisible();
    await waitForAnimationsToEnd(page);
    expect(await seriousViolations(page)).toEqual([]);
    for (const name of ["Annulla", "Fatto", "7 giorni prima"]) {
      expect(
        await hasTouchArea(sub.getByRole("button", { name, exact: true })),
        name,
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(sub).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: "Cambia Avviso" }),
    ).toBeFocused();
  });

  test("pagina di una scadenza: axe, un solo h1 col titolo e area di tocco di «Elimina»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await rowOf(page, BOLLO).getByRole("link").click();
    await expect(
      page.getByRole("heading", { level: 1, name: BOLLO }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await seriousViolations(page)).toEqual([]);
    const remove = page.getByRole("button", { name: "Elimina la scadenza" });
    await remove.scrollIntoViewIfNeeded();
    expect(await hasTouchArea(remove)).toBe(true);
  });
});

// --- touch areas ------------------------------------------------------------

test.describe("aree di tocco e tastiera", () => {
  test("aree di tocco di almeno 44 px (mobile): voci del selettore e «Nuova scadenza»", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "area di tocco: solo mobile");
    await open(
      page,
      baseURL,
      casa,
      page
        .getByRole("region", { name: "Scadenze" })
        .getByText("Nessuna scadenza", { exact: true }),
    );
    const voices = switcher(page).locator(".selettore__voce");
    // The voices are 32 px high: the 44 px area comes from ::before (#63).
    for (let i = 0; i < (await voices.count()); i++) {
      expect(await hasTouchArea(voices.nth(i), 44), `voce ${i}`).toBe(true);
    }
    const add = col(page).getByRole("button", { name: "Nuova scadenza" });
    await expect(add).toBeVisible();
    expect(await hasTouchArea(add, 44)).toBe(true);
  });

  test("«Riprova» dell'errore ha un'area di tocco di almeno 44 px (mobile)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "area di tocco: solo mobile");
    await seed(casa);
    await failRead(page);
    await setClock(page, TODAY);
    await casa.signIn(page, baseURL, "Marco");
    await page.goto(PATH);
    const retry = alerts(page).getByRole("button", { name: "Riprova" });
    await expect(retry).toBeVisible();
    expect(await hasTouchArea(retry, 44)).toBe(true);
  });

  test("le righe sono un collegamento alla loro pagina: uno per riga, con il fuoco da tastiera", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    const rows = col(page).getByTestId("scadenza-riga");
    const links = col(page).locator("ul a");
    // One link per row, and nothing else focusable in the list
    expect(await links.count()).toBe(await rows.count());
    await expect(
      col(page).locator("ul button, ul [tabindex]:not([tabindex='-1'])"),
    ).toHaveCount(0);
    for (let i = 0; i < (await links.count()); i++) {
      const href = (await links.nth(i).getAttribute("href")) ?? "";
      expect(href).toMatch(/^\/casa\/scadenze\/[0-9a-f-]{36}$/);
    }
    // The first link takes the focus with Tab, in the order of the page
    await links.first().focus();
    await expect(links.first()).toBeFocused();
    await page.keyboard.press("Tab");
    if ((await links.count()) > 1) await expect(links.nth(1)).toBeFocused();
  });

  test("su mobile dalla voce «Scadenze» del selettore il fuoco passa al primo collegamento della lista (#22)", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Il selettore c'è solo su mobile");
    await seed(casa);
    await open(page, baseURL, casa);
    await switcher(page)
      .getByRole("link", { name: /^Da fare/ })
      .focus();
    await page.keyboard.press("Tab");
    // After «Da fare» comes «Spesa»/«Da fare»/«Scadenze» order: the last voice.
    await expect(
      switcher(page).getByRole("button", { name: /^Scadenze/ }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      col(page).getByRole("button", { name: "Nuova scadenza" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    // The rows are links: the next stop is the first of them
    await expect(col(page).locator("ul a").first()).toBeFocused();
  });
});
