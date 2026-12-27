import { expect, test, type Page } from "@playwright/test";

// F6 (#507): the scene of Oggi, its skeleton (`og1-12`) and the slow notice,
// on the gallery section `?scena-oggi=1`, one picture per piece. Static page,
// pinned clock, reduced motion (the skeleton does not pulse).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function open(page: Page, scheme: "light" | "dark") {
  await page.clock.setFixedTime(new Date("2026-11-18T15:52:00+01:00"));
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await page.goto("/design-system?scena-oggi=1");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByTestId("ds-rete-lenta")).toBeVisible();
  await page.mouse.move(0, 0);
}

// In the dark theme every moment shows the night: one picture is enough
const PIECES = {
  light: [
    "ds-scena-mattina",
    "ds-scena-pomeriggio",
    "ds-scena-sera",
    "ds-scena-notte",
    "ds-scena-largo",
    "ds-rete-lenta",
    "ds-oggi-scheletro",
  ],
  dark: [
    "ds-scena-notte",
    "ds-scena-largo",
    "ds-rete-lenta",
    "ds-oggi-scheletro",
  ],
} as const;

for (const scheme of ["light", "dark"] as const) {
  test.describe(`tema ${scheme}`, () => {
    for (const testId of PIECES[scheme]) {
      test(testId, async ({ page }) => {
        await open(page, scheme);
        await expect(page.getByTestId(testId)).toHaveScreenshot(
          `${testId.replace("ds-", "")}-${scheme}.png`,
        );
      });
    }

    test("scena larga sul tablet", async ({ page }, info) => {
      test.skip(info.project.name !== "mobile", "una finestra sua, 768");
      await page.setViewportSize({ width: 768, height: 1024 });
      await open(page, scheme);
      await expect(page.getByTestId("ds-scena-largo")).toHaveScreenshot(
        `scena-largo-tablet-${scheme}.png`,
      );
    });
  });
}
