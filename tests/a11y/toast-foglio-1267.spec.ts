import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  FIXED_NOW,
  answerConsent,
  connectFromEmptyState,
  openCalendars,
  withUser,
} from "../fixtures/calendari-collegati-visuale";
import { setAspetto } from "../fixtures/tema";

// #1267: on the phone a toast without a button closes when a sheet opens, so
// it does not cover its rows; the toast with «Annulla» and the computer shape
// do not change. Here: axe in light and dark, the focus on opening, and that
// nothing lies over the controls. The mouse rests on the toast, which stops its
// countdown, so only the sheet can close it: the page is driven by keyboard.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.describe.configure({ timeout: 120_000 });

async function expectNoBlockingViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

/** Nothing lies over the control: its centre and its foot hit it. */
async function expectUncovered(target: Locator) {
  await expect
    .poll(
      () =>
        target.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const x = box.left + box.width / 2;
          return [box.top + box.height / 2, box.bottom - 2].every((y) =>
            el.contains(document.elementFromPoint(x, y)),
          );
        }),
      { message: String(target) },
    )
    .toBe(true);
}

test.describe("Calendari collegati: il foglio «Collega»", () => {
  test("toast senza pulsante: axe chiaro e scuro, fuoco sul primo «Collega», righe libere", async ({
    page,
  }, testInfo) => {
    const phone = testInfo.project.name === "mobile";
    await page.clock.setFixedTime(FIXED_NOW);
    await withUser(page, async () => {
      await openCalendars(page, "empty");
      await connectFromEmptyState(page, "Outlook");
      await answerConsent(page);
      const toast = page.getByTestId("toast");
      await expect(toast).toContainText("collegato");
      await toast.hover();
      await page.getByRole("link", { name: "Indietro", exact: true }).focus();
      await page.keyboard.press("Enter");
      const add = page.getByRole("button", {
        name: "Collega un altro calendario",
      });
      await expect(
        page.getByRole("link", { name: /^Outlook di / }),
      ).toBeVisible();
      await expect(toast).toContainText("collegato");

      const sheet = page.getByRole("dialog", {
        name: "Collega un altro calendario",
      });
      await expect(async () => {
        if (!(await sheet.isVisible())) {
          await add.focus();
          await page.keyboard.press("Enter");
        }
        await expect(sheet).toBeVisible({ timeout: 3000 });
      }).toPass({ timeout: 30_000 });
      await waitForAnimationsToEnd(page);
      const rows = ["Google Calendar", "Outlook", "iCloud"].map((service) =>
        sheet.getByRole("button", { name: `Collega ${service}`, exact: true }),
      );
      await expect(rows[0]!).toBeFocused();
      // On the computer the window of the «+» leaves the toast where it was.
      await expect(toast).toHaveCount(phone ? 0 : 1);
      for (const row of rows) await expectUncovered(row);

      for (const theme of ["chiaro", "scuro"] as const) {
        await setAspetto(page, theme);
        await expectNoBlockingViolations(page);
      }

      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(add).toBeFocused();
      // It does not come back once the sheet is gone.
      await expect(toast).toHaveCount(phone ? 0 : 1);
    });
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`toast con «Annulla» sopra il foglio: resta leggibile, ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/design-system");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("h1")).toHaveText("Design system");

    const toast = page.getByTestId("toast");
    const undo = toast.getByRole("button", { name: "Annulla", exact: true });
    const trigger = page.getByTestId("toast-mostra-tastiera");
    await expect(async () => {
      await trigger.click();
      await expect(undo).toBeVisible({ timeout: 1000 });
    }).toPass();
    await toast.hover();

    // The toast may lie over the button that opens the sheet.
    await page.getByTestId("foglio-apri").dispatchEvent("click");
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await waitForAnimationsToEnd(page);

    await expect(undo).toBeVisible();
    await expectUncovered(undo);
    // The focus is in the sheet, not on the toast.
    expect(
      await sheet.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
    await expectNoBlockingViolations(page);
  });
}
