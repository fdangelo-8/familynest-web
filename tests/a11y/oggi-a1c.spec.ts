import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";
import { installOggiFake } from "../fixtures/oggi-visuale";
import { installApp, splash } from "../fixtures/splash";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// Accessibility of Oggi A1c (#1007): the installed app with the scene, the
// collapsed header, the notices of the network, the skeleton and the window
// of the computer, light and dark, at 390 and 1280 px (projects). Keyboard,
// touch targets and reduced motion. The data is the fake of
// fixtures/oggi-visuale.ts: nothing is written to the database.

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

const EVENTS = "**/rest/v1/rpc/list_calendar_events*";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
};

async function open(
  page: Page,
  options: { dark?: boolean; time?: string; loading?: boolean } = {},
) {
  const now = new Date(`2026-10-20T${options.time ?? "15:52"}:00+02:00`);
  await page.emulateMedia({
    colorScheme: options.dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await installApp(page, {
    lastLongDay: splashDayKey(now),
    lastVersion: APP_VERSION,
  });
  await page.clock.setFixedTime(now);
  await installOggiFake(page, {
    events: options.loading ? "slow" : "ok",
  });
  await page.goto("/oggi");
  await expect(splash(page)).toHaveCount(0);
  if (!options.loading) {
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  }
  await page.evaluate(() => document.fonts.ready);
}

async function expectNoBlocking(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
}

const failReads = (page: Page) =>
  page.route(EVENTS, (route) =>
    route.fulfill({
      status: route.request().method() === "OPTIONS" ? 204 : 500,
      headers: CORS,
      body: "{}",
    }),
  );

const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

for (const dark of [false, true]) {
  test.describe(dark ? "tema scuro" : "tema chiaro", () => {
    test("scena e pagina piena", async ({ page }) => {
      for (const time of ["08:00", "15:52", "20:10", "23:10"]) {
        await open(page, { dark, time });
        await expectNoBlocking(page);
      }
    });

    test("cima raccolta", async ({ page }) => {
      test.skip(!isPhone(page), "solo telefono");
      await open(page, { dark });
      await page.evaluate(() => window.scrollTo(0, 250));
      await expect(page.getByTestId("testata-raccolta")).toBeVisible();
      await expectNoBlocking(page);
    });

    test("senza rete", async ({ page, context }) => {
      await open(page, { dark });
      await context.setOffline(true);
      await expect(page.getByText("Senza rete.").first()).toBeVisible();
      await expectNoBlocking(page);
      await context.setOffline(false);
    });

    test("rete lenta", async ({ page }) => {
      await open(page, { dark });
      await page.route(EVENTS, () => {});
      await comeBack(page);
      await page.clock.runFor(3000);
      await expect(page.getByTestId("rete-lenta")).toBeVisible();
      await expectNoBlocking(page);
      await page.unrouteAll({ behavior: "ignoreErrors" });
    });

    test("aggiornamento non riuscito", async ({ page }) => {
      await open(page, { dark });
      await failReads(page);
      await comeBack(page);
      await expect(page.getByText(/Non riusciamo ad aggiornare/)).toBeVisible({
        timeout: 20_000,
      });
      await expectNoBlocking(page);
    });

    test("scheletro", async ({ page }) => {
      await open(page, { dark, loading: true });
      await expect(
        page.locator('[aria-busy="true"]').locator("visible=true").first(),
      ).toBeVisible();
      await expectNoBlocking(page);
    });
  });
}

/** A square of 44 px around the centre of the control answers to it. */
async function expectTouchArea(control: Locator) {
  const misses = await control.evaluate((element) => {
    const r = element.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    return [
      [x - 21, y],
      [x + 21, y],
      [x, y - 21],
      [x, y + 21],
    ].filter(([px, py]) => {
      const hit = document.elementFromPoint(px!, py!);
      return !hit || !(element === hit || element.contains(hit));
    }).length;
  });
  expect(misses).toBe(0);
}

const controls = (bar: Locator) => [
  bar.getByRole("button", { name: "Io", exact: true }),
  bar.getByRole("button", { name: "Nest", exact: true }),
  bar.getByRole("link", { name: "Cerca" }),
  bar.getByRole("link", { name: /^Notifiche/ }),
];

test("aree di tocco di 44 px sulla scena e nella barra raccolta", async ({
  page,
}) => {
  test.skip(!isPhone(page), "solo telefono");
  await open(page);
  for (const control of controls(page.getByTestId("testata"))) {
    await expectTouchArea(control);
  }
  await page.evaluate(() => window.scrollTo(0, 250));
  const bar = page.getByTestId("testata-raccolta");
  await expect(bar).toBeVisible();
  for (const control of controls(bar)) await expectTouchArea(control);
});

test("tastiera: lente, Cerca, Notifiche, poi la pagina", async ({ page }) => {
  test.skip(!isPhone(page), "solo telefono");
  await open(page);
  const [io, nest, search, bell] = controls(page.getByTestId("testata"));
  await io!.focus();
  for (const next of [nest!, search!, bell!]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
  }
  // The scene holds nothing that takes the focus: the next stop is the page.
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(
      () => !!document.activeElement?.closest(".foglio-oggi"),
    ),
  ).toBe(true);
});

test("tastiera: con la cima raccolta i comandi sono uno solo per tipo", async ({
  page,
}) => {
  test.skip(!isPhone(page), "solo telefono");
  await open(page);
  await page.evaluate(() => window.scrollTo(0, 250));
  await expect(page.getByTestId("testata-raccolta")).toBeVisible();
  // The header that went away cannot take the focus.
  await expect(page.getByTestId("testata")).toHaveAttribute("inert", "");
  const [io, nest, search, bell] = controls(
    page.getByTestId("testata-raccolta"),
  );
  await io!.focus();
  for (const next of [nest!, search!, bell!]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
  }
});

test("movimento ridotto: scena ferma, nessuna animazione in corsa", async ({
  page,
}) => {
  test.skip(!isPhone(page), "solo telefono");
  await open(page);
  await page.evaluate(() => window.scrollTo(0, 60));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(60);
  const scene = page.locator(".cima-scena__quadro");
  expect(await scene.evaluate((e) => e.getAnimations().length)).toBe(0);
  expect(await scene.evaluate((e) => getComputedStyle(e).transform)).toBe(
    "none",
  );
});
