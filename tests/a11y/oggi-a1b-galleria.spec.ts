import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// A1b shared pieces (#1002): the section #oggi-a1b of the gallery has no
// serious or critical violations at 390 and 1280 px, and the focus is seen.

test.use({ reducedMotion: "reduce" });

async function open(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/design-system?oggi-a1b=1");
  await expect(page.locator("#oggi-a1b")).toBeVisible();
}

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).include("#oggi-a1b").analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

for (const [width, height] of [
  [390, 844],
  [1280, 800],
] as const) {
  test(`a11y: riquadri di casa e Personalizza a ${width} px, senza violazioni`, async ({
    page,
  }) => {
    await open(page, width, height);
    expect(await seriousViolations(page)).toEqual([]);
    await expect(page.locator("h1")).toHaveCount(1);
  });
}

test("a11y: la maniglia e il + del riquadro prendono il fuoco con l'anello visibile", async ({
  page,
}) => {
  await open(page, 390, 844);
  const targets = [
    page
      .getByTestId("ds-riquadro-spesa")
      .getByRole("button", { name: "Aggiungi alla spesa" }),
    page.getByRole("button", { name: "Sposta La giornata" }),
    page.getByRole("button", { name: "Metti Animali in Oggi" }),
  ];
  for (const target of targets) {
    await target.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    const outline = await target.evaluate((node) => {
      const cs = getComputedStyle(node);
      return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
    });
    expect(outline.style).not.toBe("none");
    expect(outline.width).toBeGreaterThan(0);
  }
});

test("a11y: la maniglia ha un nome scritto come azione e la descrizione dei tasti", async ({
  page,
}) => {
  await open(page, 390, 844);
  const handle = page.getByRole("button", { name: "Sposta La giornata" });
  await expect(handle).toHaveAccessibleDescription(
    "Spazio per prendere, frecce per spostare, Spazio per lasciare, Esc per annullare",
  );
});
