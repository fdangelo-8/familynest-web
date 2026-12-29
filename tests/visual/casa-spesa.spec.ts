import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
import {
  ALL_TAKEN_LIST,
  FEW_LIST,
  LONG_LIST,
  NORMAL_LIST,
  installSpesaFake,
  type FakeOptions,
} from "../fixtures/spesa-fake";
import {
  NORMAL_DEADLINES,
  installScadenzeFake,
} from "../fixtures/scadenze-fake";
import { isPhone } from "../fixtures/spesa";
import { NORMAL_TODOS, installTodosFake } from "../fixtures/todos-fake";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// Casa · Spesa (#21, redrawn by #540 / A7): one screenshot per state, at 390 and
// 1280 px (projects), light and dark. The states: the list with the «Prese»
// group, the field with the common things, the «Svuota la lista» sheet (and its
// disabled choices), the confirmation, the emptied list with its toast, empty,
// all taken, loading, read error, offline.
// The list is served by a fake of the shopping-list endpoints (see
// fixtures/spesa-fake.ts): nothing is written to the database, and the shots
// do not depend on what other suites do in the same Nest. Sign-in, the Nest
// and its members (Marco, Laura, Biscotto) are real: test user A is needed.
// The Da fare column (desktop) is served by fixtures/todos-fake.ts.
// The references are generated in the CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const NOW = new Date("2026-10-20T15:00:00+02:00");

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

async function open(page: Page, options: FakeOptions, ready = true) {
  await page.clock.install({ time: NOW });
  const fake = await installSpesaFake(page, options);
  // Since #23 the Da fare column sits next to Spesa on desktop: same fake
  // things to do as the Da fare page, so the shots do not depend on real data.
  // And the deadlines. If the shopping list cannot be read the others fail
  // too: on desktop that is the only case of a whole-page error.
  const othersFail = options.reads === "error";
  await installTodosFake(page, {
    todos: NORMAL_TODOS,
    reads: othersFail ? "error" : "ok",
  });
  await installScadenzeFake(page, {
    deadlines: NORMAL_DEADLINES,
    reads: othersFail ? "error" : "ok",
  });
  await page.goto("/casa/spesa");
  if (ready) {
    await expect(page.getByRole("region", { name: "Spesa" })).toBeVisible({
      timeout: 20_000,
    });
    // The column is also drawn while it loads: wait until it is read.
    await expect(page.getByTestId("spesa-caricamento")).toHaveCount(0, {
      timeout: 20_000,
    });
  }
  await page.evaluate(() => document.fonts.ready);
  return fake;
}

/** Stops the page clock: timers (rows settling, toast) wait for runFor. */
async function freeze(page: Page) {
  await page.clock.pauseAt(new Date(NOW.getTime() + 60_000));
}

/**
 * The window as tall as the page, like the frames of the mockup: the sticky bar
 * and navigation then sit at the top and at the bottom of the whole page
 * (a full-page shot of a shorter window would put the navigation over the content).
 */
async function fit(page: Page) {
  const base = page.viewportSize()!;
  // Resize until the measure stops changing: a fixed number of passes could
  // stop on a height taken before the layout had settled (800 instead of 828).
  let last = -1;
  for (let i = 0; i < 6; i++) {
    const height = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    const next = Math.max(base.height, height);
    if (next === last) break;
    await page.setViewportSize({ width: base.width, height: next });
    last = next;
  }
}

/** The pointer away from everything: the shot shows the resting state. */
async function shoot(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await fit(page);
  await expect(page).toHaveScreenshot(name);
}

/**
 * Sheet and dialog states: the window keeps its size (the sheet and the
 * dialog are fixed to the window), once their entrance is over.
 */
async function shootWindow(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await waitForAnimationsToEnd(page);
  await expect(page).toHaveScreenshot(name);
}

const svuota = (page: Page) =>
  page.getByRole("button", { name: "Svuota", exact: true });
const sheet = (page: Page) =>
  page.getByRole("dialog", { name: "Svuota la lista" });
const confirm = (page: Page) =>
  page.getByRole("alertdialog", { name: "Svuotare tutta la lista?" });
const field = (page: Page) =>
  page.getByRole("textbox", { name: "Aggiungi alla spesa" });

/** Opens the field on the phone (the computer shows it already). */
async function showField(page: Page) {
  // Decided by the width, not by looking for the «+»: the server draws the
  // phone shape, and on the computer the «+» leaves at hydration (#1085).
  if (isPhone(page)) await page.getByTestId("spesa-piu").click();
  await expect(field(page)).toBeVisible();
}

async function openSheet(page: Page) {
  await svuota(page).click();
  await expect(sheet(page)).toBeVisible();
}

