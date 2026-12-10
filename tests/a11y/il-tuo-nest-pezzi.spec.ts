import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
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
