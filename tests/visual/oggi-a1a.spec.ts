import { expect, test, type Page } from "@playwright/test";

// A1a shared pieces (#820, for #534): the section #oggi-a1a of the gallery,
// one screenshot per piece, in the light and in the dark theme, at 390 and
// 1280 px (projects mobile and desktop) and the computer form at 1440 px.
// The page is public and static: no sign-in and no fake network needed.
// Pieces are shot one by one, not the whole section: the captions of the
// gallery are longer than 40 characters and would change the height between
// two shots (PR #732).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

type Scheme = "light" | "dark";

async function open(page: Page, scheme: Scheme, width?: number) {
  await page.clock.setFixedTime(new Date("2026-10-20T15:52:00+02:00"));
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  if (width) await page.setViewportSize({ width, height: 900 });
  await page.goto("/design-system?oggi-a1a=1");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("#oggi-a1a")).toBeVisible();
  await page.mouse.move(0, 0);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`tema ${scheme}`, () => {
    test("cima e conti", async ({ page }) => {
      await open(page, scheme);
      await expect(
        page.getByTestId("ds-conti").first().locator("xpath=../.."),
      ).toHaveScreenshot(`oggi-a1a-cima-conti-${scheme}.png`);
    });

    test("conti a zero", async ({ page }) => {
      await open(page, scheme);
      await expect(page.getByTestId("ds-conti-zero")).toHaveScreenshot(
        `oggi-a1a-conti-zero-${scheme}.png`,
      );
    });

    test("giornata con «adesso»", async ({ page }) => {
      await open(page, scheme);
      await expect(
        page.getByTestId("ds-oggi-riga-1").locator("xpath=.."),
      ).toHaveScreenshot(`oggi-a1a-giornata-${scheme}.png`);
    });

    test("giornata libera", async ({ page }) => {
      await open(page, scheme);
      await expect(page.getByTestId("ds-giornata-vuota")).toHaveScreenshot(
        `oggi-a1a-giornata-vuota-${scheme}.png`,
      );
    });

    test("Domani", async ({ page }) => {
      await open(page, scheme);
      await expect(page.getByTestId("ds-domani")).toHaveScreenshot(
        `oggi-a1a-domani-${scheme}.png`,
      );
    });

    test("I prossimi giorni", async ({ page }) => {
      await open(page, scheme);
      await expect(page.getByTestId("ds-prossimi-giorni")).toHaveScreenshot(
        `oggi-a1a-prossimi-giorni-${scheme}.png`,
      );
    });

    test("fascia e colonne", async ({ page }) => {
      await open(page, scheme);
      await expect(page.getByTestId("ds-fascia-oggi")).toHaveScreenshot(
        `oggi-a1a-fascia-${scheme}.png`,
      );
    });
  });
}

// The computer form at 1440 px: three columns, the light «+» of the day.
// Only in the desktop project: the mobile one has no 1440 px form.
test("fascia e colonne a 1440 px", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "solo computer");
  await open(page, "light", 1440);
  await expect(page.getByTestId("ds-fascia-oggi")).toHaveScreenshot(
    "oggi-a1a-fascia-1440.png",
  );
});

test("«+» leggero della giornata sul computer", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "solo computer");
  for (const width of [1280, 1440]) {
    await open(page, "light", width);
    const plus = page
      .getByTestId("ds-fascia-oggi")
      .getByRole("link", { name: "Nuovo impegno" });
    await expect(plus).toHaveScreenshot(`oggi-a1a-piu-${width}.png`);
  }
});