/** In the sheet: chooses «Svuota tutta la lista» and goes on to the confirmation. */
async function chooseAll(page: Page) {
  await sheet(page)
    .getByRole("radio", { name: /^Svuota tutta/ })
    .click();
  await sheet(page).getByTestId("sheet-azione-piede").click();
  await expect(confirm(page)).toBeVisible();
}

/** Loading: the page is painted, with its skeleton, and still waits. */
async function expectLoading(page: Page) {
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
  // The page's own loading state (the route frame shows a similar one first):
  // shoot this one, with the title and the rows drawn as skeletons.
  await expect(
    page.getByTestId("spesa-caricamento").filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page.locator('[aria-busy="true"][aria-live="polite"]').filter({
      visible: true,
    }),
  ).toContainText("Caricamento in corso");
}

async function expectReadError(page: Page, project: string) {
  if (project === "desktop") {
    // Computer (Casa 2.0 frame): the entries stay, the column draws the error
    await expect(
      page.getByText("Non riusciamo a caricare la spesa."),
    ).toBeVisible();
  } else {
    await expect(
      page.getByRole("heading", { name: "Questa pagina non si è caricata" }),
    ).toBeVisible();
  }
}

/** Goes offline with the list on screen and takes «Pane»: it waits for the connection. */
async function goOfflineAndTake(page: Page, context: BrowserContext) {
  const bread: Locator = page.getByRole("checkbox", { name: "Preso: Pane" });
  // The list must be on screen before the connection goes
  await expect(bread).toBeVisible();
  // The clock stops: the taken row stays where it is, checked, and does not
  // leave for «Prese» after its short wait. So the references show it; with a
  // running clock the shot came before or after the move (#1085).
  await freeze(page);
  await context.setOffline(true);
  await bread.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Sei senza rete." }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Rimetti in lista: Pane" }),
  ).toBeVisible();
  // This line comes a moment after the check and makes the row 9 px taller:
  // the height of the shot is measured only once it is there.
  await expect(page.getByText("in attesa di connessione")).toBeVisible();
}

// --- light ------------------------------------------------------------------

test("normale", async ({ page }) => {
  await open(page, { items: NORMAL_LIST });
  await expect(page.getByTestId("spesa-riga")).toHaveCount(7);
  await shoot(page, "normale.png");
});

test("vuoto", async ({ page }) => {
  await open(page, { items: [] });
  await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
  await shoot(page, "vuoto.png");
});

test("tutto preso", async ({ page }) => {
  await open(page, { items: ALL_TAKEN_LIST });
  await expect(page.getByText("Tutto preso")).toBeVisible();
  await shoot(page, "tutto-preso.png");
});

test("campo aperto con le più comuni", async ({ page }) => {
  await open(page, { items: FEW_LIST });
  await showField(page);
  await field(page).focus();
  await expect(
    page.getByRole("group", { name: "Le più comuni" }),
  ).toBeVisible();
  await shoot(page, "poche-cose.png");
});

test("campo del computer a riposo", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "il campo sempre visibile con «N» c'è solo sul computer",
  );
  await open(page, { items: NORMAL_LIST });
  await expect(field(page)).toBeVisible();
  await shoot(page, "campo-computer.png");
});

test("nomi lunghi", async ({ page }) => {
  await open(page, { items: LONG_LIST });
  await expect(page.getByTestId("spesa-riga")).toHaveCount(4);
  await shoot(page, "nomi-lunghi.png");
});

test("caricamento", async ({ page }) => {
  await open(page, { items: NORMAL_LIST, reads: "slow" }, false);
  await expectLoading(page);
  await shoot(page, "caricamento.png");
});

test("errore di lettura", async ({ page }, testInfo) => {
  await open(page, { reads: "error" }, false);
  await expectReadError(page, testInfo.project.name);
  await shoot(page, "errore-pagina.png");
});

test("offline", async ({ page, context }) => {
  await open(page, { items: NORMAL_LIST });
  await goOfflineAndTake(page, context);
  await shoot(page, "offline.png");
});

test("foglio «Svuota la lista»", async ({ page }) => {
  await open(page, { items: NORMAL_LIST });
  await openSheet(page);
  await shootWindow(page, "foglio-svuota.png");
});

test("foglio «Svuota la lista» senza cose prese", async ({ page }) => {
  await open(page, {
    items: [
      { name: "Latte", quantity: "2 l", by: "Laura" },
      { name: "Pane", by: "Marco" },
    ],
  });
  await openSheet(page);
  await expect(sheet(page).getByText("Nessuna cosa presa.")).toBeVisible();
  await shootWindow(page, "foglio-senza-prese.png");
});

