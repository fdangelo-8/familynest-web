import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces of Casa 2.0 (#813): axe on the gallery examples (light and
// dark, phone and computer), touch areas, text at 200%, focus order, the
// names of the controls.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

async function openGallery(
  page: Page,
  { aspetto, width }: { aspetto: "chiaro" | "scuro"; width: number },
) {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.goto("/design-system?casa-2-0=1");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await expect(page.locator("#casa-2-0")).toBeAttached();
  await waitHydrated(page.getByTestId("ds-casa-piu-bottone"));
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  for (const width of [390, 1280]) {
    test(`sezione «Casa 2.0», tema ${aspetto}, ${width} px: nessuna violazione grave`, async ({
      page,
    }) => {
      await openGallery(page, { aspetto, width });
      // open the field of the + so it is checked too
      await page.getByTestId("ds-casa-piu-bottone").click();
      await waitForAnimationsToEnd(page);
      const results = await new AxeBuilder({ page })
        .include("#casa-2-0")
        .analyze();
      expect(serious(results.violations)).toEqual([]);
    });
  }
}

test("aree di tocco: spunta, titolo-pulsante e + hanno almeno 44 px", async ({
  page,
}) => {
  await openGallery(page, { aspetto: "chiaro", width: 390 });
  const row = page.getByTestId("ds-casa-riga-principale");
  for (const control of [
    row.getByRole("checkbox"),
    row.getByRole("button", { name: "Modifica: Chiamare l'idraulico" }),
    page.getByTestId("ds-casa-piu-bottone"),
  ]) {
    // the area answers a tap 21 px above and below the centre (44 px high)
    await control.scrollIntoViewIfNeeded();
    // (the title: the area is the column of the text, centred on the row)
    const hits = await control.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const x = rect.x + Math.min(rect.width / 2, 10);
      const around = element.closest(".riga-lista__testo") ?? element;
      const box = around.getBoundingClientRect();
      const centre = box.y + box.height / 2;
      return [-21, 0, 21].map((delta) => {
        const found = document.elementFromPoint(x, centre + delta);
        return found === element || element.contains(found);
      });
    });
    expect(hits).toEqual([true, true, true]);
  }
  // the + and the first row do not overlap: the title of the group is between
  const plus = await page.getByTestId("ds-casa-piu-bottone").boundingBox();
  expect(plus!.width).toBe(44);
  expect(plus!.height).toBe(44);
});

test("voci di Casa: link alti almeno 68, un solo aria-current, nome del menu", async ({
  page,
}) => {
  await openGallery(page, { aspetto: "chiaro", width: 1280 });
  const nav = page
    .getByTestId("ds-casa-cornice")
    .getByRole("navigation", { name: "Sezioni di Casa", exact: true });
  const links = nav.getByRole("link");
  await expect(links).toHaveCount(4);
  for (let i = 0; i < 4; i += 1) {
    const box = await links.nth(i).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(68);
  }
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
});

test("testo al 200% a 390 px: le righe vanno a capo, nessuno scorrimento laterale", async ({
  page,
}) => {
  await openGallery(page, { aspetto: "chiaro", width: 390 });
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const row = page.getByTestId("ds-casa-riga-lunga");
  await expect(row).toBeVisible();
  const box = await row.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(390 + 0.5);
  const avatar = await row.locator(".avatar").boundingBox();
  expect(avatar!.x + avatar!.width).toBeLessThanOrEqual(390 + 0.5);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test("campo del computer: il fuoco da tastiera si vede come anello interno", async ({
  page,
}) => {
  await openGallery(page, { aspetto: "chiaro", width: 1280 });
  const field = page.getByTestId("ds-casa-campo-computer");
  const input = field.getByRole("textbox", {
    name: "Aggiungi una cosa da fare",
    exact: true,
  });
  await input.focus();
  const shadow = await field.evaluate((e) => getComputedStyle(e).boxShadow);
  expect(shadow).toContain("inset");
  // the ring of --border-medio (1.5 px), not the 1 px line of the resting field
  expect(shadow).toMatch(/\b1\.5px\b/);
});
