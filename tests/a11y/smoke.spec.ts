import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { ENTRANCE_KEY } from "../fixtures/entrata-accesso";

test("la pagina di accesso non ha violazioni serious o critical", async ({
  page,
}) => {
  // The stickers fade in: axe must not read half-transparent colors.
  await page.emulateMedia({ reducedMotion: "reduce" });
  // On the phone the first visit fades the page in (#1254), even with reduced
  // motion: the entrance counts as already seen (#1304). The first visit is
  // checked by accesso-entrata.spec.ts.
  await page.addInitScript(
    (key) => localStorage.setItem(key, "1"),
    ENTRANCE_KEY,
  );
  await page.goto("/accesso");
  await expect(page.locator("html[data-entrata]")).toHaveCount(0);
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(blocking).toEqual([]);
});
