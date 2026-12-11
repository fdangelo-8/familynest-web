import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";

// Shared pieces for A2 · Aggiungi (#741): the new gallery examples at 390 and
// 1280 px, and the sheet head and the two-value row with the text at 200%
// (390 px). Clock fixed, motion off.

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

// The browser font size, as a person sets it: it moves the `rem` of the
// container queries too, an inline font-size on the root would not. It
// applies to the next navigation, so call it before `openGallery`.
async function textAt200(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
}

test.describe("esempi nuovi della galleria", () => {
  test.beforeEach(async ({ page }) => {
    await openGallery(page);
  });

  test("Chip a scelta singola (radiogroup)", async ({ page }) => {
    const group = page.getByTestId("ds-pastiglie-radio");
    await group.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect(group).toHaveScreenshot("chip-radio.png");
  });

  test("PersonPicker taglia piccola", async ({ page }) => {
    const picker = page.getByTestId("ds-per-chi-piccola");
    await picker.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect(picker).toHaveScreenshot("persone-piccola.png");
  });

  test("foglio con azione spenta ma toccabile", async ({ page }) => {
    await page
      .getByTestId("ds-foglio-azione-spenta")
      .getByRole("button", { name: "Apri azione spenta" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Nuovo impegno" }),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await expect(page).toHaveScreenshot("foglio-azione-spenta.png");
  });

  test("toast da 6 secondi", async ({ page }) => {
    await page.getByTestId("toast-mostra-lungo").click();
    await expect(page.locator(".toast")).toContainText("Aggiunto.");
    await waitForAnimationsToEnd(page);
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("toast-6-secondi.png");
  });
});

test.describe("testo al 200% a 390 px", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    // The 200% states are phone-width states: one project is enough.
    test.skip(testInfo.project.name !== "mobile", "stato solo da 390 px");
    await page.setViewportSize({ width: 390, height: 844 });
    await textAt200(page);
    await openGallery(page);
  });

  test("testata del foglio con «Salva»: titolo a capo, «Salva» intero", async ({
    page,
  }) => {
    await page
      .getByTestId("ds-foglio-azione")
      .getByRole("button", { name: "Apri Nuovo impegno" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Nuovo impegno" });
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    const head = dialog.locator(".foglio__testa");
    const save = dialog.getByRole("button", { name: "Salva", exact: true });
    // «Salva» is not wrapped under the title: its box has one line of text.
    const box = (await save.boundingBox())!;
    const headBox = (await head.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(
      headBox.x + headBox.width + 0.5,
    );
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await expect(page).toHaveScreenshot("foglio-testata-200.png");
  });

  test("riga a 2 valori: il valore passa sotto il titolo", async ({ page }) => {
    const row = page.getByTestId("ds-riga-valore").locator(".riga-lista");
    await row.scrollIntoViewIfNeeded();
    const title = (await row.locator(".riga-lista__titolo").boundingBox())!;
    const value = (await row.locator(".riga-lista__valore").boundingBox())!;
    expect(value.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
    expect(Math.abs(value.x - title.x)).toBeLessThanOrEqual(1);
    // The gallery page scrolls sideways with its wide examples, whatever this
    // PR does: the row itself must not.
    expect(
      await row.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
    await expect(row).toHaveScreenshot("riga-due-valori-200.png");
  });
});
