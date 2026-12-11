import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitHydrated } from "../fixtures/esplora";

// #748: the shared pieces left after A5 (Giorno 2.0), in the gallery with
// ?giorno-dopo-a5=1, and the frame of the page in the shell with
// ?guscio=1&giorno=1. The pages that use the old classes do not change: the
// new rules are written on new classes, or under `.giorno`.

const GALLERY = "/design-system?giorno-dopo-a5=1";

async function open(page: Page) {
  await page.goto(GALLERY);
  await expect(page.locator("h1")).toHaveText("Design system");
  await page.evaluate(() => document.fonts.ready);
}

/** What is at a point `dy` px above (negative) or below (positive) the block */
async function whoIsAt(
  block: Locator,
  edge: "top" | "bottom",
  dy: number,
): Promise<boolean> {
  // centered, so the area under the block is inside the scrolling region
  await block.evaluate((el) => el.scrollIntoView({ block: "center" }));
  return block.evaluate(
    (el, args) => {
      const rect = el.getBoundingClientRect();
      const y = (args.edge === "top" ? rect.top : rect.bottom) + args.dy;
      const hit = document.elementFromPoint(rect.left + rect.width / 2, y);
      return hit !== null && el.contains(hit);
    },
    { edge, dy },
  );
}

function before(block: Locator) {
  return block.evaluate((el) => {
    const style = getComputedStyle(el, "::before");
    return { content: style.content, height: parseFloat(style.height) };
  });
}

