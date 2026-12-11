import { expect, test, type Page } from "@playwright/test";

// #759: the shared pieces of the day grid that PR #747 needs: the travel pill
// above a block, the lines of a block that only show whole, the visible
// column separators and the phone header at 200% text. Gallery with
// ?giorno-condivisi-2=1, header in the frame with ?guscio=1&rotta=/calendario.

const GALLERY = "/design-system?giorno-condivisi-2=1";
const FRAME = "/design-system?guscio=1&rotta=/calendario";

test.use({ viewport: { width: 390, height: 844 } });

async function open(page: Page, url = GALLERY) {
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
}

/** The browser font size at 200% (32 px), as a person sets it. It applies to
 * the next navigation, so the page is opened first and then again; the
 * session is never detached (detaching resets the size). */
async function openAt200(page: Page, url: string) {
  await page.goto("/design-system");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
  await open(page, url);
  expect(
    await page.evaluate(() => getComputedStyle(document.body).fontSize),
  ).toBe("30px");
}

/** Every line of a `blocco-orario__righe` that sits in the first column ends
 * inside the container, but the first line of the title (the exception). */
async function checkWholeLines(page: Page, testId: string) {
  const block = page.getByTestId(testId);
  await block.scrollIntoViewIfNeeded();
  const measure = await block.evaluate((el) => {
    const lines = el.querySelector<HTMLElement>(".blocco-orario__righe")!;
    const box = lines.getBoundingClientRect();
    const title = lines.querySelector<HTMLElement>(".blocco-orario__titolo")!;
    const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
    return {
      boxHeight: box.height,
      titleHeight: title.getBoundingClientRect().height,
      lineHeight,
      overflowing: Array.from(lines.children)
        .map((child, index) => {
          const rect = child.getBoundingClientRect();
          return {
            index,
            inFirstColumn: rect.left - box.left < 1,
            bottom: rect.bottom - box.top,
          };
        })
        // the first line of the title stays whatever the height (exception 3)
        .filter(
          (line) =>
            line.index > 0 &&
            line.inFirstColumn &&
            line.bottom > box.height + 0.5,
        ),
    };
  });
  // only whole lines of the title
  const lines = measure.titleHeight / measure.lineHeight;
  expect(Math.abs(lines - Math.round(lines))).toBeLessThan(0.05);
  expect(measure.overflowing).toEqual([]);
}

test.describe("#759 punto 1: viaggio sopra il blocco", () => {
  test("la pastiglia sta sopra, larga quanto la colonna e senza tagli", async ({
    page,
  }) => {
    await open(page);
    const pill = page.getByTestId("giorno2-viaggio");
    const block = page.getByTestId("giorno2-blocco-sotto");
    await pill.scrollIntoViewIfNeeded();
    const [pillBox, blockBox] = await Promise.all([
      pill.boundingBox(),
      block.boundingBox(),
    ]);
    // the pill does not split the column: same width and same left edge
    expect(Math.abs(pillBox!.width - blockBox!.width)).toBeLessThan(0.6);
    expect(Math.abs(pillBox!.x - blockBox!.x)).toBeLessThan(0.6);
    // it starts with the block and is 20 px high
    expect(Math.abs(pillBox!.y - blockBox!.y)).toBeLessThan(0.6);
    expect(Math.abs(pillBox!.height - 20)).toBeLessThan(0.6);
    const style = await pill.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        zIndex: s.zIndex,
        shadow: s.boxShadow,
        left: s.paddingLeft,
        right: s.paddingRight,
      };
    });
    expect(style.zIndex).toBe("1");
    // the thread of the page: 2 px ring outside the pill
    expect(style.shadow).toContain("0px 0px 0px 2px");
    // 3 and 4 columns: 12 on the left, 4 on the right
    expect(style.left).toBe("12px");
    expect(style.right).toBe("4px");
    // «Riprendi» is whole
    const fits = await pill
      .locator(".blocco-orario__titolo")
      .evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(fits).toBe(true);
  });

  test("il blocco sotto comincia dopo la pastiglia e non si sposta", async ({
    page,
  }) => {
    await open(page);
    const pill = page.getByTestId("giorno2-viaggio");
    const block = page.getByTestId("giorno2-blocco-sotto");
    await block.scrollIntoViewIfNeeded();
    const [pillBox, title] = await Promise.all([
      pill.boundingBox(),
      block.locator(".blocco-orario__titolo").boundingBox(),
    ]);
    // 8 px under the pill (20 + 8 of padding)
    expect(title!.y).toBeGreaterThanOrEqual(pillBox!.y + pillBox!.height);
    const padding = await block.evaluate(
      (el) => getComputedStyle(el).paddingTop,
    );
    expect(padding).toBe("28px");
    // the block still lasts one hour (56 px less 4)
    const box = await block.boundingBox();
    expect(Math.abs(box!.height - 52)).toBeLessThan(0.6);
  });

  test("a un quarto d'ora dal blocco il padding cresce di un quarto d'ora", async ({
    page,
  }) => {
    await open(page);
    const block = page.getByTestId("giorno2-blocco-sotto");
    const padding = await block.evaluate((el) => {
      el.classList.remove("blocco-orario--sotto-viaggio");
      el.classList.add("blocco-orario--sotto-viaggio-15");
      return getComputedStyle(el).paddingTop;
    });
    // 56 / 4 + 20 + 8
    expect(padding).toBe("42px");
  });
});

