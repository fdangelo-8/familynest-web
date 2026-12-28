import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { openAs, withAlone } from "../fixtures/nest-a13";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// #1132: accessibility of the computer bar with «Cerca» squeezed, between 900
// and 1100 px: axe in light and dark, name of the link, keyboard order with a
// visible focus, and the key «/».

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(({ page }, info) => {
  void page;
  test.skip(info.project.name !== "desktop", "la barra esiste solo da 900 px");
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const search = (page: Page) =>
  page.getByTestId("barra-alto").getByRole("link", { name: "Cerca" });

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/nest");
  await expect(search(page)).toBeVisible();
  await expect(page.locator(".skeleton")).toHaveCount(0);
  await waitForAnimationsToEnd(page);
}

test("#1132: axe a 900 e 1100 px, chiaro e scuro", async ({
  page,
  baseURL,
}) => {
  await withAlone(async (elena) => {
    await openAs(page, elena, baseURL);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const width of [900, 1100]) {
        await open(page, width);
        const results = await new AxeBuilder({ page }).analyze();
        expect(
          results.violations.filter((v) =>
            ["serious", "critical"].includes(v.impact ?? ""),
          ),
        ).toEqual([]);
      }
    }
  });
});

test("#1132: a 900 px «Cerca» si raggiunge da tastiera, il fuoco si vede e non resta chiuso", async ({
  page,
  baseURL,
}) => {
  await withAlone(async (elena) => {
    await openAs(page, elena, baseURL);
    await open(page, 900);
    const link = search(page);
    await expect(link).toHaveAttribute("aria-keyshortcuts", "/");
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press("Tab");
      if (await link.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(link).toBeFocused();
    await expect(link).not.toHaveCSS("outline-style", "none");
    await page.keyboard.press("Tab");
    await expect(
      page.getByTestId("barra-alto").getByRole("link", { name: /Notifiche/ }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/ricerca/);
  });
});
