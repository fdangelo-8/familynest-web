import { expect, test, type Page } from "@playwright/test";
import {
  LONG_DEADLINES,
  NORMAL_DEADLINES,
  OVERDUE_TODAY_PRIVATE_DEADLINES,
  installScadenzeFake,
  type FakeOptions,
} from "../fixtures/scadenze-fake";
import { dateField, pickDay } from "../fixtures/campi-data-ora";
import { NORMAL_LIST, installSpesaFake } from "../fixtures/spesa-fake";
import { NORMAL_TODOS, installTodosFake } from "../fixtures/todos-fake";
import { hasTestUser, signInAs } from "../fixtures/visual-login";

// Casa · Scadenze (#24): one screenshot per state, at 390 and 1280 px (projects).
// The deadlines are served by a fake of the endpoint (see
// fixtures/scadenze-fake.ts): nothing is written to the database, and the shots
// do not depend on what other suites do in the same Nest. Sign-in, the Nest
// and its members (Marco, Laura, Sofia, Biscotto) are real: test user A is needed.
// Clock fixed at the time of the mockup: Tuesday 20 October 2026, 15:52 (Rome).
// The references are generated in the CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const NOW = new Date("2026-10-20T15:52:00+02:00");

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAs(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function open(page: Page, options: FakeOptions, ready = true) {
  await page.clock.install({ time: NOW });
  // Casa reads the three lists on every page: the other two are faked too.
  // While the deadlines are held the other two are held as well: all three
  // lists stay slow so that the loading shot is deterministic. (The cause of
  // the one failure seen on 1 November, #210, was not reproduced.)
  const reads = options.reads === "slow" ? "slow" : "ok";
  await installSpesaFake(page, { items: NORMAL_LIST, reads });
  await installTodosFake(page, { todos: NORMAL_TODOS, reads });
  const fake = await installScadenzeFake(page, options);
  await page.goto("/casa/scadenze");
  if (ready) {
    await expect(page.getByRole("region", { name: "Scadenze" })).toBeVisible({
      timeout: 20_000,
    });
  }
  await page.evaluate(() => document.fonts.ready);
  return fake;
}

/**
 * The window as tall as the page, like the frames of the mockup: the sticky bar
 * and navigation then sit at the top and at the bottom of the whole page
 * (a full-page shot of a shorter window would put the navigation over the content).
 */
async function fit(page: Page) {
  const base = page.viewportSize()!;
  for (let i = 0; i < 2; i++) {
    const height = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    await page.setViewportSize({
      width: base.width,
      height: Math.max(base.height, height),
    });
  }
}

/** The pointer away from everything: the shot shows the resting state. */
async function shoot(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await fit(page);
  await expect(page).toHaveScreenshot(name);
}

test("normale", async ({ page }) => {
  await open(page, { deadlines: NORMAL_DEADLINES });
  await expect(page.getByTestId("scadenza-riga")).toHaveCount(4);
  await shoot(page, "normale.png");
});

test("scadute, oggi e Solo io", async ({ page }) => {
  await open(page, { deadlines: OVERDUE_TODAY_PRIVATE_DEADLINES });
  await expect(page.getByTestId("scadenza-riga")).toHaveCount(8);
  await expect(
    page.getByRole("region", { name: "Scadenze" }).getByTestId("lucchetto"),
  ).toHaveCount(1);
  await shoot(page, "scadute-oggi-solo-io.png");
});

test("titoli lunghi", async ({ page }) => {
  await open(page, { deadlines: LONG_DEADLINES });
  await expect(page.getByTestId("scadenza-riga")).toHaveCount(2);
  await shoot(page, "titoli-lunghi.png");
});

test("vuoto", async ({ page }) => {
  await open(page, { deadlines: [] });
  await expect(
    page
      .getByRole("region", { name: "Scadenze" })
      .getByText("Nessuna scadenza", { exact: true }),
  ).toBeVisible();
  await shoot(page, "vuoto.png");
});

test("caricamento", async ({ page }) => {
  await open(page, { deadlines: NORMAL_DEADLINES, reads: "slow" }, false);
  // The document is streamed: wait until the page is painted, not only present
  // in a hidden staging container (#196).
  await expect(
    page.getByRole("heading", { name: "Casa", level: 1 }),
  ).toBeVisible();
  await expect(
    page
      .locator('[aria-busy="true"] .skeleton')
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  // The streamed document keeps a second, hidden copy of the skeleton until
  // React puts it in its place: wait for one copy only (#1207).
  const loading = page.locator('[aria-busy="true"][aria-live="polite"]');
  await expect(loading).toHaveCount(1);
  await expect(loading).toContainText("Caricamento in corso");
  await shoot(page, "caricamento.png");
});

/** A sheet covers the window: shot of the window as it is, not of the page. */
async function shootWindow(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(name);
}

async function openSheet(page: Page) {
  await open(page, { deadlines: NORMAL_DEADLINES });
  await expect(page.getByTestId("scadenza-riga")).toHaveCount(4);
  await page
    .getByRole("button", { name: "Nuova scadenza" })
    .filter({ visible: true })
    .click();
  const sheet = page.getByRole("dialog", { name: "Nuova scadenza" });
  await expect(sheet).toBeVisible();
  return sheet;
}

test("foglio vuoto", async ({ page }) => {
  const sheet = await openSheet(page);
  await expect(
    sheet.getByLabel("Che cosa scade", { exact: true }),
  ).toBeFocused();
  await shootWindow(page, "foglio-vuoto.png");
});

test("foglio, «Si ripete» aperto con il numero sbagliato", async ({ page }) => {
  const sheet = await openSheet(page);
  await sheet
    .getByLabel("Che cosa scade", { exact: true })
    .fill("Bollo dell'auto");
  await pickDay(dateField(sheet, "Quando"), "2026-11-30");
  await sheet.getByRole("button", { name: /^Si ripete/ }).click();
  await sheet.getByLabel("Numero di giorni").fill("400");
  await sheet.getByRole("button", { name: "Aggiungi", exact: true }).click();
  await expect(
    sheet.getByText("Scrivi un numero di giorni da 1 a 365."),
  ).toBeVisible();
  await expect(sheet.getByLabel("Numero di giorni")).toBeFocused();
  await shootWindow(page, "foglio-numero-sbagliato.png");
});

const PAGE_ID = "00000000-0000-4000-8000-000000000001";

/** The page of one deadline: the row is served by a route of its own. */
async function openDeadline(page: Page, found = true) {
  await page.clock.install({ time: NOW });
  await installScadenzeFake(page, { deadlines: [] });
  await page.route("**/rest/v1/deadlines*", (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const row = {
      id: PAGE_ID,
      title: "Bollo dell'auto",
      due_date: "2026-11-01",
      note: "Si paga dall'app della banca",
      for_member_id: null,
      is_private: false,
      created_by_member_id: null,
      reminder_days: [7, 1],
      recurrence: "yearly",
      recurrence_interval_days: null,
    };
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify(found ? [row] : []),
    });
  });
  await page.goto(`/casa/scadenze/${PAGE_ID}`);
  await expect(
    found
      ? page.getByTestId("scadenza-dettaglio")
      : page.getByText("Questa cosa non c'è più"),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

test("pagina di una scadenza", async ({ page }) => {
  await openDeadline(page);
  await shoot(page, "pagina.png");
});

test("pagina, conferma di eliminazione", async ({ page }) => {
  await openDeadline(page);
  await page.getByRole("button", { name: "Elimina la scadenza" }).click();
  await expect(page.getByTestId("scadenza-elimina-dialogo")).toBeVisible();
  await shootWindow(page, "pagina-elimina.png");
});

test("pagina, «La prossima»", async ({ page }) => {
  await openDeadline(page);
  await page.getByRole("button", { name: "Segna come sistemata" }).click();
  await expect(page.getByTestId("riquadro-prossima")).toBeVisible();
  await shoot(page, "pagina-la-prossima.png");
});

test("pagina, non c'è più", async ({ page }) => {
  await openDeadline(page, false);
  await shoot(page, "pagina-non-c-e.png");
});

test("errore di lettura", async ({ page }) => {
  await open(page, { reads: "error" }, false);
  // The error is inside the column, on the phone too (A9).
  await expect(
    page.getByText("Non riusciamo a caricare le scadenze."),
  ).toBeVisible();
  await shoot(page, "errore.png");
});
