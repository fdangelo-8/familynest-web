import { expect, test, type Page, type Route } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { buildNest, type CasaNest } from "../fixtures/casa";
import { SPECS } from "../fixtures/impegno-occupato";
import { installOggiFake, OGGI_NOW } from "../fixtures/oggi-visuale";
import { installApp, splash } from "../fixtures/splash";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// The view «occupato» (#1072): the page of an impegno (A3, `cb1-05` as a page)
// at 390 and 1280 px and the panel of Oggi on the computer. The event is served
// by a fake of the two readings (the full one gives nothing, the masked one the
// row of `cb1-05`: Thursday 19 November 2026, 16:00–17:00, Marco); the Nest is
// a throwaway one, Laura reads. The references are generated in the CI
// container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});
test.describe.configure({ timeout: 90_000 });

const EVENT = "e0000000-0000-4000-8000-000000001072";
const PAGE_NOW = new Date("2026-11-17T10:00:00+01:00");
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};

type Span = { starts: string; ends: string };
const TIMED: Span = {
  starts: "2026-11-19T16:00:00+01:00",
  ends: "2026-11-19T17:00:00+01:00",
};
const ALL_DAY: Span = {
  starts: "2026-11-18T00:00:00+01:00",
  ends: "2026-11-19T00:00:00+01:00",
};

let nest: CasaNest;
let cleanup: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
  if (!throwawayConfigured()) return;
  ({ nest, cleanup } = await buildNest("Casa D'Angelo", SPECS));
});

test.afterAll(async () => {
  await cleanup?.();
});

test.beforeEach(async ({ page, baseURL }) => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  await nest.signIn(page, baseURL, "Laura");
});

async function fakeMasked(page: Page, span: Span) {
  const answer = (body: unknown) => async (route: Route) => {
    const preflight = route.request().method() === "OPTIONS";
    await route.fulfill({
      status: preflight ? 204 : 200,
      contentType: "application/json",
      headers: CORS,
      body: preflight ? "" : JSON.stringify(body),
    });
  };
  await page.route(/\/rpc\/get_event_occurrence(\?|$)/, answer([]));
  await page.route(/\/rpc\/get_event_calendar_link(\?|$)/, answer([]));
  await page.route(
    /\/rpc\/get_masked_event_occurrence(\?|$)/,
    answer([
      {
        starts_at: span.starts,
        ends_at: span.ends,
        author_name: "Marco",
        is_masked: true,
      },
    ]),
  );
}

const pages = [
  { name: "pagina", span: TIMED, day: "2026-11-19", dark: false },
  { name: "pagina-scuro", span: TIMED, day: "2026-11-19", dark: true },
  { name: "tutto-il-giorno", span: ALL_DAY, day: "2026-11-18", dark: false },
];

for (const { name, span, day, dark } of pages) {
  test(`occupato: ${name}`, async ({ page }) => {
    await page.emulateMedia({
      colorScheme: dark ? "dark" : "light",
      reducedMotion: "reduce",
    });
    await page.clock.install({ time: PAGE_NOW });
    await fakeMasked(page, span);
    await page.goto(`/impegni/${EVENT}?giorno=${day}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Occupato · Marco" }),
    ).toBeFocused({ timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    await waitForAnimationsToEnd(page);
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  });
}

for (const dark of [false, true]) {
  const name = dark ? "pannello-scuro" : "pannello";
  test(`occupato: ${name} di Oggi`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "solo computer");
    await page.emulateMedia({
      colorScheme: dark ? "dark" : "light",
      reducedMotion: "reduce",
    });
    await installApp(page, {
      lastLongDay: splashDayKey(OGGI_NOW),
      lastVersion: APP_VERSION,
    });
    await page.addInitScript(() =>
      window.sessionStorage.setItem("familynest.lens", "nest"),
    );
    await page.clock.setFixedTime(OGGI_NOW);
    await installOggiFake(page);
    await page.route("**/rest/v1/calendar_accounts*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: CORS,
        body: "[]",
      }),
    );
    await fakeMasked(page, {
      starts: "2026-10-20T15:00:00+02:00",
      ends: "2026-10-20T16:00:00+02:00",
    });
    await page.goto(`/oggi?impegno=${EVENT}&giorno-impegno=2026-10-20`);
    await expect(splash(page)).toHaveCount(0, { timeout: 20_000 });
    const panel = page.getByTestId("impegno-pannello");
    await expect(panel.getByRole("heading", { level: 2 })).toHaveText(
      "Occupato · Marco",
      { timeout: 20_000 },
    );
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
      timeout: 20_000,
    });
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    await expect(panel).toHaveCSS("opacity", "1");
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
}
