import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";
import {
  FIXED_NOW as CHILD_NOW,
  childNest,
  editButton as childEditButton,
  editDialog as childEditDialog,
  openChild,
} from "../fixtures/figlio-visuale";
import {
  FIXED_NOW as CAL_NOW,
  linkBoth,
  openAccount,
  withUser,
} from "../fixtures/calendari-collegati-visuale";
import {
  NUOTO_DI_LAURA,
  NOW as EVENT_NOW,
  detailUrl,
  installEventFake,
} from "../fixtures/dettaglio-impegno-fake";
import { hasTestUser } from "../fixtures/visual-login";
import { signInAsCached } from "../fixtures/visual-login-cached";

// #785: the selectors «Chi è», «Chi lo vede» and «Chi vede questi impegni nel
// Nest» sit inside `.contenitore-selettore`: with text at 150-200% on a phone
// the items stack and no label is cut; at 100% and on a computer they stay on
// one row (40 px selector, 32 px items). Text size is set with CDP
// `Page.setFontSizes` (standard 32 = 200%, 24 = 150%) BEFORE the navigation.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});
test.describe.configure({ timeout: 120_000 });

type Zoom = 16 | 24 | 32;

async function setup(page: Page, fontPx: Zoom, width: 390 | 1280) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: fontPx } });
  await page.setViewportSize({ width, height: 844 });
}

type Geometry = {
  count: number;
  cut: string[];
  sameX: boolean;
  stacked: boolean;
  sameY: boolean;
  selectorHeight: number;
  itemHeights: number[];
  minHit: number[];
};

/** Measures the items of a selector group: cut labels, stacked or one row. */
async function geometry(group: Locator): Promise<Geometry> {
  return group.evaluate((root) => {
    const items = Array.from(root.querySelectorAll<HTMLElement>("button"));
    const rects = items.map((i) => i.getBoundingClientRect());
    const cut = items
      .filter((i) => i.scrollWidth > i.clientWidth)
      .map((i) => i.textContent ?? "");
    const stacked = rects.every(
      (r, n) => n === 0 || r.top >= rects[n - 1]!.bottom - 1,
    );
    return {
      count: items.length,
      cut,
      sameX: rects.every((r) => Math.abs(r.left - rects[0]!.left) <= 1),
      stacked,
      sameY: rects.every((r) => Math.abs(r.top - rects[0]!.top) <= 1),
      selectorHeight: root.getBoundingClientRect().height,
      itemHeights: rects.map((r) => r.height),
      minHit: rects.map((r) => r.height),
    };
  });
}

