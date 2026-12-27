import { expect, test, type Page } from "@playwright/test";

// A1b shared pieces (#1002, for #534): the section #oggi-a1b of the gallery,
// one screenshot per piece, in the light and in the dark theme, at 390 and
// 1280 px (projects mobile and desktop). The page is public and static: no
// sign-in and no fake network needed. Pieces are shot one by one, not the
// whole section: the captions of the gallery are longer than 40 characters
// and would change the height between two shots (PR #732).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

type Scheme = "light" | "dark";

async function open(page: Page, scheme: Scheme) {
  await page.clock.setFixedTime(new Date("2026-10-20T15:52:00+02:00"));
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await page.goto("/design-system?oggi-a1b=1");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("#oggi-a1b")).toBeVisible();
  await page.mouse.move(0, 0);
}

const PIECES = [
  ["riquadro esteso", "ds-riquadro-spesa", "riquadro-esteso"],
  ["riquadro scadenze", "ds-riquadro-scadenze", "riquadro-scadenze"],
  ["riquadro solo il conto", "ds-riquadro-solo-conto", "riquadro-solo-conto"],
  ["Personalizza, In Oggi", "ds-gruppo-in-oggi", "personalizza-in-oggi"],
  [
    "Personalizza, Non in Oggi",
    "ds-gruppo-non-in-oggi",
    "personalizza-non-in-oggi",
  ],
] as const;

for (const scheme of ["light", "dark"] as const) {
  test.describe(`tema ${scheme}`, () => {
    for (const [title, testId, file] of PIECES) {
      test(title, async ({ page }) => {
        await open(page, scheme);
        await expect(page.getByTestId(testId)).toHaveScreenshot(
          `oggi-a1b-${file}-${scheme}.png`,
        );
      });
    }
  });
}
