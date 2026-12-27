import { expect, test, type Page } from "@playwright/test";

/**
 * `useRowPresence` and the fade of `CheckRow` (#1033), on the public gallery
 * (`?righe-presenza=1`). The fade out is slowed down, so the order of the rows
 * can be read while they leave.
 */

async function open(page: Page) {
  await page.goto("/design-system?righe-presenza=1");
  const section = page.locator("#righe-presenza");
  const rows = section.getByTestId("ds-riga-presenza");
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
  const slow = () =>
    page.addStyleTag({
      content:
        ".riga-lista.riga-lista--esce { animation-duration: 60s !important; }",
    });
  const press = (name: string) =>
    section.getByRole("button", { name, exact: true }).click();
  const leaving = section.locator(".riga-lista--esce");
  return { section, rows, slow, press, leaving };
}

test("two removals in a row keep every leaving row in its place", async ({
  page,
}) => {
  const { rows, slow, press, leaving } = await open(page);
  await slow();
  await press("Togli Pane");
  await press("Togli Uova");
  await expect(leaving).toHaveText(["Pane", "Uova"]);
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
});

test("a row entering at the top does not move the leaving one", async ({
  page,
}) => {
  const { rows, slow, press, leaving } = await open(page);
  await slow();
  await press("Nuova in cima, via l’ultima");
  await expect(leaving).toHaveText(["Uova"]);
  await expect(rows).toHaveText(["Burro", "Latte", "Pane", "Mele", "Uova"]);
});

test("a removed row leaves at the end of the fade and can come back", async ({
  page,
}) => {
  const { section, rows, press } = await open(page);
  await press("Togli Pane");
  await expect(rows).toHaveText(["Latte", "Mele", "Uova"]);
  await press("Annulla");
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
  await expect(section.locator(".riga-lista--torna")).toHaveCount(0);
});

test("«Annulla» during the fade keeps the row", async ({ page }) => {
  const { rows, slow, press, leaving } = await open(page);
  await slow();
  await press("Togli Pane");
  await expect(leaving).toHaveCount(1);
  await press("Annulla");
  await expect(leaving).toHaveCount(0);
  await expect(rows).toHaveText(["Latte", "Pane", "Mele", "Uova"]);
});

test("a cancelled fade still removes the row", async ({ page }) => {
  const { section, rows, slow, press, leaving } = await open(page);
  await slow();
  await press("Togli Pane");
  await expect(leaving).toHaveCount(1);
  // By tag: a hidden list has no role to be found by.
  const list = section.locator("ul");
  await list.evaluate((node) => (node.style.display = "none"));
  await expect(leaving).toHaveCount(0);
  await list.evaluate((node) => (node.style.display = ""));
  await expect(rows).toHaveText(["Latte", "Mele", "Uova"]);
});

test("in a sheet the focus starts on the chosen answer", async ({ page }) => {
  const { press } = await open(page);
  await press("Apri la scelta");
  await expect(
    page.getByRole("radio", { name: "Svuota tutta la lista", exact: true }),
  ).toBeFocused();
});
