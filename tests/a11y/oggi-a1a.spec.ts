import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// A1a shared pieces (#820, for #534): the section #oggi-a1a of the gallery
// (cima, conti, giornata, «adesso», «Domani», «I prossimi giorni», fascia and
// columns), in the light and in the dark theme, at 390 and 1280 px.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

async function blocking(page: Page) {
  const results = await new AxeBuilder({ page }).include("#oggi-a1a").analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
}

for (const scheme of ["light", "dark"] as const) {
  for (const [width, height] of [
    [390, 844],
    [1280, 800],
  ] as const) {
    test(`#820: pezzi di Oggi senza violazioni, tema ${scheme}, ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/design-system?oggi-a1a=1");
      await expect(page.locator("#oggi-a1a")).toBeVisible();
      expect(await blocking(page)).toEqual([]);
    });
  }
}

test("#820: i conti si toccano con 44 px e la pastiglia «adesso» si legge", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/design-system?oggi-a1a=1");
  const links = page.getByTestId("ds-conti").first().getByRole("link");
  await expect(links).toHaveCount(3);
  for (let i = 0; i < 3; i += 1) {
    const box = await links.nth(i).boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  const pill = page.getByTestId("ds-oggi-adesso").locator(".adesso__ora");
  await expect(pill).toHaveText("15:52");
});

test("#820: col testo ingrandito niente scorrimento laterale", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/design-system?oggi-a1a=1");
  await expect(page.locator("#oggi-a1a")).toBeVisible();
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const overflow = await page.evaluate(() => {
    const section = document.querySelector("#oggi-a1a")!;
    return section.scrollWidth - section.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
});
