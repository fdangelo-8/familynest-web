import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #862: axe on the examples of the action of the page in the bars (light and
// dark), and the touch area of «Modifica» in the phone header.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

const IDS = [
  "ds-barra-testo-telefono",
  "ds-barra-secondaria",
  "ds-barra-primaria-n",
] as const;

async function openGallery(page: Page, aspetto: "chiaro" | "scuro") {
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.goto("/design-system");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await waitHydrated(page.getByTestId("ds-riga-persona"));
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  for (const id of IDS) {
    test(`${id}, tema ${aspetto}: nessuna violazione grave`, async ({
      page,
    }, info) => {
      // The header of the phone and the bar of the computer are drawn only
      // with their own shape: nothing to check where they are hidden.
      test.skip(
        (id === "ds-barra-testo-telefono") !== (info.project.name === "mobile"),
        "l'esempio è disegnato solo con la sua forma (telefono o computer)",
      );
      await openGallery(page, aspetto);
      const example = page.getByTestId(id);
      await example.scrollIntoViewIfNeeded();
      await waitForAnimationsToEnd(page);
      const results = await new AxeBuilder({ page })
        .include(`[data-testid="${id}"]`)
        .analyze();
      expect(serious(results.violations)).toEqual([]);
    });
  }
}
