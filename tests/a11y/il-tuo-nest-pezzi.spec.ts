import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #618: accessibility of the shared pieces of «Il tuo Nest» on the gallery.

async function blocking(page: Page, include?: string) {
  const builder = new AxeBuilder({ page });
  if (include) builder.include(include);
  const results = await builder.analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

for (const theme of ["chiaro", "scuro"] as const) {
  test.describe(`aspetto ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/design-system");
      await waitHydrated(page.getByTestId("ds-riga-persona"));
      if (theme === "scuro") {
        await page.evaluate(() =>
          document.documentElement.setAttribute("data-aspetto", "scuro"),
        );
      }
    });

    test("CA-16: foglio «Aggiungi» aperto, con i campi e con l'errore", async ({
      page,
    }) => {
      await page.getByTestId("ds-aggiungi-figlio").click();
      const dialog = page.getByRole("dialog", {
        name: "Aggiungi una persona o un animale",
      });
      await expect(dialog).toBeVisible();
      expect(await blocking(page)).toEqual([]);
      // Error on the name: the field says it with aria-describedby.
      await dialog.getByLabel("Nome").fill("");
      await dialog
        .getByRole("button", { name: "Aggiungi", exact: true })
        .click();
      const name = dialog.getByLabel("Nome");
      await expect(name).toHaveAttribute("aria-invalid", "true");
      expect(await name.getAttribute("aria-describedby")).toBeTruthy();
      expect(await blocking(page)).toEqual([]);
    });

    test("CA-16: animale, con l'avviso dopo un errore del colore", async ({
      page,
    }) => {
      await page.getByTestId("ds-aggiungi-animale-errore").click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      expect(await blocking(page)).toEqual([]);
    });

    test("CA-26: tessere del Nest, anche quella in attesa", async ({
      page,
    }) => {
      await expect(page.getByTestId("ds-tessere-nest")).toBeVisible();
      expect(await blocking(page, '[data-testid="ds-tessere-nest"]')).toEqual(
        [],
      );
    });

    test("CA-43: finestra, titolo di gruppo, riquadro e riga con il pallino", async ({
      page,
    }) => {
      for (const id of [
        "ds-titolo-gruppo",
        "ds-titolo-gruppo-semplice",
        "ds-riquadro-nest",
        "ds-riga-persona",
      ]) {
        expect(await blocking(page, `[data-testid="${id}"]`)).toEqual([]);
      }
      await page.getByTestId("ds-finestra-invito").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(await blocking(page)).toEqual([]);
    });
  });
}

test("«Chi è» con il testo al 200% a 390 px: le voci vanno una sotto l'altra, niente scorre di lato", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/design-system");
  await waitHydrated(page.getByTestId("ds-riga-persona"));
  await page.evaluate(() => {
    // Text at 200%: the root font size is what the user changes.
    document.documentElement.style.fontSize = "200%";
  });
  await page.getByTestId("ds-aggiungi-figlio").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await waitForAnimationsToEnd(page);
  const items = dialog
    .getByRole("group", { name: "Chi è" })
    .getByRole("button");
  await expect(items).toHaveCount(3);
  const boxes = await items.evaluateAll((nodes) =>
    nodes.map((n) => {
      const r = n.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
  // One under the other: each starts below the end of the one before.
  for (let i = 1; i < boxes.length; i += 1) {
    expect(boxes[i]!.y).toBeGreaterThanOrEqual(
      boxes[i - 1]!.y + boxes[i - 1]!.h,
    );
    expect(Math.abs(boxes[i]!.x - boxes[0]!.x)).toBeLessThanOrEqual(1);
  }
  // Nothing is cut: every label fits its button, and the sheet does not scroll sideways.
  const cut = await items.evaluateAll(
    (nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth).length,
  );
  expect(cut).toBe(0);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});
