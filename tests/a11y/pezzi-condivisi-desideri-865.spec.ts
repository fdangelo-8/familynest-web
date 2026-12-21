import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #865: axe on the examples of the shared pieces of A15 (light and dark), and
// the touch area of the outside link «Apri».

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

const IDS = [
  "ds-riga-data",
  "ds-testa-media",
  "ds-etichetta-quieta",
  "ds-riquadro-icona",
  "ds-valori-aiuto",
  "ds-icone-desideri",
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
    }) => {
      await openGallery(page, aspetto);
      await page.getByTestId(id).scrollIntoViewIfNeeded();
      await waitForAnimationsToEnd(page);
      const results = await new AxeBuilder({ page })
        .include(`[data-testid="${id}"]`)
        .analyze();
      expect(serious(results.violations)).toEqual([]);
    });
  }
}

test("«Apri» si raggiunge da tastiera e ha il fuoco visibile", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const open = page
    .getByTestId("ds-valori-aiuto")
    .getByRole("link", { name: /^Apri Esselunga/ });
  await open.focus();
  await expect(open).toBeFocused();
  const outline = await open.evaluate(
    (el) => getComputedStyle(el).outlineStyle,
  );
  expect(outline).not.toBe("none");
});