async function noSideScroll(page: Page, dialog: Locator) {
  const widths = await dialog.evaluate((el) => ({
    dialog: el.scrollWidth <= el.clientWidth,
    page:
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  }));
  expect(widths).toEqual({ dialog: true, page: true });
  void page;
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

/** What the group must look like for each size. */
async function expectLayout(
  page: Page,
  dialog: Locator,
  group: Locator,
  mode: "stacked" | "row",
  count = 3,
) {
  const g = await geometry(group);
  expect(g.count).toBe(count);
  expect(g.cut).toEqual([]);
  if (mode === "stacked") {
    expect(g.stacked).toBe(true);
    expect(g.sameX).toBe(true);
    for (const h of g.minHit) expect(h).toBeGreaterThanOrEqual(43.5);
    await noSideScroll(page, dialog);
  } else {
    expect(g.sameY).toBe(true);
  }
}

async function expectHundred(group: Locator) {
  const g = await geometry(group);
  expect(g.sameY).toBe(true);
  expect(g.selectorHeight).toBeLessThanOrEqual(40.5);
  for (const h of g.itemHeights) expect(h).toBeLessThanOrEqual(32.5);
}

const SIZES: Array<{
  name: string;
  font: Zoom;
  width: 390 | 1280;
  mode: "stacked" | "row" | "hundred";
}> = [
  { name: "390 px, 200%", font: 32, width: 390, mode: "stacked" },
  { name: "390 px, 150%", font: 24, width: 390, mode: "row" },
  { name: "1280 px, 200%", font: 32, width: 1280, mode: "row" },
  { name: "390 px, 100%", font: 16, width: 390, mode: "hundred" },
  { name: "1280 px, 100%", font: 16, width: 1280, mode: "hundred" },
];

async function check(
  page: Page,
  size: (typeof SIZES)[number],
  dialog: Locator,
  group: Locator,
) {
  if (size.mode === "hundred") {
    await expectHundred(group);
  } else if (size.name === "390 px, 150%") {
    // At 150% the items may stack or not: they are never cut.
    expect((await geometry(group)).cut).toEqual([]);
  } else {
    await expectLayout(page, dialog, group, size.mode);
  }
}

test.describe("selettori con testo ingrandito (#785)", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "larghezza impostata dal test",
    );
  });

  // CA-1: MemberSheet, on the gallery page (no data needed).
  for (const size of SIZES) {
    test(`CA-1: «Chi è» di MemberSheet, ${size.name}`, async ({ page }) => {
      await setup(page, size.font, size.width);
      await page.goto("/design-system/membri");
      await page.getByRole("button", { name: "Modifica Sofia" }).click();
      const dialog = page.getByRole("dialog", { name: "Modifica Sofia" });
      await expect(dialog).toBeVisible();
      await waitForAnimationsToEnd(page);
      const group = dialog.getByRole("group", { name: "Chi è", exact: true });
      await check(page, size, dialog, group);
      if (size.name === "390 px, 200%") await axe(page);
    });
  }

  test.describe("con un utente usa e getta", () => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);

    let user: ThrowawayUser | null = null;
    test.afterEach(async () => {
      await user?.remove();
      user = null;
    });

    // CA-2: the sheet of the child no longer has «Chi è» (A14, #547): the
    // choice of ChildSheet is «Giorni» in the sheet «Orario».
    for (const size of SIZES) {
      test(`CA-2: «Giorni» di ChildSheet, ${size.name}`, async ({ page }) => {
        await page.clock.setFixedTime(CHILD_NOW);
        await setup(page, size.font, size.width);
        const nest = await childNest(page, "complete");
        user = nest.user;
        await openChild(page, nest.childId);
        await childEditButton(page).click();
        await expect(childEditDialog(page)).toBeVisible();
        await waitForAnimationsToEnd(page);
        await page.getByTestId("figlio-orario").click();
        const dialog = page.getByTestId("figlio-orario-foglio");
        await expect(dialog).toBeVisible();
        const group = dialog.getByRole("radiogroup", {
          name: "Giorni",
          exact: true,
        });
        await expect(group).toBeVisible();
        // Two cards (not a segmented selector): none cut, no side scroll.
        const geo = await geometry(group);
        expect(geo.count).toBe(2);
        expect(geo.cut).toEqual([]);
        for (const h of geo.minHit) expect(h).toBeGreaterThanOrEqual(43.5);
        await noSideScroll(page, dialog);
        if (size.name === "390 px, 200%") {
          await expect(
            group.getByRole("radio", { name: /Dal lunedì al venerdì/ }),
          ).toBeVisible();
          await axe(page);
        }
      });
    }
  });

  // CA-3: the two segments of the page of an account (A12, #545; the sheet of a
  // calendar is gone). `.selettore--vista` has its own height: only that no
  // label is cut and nothing scrolls sideways.
  test.describe("calendari collegati", () => {
    for (const size of SIZES) {
      test(`CA-3: «Come si vede», ${size.name}`, async ({ page }) => {
        await page.clock.setFixedTime(CAL_NOW);
        await setup(page, size.font, size.width);
        await withUser(page, async (ctx) => {
          await linkBoth(page, ctx);
          await openAccount(page, "Outlook");
          await waitForAnimationsToEnd(page);
          const group = page.getByRole("group", {
            name: "Come si vede «Lavoro»",
            exact: true,
          });
          const measured = await geometry(group);
          expect(measured.count).toBe(2);
          expect(measured.cut).toEqual([]);
          await noSideScroll(page, page.getByRole("main"));
          if (size.name === "390 px, 200%") {
            const title = group.getByRole("button", { name: "Con il titolo" });
            await title.click();
            await expect(title).toHaveAttribute("aria-pressed", "true");
            await axe(page);
          }
        });
      });
    }
  });

  // CA-4, CA-11: EventFormFields in «Modifica l'impegno».
  test.describe("modifica dell'impegno", () => {
    test.beforeEach(async ({ context, baseURL }) => {
      test.skip(!hasTestUser("A"), "TEST_USER_A_* non impostati");
      const signedIn = await signInAsCached(context, baseURL!, "A");
      test.skip(!signedIn, "utente di test A non ancora creato (#55)");
    });

    for (const size of SIZES) {
      test(`CA-4: «Chi lo vede», ${size.name}`, async ({ page }) => {
        await page.clock.install({ time: EVENT_NOW });
        await setup(page, size.font, size.width);
        await installEventFake(page, {});
        await page.goto(detailUrl("2026-11-18"));
        await expect(page.getByTestId("impegno-dettaglio")).toBeVisible({
          timeout: 20_000,
        });
        await page
          .getByRole("button", { name: "Modifica", exact: true })
          .click();
        const dialog = page.getByRole("dialog", {
          name: "Modifica l'impegno",
          exact: true,
        });
        await expect(dialog).toBeVisible();
        await waitForAnimationsToEnd(page);
        const group = dialog.getByRole("group", {
          name: "Chi lo vede",
          exact: true,
        });
        await check(page, size, dialog, group);
        if (size.name === "390 px, 200%") {
          // Every icon stays inside its item.
          const outside = await group.evaluate(
            (root) =>
              Array.from(root.querySelectorAll("button")).filter((b) => {
                const box = b.getBoundingClientRect();
                return Array.from(b.querySelectorAll("svg")).some((s) => {
                  const r = s.getBoundingClientRect();
                  // On a phone the sheet hides the icons (display: none).
                  if (r.width === 0) return false;
                  return r.left < box.left - 1 || r.right > box.right + 1;
                });
              }).length,
          );
          expect(outside).toBe(0);
          await group.getByRole("button", { name: "Tutti" }).click();
          await expect(
            group.getByRole("button", { name: "Tutti" }),
          ).toHaveAttribute("aria-pressed", "true");
          await axe(page);
        }
      });
    }

    test("CA-11: scelta bloccata, voci impilate e disabilitate", async ({
      page,
    }) => {
      await page.clock.install({ time: EVENT_NOW });
      await setup(page, 32, 390);
      await installEventFake(page, { row: NUOTO_DI_LAURA });
      await page.goto(detailUrl("2026-11-18"));
      await expect(page.getByTestId("impegno-dettaglio")).toBeVisible({
        timeout: 20_000,
      });
      const edit = page.getByRole("button", { name: "Modifica", exact: true });
      test.skip((await edit.count()) === 0, "impegno non modificabile");
      await edit.click();
      const dialog = page.getByRole("dialog", {
        name: "Modifica l'impegno",
        exact: true,
      });
      await waitForAnimationsToEnd(page);
      const group = dialog.getByRole("group", { name: "Chi lo vede" });
      await expectLayout(page, dialog, group, "stacked");
    });
  });

  // CA-9: /accesso at 200%. Since #553 it has no «Entra» / «Registrati»
  // selector: what is left to check is that nothing runs out of the page.
  for (const width of [390, 1280] as const) {
    test(`CA-9: /accesso a ${width} px con testo al 200%`, async ({ page }) => {
      await setup(page, 32, width);
      await page.goto("/accesso");
      await expect(page.getByLabel("La tua mail")).toBeVisible();
      await expect(page.locator(".selettore")).toHaveCount(0);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true);
    });
  }
});
