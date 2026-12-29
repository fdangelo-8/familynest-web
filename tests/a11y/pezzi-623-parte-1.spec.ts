import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ARRIVAL_TOAST_KEY } from "../../src/lib/arrival-toast";
import { hasTestUser, signInAs } from "../fixtures/visual-login";
import { statusMessages } from "../fixtures/status";

// Accessibility of the shared pieces of #623 part 1 (PR #675): the tall-tile
// example of the gallery and the arrival toast «Nuova password salvata.»,
// in the light and in the dark theme, at 390 and 1280 px (the two projects).

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

async function expectNoBlocking(page: Page, include?: string) {
  const builder = new AxeBuilder({ page });
  if (include) builder.include(include);
  const results = await builder.analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
  ).toEqual([]);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`galleria, tessere alte, sistema ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test("axe sull'esempio e su tutta la pagina, contrasto compreso", async ({
      page,
    }) => {
      await page.goto("/design-system");
      const example = page.getByTestId("ds-tessere-alte");
      await expect(example).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // Public pages follow the system, whatever the cookie says.
      await expect(page.locator("html")).toHaveAttribute(
        "data-aspetto",
        "sistema",
      );
      await expectNoBlocking(page, '[data-testid="ds-tessere-alte"]');
      await expectNoBlocking(page);
    });

    test("tessere raggiungibili da tastiera, anello visibile, tocco di 44 px", async ({
      page,
    }) => {
      await page.goto("/design-system");
      const example = page.getByTestId("ds-tessere-alte");
      const tiles = example.locator("a, button");
      const count = await tiles.count();
      for (let i = 0; i < count; i += 1) {
        const tile = tiles.nth(i);
        await tile.scrollIntoViewIfNeeded();
        await tile.focus();
        const ring = await tile.evaluate((el) => {
          const s = getComputedStyle(el);
          return (
            (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
            s.boxShadow !== "none"
          );
        });
        expect(ring).toBe(true);
        const box = await tile.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
    });
  });
}

test("tessere alte: 160 px da 900 px di larghezza, invariate sotto", async ({
  page,
}) => {
  await page.goto("/design-system");
  const first = page.getByTestId("ds-tessere-alte").locator("> *").first();
  await expect(first).toBeVisible();
  const height = (await first.boundingBox())!.height;
  const width = page.viewportSize()!.width;
  if (width >= 900) expect(height).toBeGreaterThanOrEqual(160);
  else expect(height).toBeLessThan(160);
});

test.describe("toast d'arrivo «Nuova password salvata.»", () => {
  test.skip(!hasTestUser("A"), "utente di prova A non configurato");

  for (const scheme of ["light", "dark"] as const) {
    test(`axe e contrasto, sistema ${scheme}`, async ({
      page,
      context,
      baseURL,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      const ok = await signInAs(context, baseURL!, "A");
      test.skip(!ok, "accesso di prova non riuscito");
      await page.addInitScript((key) => {
        if (!window.sessionStorage.getItem("fn-seen")) {
          window.sessionStorage.setItem("fn-seen", "1");
          window.sessionStorage.setItem(key, "password-saved");
        }
      }, ARRIVAL_TOAST_KEY);
      await page.goto("/oggi");
      const toast = statusMessages(page).filter({
        hasText: "Nuova password salvata.",
      });
      await expect(toast).toBeVisible();
      // The toast shows once: the key is gone.
      expect(
        await page.evaluate(
          (key) => window.sessionStorage.getItem(key),
          ARRIVAL_TOAST_KEY,
        ),
      ).toBeNull();
      // The toast fades in: wait until it is fully opaque before measuring.
      await expect
        .poll(() => toast.evaluate((el) => getComputedStyle(el).opacity))
        .toBe("1");
      await expectNoBlocking(page, '[role="status"]');
      await expectNoBlocking(page);
    });
  }

  test("il toast compare una sola volta", async ({
    page,
    context,
    baseURL,
  }) => {
    const ok = await signInAs(context, baseURL!, "A");
    test.skip(!ok, "accesso di prova non riuscito");
    await page.addInitScript((key) => {
      if (!window.sessionStorage.getItem("fn-seen")) {
        window.sessionStorage.setItem("fn-seen", "1");
        window.sessionStorage.setItem(key, "password-saved");
      }
    }, ARRIVAL_TOAST_KEY);
    await page.goto("/oggi");
    await expect(page.getByText("Nuova password salvata.")).toBeVisible();
    await page.reload();
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await expect(page.getByText("Nuova password salvata.")).toHaveCount(0);
  });
});