test.describe("#759 punto 1: righe intere", () => {
  test("al 100%: ogni riga è intera o sparisce", async ({ page }) => {
    await open(page);
    await checkWholeLines(page, "giorno2-blocco-righe");
    await checkWholeLines(page, "giorno2-blocco-sotto");
  });

  test("al 200%: ogni riga è intera o sparisce, la prima del titolo resta", async ({
    page,
  }) => {
    await openAt200(page, GALLERY);
    await checkWholeLines(page, "giorno2-blocco-righe");
    await checkWholeLines(page, "giorno2-blocco-sotto");
    // the first line of the title is still there
    const title = page
      .getByTestId("giorno2-blocco-righe")
      .locator(".blocco-orario__titolo");
    expect((await title.boundingBox())!.height).toBeGreaterThan(10);
  });

  test("la seconda riga con parole va a capo, l'intervallo no", async ({
    page,
  }) => {
    await open(page);
    const block = page.getByTestId("giorno2-blocco-righe");
    const styles = await block.evaluate((el) => ({
      phrase: getComputedStyle(el.querySelector(".blocco-orario__ora--frase")!)
        .whiteSpace,
      range: getComputedStyle(el.querySelector(".blocco-orario__intervallo")!)
        .whiteSpace,
    }));
    expect(styles).toEqual({ phrase: "normal", range: "nowrap" });
  });

  test("il nome accessibile resta intero anche con righe nascoste", async ({
    page,
  }) => {
    await open(page);
    // «Liberi insieme» is a div, not a link, as in the page: its text is whole
    const block = page.getByTestId("giorno2-blocco-sotto");
    expect(await block.evaluate((el) => el.tagName)).toBe("DIV");
    await expect(block).toHaveText("Liberi insieme Dalle 18:30, tu e Laura");
    await expect(
      page.getByRole("link", {
        name: "Pranzo con Chiara 12:00 – 13:00 · Da Mario",
        exact: true,
      }),
    ).toBeVisible();
  });
});