test.describe("#748 punto 5: area di tocco dei blocchi bassi", () => {
  test("isolato: il ::before sale a 44 px e il blocco resta basso", async ({
    page,
  }) => {
    await open(page);
    const block = page.getByTestId("blocco-tocco-isolato");
    const box = await block.boundingBox();
    expect(box?.height ?? 0).toBeLessThan(44);
    const pseudo = await before(block);
    expect(pseudo.content).not.toBe("none");
    expect(pseudo.height).toBeGreaterThanOrEqual(44);
    // the area is reached 6 px above and below the drawn block
    expect(await whoIsAt(block, "top", -6)).toBe(true);
    expect(await whoIsAt(block, "bottom", 6)).toBe(true);
    // and the contents are not seen out of the block: one line of title
    const clamp = await block
      .locator(".blocco-orario__titolo")
      .evaluate((el) => getComputedStyle(el).webkitLineClamp);
    expect(clamp).toBe("1");
  });

  test("45 minuti (38 px): l'area da 44 px si raggiunge sopra e sotto", async ({
    page,
  }) => {
    await open(page);
    const block = page.getByTestId("blocco-tocco-45");
    const box = await block.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(30);
    expect(box?.height ?? 0).toBeLessThan(44);
    expect((await before(block)).height).toBeGreaterThanOrEqual(44);
    expect(await whoIsAt(block, "top", -2.5)).toBe(true);
    expect(await whoIsAt(block, "bottom", 2.5)).toBe(true);
  });

  test("testo al 200%: il titolo non esce dal blocco", async ({ page }) => {
    // The browser font size (32 px = 200%), as a person sets it: it also moves
    // the `rem` of the container queries. It applies to the next navigation,
    // so the page is opened first and then again. The session is never
    // detached (detaching resets the size).
    await page.goto("/design-system");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
    await page.goto(GALLERY);
    await expect(page.locator("h1")).toHaveText("Design system");
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => getComputedStyle(document.body).fontSize),
    ).toBe("30px");
    for (const id of ["blocco-tocco-isolato", "blocco-tocco-45"]) {
      const block = page.getByTestId(id);
      await block.scrollIntoViewIfNeeded();
      const lines = block.locator(".blocco-orario__righe");
      await expect(lines).toHaveCount(1);
      const [blockBox, linesBox, overflow] = await Promise.all([
        block.boundingBox(),
        lines.boundingBox(),
        lines.evaluate((el) => getComputedStyle(el).overflow),
      ]);
      expect(blockBox).not.toBeNull();
      expect(linesBox).not.toBeNull();
      // the box of the lines cuts, and it stays inside the block
      expect(overflow).toBe("hidden");
      expect(linesBox!.y).toBeGreaterThanOrEqual(blockBox!.y - 0.5);
      expect(linesBox!.y + linesBox!.height).toBeLessThanOrEqual(
        blockBox!.y + blockBox!.height + 0.5,
      );
      // whole lines only: any child but the title is wholly in or wholly out
      const partial = await lines.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return Array.from(el.children)
          .filter((child) => !child.classList.contains("blocco-orario__titolo"))
          .filter((child) => {
            const r = child.getBoundingClientRect();
            const inside =
              r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5;
            const outside =
              r.top >= box.bottom - 0.5 ||
              r.bottom <= box.top + 0.5 ||
              r.left >= box.right - 0.5;
            return !inside && !outside;
          }).length;
      });
      expect(partial).toBe(0);
      // the title starts inside the box of the lines
      const titleTop = await lines
        .locator(".blocco-orario__titolo")
        .evaluate((el) => el.getBoundingClientRect().top);
      expect(titleTop).toBeGreaterThanOrEqual(linesBox!.y - 0.5);
    }
  });

  test("contiguo: nessun ::before, l'area resta quella del blocco", async ({
    page,
  }) => {
    await open(page);
    for (const id of ["blocco-tocco-contiguo-1", "blocco-tocco-contiguo-2"]) {
      const block = page.getByTestId(id);
      expect((await before(block)).content).toBe("none");
      // the block keeps its cut: overflow hidden, no clip-path
      const cut = await block.evaluate((el) => {
        const style = getComputedStyle(el);
        return { overflow: style.overflow, clipPath: style.clipPath };
      });
      expect(cut).toEqual({ overflow: "hidden", clipPath: "none" });
    }
    const first = page.getByTestId("blocco-tocco-contiguo-1");
    const second = page.getByTestId("blocco-tocco-contiguo-2");
    // outside the drawn block there is nothing of the block
    expect(await whoIsAt(first, "bottom", 1.5)).toBe(false);
    expect(await whoIsAt(second, "top", -1.5)).toBe(false);
    // inside it is the block
    expect(await whoIsAt(first, "bottom", -3)).toBe(true);
    expect(await whoIsAt(second, "top", 3)).toBe(true);
  });

  test("viaggio: il ::before c'è da isolato e non c'è da contiguo", async ({
    page,
  }) => {
    await open(page);
    const alone = await before(page.getByTestId("viaggio-isolato"));
    expect(alone.content).not.toBe("none");
    expect(alone.height).toBeGreaterThanOrEqual(44);
    const touching = await before(page.getByTestId("viaggio-contiguo"));
    expect(touching.content).toBe("none");
  });

  test("l'elenco dei blocchi è un ol senza numeri, margini e rientro", async ({
    page,
  }) => {
    await open(page);
    const list = page.getByTestId("giorno-elenco");
    expect(await list.evaluate((el) => el.tagName)).toBe("OL");
    const style = await list.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        type: s.listStyleType,
        padding: s.paddingLeft,
        margin: s.marginTop + " " + s.marginLeft,
      };
    });
    expect(style).toEqual({ type: "none", padding: "0px", margin: "0px 0px" });
    // the blocks are placed on the area, not on the list
    const inside = await page
      .getByTestId("blocco-tocco-isolato")
      .evaluate((el) => {
        const area = el.closest(".area-orari")!.getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        return rect.left >= area.left && rect.right <= area.right + 1;
      });
    expect(inside).toBe(true);
  });
});

