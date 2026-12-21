import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// Shared pieces for A13 · Il tuo Nest (#797): axe on the new gallery examples
// (light and dark), keyboard order of the invite actions and touch areas.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

const IDS = [
  "ds-barra-invita",
  "ds-barra-sottotitolo-caricamento",
  "ds-nest-a13",
  "ds-invito-messaggio",
] as const;

async function openGallery(page: Page, aspetto: "chiaro" | "scuro") {
  await page.emulateMedia({
    colorScheme: aspetto === "scuro" ? "dark" : "light",
    reducedMotion: "reduce",
  });
  await page.goto("/design-system");
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-aspetto", value);
  }, aspetto);
  await waitHydrated(page.getByTestId("ds-riga-persona"));
}

for (const aspetto of ["chiaro", "scuro"] as const) {
  for (const id of IDS) {
    test(`${id}, tema ${aspetto}: nessuna violazione grave`, async ({
      page,
    }) => {
      await openGallery(page, aspetto);
      await waitForAnimationsToEnd(page);
      const results = await new AxeBuilder({ page })
        .include(`[data-testid="${id}"]`)
        .analyze();
      expect(serious(results.violations)).toEqual([]);
    });
  }
}

test("barra a 1000 px con la riga: nessuna violazione e ordine del fuoco (#876)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "la barra c'è da 900 px");
  await page.setViewportSize({ width: 1000, height: 800 });
  await openGallery(page, "chiaro");
  const bar = page.getByTestId("ds-barra-invita");
  const results = await new AxeBuilder({ page })
    .include('[data-testid="ds-barra-invita"]')
    .analyze();
  expect(serious(results.violations)).toEqual([]);
  // The actions keep their names and order even with `display: contents`.
  await expect(bar.getByRole("link", { name: /Cerca/ })).toBeVisible();
  await expect(bar.getByRole("link", { name: /notific/i })).toBeVisible();
  await expect(
    bar.getByRole("button", { name: "Invita una persona" }),
  ).toBeVisible();
  // eslint-disable-next-line no-console
  console.log(`ALBERO ${await bar.ariaSnapshot()}`);
});

test("«Manda di nuovo» e «Annulla l'invito»: Tab in ordine, fuoco visibile", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const root = page.getByTestId("ds-nest-a13");
  const again = root.getByRole("button", { name: "Manda di nuovo" });
  const cancel = root.getByRole("button", { name: "Annulla l'invito" });
  await again.focus();
  await expect(again).toBeFocused();
  await expect(again).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Tab");
  await expect(cancel).toBeFocused();
  await expect(cancel).toHaveCSS("outline-style", "solid");
});

test("aree di tocco di «Manda di nuovo» e «Annulla l'invito»: almeno 44 px", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "area di tocco sul telefono");
  await openGallery(page, "chiaro");
  const root = page.getByTestId("ds-nest-a13");
  for (const name of ["Manda di nuovo", "Annulla l'invito"]) {
    const button = root.getByRole("button", { name });
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    // The touch area is wider than the drawing (a transparent ::before):
    // look at the points 22 px above and below the centre.
    for (const dy of [-21, 21]) {
      const hit = await page.evaluate(
        ([x, y, label]) => {
          const el = document.elementFromPoint(x as number, y as number);
          return !!el
            ?.closest("button")
            ?.textContent?.includes(label as string);
        },
        [cx, cy + dy, name],
      );
      expect(hit, `${name} a ${dy}px dal centro`).toBe(true);
    }
  }
});
