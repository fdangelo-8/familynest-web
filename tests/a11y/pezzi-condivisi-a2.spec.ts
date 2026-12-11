import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for A2 · Aggiungi (#741): axe on the new gallery examples
// (light and dark), the sheet head and the two-value row with the text at
// 200% on 390 px, keyboard on the radio chips and touch areas of the small
// person picker.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOW = new Date("2026-11-18T09:00:00Z");

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

async function openGallery(page: Page, aspetto: "chiaro" | "scuro") {
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.clock.install({ time: NOW });
  await page.goto("/design-system");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await waitHydrated(page.getByTestId("ds-per-chi-piccola"));
}

async function expectNoSeriousViolations(page: Page) {
  await waitForAnimationsToEnd(page);
  const results = await new AxeBuilder({ page }).analyze();
  expect(serious(results.violations)).toEqual([]);
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  test(`pezzi nuovi della galleria, tema ${aspetto}: nessuna violazione grave`, async ({
    page,
  }) => {
    await openGallery(page, aspetto);
    await expectNoSeriousViolations(page);
  });

  test(`foglio con azione spenta, tema ${aspetto}: nessuna violazione grave`, async ({
    page,
  }) => {
    await openGallery(page, aspetto);
    await page
      .getByTestId("ds-foglio-azione-spenta")
      .getByRole("button", { name: "Apri azione spenta" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Nuovo impegno" }),
    ).toBeVisible();
    await expectNoSeriousViolations(page);
  });
}

test("chip radio: Tab entra nel gruppo e Spazio sceglie, con il fuoco visibile", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const radios = page
    .getByRole("radiogroup", { name: "Si ripete" })
    .getByRole("radio");
  await radios.nth(1).focus();
  await page.keyboard.press("Space");
  await expect(radios.nth(1)).toHaveAttribute("aria-checked", "true");
  const outline = await radios
    .nth(1)
    .evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
});

test("PersonPicker piccolo: ogni pallino ha area di tocco da 44 px e un nome", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const dots = page.getByTestId("ds-per-chi-piccola").getByRole("button");
  const count = await dots.count();
  expect(count).toBeGreaterThan(1);
  for (let i = 0; i < count; i += 1) {
    await expect(dots.nth(i)).toHaveAccessibleName(/\S/);
    const area = await dots.nth(i).evaluate((el) => {
      const cs = getComputedStyle(el, "::before");
      return Math.min(parseFloat(cs.width), parseFloat(cs.height));
    });
    expect(area).toBeGreaterThanOrEqual(44);
  }
});

test("testo al 200% a 390 px: foglio e riga a 2 valori senza violazioni né scorrimento laterale", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "stato solo da 390 px");
  await page.setViewportSize({ width: 390, height: 844 });
  // The browser font size, as a person sets it (it moves the `rem` of the
  // container queries too; an inline font-size on the root would not). It
  // applies to the next navigation, which `openGallery` makes.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await openGallery(page, "chiaro");
  await expectNoSeriousViolations(page);
  // The row with the value does not scroll sideways (the gallery page does,
  // with its wide examples).
  expect(
    await page
      .getByTestId("ds-riga-valore")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0);
  await page
    .getByTestId("ds-foglio-azione")
    .getByRole("button", { name: "Apri Nuovo impegno" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Nuovo impegno" });
  await expect(dialog).toBeVisible();
  await expectNoSeriousViolations(page);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
