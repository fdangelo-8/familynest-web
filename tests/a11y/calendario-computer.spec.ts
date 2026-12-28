import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  dayPath,
  desktopOnly,
  expect,
  main,
  openComputer,
  panel,
  test,
  WEEK_PATH,
} from "../fixtures/calendario-computer";
import { buildSchoolNest } from "../visual/calendario-computer-helpers";

// Accessibility of the calendar on the computer (A4c #671, CA-33): axe, with no
// serious or critical violation, on every state of the page at the three widths
// of the specification, light and dark; keyboard on the menu and on the window.

desktopOnly();

const SIZES = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
] as const;

async function expectNoViolations(page: Page, state: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const found = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );
  expect(found, state).toEqual([]);
}

const event = (page: Page, name: RegExp) =>
  main(page).getByRole("link", { name }).first();
const whoButton = (page: Page) =>
  page.getByRole("button", { name: /^Chi vedo/ });
const send = (page: Page) =>
  page.getByRole("button", { name: "Manda la settimana" });

for (const scheme of ["light", "dark"] as const) {
  for (const size of SIZES) {
    const at = `${size.width} px, ${scheme}`;

    test.describe(at, () => {
      test.beforeEach(async ({ page }) => {
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
      });

      test(`axe: corsie, «Chi vedo» e pannello (${at})`, async ({
        page,
        baseURL,
        week,
      }) => {
        await openComputer(page, baseURL, week.nest, size);
        await expectNoViolations(page, "corsie");
        if (await whoButton(page).isVisible()) {
          await whoButton(page).click();
          await expect(page.getByRole("menu")).toBeVisible();
          await expectNoViolations(page, "menu «Chi vedo»");
          await page.keyboard.press("Escape");
          await expect(whoButton(page)).toBeFocused();
        }
        await event(page, /Riunione di progetto/).click();
        await expect(panel(page)).toBeVisible();
        await expectNoViolations(page, "pannello");
      });

      test(`axe: griglia, fumetto e finestra (${at})`, async ({
        page,
        baseURL,
        week,
      }) => {
        await openComputer(page, baseURL, week.nest, { ...size, lens: "io" });
        await expectNoViolations(page, "griglia");
        await event(page, /Commercialista/).focus();
        await expect(page.getByRole("tooltip")).toBeVisible();
        await expectNoViolations(page, "fumetto");
        await page.keyboard.press("Escape");

        await send(page).click();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toContainText("La settimana di Casa Bianchi");
        await expectNoViolations(page, "finestra del messaggio");
        // The focus never leaves the window.
        for (let i = 0; i < 8; i++) {
          await page.keyboard.press("Tab");
          expect(
            await dialog.evaluate((el) => el.contains(document.activeElement)),
          ).toBe(true);
        }
        await page.keyboard.press("Escape");
        await expect(send(page)).toBeFocused();
      });

      test(`axe: giorno (${at})`, async ({ page, baseURL, week }) => {
        await openComputer(page, baseURL, week.nest, {
          ...size,
          path: dayPath(10),
        });
        await expectNoViolations(page, "giorno");
      });
    });
  }
}

// #1104 CA-14: the Day with the two «Scuola» bands, at 1280 × 800.
for (const scheme of ["light", "dark"] as const) {
  test(`CA-14 (#1104): axe, giorno con la scuola, ${scheme}`, async ({
    page,
    baseURL,
  }) => {
    const { nest, cleanup } = await buildSchoolNest();
    try {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await openComputer(page, baseURL, nest, { path: dayPath(10) });
      await expect(main(page).locator(".fascia-scuola")).toHaveCount(2);
      await expectNoViolations(page, "giorno con la scuola");
    } finally {
      await cleanup();
    }
  });
}

test("axe: settimana vuota", async ({ page, baseURL, week }) => {
  await openComputer(page, baseURL, week.nest, {
    lens: "io",
    path: WEEK_PATH.replace("06-07", "06-21"),
  });
  await expect(page.getByText("Una settimana tutta libera")).toBeVisible();
  await expectNoViolations(page, "vuoto");
});
