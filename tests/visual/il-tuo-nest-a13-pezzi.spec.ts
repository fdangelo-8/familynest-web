import { expect, test, type Page } from "@playwright/test";

// Shared pieces for A13 · Il tuo Nest (#797): the new gallery examples at 390
// and 1280 px (projects mobile and desktop). Clock fixed, motion off.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const FIXED_NOW = new Date("2026-10-20T15:00:00+02:00");

async function openGallery(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.goto("/design-system");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1")).toHaveText("Design system");
  await page.waitForFunction(() =>
    Array.from(document.images).every(
      (img) => img.complete && img.naturalWidth > 0,
    ),
  );
}

const EXAMPLES: ReadonlyArray<readonly [string, string]> = [
  ["ds-nest-a13", "nest-gruppo-invito.png"],
  ["ds-invito-messaggio", "invito-messaggio.png"],
];

test.describe("esempi della galleria A13", () => {
  test.beforeEach(async ({ page }) => {
    await openGallery(page);
  });

  for (const [testId, file] of EXAMPLES) {
    test(`esempio ${testId}`, async ({ page }) => {
      const example = page.getByTestId(testId);
      await example.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      await expect(example).toHaveScreenshot(file);
    });
  }

  test("barra da computer con «Invita una persona»", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "la barra c'è da 900 px");
    const bar = page.getByTestId("ds-barra-invita");
    await bar.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect(bar).toHaveScreenshot("barra-invita.png");
  });

  test("barra da computer, riga a scheletro (#876)", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "la barra c'è da 900 px");
    const bar = page.getByTestId("ds-barra-sottotitolo-caricamento");
    await bar.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect(bar).toHaveScreenshot("barra-sottotitolo-caricamento.png");
  });

  test("barra da computer a 1100 px: «Cerca» si stringe (#876)", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "la barra c'è da 900 px");
    await page.setViewportSize({ width: 1100, height: 800 });
    const bar = page.getByTestId("ds-barra-invita");
    await bar.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect(bar).toHaveScreenshot("barra-invita-1100.png");
  });
});
