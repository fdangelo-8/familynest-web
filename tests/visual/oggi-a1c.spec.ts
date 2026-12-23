import { expect, test, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";
import { installOggiFake } from "../fixtures/oggi-visuale";
import { installApp, splash } from "../fixtures/splash";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// Oggi A1c (#1007): the installed app with the scene (four moments and the
// dark theme), the collapsed header, the two notices of the network on the
// phone, the tablet held upright and the computer without network. The data
// is the fake of fixtures/oggi-visuale.ts, the day is fixed (Tuesday 20
// October 2026, Rome), animations are off. The references are generated in
// the CI container (workflow visual-baseline).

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

type Options = { time?: string; dark?: boolean; size?: [number, number] };

async function open(page: Page, options: Options = {}) {
  const now = new Date(`2026-10-20T${options.time ?? "15:52"}:00+02:00`);
  if (options.size) {
    const [width, height] = options.size;
    await page.setViewportSize({ width, height });
  }
  await page.emulateMedia({
    colorScheme: options.dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await installApp(page, {
    lastLongDay: splashDayKey(now),
    lastVersion: APP_VERSION,
  });
  await page.clock.setFixedTime(now);
  await installOggiFake(page);
  // The linked calendars of the real user would change the page.
  await page.route("**/rest/v1/calendar_accounts*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      },
      body: "[]",
    }),
  );
  await page.goto("/oggi");
  await expect(splash(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
}

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

test.describe("telefono", () => {
  test.beforeEach(({ page }) => {
    test.skip(!isPhone(page), "solo telefono");
  });

  for (const [name, time, dark] of [
    ["mattina", "08:00", false],
    ["pomeriggio", "15:52", false],
    ["sera", "20:10", false],
    ["notte", "23:10", false],
    ["scuro", "15:52", true],
  ] as const) {
    test(`scena: ${name}`, async ({ page }) => {
      await open(page, { time, dark });
      await expect(page).toHaveScreenshot(`scena-${name}.png`);
    });
  }

  test("cima raccolta", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.scrollTo(0, 250));
    await expect(page.getByTestId("testata-raccolta")).toBeVisible();
    await expect(page).toHaveScreenshot("cima-raccolta.png");
  });

  test("senza rete", async ({ page, context }) => {
    await open(page);
    await context.setOffline(true);
    await expect(page.getByText("Senza rete.").first()).toBeVisible();
    await expect(page).toHaveScreenshot("senza-rete.png");
    await context.setOffline(false);
  });

  test("rete lenta", async ({ page }) => {
    await open(page);
    await page.route(EVENTS, () => {});
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await page.clock.runFor(3000);
    await expect(page.getByTestId("rete-lenta")).toBeVisible();
    await expect(page).toHaveScreenshot("rete-lenta.png");
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  for (const [name, size, dark] of [
    ["768", [768, 1024], false],
    ["768-scuro", [768, 1024], true],
    ["834", [834, 1112], false],
  ] as const) {
    test(`tablet in verticale: ${name}`, async ({ page }) => {
      await open(page, { size: [size[0], size[1]], dark });
      await expect(page).toHaveScreenshot(`tablet-${name}.png`);
    });
  }
});

test.describe("computer", () => {
  test.beforeEach(({ page }) => {
    test.skip(isPhone(page), "solo computer");
  });

  for (const [width, dark] of [
    [1040, false],
    [1280, false],
    [1280, true],
  ] as const) {
    const name = `${width}${dark ? "-scuro" : ""}`;
    test(`senza rete: ${name}`, async ({ page, context }) => {
      await open(page, { size: [width, 800], dark });
      await context.setOffline(true);
      await expect(page.getByText("Senza rete.").first()).toBeVisible();
      await expect(page).toHaveScreenshot(`senza-rete-${name}.png`);
      await context.setOffline(false);
    });
  }
});
