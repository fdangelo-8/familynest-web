import { expect, test, type Page } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";

// #797: pieces shared by A13 · Il tuo Nest (#546), on the gallery of
// `/design-system`: «Invita una persona» in the computer bar (CA-1) and the
// classes of the block A13 (CA-2).

const tid = (page: Page, id: string) => page.getByTestId(id);

test.beforeEach(async ({ page }) => {
  await page.goto("/design-system");
  await waitHydrated(tid(page, "ds-riga-persona"));
});

test("CA-1: «Invita una persona» è un pulsante primario piccolo nella barra del computer", async ({
  page,
}, info) => {
  const button = tid(page, "ds-barra-invita").getByRole("button", {
    name: "Invita una persona",
  });
  if (info.project.name === "mobile") {
    await expect(button).toBeHidden();
    return;
  }
  await expect(button).toBeVisible();
  await expect(button).toHaveClass(/btn-primary/);
  await expect(button).toHaveClass(/btn--piccolo/);
  await expect(button).toHaveAttribute("aria-haspopup", "dialog");
  await expect(button.locator("svg.icona")).toHaveCount(1);
  // It sits with the other actions of the bar, after «Cerca» and the bell.
  await expect(
    tid(page, "ds-barra-invita").locator(".barra-alto__azioni > button"),
  ).toHaveCount(1);
});

test("CA-1: gli altri usi di BarAction non cambiano (nessun pulsante senza la variante)", async ({
  page,
}) => {
  await expect(
    tid(page, "ds-barra-sottotitolo").getByRole("button", {
      name: "Invita una persona",
    }),
  ).toHaveCount(0);
});

test("CA-2: spaziature del blocco A13", async ({ page }) => {
  const root = tid(page, "ds-nest-a13");
  const actions = root.locator(".nest__invito-azioni");
  await expect(actions).toHaveCSS("column-gap", "24px");
  await expect(actions).toHaveCSS("margin-top", "12px");
  await expect(root.locator(".nest__nota")).toHaveCSS("margin-top", "8px");
  await expect(root.locator(".nest__vuoto")).toHaveText(
    "Nessun animale, per ora.",
  );
  await expect(root.locator(".nest__fondo")).toHaveCSS(
    "border-top-width",
    "1px",
  );
});

test("CA-2: segno del link dentro il campo del messaggio", async ({ page }) => {
  const root = tid(page, "ds-invito-messaggio");
  const mark = root.locator(".invito-messaggio__segno");
  await expect(mark).toBeVisible();
  await expect(mark).toHaveCSS("position", "absolute");
  const box = await root.locator("textarea").boundingBox();
  const markBox = await mark.boundingBox();
  expect(markBox!.y).toBeGreaterThan(box!.y);
  expect(markBox!.y + markBox!.height).toBeLessThanOrEqual(
    box!.y + box!.height,
  );
});
