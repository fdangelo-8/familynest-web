import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { setAspetto } from "../fixtures/tema";

// #759: the travel pill above a block and the whole-line rule, in the gallery
// with ?giorno-condivisi-2=1.

test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });

test("a11y: la sezione «viaggio e righe intere» non ha violazioni serious o critical", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-condivisi-2=1");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("#giorno-condivisi-2")).toBeVisible();
  const results = await new AxeBuilder({ page })
    .include("#giorno-condivisi-2")
    .analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

test("a11y: i link hanno il nome intero, «Liberi insieme» non è un link", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-condivisi-2=1");
  const list = page.getByTestId("giorno2-elenco");
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list.getByRole("link")).toHaveCount(2);
  await expect(
    list.getByRole("link", { name: "Riprendi", exact: true }),
  ).toBeVisible();
  await expect(
    list.getByRole("link", {
      name: "Pranzo con Chiara 12:00 – 13:00 · Da Mario",
      exact: true,
    }),
  ).toBeVisible();
});

test("a11y: pastiglia e blocco contigui hanno aree di almeno 20 × 60 px e il fuoco si vede", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-condivisi-2=1");
  const pill = page.getByTestId("giorno2-viaggio");
  await pill.scrollIntoViewIfNeeded();
  const box = (await pill.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(20);
  expect(box.width).toBeGreaterThanOrEqual(60);
  // touching: no enlarged area that would cover the block below
  const content = await pill.evaluate(
    (el) => getComputedStyle(el, "::before").content,
  );
  expect(content).toBe("none");
  await pill.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const ring = await pill.evaluate((el) => {
    const s = getComputedStyle(el);
    return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
  });
  expect(ring).toBe(true);
});

test("a11y: la sezione al buio non ha violazioni serious o critical", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-condivisi-2=1");
  await expect(page.locator("#giorno-condivisi-2")).toBeVisible();
  await setAspetto(page, "scuro");
  const results = await new AxeBuilder({ page })
    .include("#giorno-condivisi-2")
    .analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
