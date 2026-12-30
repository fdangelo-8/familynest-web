import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";

// #1309: from 768 px the bottom sheet is at most 720 px wide and centred. It was
// squeezed to its content on the left, because `max()` mixed a unitless zero with
// lengths and the browser dropped `left` and `right`. Geometry and axe, on the
// gallery, at the tablet sizes (and on a low window, where the phone shape stays).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const MAX_WIDTH = 720;

const SIZES = [
  { width: 768, height: 1024 },
  { width: 800, height: 900 },
  { width: 899, height: 800 },
  { width: 1280, height: 500 },
];

const SHEETS = [
  {
    id: "ds-foglio-azione",
    button: "Apri Nuovo impegno",
    name: "Nuovo impegno",
  },
  {
    id: "ds-foglio-piede",
    button: "Apri Nuova scadenza",
    name: "Nuova scadenza",
  },
];

// Each test sets its own viewport: one project is enough.
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "viewport set by the test");
});

for (const viewport of SIZES) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    for (const sheet of SHEETS) {
      test(`#1309: «${sheet.name}» is centred, no serious violations`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/design-system");
        await waitHydrated(page.getByTestId("ds-data"));
        await page
          .getByTestId(sheet.id)
          .getByRole("button", { name: sheet.button })
          .click();
        const dialog = page.getByRole("dialog", { name: sheet.name });
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveClass(/(^| )foglio( |$)/);
        await waitForAnimationsToEnd(page);

        const margins = await dialog.evaluate((node) => {
          const box = node.getBoundingClientRect();
          return {
            left: box.left,
            right: document.documentElement.clientWidth - box.right,
            width: box.width,
          };
        });
        const expected = (viewport.width - MAX_WIDTH) / 2;
        expect(margins.width).toBeCloseTo(MAX_WIDTH, 0);
        expect(margins.left).toBeCloseTo(expected, 0);
        expect(margins.right).toBeCloseTo(expected, 0);

        const results = await new AxeBuilder({ page }).analyze();
        expect(
          results.violations.filter((v) =>
            ["serious", "critical"].includes(v.impact ?? ""),
          ),
        ).toEqual([]);
      });
    }
  });
}
