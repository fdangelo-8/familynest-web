import { expect, test, type Page } from "@playwright/test";

// Shared pieces for A17 · Profilo (#550) and A18 · Impostazioni (#551), issue
// #751: the new gallery examples at 390 and 1280 px, and the rows of the
// date with the text at 200% (390 px). Clock fixed, motion off. The
// references are made by the visual tester, not by this PR.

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
  ["ds-riga-dato", "riga-dato.png"],
  ["ds-riga-occupata", "riga-occupata.png"],
  ["ds-riga-interruttore", "riga-interruttore.png"],
  ["ds-scelte-occupate", "scelte-occupate.png"],
  ["ds-pastiglie-radio-roving", "pastiglie-radio-roving.png"],
  ["ds-icone-profilo-impostazioni", "icone-nuove.png"],
];

test.describe("esempi della galleria", () => {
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

  test("barra da computer di una pagina sotto /impostazioni", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "la barra c'è da 900 px");
    const bar = page.getByTestId("ds-barra-impostazioni-aspetto");
    await bar.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect(bar).toHaveScreenshot("barra-impostazioni.png");
  });
});

test.describe("testo al 200% a 390 px", () => {
  test("righe del dato: l'indirizzo lungo va a capo, «Cambia» resta intero", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "stato solo da 390 px");
    await page.setViewportSize({ width: 390, height: 844 });
    // The browser font size, as a person sets it: it moves the `rem` of the
    // container queries too. It applies to the next navigation.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    await openGallery(page);
    const rows = page.getByTestId("ds-riga-dato");
    await rows.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect(rows).toHaveScreenshot("riga-dato-200.png");
  });
});
