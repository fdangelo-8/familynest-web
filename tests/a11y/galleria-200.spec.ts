import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";

// #779 (part C of #768): at 390 px with text at 200% the gallery must not scroll
// sideways, and the Selector keeps its count and icon inside the item.
// 200% is set like in the other tests: CDP Page.setFontSizes (standard 32)
// BEFORE the navigation, with the session kept attached.

const PATHS = [
  "/design-system",
  "/design-system?giorno-dopo-a5=1",
  "/design-system?giorno-condivisi-2=1",
];

async function open(page: Page, path: string, fontPx: 16 | 32) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: fontPx } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path);
  await expect(page.locator("main").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForAnimationsToEnd(page);
}

/** Selector items whose count or icon sticks out of the item (1 px tolerance). */
async function stickingOut(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const voce of document.querySelectorAll(".selettore__voce")) {
      const box = voce.getBoundingClientRect();
      if (box.width === 0) continue;
      for (const part of voce.querySelectorAll(
        ".selettore__conteggio, svg.icona, svg.icona--s",
      )) {
        const r = part.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.left < box.left - 1 || r.right > box.right + 1) {
          out.push(
            `${part.getAttribute("class")} ${Math.round(r.left)}-${Math.round(r.right)} in ${Math.round(box.left)}-${Math.round(box.right)}`,
          );
        }
      }
    }
    return out;
  });
}

test.describe("Galleria a 390 px con testo al 200% (#779)", () => {
  test.beforeEach(({ page }, testInfo) => {
    void page;
    test.skip(
      testInfo.project.name !== "desktop",
      "larghezza impostata dal test",
    );
  });

  for (const path of PATHS) {
    test(`CA-1: ${path} non scorre di lato`, async ({ page }) => {
      await open(page, path, 32);
      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(widths.client).toBe(390);
      expect(widths.scroll).toBe(390);
    });

    for (const [label, px] of [
      ["100%", 16],
      ["200%", 32],
    ] as const) {
      test(`CA-2/CA-3: ${path}, conteggio e icona restano nella voce a ${label}`, async ({
        page,
      }) => {
        await open(page, path, px);
        expect(await stickingOut(page)).toEqual([]);
      });
    }
  }

  test("CA-3: l'icona di selettore--carta non esce dal bottone a 200%", async ({
    page,
  }) => {
    await open(page, "/design-system", 32);
    const carta = page.locator(".selettore--carta").first();
    await carta.scrollIntoViewIfNeeded();
    const outside = await carta.evaluate((root) => {
      const bad: number[] = [];
      for (const voce of root.querySelectorAll(".selettore__voce")) {
        const b = voce.getBoundingClientRect();
        for (const icon of voce.querySelectorAll("svg")) {
          const r = icon.getBoundingClientRect();
          if (r.left < b.left - 1 || r.right > b.right + 1) bad.push(r.left);
        }
      }
      return bad;
    });
    expect(outside).toEqual([]);
  });
});
