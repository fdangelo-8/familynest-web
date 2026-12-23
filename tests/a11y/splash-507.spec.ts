import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { APP_VERSION } from "../../src/lib/app-version";
import { installApp, splash } from "../fixtures/splash";

// F6 (#507): axe on the splash (on /accesso, no signed-in user) and on the
// gallery section with the scene of Oggi, the skeleton and the slow notice.

async function expectNoSeriousViolations(page: Page, include?: string) {
  const builder = new AxeBuilder({ page });
  if (include) builder.include(include);
  const results = await builder.analyze();
  expect(
    results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`tema ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    for (const motion of ["no-preference", "reduce"] as const) {
      test(`splash lungo, movimento ${motion}: axe, niente fuoco dentro`, async ({
        page,
      }) => {
        await page.emulateMedia({ reducedMotion: motion });
        await installApp(page, {
          lastLongDay: "2026-11-17",
          lastVersion: APP_VERSION,
        });
        // The computer shape has no splash: the phone size in both projects
        await page.setViewportSize({ width: 390, height: 844 });
        // axe needs running timers, so the clock is not stopped: only the
        // timer that ends the splash is held, to keep the splash on screen
        await page.addInitScript(() => {
          const original = window.setTimeout.bind(window);
          window.setTimeout = ((handler: TimerHandler, ms?: number) =>
            ms === 2900 || ms === 1750
              ? 0
              : original(handler, ms)) as typeof window.setTimeout;
        });
        await page.goto("/accesso");
        await expect(splash(page)).toHaveAttribute("data-splash", "lunga");
        await expect(splash(page)).toHaveAttribute("aria-hidden", "true");
        await expect(
          splash(page).locator(
            "a, button, input, select, textarea, [tabindex]",
          ),
        ).toHaveCount(0);
        await expectNoSeriousViolations(page);
      });
    }

    test("galleria: scena, scheletro e rete lenta", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/design-system?scena-oggi=1");
      await expect(page.getByTestId("ds-rete-lenta")).toBeVisible();
      await expectNoSeriousViolations(page, "#splash-scena");
    });
  });
}
