import { expect, test } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { openAs, withAlone } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1132: the computer bar of «/nest», where «Cerca» is squeezed the most (the
// line of the Nest and «Invita una persona» are in the same bar). Lens, «Cerca»
// and the key «/» stay on one line, light and dark. Compared with
// docs/design/computer (oggi 09, 1040 px). The bar exists only from 900 px, so
// the tests set their own widths and run in the desktop project only.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const WIDTHS = [900, 960, 1024, 1100, 1280] as const;
const SCHEMES = [
  { name: "chiaro", colorScheme: "light" },
  { name: "scuro", colorScheme: "dark" },
] as const;

for (const scheme of SCHEMES) {
  test(`#1132: barra con «Cerca», tema ${scheme.name}`, async ({
    page,
    baseURL,
  }, info) => {
    test.skip(
      info.project.name !== "desktop",
      "le larghezze le imposta il test",
    );
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    await page.emulateMedia({
      colorScheme: scheme.colorScheme,
      reducedMotion: "reduce",
    });
    await withAlone(async (elena) => {
      await openAs(page, elena, baseURL);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/nest");
        const bar = page.getByTestId("barra-alto");
        await expect(bar.locator(".campo-cerca-barra")).toBeVisible();
        await expect(page.locator(".skeleton")).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await page.mouse.move(0, 0);
        await waitForAnimationsToEnd(page);
        await expect(bar).toHaveScreenshot(
          `barra-cerca-${width}-${scheme.name}.png`,
        );
      }
    });
  });
}
