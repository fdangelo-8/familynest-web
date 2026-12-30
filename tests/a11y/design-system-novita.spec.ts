import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// B5 shared pieces (#781, PR #784): section #novita of the gallery, the sheet
// «Che cosa c'è di nuovo», the slow sheet, initial focus and focus return.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

async function blocking(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

test("#781: sezione Novità della galleria senza violazioni", async ({
  page,
}) => {
  await page.goto("/design-system");
  await expect(page.locator("#novita")).toBeVisible();
  expect(await blocking(page)).toEqual([]);
});

test("#781: foglio delle novità, fuoco su «Ho capito», ordine e ritorno del fuoco", async ({
  page,
}) => {
  await page.goto("/design-system");
  const open = page.getByTestId("ds-novita-foglio-apri");
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Che cosa c'è di nuovo" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Ho capito", exact: true }),
  ).toBeFocused();
  expect(await blocking(page)).toEqual([]);

  // Tab order from the initial focus wraps inside the dialog: X, link, button.
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Chiudi", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("link", { name: "Tutte le novità", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Ho capito", exact: true }),
  ).toBeFocused();

  // Esc closes and gives the focus back to the opener.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  // So does the X.
  await open.click();
  await dialog.getByRole("button", { name: "Chiudi", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

test("#1290: finestra di solo testo alta, scorre da tastiera senza violazioni", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "finestra: computer");
  // Short window and text at 200%: the body of the news does not fit.
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/design-system");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await page.getByTestId("ds-novita-foglio-apri").click();
  const dialog = page.getByRole("dialog", { name: "Che cosa c'è di nuovo" });
  const body = dialog.getByRole("group", { name: "Che cosa c'è di nuovo" });
  await expect(body).toBeVisible();
  expect(
    await body.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeGreaterThan(0);
  expect(await blocking(page)).toEqual([]);

  // Initial focus on «Ho capito», then X and the body.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(body).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect
    .poll(() => body.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
});

test("#781: foglio lento senza violazioni", async ({ page }) => {
  await page.goto("/design-system");
  await page.getByTestId("ds-novita-lento-apri").click();
  await expect(
    page.getByRole("dialog", { name: "Foglio lento" }),
  ).toBeVisible();
  expect(await blocking(page)).toEqual([]);
});

test("#781: aree di tocco di almeno 44 px nel foglio e nelle righe", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "area di tocco: telefono");
  await page.goto("/design-system");
  await page.getByTestId("ds-novita-foglio-apri").click();
  const dialog = page.getByRole("dialog", { name: "Che cosa c'è di nuovo" });
  await expect(dialog).toBeVisible();
  for (const target of [
    dialog.getByRole("button", { name: "Chiudi", exact: true }),
    dialog.getByRole("link", { name: "Tutte le novità", exact: true }),
    dialog.getByRole("button", { name: "Ho capito", exact: true }),
  ]) {
    const box = await target.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});
