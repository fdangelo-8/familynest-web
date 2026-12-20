import { expect, test, type Page } from "@playwright/test";
import { setAspetto } from "../fixtures/tema";

// #888 / PR #902: one reference per piece of the new gallery section
// `accesso-pezzi`, at 390 and 1280 px (the two projects), light and dark.
// Captions of the gallery stay under 40 characters (LEZIONI, Test).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const FIXED_NOW = new Date("2026-10-20T15:00:00+02:00");

const PIECES = [
  ["entrata", "ds-accesso-cornice-entrata"],
  ["pagina", "ds-accesso-cornice-pagina"],
  ["senza-freccia", "ds-accesso-cornice-senza-freccia"],
  ["consensi", "ds-consensi"],
  ["consenso-solo", "ds-consenso-solo"],
  ["legale", "ds-riga-legale"],
  ["marchi", "ds-marchi-fornitori"],
] as const;

async function openGallery(page: Page, aspetto: "chiaro" | "scuro") {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.goto("/design-system");
  await expect(page.locator("h1")).toHaveText("Design system");
  await page.evaluate(() => document.fonts.ready);
  if (aspetto === "scuro") await setAspetto(page, "scuro");
  await expect(page.locator("#accesso-pezzi")).toBeAttached();
  await page.waitForFunction(() =>
    Array.from(document.images).every(
      (img) => img.complete && img.naturalWidth > 0,
    ),
  );
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  test.describe(`pezzi dell'accesso, tema ${aspetto}`, () => {
    for (const [name, testId] of PIECES) {
      test(`#888: ${name}`, async ({ page }) => {
        await openGallery(page, aspetto);
        const piece = page.getByTestId(testId);
        await piece.scrollIntoViewIfNeeded();
        await page.mouse.move(0, 0);
        await expect(piece).toHaveScreenshot(
          `pezzi-accesso-${name}-${aspetto}.png`,
        );
      });
    }
  });
}

// Waiting row: the countdown runs in the example, so the screenshot is taken
// of the row once it is ready again (fixed text, no number that changes).
test("#888: riga di attesa pronta", async ({ page }) => {
  await openGallery(page, "chiaro");
  const row = page.getByTestId("ds-riga-attesa");
  await row.scrollIntoViewIfNeeded();
  await expect(row).not.toHaveAttribute("aria-disabled", "true", {
    timeout: 10_000,
  });
  await page.mouse.move(0, 0);
  await expect(page.getByTestId("ds-attesa")).toHaveScreenshot(
    "pezzi-accesso-attesa-pronta.png",
  );
});

test("#888: il marchio è allineato a sinistra della frase", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "testa dell'entrata sul telefono");
  await openGallery(page, "chiaro");
  const head = page
    .getByTestId("ds-accesso-cornice-entrata")
    .locator(".entrata__testa");
  await head.scrollIntoViewIfNeeded();
  const mark = await head.locator(".marchio").first().boundingBox();
  const phrase = await head.locator(".entrata__frase").boundingBox();
  expect(mark).not.toBeNull();
  expect(phrase).not.toBeNull();
  expect(Math.abs(mark!.x - phrase!.x)).toBeLessThanOrEqual(2);
});

test("#888: la pagina senza freccia ha la barra e lo spazio in alto", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "barra del telefono");
  await openGallery(page, "chiaro");
  const frame = page.getByTestId("ds-accesso-cornice-senza-freccia");
  await frame.scrollIntoViewIfNeeded();
  const bar = frame.locator(".accesso-pagina__barra");
  await expect(bar).toHaveCount(1);
  const box = await bar.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
});
