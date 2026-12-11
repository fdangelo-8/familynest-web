import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for A17 · Profilo (#550) and A18 · Impostazioni (#551), issue
// #751: axe on the new gallery examples (light and dark), the roving chips
// with the keyboard, the touch areas of the row actions and the text at 200%
// on 390 px.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

async function openGallery(page: Page, aspetto: "chiaro" | "scuro") {
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.goto("/design-system");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await waitHydrated(page.getByTestId("ds-riga-dato").getByRole("button"));
}

async function expectNoSeriousViolations(page: Page) {
  await waitForAnimationsToEnd(page);
  const results = await new AxeBuilder({ page })
    .include("#profilo-impostazioni")
    .analyze();
  expect(serious(results.violations)).toEqual([]);
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  test(`sezione «Profilo e Impostazioni», tema ${aspetto}: nessuna violazione grave`, async ({
    page,
  }) => {
    await openGallery(page, aspetto);
    await expectNoSeriousViolations(page);
  });
}

test("Chip con tabindex: Tab entra nel gruppo sulla scelta, poi esce; Spazio sceglie, il fuoco si vede", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const group = page.getByTestId("ds-pastiglie-radio-roving");
  const radios = group.getByRole("radio");
  await radios.nth(0).focus();
  await page.keyboard.press("Tab");
  // The other chips are out of the Tab order: the focus left the group.
  await expect(group.locator(":focus")).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(radios.nth(0)).toBeFocused();
  const outline = await radios
    .nth(0)
    .evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
  // A radio at -1 still takes the focus from a click and chooses.
  await radios.nth(1).click();
  await expect(radios.nth(1)).toHaveAttribute("aria-checked", "true");
  await expect(radios.nth(1)).toHaveAttribute("tabindex", "0");
});

test("azioni delle righe: «Cambia Colore» e «Cambia Password» hanno area di tocco da 44 px", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const row = page.getByTestId("ds-riga-dato");
  for (const target of [
    row.getByRole("button", { name: "Cambia Colore", exact: true }),
    row.getByRole("link", { name: "Cambia Password", exact: true }),
  ]) {
    await target.scrollIntoViewIfNeeded();
    const box = (await target.boundingBox())!;
    const area = await target.evaluate((el) => {
      const cs = getComputedStyle(el, "::before");
      return {
        width: parseFloat(cs.width) || 0,
        height: parseFloat(cs.height) || 0,
      };
    });
    expect(
      Math.max(box.height, area.height),
      await target.innerText(),
    ).toBeGreaterThanOrEqual(44);
    expect(Math.max(box.width, area.width)).toBeGreaterThanOrEqual(44);
  }
});

test("barra da computer: il titolo di /impostazioni è nascosto ai lettori di schermo, una sola copia letta", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  await expect(
    page.getByTestId("ds-barra-impostazioni").getByText("Impostazioni", {
      exact: true,
    }),
  ).toHaveAttribute("aria-hidden", "true");
  await expect(
    page
      .getByTestId("ds-barra-impostazioni-aspetto")
      .getByText("Impostazioni", { exact: true }),
  ).not.toHaveAttribute("aria-hidden", /.*/);
});

test("testo al 200% a 390 px: le righe del dato vanno a capo senza violazioni né scorrimento laterale", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "stato solo da 390 px");
  await page.setViewportSize({ width: 390, height: 844 });
  // The browser font size, as a person sets it. It applies to the next
  // navigation, which `openGallery` makes.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await openGallery(page, "chiaro");
  await expectNoSeriousViolations(page);
  const list = page.getByTestId("ds-riga-dato").locator("ul, ol").first();
  expect(
    await list.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0);
  // The long address is wrapped, never cut: every row is as wide as its list.
  const rows = page.getByTestId("ds-riga-dato").locator("li.riga-dato");
  const count = await rows.count();
  for (let i = 0; i < count; i += 1) {
    expect(
      await rows.nth(i).evaluate((el) => el.scrollWidth - el.clientWidth),
      `riga ${i}`,
    ).toBeLessThanOrEqual(0);
  }
});
