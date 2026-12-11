import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// #748: the shared pieces left after A5, in the gallery with ?giorno-dopo-a5=1.

test.use({ reducedMotion: "reduce" });

test("a11y: la sezione «condivisi dopo A5» non ha violazioni serious o critical", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-dopo-a5=1");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("#giorno-dopo-a5")).toBeVisible();
  const results = await new AxeBuilder({ page })
    .include("#giorno-dopo-a5")
    .analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

test("a11y: l'ol dei blocchi è una lista con un elemento per blocco", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-dopo-a5=1");
  const list = page.getByTestId("giorno-elenco");
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list.getByRole("link")).toHaveCount(3);
});

test("a11y: i blocchi bassi isolati hanno un'area da 44 px e il fuoco si vede", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-dopo-a5=1");
  const block = page.getByTestId("blocco-tocco-isolato");
  await block.scrollIntoViewIfNeeded();
  await block.focus();
  // the ring of the focus is not cut by the clip-path of the block: it is
  // inside the cut (4 px on the sides, half the difference from 44 above and
  // below)
  const ring = await block.evaluate((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const offset = parseFloat(style.outlineOffset);
    const width = parseFloat(style.outlineWidth);
    return {
      style: style.outlineStyle,
      reach: offset + width,
      height: rect.height,
    };
  });
  expect(ring.style).not.toBe("none");
  expect(ring.reach).toBeLessThanOrEqual(4);
  expect(44 - ring.height).toBeGreaterThanOrEqual(2 * ring.reach);
  // the area is 44 px high from top to bottom
  const area = await block.evaluate((el) => {
    const style = getComputedStyle(el, "::before");
    return parseFloat(style.height);
  });
  expect(area).toBeGreaterThanOrEqual(44);
});
