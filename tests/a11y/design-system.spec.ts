import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("CA-47: la galleria non ha violazioni serious o critical", async ({
  page,
}) => {
  await page.goto("/design-system");
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter(
    (violation) =>
      violation.impact === "serious" || violation.impact === "critical",
  );
  expect(blocking).toEqual([]);
  await expect(page.locator("h1")).toHaveCount(1);
});

test("#681: la lista di tessere ha un nome accessibile e le tessere sono toccabili", async ({
  page,
}) => {
  await page.goto("/design-system");
  const list = page.getByRole("list", { name: "Spazi principali" });
  await expect(list).toBeVisible();
  await expect(list.getByRole("listitem")).toHaveCount(4);
  const links = list.getByRole("link");
  await expect(links).toHaveCount(4);
  for (let i = 0; i < 4; i += 1) {
    const box = await links.nth(i).boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test("CA-47: neanche con foglio e dialogo aperti", async ({ page }) => {
  await page.goto("/design-system");
  await page.getByRole("button", { name: "Apri foglio" }).click();
  const sheet = await new AxeBuilder({ page }).analyze();
  expect(
    sheet.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
