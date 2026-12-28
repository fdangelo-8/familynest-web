import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import {
  desktopOnly,
  expect,
  test,
  withNest,
} from "../fixtures/calendario-computer";
import {
  addSchool,
  band,
  bands,
  openSchoolDay,
  SCHOOL_MEMBERS,
  THURSDAY,
} from "../fixtures/scuola";

// Accessibility of the «Scuola» band of the Day on the computer (#1104, CA-14).
// axe does not measure the contrast of a text over a gradient, so the two
// colours of the stripes are measured here.

desktopOnly();

const COLORS = [
  "pomodoro",
  "glicine",
  "salvia",
  "cobalto",
  "zafferano",
  "lampone",
  "ceruleo",
  "peonia",
  "basilico",
  "cannella",
];

/** Lowest contrast of the text of the band over the colours of its stripes. */
async function contrast(page: Page, color: string) {
  return band(page, "Sofia").evaluate((el, name) => {
    const own = [...el.classList].find((c) => c.startsWith("membro-"))!;
    el.classList.replace(own, `membro-${name}`);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const luminance = (css: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = css;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data]
        .slice(0, 3)
        .map((value) => {
          const s = value / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const style = getComputedStyle(el);
    const stripes =
      style.backgroundImage.match(
        /(rgba?|color|oklab|oklch|lab|lch)\([^)]*\)/g,
      ) ?? [];
    const text = luminance(style.color);
    const ratios = stripes.map((stripe) => {
      const back = luminance(stripe);
      return (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
    });
    el.classList.replace(`membro-${name}`, own);
    return { colours: new Set(stripes).size, lowest: Math.min(...ratios) };
  }, color);
}

for (const scheme of ["light", "dark"] as const) {
  test(`CA-14: con le fasce a 1280 × 800 axe non trova violazioni e il testo si legge (${scheme})`, async ({
    page,
    baseURL,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await withNest(SCHOOL_MEMBERS, async (nest) => {
      await addSchool(nest, "Sofia");
      await addSchool(nest, "Tommaso");
      await openSchoolDay(page, baseURL, nest, THURSDAY);
      await expect(bands(page)).toHaveCount(2);
      await expect(band(page, "Sofia")).toBeInViewport();

      const results = await new AxeBuilder({ page }).analyze();
      const found = results.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map(
          (v) =>
            `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
        );
      expect(found).toEqual([]);

      for (const color of COLORS) {
        const measured = await contrast(page, color);
        expect(measured.colours, `righe di ${color}`).toBe(2);
        expect(measured.lowest, `contrasto su ${color}`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    });
  });
}
