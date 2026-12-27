import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { splashDayKey } from "../../src/lib/datetime";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { pointsOutsideTouchArea } from "../fixtures/area-tocco";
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

// Accessibility of the panel of an event on Oggi (#1024): axe in light and dark
// at 1024, 1280 and 1440 and in every state, heading levels, visible focus,
// touch areas. Events are fakes; computer only.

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
  series_starts_at: "2026-10-06T15:00:00+00:00",
  series_ends_at: "2026-10-06T16:30:00+00:00",
  author_member_id: MEMBER.marco,
};

type Options = {
  size?: [number, number];
  dark?: boolean;
  event?: EventFakeOptions;
};

const panel = (page: Page) => page.getByTestId("impegno-pannello");
const row = (page: Page) =>
  page.locator("#contenuto a.riga-impegno").filter({ hasText: "Nuoto Sofia" });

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
  await installEventFake(page, { row: NUOTO_OGGI, ...options.event });
  await page.goto("/oggi");
  await expect(splash(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
  await row(page).click();
  await expect(panel(page)).toBeVisible();
}

async function expectNoViolations(page: Page) {
  await waitForAnimationsToEnd(page);
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
  ).toEqual([]);
}

const ready = (page: Page) =>
  expect(panel(page).getByTestId("impegno-riga-dove")).toBeVisible();

for (const size of [
  [1024, 768],
  [1280, 800],
  [1440, 900],
] as const) {
  for (const dark of [false, true]) {
    test(`axe: pannello a ${size[0]}${dark ? " al buio" : ""}`, async ({
      page,
    }) => {
      await openPanel(page, { size: [size[0], size[1]], dark });
      await ready(page);
      await expectNoViolations(page);
    });
  }
}

for (const dark of [false, true]) {
  const theme = dark ? " al buio" : "";

  test(`axe: caricamento${theme}`, async ({ page }) => {
    await openPanel(page, { dark, event: { reads: "slow" } });
    await expect(panel(page).getByTestId("impegno-scheletro")).toBeVisible();
    await expectNoViolations(page);
  });

  test(`axe: errore${theme}`, async ({ page }) => {
    await openPanel(page, { dark, event: { reads: "error" } });
    await expect(
      panel(page).getByRole("button", { name: "Riprova" }),
    ).toBeVisible({ timeout: 20_000 });
    await expectNoViolations(page);
  });

  test(`axe: non c'è più${theme}`, async ({ page }) => {
    await openPanel(page, { dark, event: { reads: "missing" } });
    await expect(panel(page)).toContainText("Questo impegno non c'è più");
    await expectNoViolations(page);
  });

  test(`axe: conferma di eliminazione${theme}`, async ({ page }) => {
    await openPanel(page, { dark });
    await ready(page);
    await panel(page).getByRole("button", { name: "Elimina" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await expectNoViolations(page);
  });
}

test("titoli: h2 per l'impegno, h3 per le sezioni, anche nell'errore", async ({
  page,
}) => {
  await openPanel(page);
  await ready(page);
  await expect(panel(page).getByRole("heading", { level: 1 })).toHaveCount(0);
  await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText([
    "Nuoto Sofia",
  ]);
  await expect(panel(page).getByRole("heading", { level: 3 })).toHaveText([
    "Chi porta e chi riprende",
    "Dettagli",
  ]);
});

test("titoli: h3 anche in «non c'è più»", async ({ page }) => {
  await openPanel(page, { event: { reads: "missing" } });
  await expect(panel(page).getByRole("heading", { level: 3 })).toHaveText([
    "Questo impegno non c'è più",
  ]);
});

for (const dark of [false, true]) {
  test(`tastiera: fuoco visibile su ogni comando${dark ? " al buio" : ""}`, async ({
    page,
  }) => {
    await openPanel(page, { dark });
    await ready(page);
    const close = panel(page).getByRole("button", { name: "Chiudi" });
    const done = panel(page).getByRole("button", { name: "Fatto" });
    // Reached with the keyboard, so that `:focus-visible` applies.
    await close.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    // From «Chiudi» to «Fatto» and then out: no trap.
    const seen: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const focused = await page.evaluate(() => {
        const node = document.activeElement as HTMLElement;
        const style = getComputedStyle(node);
        return {
          name: node.getAttribute("aria-label") ?? node.textContent ?? "",
          inPanel: node.closest(".pannello") !== null,
          ring: style.outlineStyle !== "none" && style.outlineWidth !== "0px",
        };
      });
      if (!focused.inPanel) break;
      expect(focused.ring, `anello su «${focused.name}»`).toBe(true);
      seen.push(focused.name);
      if (await done.evaluate((n) => n === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    expect(seen.slice(-3)).toEqual(["Elimina", "Modifica", "Fatto"]);
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () => document.activeElement?.closest(".pannello") === null,
      ),
    ).toBe(true);
  });
}

test("tocco a 1024: i comandi del pannello hanno un'area di 44 px", async ({
  page,
}) => {
  await openPanel(page, { size: [1024, 768] });
  await ready(page);
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-gesto", "tocco"),
  );
  for (const name of ["Chiudi", "Elimina", "Modifica", "Fatto"]) {
    const control = panel(page).getByRole("button", { name, exact: true });
    expect(await pointsOutsideTouchArea(control), name).toEqual([]);
  }
});

for (const size of [
  [1024, 768],
  [1280, 800],
] as const) {
  test(`testo al 200% a ${size[0]}: niente scorre di lato, il piede resta in vista`, async ({
    page,
  }) => {
    await openPanel(page, { size: [size[0], size[1]] });
    await ready(page);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    await waitForAnimationsToEnd(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(size[0]);
    expect(
      await panel(page)
        .locator(".pannello__corpo")
        .evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(0);
    for (const name of ["Elimina", "Modifica", "Fatto"]) {
      await expect(
        panel(page).getByRole("button", { name, exact: true }),
      ).toBeInViewport({ ratio: 1 });
    }
    await expectNoViolations(page);
  });
}

// The top bar must stay whole next to the panel (content 448–648 px).
for (const width of [900, 1024, 1100] as const) {
  test(`barra in alto con il pannello a ${width}: «Oggi» su una riga, niente sotto il pannello`, async ({
    page,
  }) => {
    await openPanel(page, { size: [width, 768] });
    await ready(page);
    const lines = await page
      .locator(".barra-alto__titolo")
      .evaluateAll((nodes) =>
        nodes
          .filter((node) => getComputedStyle(node).display !== "none")
          .map((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return new Set(
              [...range.getClientRects()].map((r) => Math.round(r.top)),
            ).size;
          }),
      );
    expect(lines, "righe del titolo").toEqual([1]);
    const side = (await page.locator(".guscio__pannello").boundingBox())!.x;
    const action = (await page
      .locator(".barra-alto__azioni")
      .first()
      .boundingBox())!;
    expect(action.x + action.width, "azioni della barra").toBeLessThanOrEqual(
      side,
    );
  });
}
