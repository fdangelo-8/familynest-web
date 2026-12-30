import { expect, test } from "@playwright/test";
import { holdNavigation } from "../fixtures/held-navigation";
import { withNestA } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// TEMPORARY (#1239): repeats the #932 loading flow with the fixed helper.
// Removed before the pull request is ready.

test.skip(!throwawayConfigured(), throwawaySkipReason);

for (let turn = 0; turn < 24; turn += 1) {
  test(`diag repeat ${turn}`, async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== "desktop", "desktop only");
    test.info().annotations.push({ type: "diag", description: "#1239" });
    await withNestA(async (nest) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await nest.marco.signInContext(page.context(), baseURL as string);
      const { release, clickWhenReady } = await holdNavigation(
        page,
        /\/nest\?_rsc=/,
      );
      await page.goto("/spazi");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await clickWhenReady(
        page
          .getByTestId("barra-laterale")
          .getByRole("link", { name: /Il tuo Nest/ }),
      );
      await expect(
        page.locator("main.pagina--nest").getByText("Caricamento in corso"),
      ).toBeAttached();
      await expect(
        page.getByTestId("barra-alto-sotto-scheletro"),
      ).toBeVisible();
      release();
    });
  });
}