test("foglio «Svuota la lista» senza rete", async ({ page, context }) => {
  await open(page, { items: NORMAL_LIST });
  // The list must be on screen (with «Svuota») before the connection goes
  await expect(page.getByTestId("spesa-riga")).toHaveCount(7);
  await context.setOffline(true);
  await openSheet(page);
  await expect(sheet(page).getByText("Serve la connessione.")).toBeVisible();
  await shootWindow(page, "foglio-senza-rete.png");
});

test("conferma di «Svuota tutta la lista»", async ({ page }) => {
  await open(page, { items: NORMAL_LIST });
  await openSheet(page);
  await chooseAll(page);
  await shootWindow(page, "conferma.png");
});

test("toast di «Togli le cose prese»", async ({ page }) => {
  await open(page, { items: NORMAL_LIST });
  await freeze(page);
  await openSheet(page);
  await sheet(page).getByTestId("sheet-azione-piede").click();
  const toast = page.getByTestId("toast");
  await expect(toast).toContainText("3 cose tolte dalla lista.");
  await expect(toast.getByRole("button", { name: "Annulla" })).toBeVisible();
  // The taken rows fade out (#1078): measure the page once they have left.
  await expect(page.getByTestId("spesa-riga")).toHaveCount(4);
  await shoot(page, "toast-prese-tolte.png");
});

test("lista svuotata con il toast", async ({ page }) => {
  await open(page, { items: NORMAL_LIST });
  await openSheet(page);
  // The confirmation opens after the sheet leaves: stop the clock only then
  await chooseAll(page);
  await freeze(page);
  await confirm(page).getByRole("button", { name: "Svuota tutto" }).click();
  const toast = page.getByTestId("toast");
  await expect(toast).toContainText("Lista svuotata: 7 cose tolte.");
  await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
  // The dialog leaves on a timer, and only then the focus is placed (#1091)
  await page.clock.runFor(300);
  await expect(confirm(page)).toHaveCount(0);
  if (test.info().project.name === "desktop") {
    await expect(field(page)).toBeFocused();
  }
  await shoot(page, "lista-svuotata.png");
});

test("toast del doppione", async ({ page }) => {
  await open(page, { items: NORMAL_LIST });
  await freeze(page);
  await showField(page);
  await field(page).fill("latte");
  await field(page).press("Enter");
  await expect(page.getByTestId("toast")).toContainText("è già in lista.");
  await shoot(page, "toast-doppione.png");
});

test("toast di modifica rifiutata", async ({ page }) => {
  const fake = await open(page, { items: NORMAL_LIST });
  await freeze(page);
  fake.refuseWrites();
  await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
  await expect(page.getByTestId("toast")).toContainText(
    "Non siamo riusciti a salvare la modifica",
  );
  // The row is back in the list once its short wait is over.
  await page.clock.runFor(700);
  await expect(
    page.getByRole("checkbox", { name: "Preso: Latte" }),
  ).toBeVisible();
  await shoot(page, "toast-rifiutato.png");
});

// --- dark -------------------------------------------------------------------

test.describe("tema scuro", () => {
  test.use({ colorScheme: "dark" });

  test("scuro: normale", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    await expect(page.getByTestId("spesa-riga")).toHaveCount(7);
    await shoot(page, "scuro-normale.png");
  });

  test("scuro: campo aperto con le più comuni", async ({ page }) => {
    await open(page, { items: FEW_LIST });
    await showField(page);
    await field(page).focus();
    await expect(
      page.getByRole("group", { name: "Le più comuni" }),
    ).toBeVisible();
    await shoot(page, "scuro-poche-cose.png");
  });

  test("scuro: vuoto", async ({ page }) => {
    await open(page, { items: [] });
    await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
    await shoot(page, "scuro-vuoto.png");
  });

  test("scuro: caricamento", async ({ page }) => {
    await open(page, { items: NORMAL_LIST, reads: "slow" }, false);
    await expectLoading(page);
    await shoot(page, "scuro-caricamento.png");
  });

  test("scuro: errore di lettura", async ({ page }, testInfo) => {
    await open(page, { reads: "error" }, false);
    await expectReadError(page, testInfo.project.name);
    await shoot(page, "scuro-errore-pagina.png");
  });

  test("scuro: offline", async ({ page, context }) => {
    await open(page, { items: NORMAL_LIST });
    await goOfflineAndTake(page, context);
    await shoot(page, "scuro-offline.png");
  });

  test("scuro: foglio «Svuota la lista»", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    await openSheet(page);
    await shootWindow(page, "scuro-foglio-svuota.png");
  });

  test("scuro: conferma di «Svuota tutta la lista»", async ({ page }) => {
    await open(page, { items: NORMAL_LIST });
    await openSheet(page);
    await chooseAll(page);
    await shootWindow(page, "scuro-conferma.png");
  });
});
