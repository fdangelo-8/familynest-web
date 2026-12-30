import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { bundleEntry } from "../fixtures/component-harness";

// Shared pieces of iCloud (#1228): the `icloud` sign, `List ordered` with
// `aria-labelledby` and `PasswordField autoComplete="off"`, composed as in the
// graphic specification of #36. No page uses them yet, so they are mounted on a
// public page (./pezzi-icloud.entry.tsx).

let bundle: string | undefined;

async function mount(page: Page, scenario: "foglio" | "errore" | "riga") {
  bundle ??= bundleEntry("tests/a11y/pezzi-icloud.entry.tsx");
  await page.goto("/privacy");
  await page.locator("h1").first().waitFor();
  await page.addScriptTag({ content: bundle });
  await page.evaluate((name) => window.__icloud(name), scenario);
}

async function seriousViolations(page: Page, selector: string) {
  // The sheet enters with an animation: axe reads the colours once it is over.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ),
  );
  const results = await new AxeBuilder({ page }).include(selector).analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`tema ${colorScheme}`, () => {
    test.use({ colorScheme });

    test("foglio e riga iCloud: nessuna violazione serious o critical", async ({
      page,
    }) => {
      await mount(page, "foglio");
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(await seriousViolations(page, "[role=dialog]")).toEqual([]);
      await mount(page, "errore");
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(await seriousViolations(page, "[role=dialog]")).toEqual([]);
      await mount(page, "riga");
      await expect(page.locator(".riga-collega")).toBeVisible();
      expect(await seriousViolations(page, ".elenco-collega")).toEqual([]);
    });
  });
}

test("i passi sono un elenco ordinato con il nome dell'etichetta", async ({
  page,
}) => {
  await mount(page, "foglio");
  const dialog = page.getByRole("dialog", { name: "Collega iCloud" });
  const steps = dialog.getByRole("list", {
    name: "Come creare la password per app",
    exact: true,
  });
  await expect(steps.getByRole("listitem")).toHaveCount(3);
  expect(await steps.evaluate((el) => el.tagName)).toBe("OL");
  // No number and no indent of the browser.
  await expect(steps).toHaveCSS("list-style-type", "none");
  await expect(steps).toHaveCSS("padding-left", "0px");
  const before = dialog.getByRole("list", {
    name: "Prima di collegare, che cosa succede",
    exact: true,
  });
  await expect(before.getByRole("listitem")).toHaveCount(4);
  expect(await before.evaluate((el) => el.tagName)).toBe("UL");
});

test("il campo password per app non chiede la password di FamilyNest", async ({
  page,
}) => {
  await mount(page, "foglio");
  const field = page.getByLabel("Password per app", { exact: true });
  await expect(field).toHaveAttribute("type", "password");
  await expect(field).toHaveAttribute("autocomplete", "off");
  expect(await field.getAttribute("passwordrules")).toBeNull();
  await expect(field).toHaveValue("");
  await expect(field).toHaveAccessibleDescription(
    "Non la password del tuo account Apple: quella non te la chiediamo mai.",
  );
});

test("la riga iCloud ha la nuvola decorativa a 24 px e la pillola con il nome", async ({
  page,
}) => {
  await mount(page, "riga");
  const row = page.locator(".riga-collega");
  const icon = row.locator("svg").first();
  await expect(icon).toHaveAttribute("aria-hidden", "true");
  await expect(icon.locator("use")).toHaveAttribute("href", "#i-icloud");
  await expect(page.locator("symbol#i-icloud path")).toHaveCount(1);
  const box = (await icon.boundingBox())!;
  expect([box.width, box.height]).toEqual([24, 24]);
  await expect(
    row.getByRole("button", { name: "Collega iCloud", exact: true }),
  ).toBeVisible();
});
