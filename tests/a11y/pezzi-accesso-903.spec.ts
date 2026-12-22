import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #903 (CA-15): axe on the frames with the scene, at 1280 and 1000 px, light
// and dark; the entrance with the mark that draws itself; the picture is
// hidden from assistive technology.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

const IDS = [
  "ds-accesso-cornice-entrata",
  "ds-accesso-cornice-pagina",
  "ds-accesso-cornice-senza-freccia",
] as const;

async function openGallery(
  page: Page,
  aspetto: "chiaro" | "scuro",
  width: number,
) {
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/design-system");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await waitHydrated(page.getByTestId("ds-consensi"));
}

for (const width of [1280, 1000]) {
  for (const aspetto of ["chiaro", "scuro"] as const) {
    for (const id of IDS) {
      test(`${id} a ${width} px, tema ${aspetto}: nessuna violazione grave`, async ({
        page,
      }, info) => {
        test.skip(info.project.name !== "desktop", "una larghezza per volta");
        await openGallery(page, aspetto, width);
        await waitForAnimationsToEnd(page);
        const results = await new AxeBuilder({ page })
          .include(`[data-testid="${id}"]`)
          .analyze();
        expect(serious(results.violations)).toEqual([]);
      });
    }
  }
}

test("entrata del telefono dopo «Rivedi l'entrata»: nessuna violazione grave", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "l'entrata è del telefono");
  await openGallery(page, "chiaro", 390);
  await page.emulateMedia({
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await page.getByTestId("ds-rivedi-entrata").click();
  await waitForAnimationsToEnd(page);
  const results = await new AxeBuilder({ page })
    .include('[data-testid="ds-accesso-cornice-entrata"]')
    .analyze();
  expect(serious(results.violations)).toEqual([]);
  // The mark keeps its name for the screen reader while it draws.
  await expect(
    page
      .getByTestId("ds-accesso-cornice-entrata")
      .locator(".entrata__marchio")
      .getByRole("img", { name: "FamilyNest" }),
  ).toBeVisible();
});

test("la scena è nascosta agli ausili e non ha elementi nell'ordine del Tab", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "la scena c'è dal computer");
  await openGallery(page, "chiaro", 1280);
  const scene = page
    .getByTestId("ds-accesso-cornice-entrata")
    .locator(".accesso-cornice__scena");
  await expect(scene).toHaveAttribute("aria-hidden", "true");
  await expect(scene.getByRole("img")).toHaveCount(0);
  const tabbable = await scene.evaluate(
    (el) => el.querySelectorAll("a[href], button, [tabindex]").length,
  );
  expect(tabbable).toBe(0);
});
