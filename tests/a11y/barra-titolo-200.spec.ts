import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { BAR_WIDTHS, openAt200 } from "../fixtures/barra-titolo-200";
import { withFigli } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1099 (PR #1120, CA-11): the computer bar with text at 200%. No serious or
// critical axe violation, and from the keyboard every control of the bar is
// reached in DOM order, with a visible focus and nothing over it.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({ page }, testInfo) => {
  void page;
  test.skip(
    testInfo.project.name !== "desktop",
    "larghezza impostata dal test",
  );
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const PAGES = ["liste", "lista", "idea"] as const;

for (const which of PAGES) {
  for (const width of BAR_WIDTHS) {
    test(`#1099 CA-11: axe al 200%, ${which}, ${width} px`, async ({
      page,
      baseURL,
    }) => {
      await withFigli(
        async (ctx) => {
          await openAt200(page, baseURL, ctx, which, width);
          const results = await new AxeBuilder({ page })
            .options({ runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })
            .analyze();
          expect(
            results.violations.filter((v) =>
              ["serious", "critical"].includes(v.impact ?? ""),
            ),
          ).toEqual([]);
        },
        { Mia: "2017-05-14" },
      );
    });

    test(`#1099: tastiera sulla barra al 200%, ${which}, ${width} px`, async ({
      page,
      baseURL,
    }) => {
      await withFigli(
        async (ctx) => {
          const bar = await openAt200(page, baseURL, ctx, which, width);
          const controls = bar
            .locator(":is(a[href], button:not([disabled]))")
            .filter({ visible: true });
          const count = await controls.count();
          // At least «Cerca», the bell and one action of the page
          expect(count).toBeGreaterThanOrEqual(3);
          await controls.first().focus();
          for (let index = 0; index < count; index += 1) {
            if (index > 0) await page.keyboard.press("Tab");
            const control = controls.nth(index);
            await expect(control).toBeFocused();
            const state = await control.evaluate((element) => {
              const box = element.getBoundingClientRect();
              const hit = document.elementFromPoint(
                box.left + box.width / 2,
                box.top + box.height / 2,
              );
              return {
                outline: getComputedStyle(element).outlineStyle,
                onTop: hit !== null && element.contains(hit),
                inside: box.left >= 0 && box.right <= window.innerWidth,
              };
            });
            // The first one is focused by script: no ring is asked of it
            if (index > 0) expect(state.outline).not.toBe("none");
            expect(state.onTop).toBe(true);
            expect(state.inside).toBe(true);
          }
          // No trap: one more Tab leaves the bar
          await page.keyboard.press("Tab");
          expect(
            await bar.evaluate((root) => root.contains(document.activeElement)),
          ).toBe(false);
        },
        { Mia: "2017-05-14" },
      );
    });
  }
}
