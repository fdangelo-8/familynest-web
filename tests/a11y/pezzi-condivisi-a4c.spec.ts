import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces of the calendar on the computer (A4c, #796): axe on the
// gallery examples at 1024 × 768 and 1280 × 800, light and dark (CA-15).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

async function openGallery(
  page: Page,
  {
    aspetto,
    width,
    height,
  }: { aspetto: "chiaro" | "scuro"; width: number; height: number },
) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.goto("/design-system?calendario-computer=1");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await expect(page.locator("#calendario-computer")).toBeAttached();
  await waitHydrated(page.getByTestId("fumetto-impegno-prova"));
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  for (const [width, height] of [
    [1024, 768],
    [1280, 800],
  ] as const) {
    test(`CA-15: sezione «Calendario su computer», tema ${aspetto}, ${width} × ${height}: nessuna violazione grave`, async ({
      page,
    }) => {
      await openGallery(page, { aspetto, width, height });
      // with the balloon and the toast open, so they are checked too
      await page.getByTestId("toast-azione-mostra").click();
      await page.mouse.move(0, 0);
      await page.getByTestId("fumetto-impegno-prova").focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await waitForAnimationsToEnd(page);
      const results = await new AxeBuilder({ page })
        .include("#calendario-computer")
        .analyze();
      expect(serious(results.violations)).toEqual([]);
    });
  }
}

test("testo al 200%: nome e numero restano dentro la striscia di 44 px", async ({
  page,
}) => {
  // 200% like the other tests: CDP Page.setFontSizes before the navigation
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/design-system?calendario-computer=1");
  await expect(page.locator("#calendario-computer")).toBeAttached();
  await waitHydrated(page.getByTestId("fumetto-impegno-prova"));
  const strips = page.getByTestId("striscia-esempio");
  await expect(strips).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    const strip = await strips.nth(i).boundingBox();
    expect(Math.abs(strip!.width - 44)).toBeLessThanOrEqual(1);
    const texts = page
      .getByTestId("striscia-testa-esempio")
      .nth(i)
      .locator(".griglia-settimana__nome, .griglia-settimana__numero");
    await expect(texts).toHaveCount(2);
    for (const text of await texts.all()) {
      const box = await text.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(strip!.x);
      expect(box!.x + box!.width).toBeLessThanOrEqual(strip!.x + strip!.width);
      // the words in the text itself fit in the box (not wider than the strip)
      const wider = await text.evaluate(
        (node) => node.scrollWidth > node.clientWidth + 1,
      );
      expect(wider).toBe(false);
    }
  }
});
