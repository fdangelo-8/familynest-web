import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import { listPath } from "../fixtures/desideri";
import { waitHydrated } from "../fixtures/esplora";
import { withFigli } from "../fixtures/figlio";
import { luminance, setAspetto } from "../fixtures/tema";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1014, CA-9: the unit of a text field in the gallery and in the sheet
// «Nuova idea», light and dark: no serious or critical violations and «€» at
// least 4.5:1 on the background of its box.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function seriousViolations(page: Page, include: string) {
  const results = await new AxeBuilder({ page })
    .include(include)
    .options({ runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })
    .analyze();
  return results.violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
}

/** WCAG contrast of the text on the first opaque background under it. */
function contrast(text: Locator) {
  return text.evaluate((el) => {
    const channels = (color: string) =>
      (color.match(/[\d.]+/g) ?? []).map(Number);
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.slice(0, 3).map((value) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    let node: Element | null = el;
    let background = [255, 255, 255];
    while (node) {
      const value = channels(getComputedStyle(node).backgroundColor);
      if (value.length === 3 || (value[3] ?? 0) === 1) {
        background = value;
        break;
      }
      node = node.parentElement;
    }
    const a = luminance(channels(getComputedStyle(el).color));
    const b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

/**
 * The background under «€» really has the theme asked for. In the sheet the
 * fields are joined, so the box itself is transparent: the first painted
 * ancestor counts.
 */
async function expectBoxTheme(suffix: Locator, dark: boolean) {
  const background = await suffix.evaluate((el) => {
    let node: Element | null = el;
    while (node) {
      const color = getComputedStyle(node).backgroundColor;
      if (color !== "rgba(0, 0, 0, 0)") return color;
      node = node.parentElement;
    }
    return "rgb(255, 255, 255)";
  });
  if (dark) expect(luminance(background)).toBeLessThan(0.2);
  else expect(luminance(background)).toBeGreaterThan(0.5);
}

for (const mode of ["chiaro", "scuro"] as const) {
  test(`#1014 CA-9: galleria (${mode})`, async ({ page }) => {
    await page.goto("/design-system?campo-suffisso=1");
    await waitHydrated(page.getByTestId("ds-campo-suffisso"));
    if (mode === "scuro") await setAspetto(page, "scuro");
    expect(await seriousViolations(page, "#campo-suffisso")).toEqual([]);
    const suffixes = page.locator("#campo-suffisso .campo__suffisso");
    await expect(suffixes).toHaveCount(3);
    await expectBoxTheme(suffixes.first(), mode === "scuro");
    for (const suffix of await suffixes.all()) {
      expect(await contrast(suffix)).toBeGreaterThanOrEqual(4.5);
    }
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`#1014 CA-9: foglio «Nuova idea» (${scheme})`, async ({
    page,
    baseURL,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    await withFigli(
      async (ctx) => {
        await page.emulateMedia({ colorScheme: scheme });
        await setClock(page, new Date("2026-11-18T10:00:00Z"));
        await ctx.nest.signIn(page, baseURL, "Ugo");
        await page.goto(listPath(ctx.mia));
        await page
          .getByRole("button", { name: "Aggiungi un'idea per Mia" })
          .click();
        const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
        await expect(dialog).toBeVisible();
        expect(await seriousViolations(page, "[role=dialog]")).toEqual([]);
        await expectBoxTheme(
          dialog.locator(".campo__suffisso"),
          scheme === "dark",
        );
        expect(
          await contrast(dialog.locator(".campo__suffisso")),
        ).toBeGreaterThanOrEqual(4.5);
      },
      { Mia: "2017-05-14" },
    );
  });
}
