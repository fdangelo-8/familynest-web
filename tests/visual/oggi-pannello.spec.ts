import { expect, test, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";
import {
  installEventFake,
  MEMBER,
  NUOTO,
  type EventFakeOptions,
  type FakeRow,
} from "../fixtures/dettaglio-impegno-fake";
import { installOggiFake, OGGI_NOW } from "../fixtures/oggi-visuale";
import { installApp, splash } from "../fixtures/splash";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// The panel of an event on Oggi (#1024, board computer/oggi/03): computer
// only, on the phone nothing changes. Events of Oggi and the event shown in the
// panel are fakes; the day is fixed (Tuesday 20 October 2026, Rome). The
// references are generated in the CI container (workflow visual-baseline).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ context, baseURL }, info) => {
  test.skip(info.project.name !== "desktop", "le finestre sono nei test");
  test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
  const signedIn = await signInAsCached(context, baseURL!, "A");
  test.skip(!signedIn, "utente di test A non ancora creato (#55)");
});

/** «Nuoto Sofia» in the fake of Oggi: the fourth event of the day. */
const NUOTO_OGGI: FakeRow = {
  ...NUOTO,
  id: "00000000-0000-4000-8000-000000000103",
  starts_at: "2026-10-20T15:00:00+00:00",
  ends_at: "2026-10-20T16:30:00+00:00",
  occurrence_date: "2026-10-20",
  recurrence_weekdays: [2],
  recurrence_until: "2027-06-08",
  series_starts_at: "2026-10-06T15:00:00+00:00",
  series_ends_at: "2026-10-06T16:30:00+00:00",
  reminder_minutes_before: 60,
  author_member_id: MEMBER.marco,
};

type Options = {
  size?: [number, number];
  dark?: boolean;
  event?: EventFakeOptions;
};

const panel = (page: Page) => page.getByTestId("impegno-pannello");

async function openPanel(page: Page, options: Options = {}) {
  const [width, height] = options.size ?? [1280, 800];
  await page.setViewportSize({ width, height });
  await page.emulateMedia({
    colorScheme: options.dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await installApp(page, {
    lastLongDay: splashDayKey(OGGI_NOW),
    lastVersion: APP_VERSION,
  });
  // The lens «Nest»: Nuoto Sofia is not one of Marco's.
  await page.addInitScript(() =>
    window.sessionStorage.setItem("familynest.lens", "nest"),
  );
  await page.clock.setFixedTime(OGGI_NOW);
  await installOggiFake(page);
  const fake = await installEventFake(page, {
    row: NUOTO_OGGI,
    ...options.event,
  });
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
  await page
    .locator("#contenuto a.riga-impegno")
    .filter({ hasText: "Nuoto Sofia" })
    .click();
  await expect(panel(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  return fake;
}

async function shot(page: Page, name: string) {
  await expect(panel(page)).toHaveCSS("opacity", "1");
  await expect(page).toHaveScreenshot(name);
}

const ready = (page: Page) =>
  expect(panel(page).getByTestId("impegno-riga-dove")).toBeVisible();

for (const [name, size, dark] of [
  ["1280", [1280, 800], false],
  ["1280-scuro", [1280, 800], true],
  ["1440", [1440, 900], false],
  ["1440-scuro", [1440, 900], true],
  ["1100", [1100, 800], false],
  ["1024", [1024, 768], false],
  ["900", [900, 700], false],
] as const) {
  test(`pannello: ${name}`, async ({ page }) => {
    await openPanel(page, { size: [size[0], size[1]], dark });
    await ready(page);
    await shot(page, `pannello-${name}.png`);
  });
}

test("pannello: in fondo al corpo", async ({ page }) => {
  await openPanel(page);
  await ready(page);
  await panel(page)
    .locator(".pannello__corpo")
    .evaluate((node) => node.scrollTo(0, node.scrollHeight));
  await shot(page, "pannello-fondo-1280.png");
});

test("pannello: caricamento", async ({ page }) => {
  const fake = await openPanel(page, { event: { reads: "slow" } });
  await expect(panel(page).getByTestId("impegno-scheletro")).toBeVisible();
  await shot(page, "pannello-caricamento-1280.png");
  fake.release();
});

test("pannello: errore", async ({ page }) => {
  await openPanel(page, { event: { reads: "error" } });
  await expect(
    panel(page).getByRole("button", { name: "Riprova" }),
  ).toBeVisible({ timeout: 20_000 });
  await shot(page, "pannello-errore-1280.png");
});

test("pannello: non c'è più", async ({ page }) => {
  await openPanel(page, { event: { reads: "missing" } });
  await expect(panel(page)).toContainText("Questo impegno non c'è più");
  await shot(page, "pannello-non-ce-piu-1280.png");
});

test("pannello: conferma di eliminazione", async ({ page }) => {
  await openPanel(page);
  await ready(page);
  await panel(page).getByRole("button", { name: "Elimina" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page.getByRole("alertdialog")).toHaveCSS("opacity", "1");
  await expect(page).toHaveScreenshot("pannello-elimina-1280.png");
});
