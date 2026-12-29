import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  FIXED_NOW,
  OUTLOOK,
  linkBoth,
  openCalendars,
  putAccountIn,
  withUser,
} from "../fixtures/calendari-collegati-visuale";
import { setAspetto } from "../fixtures/tema";

// #1082: the action of a notice is a link inside the sentence. Seen in the
// /design-system gallery, light and dark, at 390 and 1280 px (the two
// projects). The real pages are covered by their own a11y specs.

// The one real notice whose action is a `<form>` inside the sentence.
test.describe("#1082: «Da ricollegare» in Calendari collegati", () => {
  test.use({
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    reducedMotion: "reduce",
  });
  test.describe.configure({ timeout: 120_000 });

  test("axe in chiaro e in scuro, link raggiungibile", async ({ page }) => {
    await page.clock.setFixedTime(FIXED_NOW);
    await withUser(page, async (ctx) => {
      await linkBoth(page, ctx);
      await putAccountIn(ctx, OUTLOOK.email, {
        status: "reconnect",
        failingMinutesAgo: 5,
      });
      await openCalendars(page, "linked");
      const again = page.getByRole("button", {
        name: "Collega di nuovo",
        exact: true,
      });
      await expect(again).toBeVisible();
      for (const theme of ["chiaro", "scuro"] as const) {
        await setAspetto(page, theme);
        const results = await new AxeBuilder({ page }).analyze();
        expect(
          results.violations.filter((v) =>
            ["serious", "critical"].includes(v.impact ?? ""),
          ),
          theme,
        ).toEqual([]);
      }
      await again.focus();
      await expect(again).toBeFocused();
    });
  });
});

for (const theme of ["chiaro", "scuro"] as const) {
  test.describe(`#1082: avvisi, tema ${theme}`, () => {
    test.use({ reducedMotion: "reduce" });

    test.beforeEach(async ({ page }) => {
      await page.goto("/design-system");
      await expect(page.locator("h1:visible").first()).toBeVisible();
      if (theme === "scuro") await setAspetto(page, "scuro");
      await page.evaluate(() => document.fonts.ready);
    });

    test("axe su tutti gli avvisi, senza violazioni gravi", async ({
      page,
    }) => {
      expect(await page.locator(".avviso:visible").count()).toBeGreaterThan(0);
      const results = await new AxeBuilder({ page })
        .include(".avviso")
        .analyze();
      expect(
        results.violations.filter((v) =>
          ["serious", "critical"].includes(v.impact ?? ""),
        ),
      ).toEqual([]);
    });

    test("tastiera: il link nella frase si raggiunge, con anello visibile", async ({
      page,
    }) => {
      const link = page.getByTestId("avviso-errore").locator(".btn-link");
      await link.focus();
      // Leave and come back with the keyboard, so `:focus-visible` applies.
      await page.keyboard.press("Shift+Tab");
      await expect(link).not.toBeFocused();
      await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      await expect(link).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("Tab");
      await expect(link).not.toBeFocused();
    });
  });
}
