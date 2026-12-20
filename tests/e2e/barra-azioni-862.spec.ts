import { expect, test, type Page } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";

// #862: the action of the page in the bars. C1 «Modifica» with visible text in
// the phone header, R2 the same action as a small secondary button before
// «Cerca» in the computer bar, R3 the primary action with the key «N».
// Gallery of `/design-system`.

const tid = (page: Page, id: string) => page.getByTestId(id);

test.beforeEach(async ({ page }) => {
  await page.goto("/design-system");
  await waitHydrated(tid(page, "ds-riga-persona"));
});

test("C1: «Modifica» ha icona e testo visibili nella testata del telefono", async ({
  page,
}, info) => {
  const button = tid(page, "ds-barra-testo-telefono").getByRole("button", {
    name: "Modifica la scheda di Sofia",
    exact: true,
  });
  if (info.project.name !== "mobile") {
    await expect(button).toBeHidden();
    return;
  }
  await expect(button).toBeVisible();
  await expect(button).toHaveText("Modifica");
  await expect(button).toHaveAttribute("aria-haspopup", "dialog");
  await expect(button.locator("svg.icona")).toHaveCount(1);
  await expect(button).toHaveCSS("text-decoration-line", "underline");
  await expect(button).toHaveCSS("font-weight", "600");
  const box = await button.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
});

test("R2: da 1024 px l'azione della pagina è un pulsante secondario piccolo prima di «Cerca»", async ({
  page,
}, info) => {
  const bar = tid(page, "ds-barra-secondaria");
  const button = bar.getByRole("button", {
    name: "Modifica la scheda di Sofia",
    exact: true,
  });
  if (info.project.name === "mobile") {
    await expect(button).toBeHidden();
    return;
  }
  await expect(button).toBeVisible();
  await expect(button).toHaveClass(/btn-secondary/);
  await expect(button).toHaveClass(/btn--piccolo/);
  await expect(button).toHaveText("Modifica");
  await expect(button).toHaveAttribute("aria-haspopup", "dialog");
  const actions = bar.locator(".barra-alto__azioni");
  const buttonBox = await button.boundingBox();
  const searchBox = await actions.locator(".campo-cerca-barra").boundingBox();
  expect(buttonBox && searchBox && buttonBox.x < searchBox.x).toBe(true);
  expect(buttonBox?.height).toBe(40);
});

test("R2: a 1024 px (soglia) il pulsante secondario con il testo è già visibile prima di «Cerca»", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "mobile",
    "il progetto mobile non ha la barra del computer",
  );
  await page.setViewportSize({ width: 1024, height: 800 });
  const bar = tid(page, "ds-barra-secondaria");
  const button = bar.getByRole("button", {
    name: "Modifica la scheda di Sofia",
    exact: true,
  });
  await expect(button).toBeVisible();
  await expect(button).toHaveText("Modifica");
  await expect(button).toHaveClass(/btn-secondary/);
  const buttonBox = await button.boundingBox();
  const searchBox = await bar.locator(".campo-cerca-barra").boundingBox();
  expect(buttonBox && searchBox && buttonBox.x < searchBox.x).toBe(true);
});

test("R3: l'azione principale prende il posto di «Nuovo impegno», con il tasto N", async ({
  page,
}, info) => {
  const bar = tid(page, "ds-barra-primaria-n");
  const button = bar.getByRole("button", { name: "Nuova idea", exact: true });
  if (info.project.name === "mobile") {
    await expect(button).toBeHidden();
    return;
  }
  await expect(button).toBeVisible();
  await expect(button).toHaveClass(/btn-primary/);
  // The key N (aria-keyshortcuts, data-azione-barra, the letter) is shown only
  // by the scenario `?barra-azioni=1`: in the whole gallery it would take the
  // key from the other examples (barra-azioni-862-tasto-n.spec.ts).
  await expect(button).not.toHaveAttribute("aria-keyshortcuts", /.*/);
  await expect(bar.getByRole("link", { name: "Nuovo impegno" })).toHaveCount(0);
  // Not a secondary button in this example
  await expect(bar.locator(".btn-secondary")).toHaveCount(0);
});
