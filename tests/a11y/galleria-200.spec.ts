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

    test(`CA-2/CA-3: ${path}, conteggio e icona restano nella voce a 200%`, async ({
      page,
    }) => {
      await open(page, path, 32);
      expect(await stickingOut(page)).toEqual([]);
    });
  }

  test("CA-3: l'icona di selettore--carta (esempio con icone) non esce dal bottone a 200%", async ({
    page,
  }) => {
    await open(page, "/design-system", 32);
    const carta = page.getByTestId("selettore-icone");
    await carta.scrollIntoViewIfNeeded();
    const result = await carta.evaluate((root) => {
      const bad: number[] = [];
      let icons = 0;
      for (const voce of root.querySelectorAll(".selettore__voce")) {
        const b = voce.getBoundingClientRect();
        for (const icon of voce.querySelectorAll("svg.icona--s")) {
          icons += 1;
          const r = icon.getBoundingClientRect();
          if (r.left < b.left - 1 || r.right > b.right + 1) bad.push(r.left);
        }
      }
      return {
        bad,
        icons,
        paper: root.matches(".selettore--carta, .selettore--carta *")
          ? true
          : root.querySelector(".selettore--carta") !== null,
      };
    });
    expect(result.paper).toBe(true);
    expect(result.icons).toBeGreaterThan(0);
    expect(result.bad).toEqual([]);
  });

  // At 100% nothing changes: every item stays on one line and 32 px high
  // (the selector 40 px), as before the fix.
  test("a 100% le voci restano su una riga e alte come prima", async ({
    page,
  }) => {
    await open(page, "/design-system", 16);
    const rows = await page.evaluate(() => {
      const out: Array<{ h: number; box: number; lines: number }> = [];
      for (const voce of document.querySelectorAll(".selettore__voce")) {
        const box = voce.getBoundingClientRect();
        if (box.width === 0) continue;
        // Text on a second line would sit away from the middle of the item.
        const middle = box.top + box.height / 2;
        let offCenter = 0;
        const walker = document.createTreeWalker(voce, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.textContent?.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) {
            if (r.width > 0 && Math.abs(r.top + r.height / 2 - middle) > 8) {
              offCenter += 1;
            }
          }
        }
        const sel = voce.closest(".selettore")!.getBoundingClientRect();
        out.push({ h: box.height, box: sel.height, lines: 1 + offCenter });
      }
      return out;
    });
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.lines).toBe(1);
      expect(row.h).toBeLessThanOrEqual(32.5);
      expect(row.box).toBeLessThanOrEqual(40.5);
    }
  });
});
