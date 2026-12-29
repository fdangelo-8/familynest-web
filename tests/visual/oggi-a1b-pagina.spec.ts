import { expect, test, type Page } from "@playwright/test";
import { oggiNow } from "../fixtures/oggi-visuale";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";
import {
  installHome,
  LAYOUT_PERSONALIZE,
  type HomeOptions,
} from "./oggi-a1b-helpers";
import { statusMessages } from "../fixtures/status";

// Oggi A1b (#1001, spec #534 §2, §3, §5; PNG og1-14, og1-15, og1-16): the boxes
// of the house in Oggi («Le mie cose» / «Da fare in casa», «Spesa»,
// «Scadenze»), «Personalizza Oggi» and the sheet of the size, at 390 and 1280
// px (projects), in the light and in the dark theme; Oggi also at 1040 px
// (one column, #534 «900–1279») and 1440 px (three columns), computer only.
// The data comes from the fake of oggi-a1b-helpers.ts: nothing is written to
// the database. Sign-in, the Nest and its members are real (test user A). The
// clock is fixed on Tuesday 20 October 2026, 15:52 (Rome). The references are
// generated in the CI container (workflow visual-baseline).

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

type Scheme = "light" | "dark";

async function openOggi(
  page: Page,
  scheme: Scheme,
  options: HomeOptions = {},
  lens: "io" | "nest" = "io",
  width?: number,
) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  if (width) await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(oggiNow("normale"));
  // The lens is kept in the session (the lens of the sidebar at 1040 px is not
  // a button of the page).
  await page.addInitScript((value) => {
    if (!window.sessionStorage.getItem("familynest.lens")) {
      window.sessionStorage.setItem("familynest.lens", value);
    }
  }, lens);
  await installHome(page, options);
  await page.goto("/oggi");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
  await page.evaluate(() => document.fonts.ready);
}

async function openPersonalize(
  page: Page,
  scheme: Scheme,
  options: HomeOptions = {},
) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await page.clock.setFixedTime(oggiNow("normale"));
  await installHome(page, { ...options, withoutMembers: true });
  await page.goto("/oggi/personalizza");
  await expect(
    page.getByRole("heading", { level: 1, name: "Personalizza Oggi" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("region", { name: /^In Oggi/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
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

const tile = (page: Page, title: string) =>
  page
    .getByRole("region", { name: new RegExp(`^${title}( |$)`) })
    .locator("visible=true")
    .first();

for (const scheme of ["light", "dark"] as const) {
  test.describe(`tema ${scheme}`, () => {
    test("Oggi: riquadri, lente «Io»", async ({ page }) => {
      await openOggi(page, scheme);
      await expect(tile(page, "Spesa")).toBeVisible();
      await expect(tile(page, "Le mie cose")).toBeVisible();
      await shoot(page, `oggi-io-${scheme}.png`);
    });

    test("Oggi: riquadri, lente «Nest»", async ({ page }) => {
      await openOggi(page, scheme, {}, "nest");
      await expect(tile(page, "Da fare in casa")).toBeVisible();
      await shoot(page, `oggi-nest-${scheme}.png`);
    });

    test("Oggi: «Scadenze» solo il conto", async ({ page }) => {
      await openOggi(page, scheme, { layout: LAYOUT_PERSONALIZE });
      await expect(
        page
          .getByRole("link", { name: "Scadenze · 2", exact: true })
          .locator("visible=true")
          .first(),
      ).toBeVisible();
      await shoot(page, `oggi-solo-conto-${scheme}.png`);
    });

    // #534 §5 (requisito): a box without rows is not there; the graphic
    // specification §3 draws the «Vuoti» box instead (open question).
    test("Oggi: senza righe nei riquadri", async ({ page }) => {
      await openOggi(page, scheme, { empty: true });
      await expect(page.locator("[data-tile]")).toHaveCount(0);
      await expect(
        page
          .getByRole("link", { name: "Personalizza Oggi", exact: true })
          .locator("visible=true"),
      ).toBeVisible();
      await shoot(page, `oggi-riquadri-vuoti-${scheme}.png`);
    });

    // The dimmed done row is pending the shared request #1023 (contrast and
    // touch area of the text of the rows): the reference is taken with the
    // shared styles of the branch and changes with #1023.
    test("Oggi: riga spuntata con il messaggio «Annulla»", async ({ page }) => {
      await openOggi(page, scheme, { holdChecks: true });
      await page
        .getByRole("checkbox", {
          name: "Segna fatto: Chiamare l'idraulico",
          exact: true,
        })
        .locator("visible=true")
        .click();
      await expect(
        statusMessages(page).filter({ hasText: "Fatto:" }),
      ).toBeVisible();
      await shoot(page, `oggi-riga-spuntata-${scheme}.png`);
    });

    test("Personalizza Oggi", async ({ page }) => {
      await openPersonalize(page, scheme, { layout: LAYOUT_PERSONALIZE });
      await shoot(page, `personalizza-${scheme}.png`);
    });

    test("Personalizza Oggi: un riquadro non in Oggi", async ({ page }) => {
      await openPersonalize(page, scheme, {
        layout: [
          { tile: "day" },
          { tile: "my_things" },
          { tile: "deadlines", size: "count_only" },
          { tile: "shopping", enabled: false },
        ],
      });
      await expect(
        page.getByRole("region", { name: /^Non in Oggi/ }),
      ).toBeVisible();
      await shoot(page, `personalizza-non-in-oggi-${scheme}.png`);
    });

    test("Personalizza Oggi: foglio della misura", async ({ page }) => {
      await openPersonalize(page, scheme, { layout: LAYOUT_PERSONALIZE });
      await page
        .getByRole("button", {
          name: "Misura di Scadenze: Solo il conto",
          exact: true,
        })
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(`personalizza-misura-${scheme}.png`);
    });
  });
}

// The computer widths of #534 §2: 1040 px (one column, small scene) and 1440
// px (three columns). 1280 px is the desktop project of every test above.
for (const width of [1040, 1440]) {
  test(`Oggi: riquadri a ${width} px, lente «Nest»`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "solo computer");
    await openOggi(page, "light", {}, "nest", width);
    await expect(tile(page, "Da fare in casa")).toBeVisible();
    await shoot(page, `oggi-nest-${width}.png`);
  });
}