test("#748 punto 2: il contorno «Alla stessa ora» sta sopra la sua parte", async ({
  page,
}) => {
  await open(page);
  const group = page.getByTestId("contorno-parte-2-2");
  const block = page.getByTestId("blocco-parte-2-2");
  const [g, b] = await Promise.all([group.boundingBox(), block.boundingBox()]);
  expect(g).not.toBeNull();
  expect(b).not.toBeNull();
  expect(Math.abs(g!.x - b!.x)).toBeLessThan(0.6);
  expect(Math.abs(g!.width - b!.width)).toBeLessThan(0.6);
  // it is the second half of the column, not the first
  const first = await page
    .locator(".blocco-orario.parte-2-1")
    .last()
    .boundingBox();
  expect(g!.x).toBeGreaterThan(first!.x + first!.width / 2);
});

test("#748 punto 4: i blocchi dello scheletro sono posizionati", async ({
  page,
}) => {
  await open(page);
  const group = page.getByTestId("giorno-scheletro-blocchi");
  const blocks = group.locator(".skeleton--blocco");
  await expect(blocks).toHaveCount(3);
  const rects = await blocks.evaluateAll((els) =>
    els.map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        position: getComputedStyle(el).position,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      };
    }),
  );
  for (const rect of rects) {
    expect(rect.position).toBe("absolute");
    expect(rect.width).toBeGreaterThan(0);
    expect(rect.height).toBeGreaterThan(0);
  }
  // 9:00 and 10:00 differ by one hour: per-2 is two hours less 4 px
  const hour = rects[1]!.y - rects[0]!.y;
  expect(hour).toBeGreaterThan(40);
  expect(Math.abs(rects[0]!.height - (2 * hour - 4))).toBeLessThan(1);
  // the second block is in the second column
  expect(rects[1]!.x).toBeGreaterThan(rects[0]!.x + rects[0]!.width / 2);
  // the third is wide two columns
  expect(rects[2]!.width).toBeGreaterThan(rects[0]!.width * 1.8);
});

test("#748 punto 6: la voce attuale del selettore chiama onCurrentClick", async ({
  page,
}) => {
  await open(page);
  const switcher = page.getByTestId("selettore-voce-corrente");
  const current = switcher.getByRole("button", { name: "Giorno" });
  await waitHydrated(current);
  await expect(current).toHaveAttribute("aria-pressed", "true");
  const taps = page.getByTestId("selettore-voce-corrente-tocchi");
  await expect(taps).toHaveText("Toccata la voce attuale: 0");
  await current.click();
  await expect(taps).toHaveText("Toccata la voce attuale: 1");
  await current.focus();
  await page.keyboard.press("Enter");
  await expect(taps).toHaveText("Toccata la voce attuale: 2");
  // the other voices stay links
  await expect(switcher.getByRole("link")).toHaveCount(2);
});

test.describe("#748 punto 3: la pagina del Giorno non scorre, scorre l'area", () => {
  for (const [width, height] of [
    [390, 844],
    [900, 700],
    [1024, 768],
    [1280, 800],
  ] as const) {
    test(`a ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/design-system?guscio=1&giorno=1&rotta=/calendario");
      const area = page.getByTestId("giorno-cornice-area");
      await waitHydrated(area);
      const measure = await page.evaluate(() => {
        const area = document.querySelector<HTMLElement>(
          '[data-testid="giorno-cornice-area"]',
        )!;
        const rect = area.getBoundingClientRect();
        return {
          pageHeight: document.documentElement.scrollHeight,
          innerHeight: window.innerHeight,
          areaScrolls: area.scrollHeight > area.clientHeight + 1,
          areaBottom: rect.bottom,
          areaHeight: rect.height,
        };
      });
      // nothing of the page scrolls
      expect(measure.pageHeight).toBeLessThanOrEqual(measure.innerHeight);
      // the area of the hours does, and it ends inside the window
      expect(measure.areaScrolls).toBe(true);
      expect(measure.areaBottom).toBeLessThanOrEqual(measure.innerHeight + 1);
      expect(measure.areaHeight).toBeGreaterThan(100);
    });
  }
});
