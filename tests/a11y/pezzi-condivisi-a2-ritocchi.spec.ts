import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for A2 · Aggiungi, touch-ups after the visual test (#755): axe
// on the new gallery section (light and dark), the focus on the placeholder
// field and the touch areas of the new pieces.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

async function openGallery(page: Page, aspetto: "chiaro" | "scuro") {
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.goto("/design-system?ritocchi-a2=1");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await waitHydrated(page.getByTestId("ds-scelte-visibilita"));
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  test(`ritocchi della galleria, tema ${aspetto}: nessuna violazione grave`, async ({
    page,
  }) => {
    await openGallery(page, aspetto);
    await waitForAnimationsToEnd(page);
    const results = await new AxeBuilder({ page })
      .include("#ritocchi-a2")
      .analyze();
    expect(serious(results.violations)).toEqual([]);
  });
}

test("campo con segnaposto: il fuoco si vede e l'errore è collegato al campo", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const input = page.getByTestId("ds-segnaposto-errore");
  await input.focus();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  const describedBy = await input.getAttribute("aria-describedby");
  expect(describedBy).toBeTruthy();
  await expect(page.locator(`[id="${describedBy}"]`)).toHaveText(
    "Scrivi un titolo per continuare.",
  );
  // The label is still the accessible name of the field.
  await expect(input).toHaveAccessibleName("Titolo");
  // The ring of the field with focus is drawn inside the box (2 px).
  const ring = await input.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(ring).not.toBe("none");
});

test("aree di tocco: giorni tondi e schede di scelta, almeno 44 px", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const targets = [
    page.getByTestId("ds-sottofoglio").locator(".scelta-giorni .chip"),
    page.getByTestId("ds-scelte-visibilita").getByRole("radio"),
  ];
  for (const group of targets) {
    const count = await group.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
      const found = await group.nth(index).boundingBox();
      expect(found!.height).toBeGreaterThanOrEqual(43.9);
      expect(found!.width).toBeGreaterThanOrEqual(43.9);
    }
  }
});

test("#766: campo frase alto 83 al 100% e più alto con il testo al 200%", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openGallery(page, "chiaro");
  const field = page.getByTestId("ds-campo-frase");
  await expect(field).toBeVisible();
  const normal = (await field.boundingBox())!.height;
  expect(normal).toBeGreaterThanOrEqual(82.9);
  expect(normal).toBeLessThanOrEqual(83.1);
  expect(await field.evaluate((el) => getComputedStyle(el).resize)).toBe(
    "none",
  );
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await expect
    .poll(async () => (await field.boundingBox())!.height)
    .toBeGreaterThan(normal + 20);
  // Only the field itself must stay inside the screen (other gallery examples,
  // like the horizontal filter row, scroll on their own).
  const right = (await field.boundingBox())!;
  expect(right.x + right.width).toBeLessThanOrEqual(390);
  expect(await field.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  const results = await new AxeBuilder({ page })
    .include("#ritocchi-a2")
    .analyze();
  expect(serious(results.violations)).toEqual([]);
});

test("#766: pastiglie a 14 px, 40 px alte e con area di tocco da 44 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openGallery(page, "chiaro");
  const chips = page.getByTestId("ds-sottofoglio").locator(".chip");
  expect(await chips.count()).toBeGreaterThan(0);
  expect(
    await chips.first().evaluate((el) => getComputedStyle(el).fontSize),
  ).toBe("14px");
  for (let i = 0; i < (await chips.count()); i += 1) {
    const box = await chips.nth(i).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(39.9);
    // The touch area is the chip or its ::before, at least 44 px wide.
    const area = await chips.nth(i).evaluate((el) => {
      const before = getComputedStyle(el, "::before");
      return Math.max(
        el.getBoundingClientRect().width,
        parseFloat(before.width),
      );
    });
    expect(area).toBeGreaterThanOrEqual(43.9);
  }
});
