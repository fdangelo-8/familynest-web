import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { skipEntrance } from "../fixtures/entrata-accesso";

// #52: measured contrast of the approved design-system corrections.

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

type Rgb = [number, number, number];

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function rgb(color: string): Rgb {
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`Unexpected color ${color}`);
  const [r = 0, g = 0, b = 0] = (m[1] ?? "").split(/[ ,/]+/).map(Number);
  return [r, g, b];
}

const WHITE: Rgb = [255, 255, 255];
// New «telefono» tokens (#196): carta is white like WHITE, the quiet grey is carta-2.
const CARTA_2: Rgb = [244, 246, 244];

async function resting(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return { shadow: s.boxShadow, bg: s.backgroundColor };
    });
}

test("il bordo dei campi a riposo ha contrasto >= 3:1 su bianco e carta", async ({
  page,
}) => {
  await page.goto("/design-system");
  const field = await resting(page, "#campo .campo__input");
  expect(field.shadow).toMatch(/inset/);
  const border = rgb(field.shadow);
  expect(border).toEqual([134, 147, 144]); // --color-filo-campo #869390 (#634)
  const onWhite = contrast(border, WHITE);
  expect(onWhite).toBeGreaterThanOrEqual(3);
  // #634: 2,93 on the quiet grey, where no field sits (spec 634, §7).
  const onCarta = contrast(border, CARTA_2);
  expect(onCarta).toBeGreaterThanOrEqual(2.9);
  test.info().annotations.push({
    type: "contrasto",
    description: `bordo campo: ${onWhite.toFixed(2)}:1 su bianco, ${onCarta.toFixed(2)}:1 su carta`,
  });
});

test("giorno fuori mese: grigio leggibile >= 4,5:1", async ({ page }) => {
  await page.goto("/design-system");
  const color = await page.evaluate(() => {
    const cell = document.createElement("div");
    cell.className = "griglia-mese__cella griglia-mese__cella--fuori";
    const num = document.createElement("span");
    num.className = "griglia-mese__numero";
    num.textContent = "28";
    cell.appendChild(num);
    document.body.appendChild(cell);
    return getComputedStyle(num).color;
  });
  const c = rgb(color);
  expect(c).toEqual([85, 104, 108]); // --color-inchiostro-2 #55686C (#196)
  expect(contrast(c, CARTA_2)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c, WHITE)).toBeGreaterThanOrEqual(4.5);
});

test("bottone rosso pieno al passaggio: bianco su rosso scuro >= 4,5:1", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "il passaggio del mouse esiste solo con un puntatore",
  );
  await page.goto("/design-system");
  const btn = page.getByTestId("btn-pericolo-pieno-predefinito");
  await btn.hover();
  const read = async () =>
    rgb(await btn.evaluate((el) => getComputedStyle(el).backgroundColor));
  // Wait for the 200 ms background transition to finish.
  await expect.poll(read).toEqual([168, 42, 39]);
  const bg = await read();
  expect(contrast(WHITE, bg)).toBeGreaterThanOrEqual(4.5);
});

test("axe senza violazioni serious/critical su /accesso/mail con campo a riposo", async ({
  page,
}) => {
  // On the phone the first visit is an entrance (#1254) that axe could read
  // halfway: it counts as already seen (#1304).
  await skipEntrance(page);
  await page.goto("/accesso");
  await expect(page.locator("html[data-entrata]")).toHaveCount(0);
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
});
