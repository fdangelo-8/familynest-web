import { expect, test } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";

// #865: section #liste-desideri at 390 px with text at 200%: no sideways
// scroll and nothing sticks out of its example. 200% as in galleria-200.spec.ts
// (CDP Page.setFontSizes before the navigation).

test.describe("Liste desideri a 390 px con testo al 200% (#865)", () => {
  test.beforeEach(({ page }, testInfo) => {
    void page;
    test.skip(
      testInfo.project.name !== "desktop",
      "larghezza impostata dal test",
    );
  });

  test("la sezione non scorre di lato e niente esce dal suo esempio", async ({
    page,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/design-system");
    await page.evaluate(() => document.fonts.ready);
    const section = page.locator("#liste-desideri");
    await expect(section).toBeVisible();
    await waitForAnimationsToEnd(page);
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(widths.scroll).toBe(widths.client);
    const outside = await section.evaluate((root) => {
      const out: string[] = [];
      for (const fig of root.querySelectorAll("figure")) {
        const box = fig.getBoundingClientRect();
        for (const el of fig.querySelectorAll("*")) {
          const r = el.getBoundingClientRect();
          if (r.width === 0) continue;
          if (r.left < box.left - 1 || r.right > box.right + 1) {
            out.push(
              `${el.className} ${Math.round(r.left)}-${Math.round(r.right)}`,
            );
          }
        }
      }
      return out;
    });
    expect(outside).toEqual([]);
  });
});
