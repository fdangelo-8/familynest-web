import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";
import { pointsOutsideTouchArea } from "../fixtures/area-tocco";
import { installOggiFake, oggiNow } from "../fixtures/oggi-visuale";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// Oggi A1a (#534, PR #852): axe on the states the other accessibility spec of
// the page does not cover (failed update, who joined with an invitation, free
// day, first day, «Domani è libero») and the touch areas on the phone. The
// data is served by the fake of fixtures/oggi-visuale.ts; sign-in, the Nest
// and its members are real (test user A). Clock on Tuesday 20 October 2026.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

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

async function open(
  page: Page,
  scenario: "normale" | "vuoto" | "invitato",
  options: { noEvents?: boolean } = {},
) {
  await page.clock.setFixedTime(oggiNow(scenario));
  await installOggiFake(page, { scenario });
  await page.route("**/rest/v1/calendar_accounts*", (route) =>
    answer(route, 200, []),
  );
  if (options.noEvents) {
    await page.route("**/rest/v1/rpc/list_calendar_events*", (route) =>
      answer(route, 200, []),
    );
  }
  await page.goto("/oggi");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
}

async function expectAccessible(page: Page, state: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((violation) =>
    ["serious", "critical"].includes(violation.impact ?? ""),
  );
  expect(
    serious.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(" ")),
    })),
    `axe, ${state}`,
  ).toEqual([]);
}

test("axe: aggiornamento non riuscito", async ({ page }) => {
  await open(page, "normale");
  await page.route("**/rest/v1/rpc/list_calendar_events*", (route) =>
    answer(route, 500, { code: "XX000", message: "fake failure" }),
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    page.getByText(/^Non riusciamo ad aggiornare\./).locator("visible=true"),
  ).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page, "aggiornamento non riuscito");
});

test("axe: chi è stato invitato, con la sintesi e «Domani»", async ({
  page,
}) => {
  await open(page, "invitato");
  await expect(
    page.getByRole("region", { name: "La casa in una frase" }),
  ).toBeVisible();
  await expectAccessible(page, "sintesi dell'invitato");
});

test("axe: giornata libera", async ({ page }) => {
  await open(page, "normale", { noEvents: true });
  await expect(page.getByText("Nessun impegno").first()).toBeVisible();
  await expectAccessible(page, "giornata libera");
});

test("axe: primo giorno con la lista di partenza", async ({ page }) => {
  await open(page, "vuoto");
  await expect(page.getByText(/cose per partire bene/).first()).toBeVisible();
  await expectAccessible(page, "primo giorno");
});

test("axe: di notte, senza impegni oggi né domani", async ({ page }) => {
  await open(page, "invitato", { noEvents: true });
  await expectAccessible(page, "notte senza impegni");
});

test("tocco: i conti, il «+» e «Riprova» hanno almeno 44 px", async ({
  page,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 1280) > 500,
    "area di tocco del telefono",
  );
  await open(page, "normale");
  const targets = page
    .getByRole("main")
    .getByRole("link")
    .or(page.getByRole("main").getByRole("button"));
  const count = await targets.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const target = targets.nth(i);
    if (!(await target.isVisible())) continue;
    const name =
      (await target.getAttribute("aria-label")) ??
      ((await target.innerText()) || `controllo ${i}`);
    // The boxes of the house (A1b #1001) widen their small controls with a
    // `::before` that the box does not show: every control of a box is
    // measured with its real touch area (a square of 44 px that must reach
    // the control), none is left out.
    if (await target.evaluate((node) => node.closest("[data-tile]") !== null)) {
      expect
        .soft(
          await pointsOutsideTouchArea(target),
          `area di tocco di «${name.trim().replace(/\s+/g, " ")}»`,
        )
        .toEqual([]);
      continue;
    }
    const box = await target.boundingBox();
    // Links inside a sentence are the declared exception: only boxes that
    // hold a whole row or a control are measured.
    if (!box || box.height < 20) continue;
    expect
      .soft(box.height, `altezza di «${name.trim()}»`)
      .toBeGreaterThanOrEqual(44);
  }
});
