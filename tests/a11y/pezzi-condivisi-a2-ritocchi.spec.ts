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
  await waitHydrated(page.getByTestId("ds-scelte-nitide"));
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
  await expect(
    page.getByRole("textbox", { name: "Titolo", exact: true }).first(),
  ).toBeVisible();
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
    page.getByTestId("ds-scelte-nitide").getByRole("radio"),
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
