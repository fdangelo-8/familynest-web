import { expect, test, type Page, type Route } from "@playwright/test";
import {
  installOggiFake,
  oggiNow,
  type OggiFakeOptions,
} from "../fixtures/oggi-visuale";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// Oggi A1a (#534, PR #852): the page at 390 and 1280 px (projects), one
// screenshot per state of the specification: full day (lens «Io» and «Nest»),
// free day, first day with the starter list, who joined with an invitation,
// «Domani è libero», loading, error of the first reading and failed update.
// The data comes from the fake of fixtures/oggi-visuale.ts: nothing is written
// to the database and the shots do not depend on other suites. Sign-in, the
// Nest and its members are real (test user A). The clock is fixed on Tuesday
// 20 October 2026, 15:52 (Rome); the night states use 23:10.
// The references are generated in the CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "access-control-expose-headers": "*",
};

const answer = (route: Route, status: number, body: unknown) =>
  route.request().method() === "OPTIONS"
    ? route.fulfill({ status: 204, headers: CORS })
    : route.fulfill({
        status,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify(body),
      });

/** The first visible match: the page may keep two layouts, one hidden. */
const shown = (page: Page, text: string | RegExp) =>
  page.getByText(text).locator("visible=true").first();

async function open(page: Page, options: OggiFakeOptions, ready = true) {
  await page.clock.setFixedTime(oggiNow(options.scenario));
  const fake = await installOggiFake(page, options);
  // The linked calendars of the real user would change the starter list.
  await page.route("**/rest/v1/calendar_accounts*", (route) =>
    answer(route, 200, []),
  );
  await page.goto("/oggi");
  await expect(page.getByRole("main")).toBeVisible();
  if (ready) {
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
      timeout: 20_000,
    });
  }
  await page.evaluate(() => document.fonts.ready);
  return fake;
}

/** The window as tall as the page: bars sit at the top and bottom of it. */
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

async function shoot(page: Page, name: string) {
  await page.mouse.move(0, 0);
  await fit(page);
  await expect(page).toHaveScreenshot(name);
}

test("normale: lente «Io»", async ({ page }) => {
  await open(page, { scenario: "normale" });
  await expect(shown(page, "Call con Acme")).toBeVisible();
  await shoot(page, "normale-io.png");
});

test("normale: lente «Io», tema scuro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await open(page, { scenario: "normale" });
  await expect(shown(page, "Call con Acme")).toBeVisible();
  await shoot(page, "normale-io-scuro.png");
});

test("normale: lente «Nest»", async ({ page }) => {
  await open(page, { scenario: "normale" });
  const lens = page.getByRole("group").filter({
    has: page.getByRole("button", { name: /Nest$/ }),
  });
  const nest = lens
    .getByRole("button", { name: /Nest$/ })
    .locator("visible=true")
    .first();
  await nest.click();
  await expect(nest).toHaveAttribute("aria-pressed", "true");
  await shoot(page, "normale-nest.png");
});

test("giornata libera", async ({ page }) => {
  await page.clock.setFixedTime(oggiNow("normale"));
  await installOggiFake(page, { scenario: "normale" });
  await page.route("**/rest/v1/rpc/list_calendar_events*", (route) =>
    answer(route, 200, []),
  );
  await page.route("**/rest/v1/calendar_accounts*", (route) =>
    answer(route, 200, []),
  );
  await page.goto("/oggi");
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
  await expect(shown(page, "Nessun impegno")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await shoot(page, "giornata-libera.png");
});

test("giornata libera, tema scuro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.clock.setFixedTime(oggiNow("normale"));
  await installOggiFake(page, { scenario: "normale" });
  await page.route("**/rest/v1/rpc/list_calendar_events*", (route) =>
    answer(route, 200, []),
  );
  await page.route("**/rest/v1/calendar_accounts*", (route) =>
    answer(route, 200, []),
  );
  await page.goto("/oggi");
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
  await expect(shown(page, "Nessun impegno")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await shoot(page, "giornata-libera-scuro.png");
});

test("primo giorno: lista di partenza", async ({ page }) => {
  await open(page, { scenario: "vuoto" });
  await expect(shown(page, /cose per partire bene/)).toBeVisible();
  await shoot(page, "primo-giorno.png");
});

test("sintesi di chi è stato invitato, di sera", async ({ page }) => {
  await open(page, { scenario: "invitato" });
  await expect(shown(page, "Domani")).toBeVisible();
  await shoot(page, "invitato-sera.png");
});

test("«Domani è libero»", async ({ page }) => {
  // «Domani» is a phone block: on the computer «I prossimi giorni» takes its place.
  test.skip(
    (page.viewportSize()?.width ?? 0) >= 760,
    "solo telefono: sul computer c'è «I prossimi giorni»",
  );
  await page.clock.setFixedTime(oggiNow("invitato"));
  await installOggiFake(page, { scenario: "invitato" });
  await page.route("**/rest/v1/rpc/list_calendar_events*", (route) =>
    answer(route, 200, []),
  );
  await page.route("**/rest/v1/calendar_accounts*", (route) =>
    answer(route, 200, []),
  );
  await page.goto("/oggi");
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
  await expect(shown(page, "Domani è libero")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await shoot(page, "domani-libero.png");
});

test("caricamento", async ({ page }) => {
  await open(page, { scenario: "normale", events: "slow" }, false);
  await expect(
    page.locator('[aria-busy="true"]').locator("visible=true").first(),
  ).toBeVisible();
  await shoot(page, "caricamento.png");
});

test("errore della prima lettura", async ({ page }) => {
  await open(page, { scenario: "normale", all: "error" }, false);
  await expect(
    page.getByRole("button", { name: "Riprova" }).locator("visible=true"),
  ).toBeVisible({ timeout: 20_000 });
  await shoot(page, "errore.png");
});

test("aggiornamento non riuscito", async ({ page }) => {
  await open(page, { scenario: "normale" });
  await expect(shown(page, "Call con Acme")).toBeVisible();
  await page.route("**/rest/v1/rpc/list_calendar_events*", (route) =>
    answer(route, 500, { code: "XX000", message: "fake failure" }),
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(shown(page, /^Non riusciamo ad aggiornare\./)).toBeVisible({
    timeout: 20_000,
  });
  await shoot(page, "aggiornamento-non-riuscito.png");
});
