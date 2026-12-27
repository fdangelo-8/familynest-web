import { expect, test } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces of the calendar on the computer (A4c, #796): gallery section
// ?calendario-computer=1 at 1024 and 1280 px, light and dark. They are
// computer pieces, so the mobile project does not run them.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

for (const aspetto of ["chiaro", "scuro"] as const) {
  for (const width of [1024, 1280] as const) {
    test(`#796: sezione «Calendario su computer», ${aspetto}, ${width} px`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name === "mobile", "pezzi da computer");
      await page.clock.setFixedTime(new Date("2026-10-20T15:00:00+02:00"));
      await page.setViewportSize({ width, height: 800 });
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
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      await expect(page.locator("#calendario-computer")).toHaveScreenshot(
        `calendario-computer-${aspetto}-${width}.png`,
      );
    });
  }
}
