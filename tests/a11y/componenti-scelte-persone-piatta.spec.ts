import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// #786 (A2, PR #800): `PersonPicker size="small-flat"` in the gallery. Axe in
// both themes, the 44 px touch area, the keyboard ring on the chosen circle and
// the ring that comes back with the system forced colors.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

for (const aspetto of ["chiaro", "scuro"] as const) {
  test.describe(`small-flat, tema ${aspetto}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({
        colorScheme: aspetto === "scuro" ? "dark" : "light",
        reducedMotion: "reduce",
      });
      await page.goto("/design-system");
      await page.evaluate((value) => {
        document.documentElement.setAttribute("data-aspetto", value);
      }, aspetto);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.getByTestId("ds-per-chi-piatta")).toBeVisible();
    });

    test("CA-2: nessuna violazione serious o critical sul gruppo", async ({
      page,
    }) => {
      const results = await new AxeBuilder({ page })
        .include('[data-testid="ds-per-chi-piatta"]')
        .analyze();
      expect(serious(results.violations)).toEqual([]);
    });

    test("CA-2: il pallino scelto non ha l'anello e il fuoco da tastiera sì", async ({
      page,
    }) => {
      const group = page.getByTestId("ds-per-chi-piatta");
      const chosen = group.locator('button[aria-pressed="true"]');
      await expect(chosen).toHaveCount(1);
      const resting = await chosen.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { style: cs.outlineStyle, width: cs.outlineWidth };
      });
      expect(resting.style).toBe("none");
      await chosen.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(chosen).toBeFocused();
      const focused = await chosen.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
      });
      expect(focused.style).toBe("solid");
      expect(focused.width).toBeGreaterThan(0);
    });
  });
}

test("CA-2: i pallini da 28 hanno l'area di tocco di almeno 44 px", async ({
  page,
}) => {
  await page.goto("/design-system");
  const buttons = page.getByTestId("ds-per-chi-piatta").getByRole("button");
  const count = await buttons.count();
  expect(count).toBeGreaterThan(1);
  for (let i = 0; i < count; i++) {
    const box = await buttons.nth(i).evaluate((el) => {
      const b = el.getBoundingClientRect();
      const before = getComputedStyle(el, "::before");
      return {
        w: b.width,
        h: b.height,
        areaW: parseFloat(before.width),
        areaH: parseFloat(before.height),
      };
    });
    expect(box.w).toBe(28);
    expect(box.h).toBe(28);
    expect(box.areaW).toBeGreaterThanOrEqual(44);
    expect(box.areaH).toBeGreaterThanOrEqual(44);
  }
});

test("CA-2: con i colori forzati il pallino scelto riprende l'anello", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto("/design-system");
  const group = page.getByTestId("ds-per-chi-piatta");
  await expect(group).toBeVisible();
  const ring = (selector: string) =>
    group
      .locator(selector)
      .first()
      .evaluate((el) => {
        const cs = getComputedStyle(el);
        return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
      });
  const chosen = await ring('button[aria-pressed="true"]');
  const other = await ring('button[aria-pressed="false"]');
  expect(chosen.style).toBe("solid");
  expect(chosen.width).toBeGreaterThan(0);
  expect(other.style).toBe("none");
});
