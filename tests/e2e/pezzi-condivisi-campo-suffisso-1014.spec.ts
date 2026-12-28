import { expect, test, type Locator, type Page } from "@playwright/test";
import { setClock } from "../fixtures/casa";
import { ideasOfNest, listPath } from "../fixtures/desideri";
import { waitHydrated } from "../fixtures/esplora";
import { withFigli, type FigliCtx } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1014: `TextField` with a fixed unit at the end of the box, and «€» in
// «Costa circa» of the sheet «Nuova idea» (A15). Both projects (390 and 1280).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOV_18 = new Date("2026-11-18T10:00:00Z");
const PRICE_ERROR = "Scrivi solo il numero, per esempio 45 o 24,90.";

const box = async (locator: Locator) => {
  const found = await locator.boundingBox();
  if (!found) throw new Error("elemento senza riquadro");
  return found;
};

const scatolaOf = (input: Locator) => input.locator("xpath=..");
const suffixOf = (input: Locator) =>
  scatolaOf(input).locator(".campo__suffisso");

/** «€» is inside the box of the field, on the right of the input. */
async function expectSuffixInBox(input: Locator) {
  const suffix = suffixOf(input);
  await expect(suffix).toHaveText("€");
  await expect(suffix).toBeVisible();
  await expect
    .poll(async () => {
      const outer = await box(scatolaOf(input));
      const inner = await box(suffix);
      const field = await box(input);
      return (
        inner.x >= outer.x &&
        inner.y >= outer.y &&
        inner.x + inner.width <= outer.x + outer.width + 0.5 &&
        // At the end of the box, not just somewhere on the right.
        inner.x + inner.width >= outer.x + outer.width - 1 &&
        inner.y + inner.height <= outer.y + outer.height + 0.5 &&
        // The box of the text ends before the unit: they never overlap.
        field.x + field.width <= inner.x + 0.5 &&
        inner.x > outer.x + outer.width / 2
      );
    })
    .toBe(true);
}

test.describe("galleria", () => {
  const fields = (page: Page) =>
    page.getByTestId("ds-campo-suffisso").getByRole("textbox");

  test.beforeEach(async ({ page }) => {
    await page.goto("/design-system?campo-suffisso=1");
    await expect(page.getByTestId("ds-campo-suffisso")).toBeVisible();
    await waitHydrated(page.getByTestId("ds-campo-suffisso"));
  });

  test("CA-1: «€» sta dentro la scatola, a destra", async ({ page }) => {
    await expect(fields(page)).toHaveCount(3);
    for (const input of await fields(page).all()) {
      await expectSuffixInBox(input);
    }
  });

  test("CA-2: un valore lungo non passa sotto «€»", async ({ page }) => {
    const input = fields(page).nth(1);
    await input.fill("99999,99");
    await expectSuffixInBox(input);
    const fits = await input.evaluate((el: HTMLInputElement) => {
      return el.scrollWidth <= el.clientWidth;
    });
    expect(fits).toBe(true);
  });

  test("CA-3: toccando «€» il fuoco va nel campo", async ({ page }) => {
    const input = fields(page).first();
    await expect(input).not.toBeFocused();
    await suffixOf(input).click();
    await expect(input).toBeFocused();
    await suffixOf(input).click();
    await expect(input).toBeFocused();
  });

  test("CA-4: «€» è nella descrizione del campo, anche con l'errore", async ({
    page,
  }) => {
    const empty = fields(page).first();
    await expect(empty).toHaveAccessibleName("Costa circa");
    await expect(empty).toHaveAccessibleDescription("€");
    const wrong = fields(page).nth(2);
    await expect(wrong).toHaveAttribute("aria-invalid", "true");
    await expect(wrong).toHaveAccessibleDescription(`€ ${PRICE_ERROR}`);
  });
});

/** Opens the list of Mia and the sheet «Nuova idea». */
async function openSheet(
  page: Page,
  baseURL: string | undefined,
  ctx: FigliCtx,
): Promise<Locator> {
  await setClock(page, NOV_18);
  await ctx.nest.signIn(page, baseURL, "Ugo");
  await page.goto(listPath(ctx.mia));
  await page.getByRole("button", { name: "Aggiungi un'idea per Mia" }).click();
  const dialog = page.getByRole("dialog", { name: "Nuova idea per Mia" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("foglio «Nuova idea»", () => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);

  test("CA-5, CA-6, CA-7, CA-8: «€» solo in «Costa circa», errore invariato, 45 salvato come 4500", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    await withFigli(
      async (ctx) => {
        const dialog = await openSheet(page, baseURL, ctx);
        const price = dialog.getByLabel("Costa circa", { exact: true });
        const what = dialog.getByLabel("Che cosa", { exact: true });

        await expectSuffixInBox(price);
        await expect(price).toHaveAccessibleDescription("€");

        // Without `suffix`: no element and the whole box for the value.
        await expect(suffixOf(what)).toHaveCount(0);
        await expect(scatolaOf(what)).toHaveClass("campo__scatola");
        await expect(what).toHaveCSS("padding-right", "16px");
        await expect(what).toHaveCSS("padding-left", "16px");
        // The only unit of the sheet is the one of «Costa circa».
        await expect(dialog.locator(".campo__suffisso")).toHaveCount(1);
        expect((await box(what)).width).toBeCloseTo(
          (await box(scatolaOf(what))).width,
          0,
        );

        await what.fill("Puzzle");
        await price.fill("ciao");
        await dialog
          .getByRole("button", { name: "Aggiungi", exact: true })
          .click();
        await expect(dialog.getByText(PRICE_ERROR)).toBeVisible();
        await expect(price).toBeFocused();
        await expect(price).toHaveAttribute("aria-invalid", "true");
        await expect(price).toHaveAccessibleDescription(`€ ${PRICE_ERROR}`);
        // The message is under the field.
        const message = await box(dialog.getByText(PRICE_ERROR));
        const priceBox = await box(scatolaOf(price));
        expect(message.y).toBeGreaterThanOrEqual(
          priceBox.y + priceBox.height - 0.5,
        );
        expect(await ideasOfNest(ctx)).toEqual([]);

        await price.fill("45");
        // The unit is not part of the value.
        await expect(price).toHaveValue("45");
        await dialog
          .getByRole("button", { name: "Aggiungi", exact: true })
          .click();
        await expect(dialog).toBeHidden({ timeout: 30_000 });
        const rows = page
          .getByRole("main")
          .locator(".lista-desideri__righe > li");
        await expect(rows).toHaveCount(1);
        await expect(rows).toContainText("circa 45 €");
        expect((await rows.innerText()).match(/€/g)).toHaveLength(1);
        const saved = await ideasOfNest(ctx);
        expect(saved).toHaveLength(1);
        expect(saved[0]!.price_cents).toBe(4500);
      },
      { Mia: "2017-05-14" },
    );
  });
});
