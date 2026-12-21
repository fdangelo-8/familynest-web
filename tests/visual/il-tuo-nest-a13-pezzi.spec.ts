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

  for (const width of [1100, 1000, 900]) {
    test(`barra da computer a ${width} px: «Cerca» si stringe (#876)`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name === "mobile", "la barra c'è da 900 px");
      await page.setViewportSize({ width, height: 800 });
      const bar = page.getByTestId("ds-barra-invita");
      await bar.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      const title = (await bar
        .locator(".barra-alto__titolo")
        .first()
        .boundingBox())!;
      const sub = (await bar.locator("p.barra-alto__sotto").boundingBox())!;
      const search = (await bar.locator(".campo-cerca-barra").boundingBox())!;
      const bell = (await bar
        .locator("a[href='/notifiche']")
        .first()
        .boundingBox())!;
      const frame = (await bar.boundingBox())!;
      const wrapped = sub.y >= title.y + title.height - 1;
      const f = (n: number) => n.toFixed(1);
      console.log(
        `MISURE ${width}: titolo-x=${f(title.x - frame.x)} cerca=${f(search.width)} a-capo=${wrapped} titolo-fine=${f(title.x + title.width)} riga-x=${f(sub.x)} cerca-x=${f(search.x)} cerca-fine=${f(search.x + search.width)} campanella-x=${f(bell.x)}`,
      );
      await expect(bar).toHaveScreenshot(`barra-invita-${width}.png`);
    });
  }
});
