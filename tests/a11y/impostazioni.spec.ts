import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { pointsOutsideTouchArea } from "../fixtures/area-tocco";
import { userWithNest } from "../fixtures/impostazioni";
import { waitHydrated } from "../fixtures/impostazioni-ca";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A18 (#551): axe on the seven settings pages, 390 and 1280 px, plus a sheet
// open. Only serious and critical violations count; one visible h1.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PAGES: [string, string][] = [
  ["/impostazioni", "Impostazioni"],
  ["/impostazioni/aspetto", "Aspetto"],
  ["/impostazioni/notifiche", "Notifiche"],
  ["/impostazioni/notifiche/ricezione", "Come vuoi riceverle"],
  ["/impostazioni/notifiche/sintesi", "Sintesi del mattino"],
  ["/impostazioni/privacy", "Privacy"],
  ["/impostazioni/novita", "Novità"],
  ["/impostazioni/informazioni", "Informazioni"],
];

async function serious(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

for (const [path, title] of PAGES) {
  test(`${path}: axe senza violazioni gravi e un solo h1`, async ({ page }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    const user = await userWithNest(page);
    try {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { level: 1, name: title, exact: true }),
      ).toBeAttached();
      await expect(page.getByRole("main")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const visibleH1 = page
        .getByRole("heading", { level: 1 })
        .filter({ visible: true });
      expect(await visibleH1.count()).toBeLessThanOrEqual(1);
      expect(await serious(page)).toEqual([]);
    } finally {
      await user.remove();
    }
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`«Messaggi in basso più lunghi» (#1209), ${scheme}: axe spento e acceso, area di 44 px e anello`, async ({
    page,
  }) => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const user = await userWithNest(page);
    try {
      await page.goto("/impostazioni/aspetto");
      const toggle = page.getByRole("switch", {
        name: "Messaggi in basso più lunghi",
        exact: true,
      });
      await waitHydrated(toggle);
      expect(await serious(page)).toEqual([]);
      expect(await pointsOutsideTouchArea(toggle)).toEqual([]);
      // A real key, so that the ring is the keyboard one
      await toggle.focus();
      await page.keyboard.press("Space");
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      await expect(toggle).not.toHaveCSS("outline-style", "none");
      await waitForAnimationsToEnd(page);
      expect(await serious(page)).toEqual([]);
      // Text at 200% (#313): no sideways scroll, the row stays whole
      await page.addStyleTag({ content: "html { font-size: 200%; }" });
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          ),
        )
        .toBe(0);
      await toggle.scrollIntoViewIfNeeded();
      await expect(toggle).toBeInViewport({ ratio: 1 });
    } finally {
      await user.remove();
    }
  });
}

test("con un foglio aperto: axe senza violazioni gravi", async ({ page }) => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  const user = await userWithNest(page);
  try {
    await page.goto("/impostazioni/notifiche/sintesi");
    const change = page.getByRole("button", { name: /^Cambia A che ora/ });
    await expect(change).toBeVisible();
    await expect(async () => {
      await change.click();
      await expect(page.getByRole("dialog")).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    expect(await serious(page)).toEqual([]);
  } finally {
    await user.remove();
  }
});
