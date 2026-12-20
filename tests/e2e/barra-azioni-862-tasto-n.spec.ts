import { expect, test, type Page } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";

// #862, R3: the primary action of the page takes the place of «Nuovo impegno»
// and answers to the key «N»; it lives together with the secondary action
// (R2). Scenario `?barra-azioni=1` of the gallery: the bar of `/oggi`, a route
// that has «Nuovo impegno», behind the shortcuts of the shell.

async function openScenario(page: Page, width = 1280) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/design-system?barra-azioni=1");
  await waitHydrated(page.getByTestId("ds-barra-campo"));
  await expect(page.getByTestId("ds-barra-scenario")).toBeVisible();
}

const toggle = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

const counts = (page: Page) => page.getByTestId("ds-barra-conti");

// Focus on the page, not on a field: the shortcuts ignore the fields
async function focusBody(page: Page) {
  await page.locator("body").click({ position: { x: 5, y: 5 } });
}

test("le due azioni stanno insieme e «Nuovo impegno» non c'è", async ({
  page,
}) => {
  await openScenario(page);
  const bar = page.getByTestId("barra-alto");
  const primary = bar.getByRole("button", { name: "Nuova idea", exact: true });
  const secondary = bar.getByRole("button", {
    name: "Condividi la lista",
    exact: true,
  });
  await expect(primary).toBeVisible();
  await expect(secondary).toBeVisible();
  await expect(bar.getByRole("link", { name: /Nuovo impegno/ })).toHaveCount(0);
  // Each one goes away without touching the other
  await toggle(page, "Mostra o nascondi la secondaria");
  await expect(secondary).toHaveCount(0);
  await expect(primary).toBeVisible();
  await toggle(page, "Mostra o nascondi la secondaria");
  await toggle(page, "Mostra o nascondi la primaria");
  await expect(primary).toHaveCount(0);
  await expect(secondary).toBeVisible();
  // Without the primary action the route has its own button again
  await expect(bar.getByRole("link", { name: /Nuovo impegno/ })).toBeVisible();
});

test("N preme l'azione primaria (onClick) e non la secondaria", async ({
  page,
}) => {
  await openScenario(page);
  await focusBody(page);
  await page.keyboard.press("n");
  await expect(counts(page)).toHaveText("Secondaria: 0 · Primaria: 1");
  await page
    .getByTestId("barra-alto")
    .getByRole("button", { name: "Condividi la lista", exact: true })
    .click();
  await expect(counts(page)).toHaveText("Secondaria: 1 · Primaria: 1");
});

test("N preme l'azione primaria con indirizzo", async ({ page }) => {
  await openScenario(page);
  await toggle(page, "Primaria come indirizzo");
  const link = page
    .getByTestId("barra-alto")
    .getByRole("link", { name: "Nuova idea", exact: true });
  await expect(link).toHaveAttribute("data-azione-barra", "Nuova idea");
  await focusBody(page);
  await page.keyboard.press("n");
  await expect(page).toHaveURL(/#nuova-idea$/);
});

test("azione primaria inattiva: N non fa niente", async ({ page }) => {
  await openScenario(page);
  await toggle(page, "Rendi inattiva la primaria");
  const button = page
    .getByTestId("barra-alto")
    .getByRole("button", { name: "Nuova idea", exact: true });
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await focusBody(page);
  await page.keyboard.press("n");
  await expect(counts(page)).toHaveText("Secondaria: 0 · Primaria: 0");
  // With an address too: no navigation
  await toggle(page, "Primaria come indirizzo");
  await expect(
    page
      .getByTestId("barra-alto")
      .getByRole("link", { name: "Nuova idea", exact: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await focusBody(page);
  await page.keyboard.press("n");
  await expect(page).not.toHaveURL(/#nuova-idea/);
});

test("l'elenco di «?» mostra «Nuova idea» al posto di «Nuovo impegno»", async ({
  page,
}) => {
  await openScenario(page);
  await focusBody(page);
  await page.keyboard.press("?");
  const list = page.getByRole("dialog");
  await expect(list.getByText("Nuova idea", { exact: true })).toBeVisible();
  await expect(list.getByText("Nuovo impegno", { exact: true })).toHaveCount(0);
});

test("N con il fuoco in un campo non preme niente", async ({ page }) => {
  await openScenario(page);
  const field = page.getByTestId("ds-barra-campo");
  await field.click();
  await page.keyboard.press("n");
  await expect(field).toHaveValue("n");
  await expect(counts(page)).toHaveText("Secondaria: 0 · Primaria: 0");
});

test("«Condividi» con testo e indirizzo nella testata del telefono: inattivo non naviga", async ({
  page,
}) => {
  await openScenario(page, 390);
  await toggle(page, "Secondaria come indirizzo");
  await toggle(page, "Rendi inattiva la secondaria");
  const link = page
    .getByTestId("testata")
    .getByRole("link", { name: "Condividi la lista", exact: true });
  await expect(link).toHaveText("Condividi");
  await expect(link).toHaveAttribute("aria-disabled", "true");
  await expect(link).toHaveAttribute("aria-haspopup", "dialog");
  // Playwright waits for an enabled element: force the click on the inactive one
  await link.click({ force: true });
  await expect(page).not.toHaveURL(/#condividi/);
  await toggle(page, "Rendi inattiva la secondaria");
  await expect(link).not.toHaveAttribute("aria-disabled", "true");
  await link.click();
  await expect(page).toHaveURL(/#condividi$/);
});
