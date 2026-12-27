import type { Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { expect, test } from "../fixtures/casa";
import { makeCall, THURSDAY, withNest } from "../fixtures/impegno-occupato";
import { blockingViolations } from "../fixtures/impegni";

// CA-25 of #1072: the view «occupato» of A3 at 390 and 1280 and the one of the
// panel at 1280, light and dark; the focus of the page goes to the `h1`.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});
test.describe.configure({ timeout: 90_000 });

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "le finestre sono nei test");
});

async function expectNoViolations(page: Page, label: string) {
  await waitForAnimationsToEnd(page);
  expect(await blockingViolations(page), label).toEqual([]);
}

test("CA-25: pagina e pannello, chiaro e buio; fuoco sull'h1", async ({
  page,
  baseURL,
}) => {
  await withNest(async (nest) => {
    const call = await makeCall(nest);
    await nest.signIn(page, baseURL, "Laura");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/impegni/${call}?giorno=${THURSDAY}`);
        const heading = page.getByRole("heading", {
          level: 1,
          name: "Occupato · Marco",
        });
        await expect(heading).toBeFocused({ timeout: 20_000 });
        await expectNoViolations(page, `pagina ${width} ${colorScheme}`);
      }

      await page.goto(`/oggi?impegno=${call}&giorno-impegno=${THURSDAY}`);
      const panel = page.getByTestId("impegno-pannello");
      await expect(panel.getByRole("heading", { level: 2 })).toHaveText(
        "Occupato · Marco",
        { timeout: 20_000 },
      );
      await expect(panel.getByRole("heading", { level: 1 })).toHaveCount(0);
      await expectNoViolations(page, `pannello ${colorScheme}`);
    }
  });
});