test.describe("#759 punto 2: separatori delle colonne", () => {
  for (const [columns, name] of [
    [4, "viaggio sopra il blocco"],
    [2, "separatori delle colonne"],
  ] as const) {
    test(`a ${columns} colonne ci sono ${columns - 1} fili da 1 px`, async ({
      page,
    }) => {
      await open(page);
      const region = page.getByRole("region", {
        name: new RegExp(`${name}$`),
      });
      const lines = region.locator(".area-orari__corsia");
      await expect(lines).toHaveCount(columns - 1);
      const measure = await lines.evaluateAll((els) =>
        els.map((el) => {
          const s = getComputedStyle(el);
          const area = el.closest(".area-orari")!.getBoundingClientRect();
          const rect = el.getBoundingClientRect();
          return {
            width: rect.width,
            background: s.backgroundColor,
            bottom: rect.bottom - area.bottom,
            top: rect.top - area.top,
          };
        }),
      );
      for (const item of measure) {
        expect(item.width).toBe(1);
        expect(item.background).not.toBe("rgba(0, 0, 0, 0)");
        // from the head of the columns to the end of the grid
        expect(item.top).toBeLessThan(0);
        expect(Math.abs(item.bottom)).toBeLessThan(0.6);
      }
    });
  }

  test("un blocco su due colonne copre il filo: sotto il punto c'è il blocco", async ({
    page,
  }) => {
    await open(page);
    const block = page.getByTestId("giorno2-blocco-largo");
    await block.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const hit = await block.evaluate((el) => {
      const region = el.closest(".giorno-persone")!;
      const lane = region.querySelector<HTMLElement>(".area-orari__corsia")!;
      const line = lane.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      // The lanes have `pointer-events: none`, so `elementFromPoint` would
      // skip them even when drawn on top: switch it on for the check only.
      const previous = lane.style.pointerEvents;
      lane.style.pointerEvents = "auto";
      const found = document.elementFromPoint(
        line.left + line.width / 2,
        rect.top + rect.height / 2,
      );
      lane.style.pointerEvents = previous;
      return { inBlock: found !== null && el.contains(found) };
    });
    expect(hit.inBlock).toBe(true);
  });

  test("il filo è del colore --color-filo", async ({ page }) => {
    await open(page);
    const region = page.getByRole("region", {
      name: /separatori delle colonne$/,
    });
    const colors = await region
      .locator(".area-orari__corsia")
      .evaluate((el) => {
        const probe = document.createElement("div");
        probe.style.backgroundColor = "var(--color-filo)";
        document.body.append(probe);
        const expected = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return { line: getComputedStyle(el).backgroundColor, expected };
      });
    expect(colors.line).toBe(colors.expected);
  });
});

test.describe("#759 punto 3: testata al 200%", () => {
  test("il titolo non copre le icone", async ({ page }) => {
    await openAt200(page, FRAME);
    const header = page.getByTestId("testata");
    await expect(header).toBeVisible();
    const title = header.locator(".testata__titolo");
    const actions = header.locator(".testata__azioni");
    const [titleBox, actionsBox] = await Promise.all([
      title.boundingBox(),
      actions.boundingBox(),
    ]);
    expect(titleBox).not.toBeNull();
    expect(actionsBox).not.toBeNull();
    expect(titleBox!.x + titleBox!.width).toBeLessThanOrEqual(
      actionsBox!.x + 0.5,
    );
    // the word breaks inside its box
    expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    // the page does not scroll sideways
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
  });
});

test.describe("#765: la fascia sotto le teste non copre «12:00»", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`con sei persone scorse di lato, «12:00» è intera (${scheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page);
      const view = page.getByRole("region", { name: /sei persone/ });
      await view.scrollIntoViewIfNeeded();
      const scrolled = await view.evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
        const head = el
          .querySelector(".giorno-persone__testa")!
          .getBoundingClientRect();
        const label = Array.from(el.querySelectorAll(".colonna-ore__ora")).find(
          (node) => node.textContent?.trim() === "12:00",
        )!;
        // «12:00» just under the head, where the band of 8 px is
        el.scrollTop += label.getBoundingClientRect().top - (head.bottom + 1);
        return el.scrollLeft;
      });
      expect(scrolled).toBeGreaterThan(0);
      const box = await view.evaluate((el) => {
        const label = Array.from(el.querySelectorAll(".colonna-ore__ora")).find(
          (node) => node.textContent?.trim() === "12:00",
        )!;
        const rect = label.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: 16 };
      });
      const withBand = await page.screenshot({ clip: box });
      await page.addStyleTag({
        content:
          ".giorno-persone__testa > span:first-child::after { display: none !important; }",
      });
      const withoutBand = await page.screenshot({ clip: box });
      expect(withBand.equals(withoutBand)).toBe(true);
    });
  }
});
