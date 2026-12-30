import { expect, test } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";

// F7a, installable app (#148; boards `mn1-41`, `mn1-42`,
// `web-da-telefono/11`, `ritocchi-p6/rt1-24`): the two forms of «Senza rete»
// at 390 and 1280 px and the two sheets of the invite (phone only), light and
// dark. Gallery pages: no user, no data, fixed date.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

for (const scheme of ["light", "dark"] as const) {
  test.describe(`aspetto ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    for (const form of ["senza-rete", "senza-rete-installata"]) {
      test(form, async ({ page }) => {
        await page.goto(`/design-system/pagine-sistema/${form}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.mouse.move(0, 0);
        await expect(page).toHaveScreenshot(`${form}-${scheme}.png`, {
          fullPage: true,
        });
      });
    }

    test.describe("invito", () => {
      test.use({ hasTouch: true, isMobile: true });
      test.skip(({ viewport }) => viewport!.width > 899, "Solo sul telefono");

      for (const variant of ["Android", "iPhone"]) {
        test(`invito ${variant}`, async ({ page }) => {
          await page.goto("/design-system?app-installabile=1");
          // A tap, so the X has no keyboard ring (as on the boards)
          await page.getByRole("button", { name: `Invito ${variant}` }).click();
          const dialog = page.getByRole("dialog", {
            name: "Tieni FamilyNest sulla Home",
          });
          await expect(dialog).toBeVisible();
          // The gallery under the veil must not reach the rounded corners
          await page.addStyleTag({
            content: "main { visibility: hidden }",
          });
          await page.evaluate(() => document.fonts.ready);
          await waitForAnimationsToEnd(page);
          await page.mouse.move(0, 0);
          await expect(dialog).toHaveScreenshot(
            `invito-${variant.toLowerCase()}-${scheme}.png`,
          );
        });
      }
    });
  });
}
