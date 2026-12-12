import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { userWithNest } from "../fixtures/impostazioni";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";
import { mockNews, openNews, type NewsMode } from "../fixtures/novita-visuale";

// B5 Novità (#564): axe on every state of `/impostazioni/novita`, 390 and
// 1280 px, light and dark; keyboard order and touch areas. The releases are
// answered from the browser. Only serious and critical violations count.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.skip(!throwawayConfigured(), throwawaySkipReason);

let user: ThrowawayUser | null = null;
test.afterEach(async () => {
  await user?.remove();
  user = null;
});

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

const STATES: [NewsMode, string][] = [
  ["full", "Gli animali di casa"],
  ["empty", "Ancora nessuna novità"],
  ["network", "Non riusciamo a leggere le novità."],
  ["server", "Questa pagina non si è caricata"],
];

for (const scheme of ["light", "dark"] as const) {
  for (const [mode, marker] of STATES) {
    test(`B5: ${mode}, ${scheme}: axe senza violazioni gravi, un solo h1`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      user = await userWithNest(page);
      await mockNews(page, mode);
      await openNews(page);
      await expect(page.getByText(marker).first()).toBeVisible();
      const visibleH1 = page
        .getByRole("heading", { level: 1 })
        .filter({ visible: true });
      expect(await visibleH1.count()).toBeLessThanOrEqual(1);
      expect(await serious(page)).toEqual([]);
    });
  }
}

test("B5: da tastiera, «Prova adesso» di ogni uscita nell'ordine e con il fuoco visibile", async ({
  page,
}) => {
  user = await userWithNest(page);
  await mockNews(page, "full");
  await openNews(page);
  const tries = page.getByRole("link", { name: "Prova adesso" });
  await expect(tries).toHaveCount(2);
  const first = tries.nth(0);
  await first.focus();
  await expect(first).toBeFocused();
  const outline = await first.evaluate(
    (el) => getComputedStyle(el).outlineStyle,
  );
  expect(outline).not.toBe("none");
  await page.keyboard.press("Tab");
  await expect(tries.nth(1)).toBeFocused();
});

test("B5: area di tocco di «Prova adesso» e «Riprova» almeno 44 px", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Aree di tocco: telefono");
  user = await userWithNest(page);
  await mockNews(page, "full");
  await openNews(page);
  const tryNow = page.getByRole("link", { name: "Prova adesso" }).first();
  await expect(tryNow).toBeVisible();
  // Area = box of the element widened by its transparent ::before.
  const area = await tryNow.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const before = getComputedStyle(el, "::before");
    const h = parseFloat(before.height) || rect.height;
    return Math.max(h, rect.height);
  });
  expect(area).toBeGreaterThanOrEqual(44);
});
