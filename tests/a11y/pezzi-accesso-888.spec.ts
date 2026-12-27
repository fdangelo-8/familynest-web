import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #888: axe on the pieces shared by the access pages, light and dark, at 390
// and 1280 px (the two projects), keyboard order and touch areas.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const serious = (violations: { impact?: string | null }[]) =>
  violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));

const IDS = [
  "ds-accesso-cornice-entrata",
  "ds-accesso-cornice-pagina",
  "ds-accesso-cornice-senza-freccia",
  "ds-consensi",
  "ds-consenso-solo",
  "ds-attesa",
  "ds-attesa-pronta",
  "ds-riga-legale",
  "ds-marchi-fornitori",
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
  await waitHydrated(page.getByTestId("ds-consensi"));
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

test("consensi: Tab in ordine (casella, link, casella, casella), fuoco visibile", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const root = page.getByTestId("ds-consensi");
  const first = root.getByRole("checkbox").first();
  await first.focus();
  await expect(first).toHaveCSS("outline-style", "solid");
  const order = [
    root.getByRole("link", { name: "Informativa", exact: true }),
    root.getByRole("link", { name: "Termini", exact: true }),
    root.getByRole("checkbox").nth(1),
    root.getByRole("checkbox").nth(2),
  ];
  for (const next of order) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    await expect(next).toHaveCSS("outline-style", "solid");
  }
});

test("aree di tocco delle caselle dei consensi: almeno 44 px", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "area di tocco sul telefono");
  await openGallery(page, "chiaro");
  const root = page.getByTestId("ds-consensi");
  const boxes = root.getByRole("checkbox");
  for (let i = 0; i < 3; i++) {
    const box = boxes.nth(i);
    await box.scrollIntoViewIfNeeded();
    const rect = (await box.boundingBox())!;
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    for (const dy of [-21, 21]) {
      const hit = await page.evaluate(
        ([x, y]) =>
          !!document
            .elementFromPoint(x as number, y as number)
            ?.closest('[role="checkbox"]'),
        [cx, cy + dy],
      );
      expect(hit, `casella ${i} a ${dy}px dal centro`).toBe(true);
    }
  }
});

test("riga di attesa: fuoco visibile anche quando non si può premere", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  const row = page.getByTestId("ds-riga-attesa");
  await row.focus();
  await expect(row).toBeFocused();
  await expect(row).toHaveCSS("outline-style", "solid");
});

test("testo al 200%: niente scorrimento laterale e testo intero", async ({
  page,
}) => {
  await openGallery(page, "chiaro");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  for (const id of [
    "ds-consensi",
    "ds-consenso-solo",
    "ds-attesa",
    "ds-attesa-pronta",
  ]) {
    const root = page.getByTestId(id);
    await root.scrollIntoViewIfNeeded();
    // Every element that owns text stays inside the example: nothing is cut
    // or pushed out to the side.
    const outside = await root.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll("*"))
        .filter((c) =>
          Array.from(c.childNodes).some(
            (n) => n.nodeType === 3 && (n.textContent ?? "").trim() !== "",
          ),
        )
        .filter((c) => {
          const r = c.getBoundingClientRect();
          return r.left < box.left - 1 || r.right > box.right + 1;
        })
        .map((c) => c.textContent?.trim().slice(0, 30));
    });
    expect(outside, `${id} a 200%`).toEqual([]);
  }
  const results = await new AxeBuilder({ page })
    .include('[data-testid="ds-consensi"]')
    .analyze();
  expect(serious(results.violations)).toEqual([]);
});

test("senza movimento: l'entrata non anima nulla", async ({ page }) => {
  await openGallery(page, "chiaro");
  const frame = page
    .getByTestId("ds-accesso-cornice-entrata")
    .locator(".accesso-cornice");
  await expect(frame).not.toHaveClass(/accesso-cornice--animata/);
  const name = await frame
    .locator(".entrata__foglio")
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(name).toBe("none");
});
