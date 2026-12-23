import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

// Shared fixes of the home tiles of Oggi (#1023): done row, touch area of the
// row text, sizes and distances, in the gallery section #oggi-a1b.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

async function open(page: Page, width = 390, height = 844) {
  await page.setViewportSize({ width, height });
  await page.goto("/design-system?oggi-a1b=1");
  await expect(page.locator("#oggi-a1b")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function dark(page: Page) {
  await page.evaluate(() => {
    document.documentElement.dataset.aspetto = "scuro";
  });
}

function css(locator: Locator, property: string) {
  return locator.evaluate(
    (node, name) => getComputedStyle(node).getPropertyValue(name),
    property,
  );
}

function tokenColor(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement("div");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
}

for (const theme of ["chiaro", "scuro"] as const) {
  test(`#1023 CA-1a: la riga fatta non usa l'opacità, titolo grigio non barrato (${theme})`, async ({
    page,
  }) => {
    await open(page);
    if (theme === "scuro") await dark(page);
    const row = page
      .getByTestId("ds-riquadro-spesa")
      .locator("li.riquadro-casa__riga--fatta");
    await expect(row).toHaveCount(1);
    for (const part of [
      row,
      row.locator(".riquadro-casa__testo"),
      row.locator(".avatar"),
    ]) {
      await expect.poll(() => css(part, "opacity")).toBe("1");
    }
    const muted = await tokenColor(page, "--color-inchiostro-2");
    const title = row.locator(".riquadro-casa__riga-titolo");
    expect(await css(title, "color")).toBe(muted);
    expect(await css(title, "font-weight")).toBe("400");
    expect(await css(title, "text-decoration-line")).toBe("none");
    expect(await css(row.locator(".riquadro-casa__riga-info"), "color")).toBe(
      muted,
    );
  });

  test(`#1023 CA-4: axe sui riquadri con la riga fatta, senza esclusioni (${theme})`, async ({
    page,
  }) => {
    await open(page);
    if (theme === "scuro") await dark(page);
    await expect(
      page.locator("#oggi-a1b li.riquadro-casa__riga--fatta"),
    ).toHaveCount(1);
    const results = await new AxeBuilder({ page })
      .include("#oggi-a1b")
      .analyze();
    expect(
      results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      ),
    ).toEqual([]);
  });
}

test("#1023: il tondo pieno segna la riga, il secondo tocco la rimette com'era", async ({
  page,
}) => {
  await open(page);
  const tile = page.getByTestId("ds-riquadro-spesa");
  const row = tile.locator("li").first();
  const check = row.getByRole("checkbox");
  await check.click();
  await expect(row).toHaveClass(/riquadro-casa__riga--fatta/);
  await check.click();
  await expect(row).not.toHaveClass(/riquadro-casa__riga--fatta/);
});

test("#1023 CA-1b: --opacity-passato vale ancora 0,5", async ({ page }) => {
  await open(page);
  const value = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--opacity-passato")
      .trim(),
  );
  expect(Number(value)).toBe(0.5);
});

test("#1023 CA-2a: l'area di tocco del testo è alta almeno 44 e larga quanto il link", async ({
  page,
}) => {
  await open(page);
  const links = page
    .getByTestId("ds-riquadro-spesa")
    .locator("a.riquadro-casa__testo");
  await expect(links).toHaveCount(3);
  const areas = await links.evaluateAll((nodes) =>
    nodes.map((node) => {
      const area = getComputedStyle(node, "::before");
      return {
        height: parseFloat(area.height),
        width: parseFloat(area.width),
        link: node.getBoundingClientRect().width,
      };
    }),
  );
  // Two lines 64, one line 44
  expect(areas.map((a) => a.height)).toEqual([64, 44, 64]);
  for (const area of areas) expect(area.width).toBeCloseTo(area.link, 0);
});

/** What answers at the points of CA-2b, in one reading of the page. */
function hits(page: Page) {
  return page.evaluate(() => {
    const tile = document.querySelector('[data-testid="ds-riquadro-spesa"]')!;
    tile.scrollIntoView({ block: "center" });
    // Points 1-4 on the one-line row («Pane integrale»: area 44 in a row of
    // 59); the border between rows under the two-line row above it
    const [above, row] = Array.from(tile.querySelectorAll("li"));
    const aboveLink = above!.querySelector("a.riquadro-casa__testo")!;
    const check = row!.querySelector(".tondo-spunta")!;
    const link = row!.querySelector("a.riquadro-casa__testo")!;
    const t = check.getBoundingClientRect();
    const a = link.getBoundingClientRect();
    const yt = t.top + t.height / 2;
    const ya = a.top + a.height / 2;
    const h = parseFloat(getComputedStyle(link, "::before").height);
    const y0 = above!.getBoundingClientRect().bottom;
    const aboveX = aboveLink.getBoundingClientRect().left + 1;
    const at = (x: number, y: number) => {
      const node = document.elementFromPoint(x, y);
      if (check.contains(node)) return "tondo";
      if (link.contains(node)) return "link";
      if (aboveLink.contains(node)) return "link sopra";
      return row!.contains(node) ? "riga" : "altro";
    };
    return {
      rowHeight: row!.getBoundingClientRect().height,
      areaHeight: h,
      roundRightEdge: at(t.right + 9, yt),
      linkLeftEdge: at(a.left + 1, ya),
      between: at(t.right + 13, yt),
      insideTop: at(a.left + 1, ya - (h / 2 - 1)),
      insideBottom: at(a.left + 1, ya + (h / 2 - 1)),
      outsideTop: at(a.left + 1, ya - (h / 2 + 1)),
      outsideBottom: at(a.left + 1, ya + (h / 2 + 1)),
      aboveBorder: at(aboveX, y0 - 1),
      belowBorder: at(aboveX, y0 + 1),
    };
  });
}

test("#1023 CA-2b: ai bordi dell'area risponde il link, accanto al tondo il tondo", async ({
  page,
}) => {
  await open(page);
  await expect
    .poll(() => hits(page))
    .toEqual({
      rowHeight: 59,
      areaHeight: 44,
      roundRightEdge: "tondo",
      linkLeftEdge: "link",
      between: "riga",
      insideTop: "link",
      insideBottom: "link",
      outsideTop: "riga",
      outsideBottom: "riga",
      aboveBorder: "link sopra",
      belowBorder: "riga",
    });
});

test("#1023 CA-T1 e CA-T2: titoli a 16/22 e righe sotto a 14/20", async ({
  page,
}) => {
  await open(page);
  const muted = await tokenColor(page, "--color-inchiostro-2");
  for (const [title, info] of [
    [".riquadro-casa__riga-titolo", ".riquadro-casa__riga-info"],
    [".riga-personalizza__titolo", ".riga-personalizza__info"],
  ] as const) {
    const first = page.locator(`#oggi-a1b ${title}`).first();
    expect(await css(first, "font-size"), title).toBe("16px");
    expect(await css(first, "line-height"), title).toBe("22px");
    expect(await css(first, "font-weight"), title).toBe("400");
    const under = page.locator(`#oggi-a1b ${info}`).first();
    expect(await css(under, "font-size"), info).toBe("14px");
    expect(await css(under, "line-height"), info).toBe("20px");
    expect(await css(under, "color"), info).toBe(muted);
  }
  const toAdd = page
    .getByTestId("ds-gruppo-non-in-oggi")
    .locator(".riga-personalizza__titolo")
    .first();
  expect(await css(toAdd, "font-weight")).toBe("600");
});

test("#1023 CA-T3 e CA-T5: padding delle righe, altezze e passo", async ({
  page,
}) => {
  await open(page);
  const tile = page.getByTestId("ds-riquadro-spesa");
  expect(await css(tile.locator("li").first(), "padding-top")).toBe("11px");
  expect(await css(tile.locator("li").first(), "padding-bottom")).toBe("11px");
  expect(
    await tile
      .locator("li")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().height),
      ),
  ).toEqual([64, 59, 64]);
  expect(
    Math.abs((await tile.boundingBox())!.height - 291),
  ).toBeLessThanOrEqual(1);
  // The step between two rows of the same group is 71 (og1-15)
  const rows = page.getByTestId("ds-gruppo-in-oggi").locator("li");
  await expect(rows).toHaveCount(5);
  await expect
    .poll(() =>
      rows.evaluateAll(
        (nodes) =>
          nodes[4]!.getBoundingClientRect().top -
          nodes[3]!.getBoundingClientRect().top,
      ),
    )
    .toBe(71);
  const row = page.getByTestId("ds-personalizza-giornata");
  expect(await css(row, "padding-top")).toBe("14px");
  expect(await css(row, "padding-bottom")).toBe("14px");
  const size = row.locator(".riga-personalizza__misura");
  expect(await css(size, "font-size")).toBe("15px");
  // Unchanged: --text-corpo-* (15/22)
  expect(await css(size, "line-height")).toBe("22px");
});

test("#1023 CA-T8: senza «Altre» il riquadro è alto 187", async ({ page }) => {
  await open(page);
  const tile = page.getByTestId("ds-riquadro-da-fare");
  const box = (await tile.boundingBox())!;
  expect(Math.abs(box.height - 187)).toBeLessThanOrEqual(1);
  const last = (await tile.locator("li").last().boundingBox())!;
  // 5 of padding left under the row, plus the 1 px line of the tile
  expect(box.y + box.height - (last.y + last.height)).toBeCloseTo(6, 0);
});

test("#1023 CA-T6 e CA-T7: 24 sopra i riquadri, 0 dentro .colonne--oggi", async ({
  page,
}) => {
  await open(page);
  const tiles = page.locator("#oggi-a1b .riquadri-casa");
  expect(await css(tiles, "margin-top")).toBe("24px");
  await tiles.evaluate((node) => {
    node.parentElement!.classList.add("colonne", "colonne--oggi");
  });
  expect(await css(tiles, "margin-top")).toBe("0px");
});

// The page «Personalizza Oggi» arrives with A1b (#1021): here the classes are
// measured on a bare element.
for (const [width, height, expected] of [
  [390, 844, { paddingTop: "6px", rowGap: "38px", marginTop: "0px" }],
  [1280, 800, null],
] as const) {
  test(`#1023 CA-T10: la cima di Personalizza a ${width} px`, async ({
    page,
  }) => {
    await open(page, width, height);
    const measure = (modified: boolean) =>
      page.evaluate((on) => {
        const main = document.createElement("div");
        main.className = `pagina pagina-desktop pagina-desktop--centrata${on ? " pagina--personalizza" : ""}`;
        const title = document.createElement("h2");
        title.className = `impostazioni__titolo${on ? " impostazioni__titolo--cima" : ""}`;
        main.append(title);
        document.body.append(main);
        const result = {
          paddingTop: getComputedStyle(main).paddingTop,
          rowGap: getComputedStyle(main).rowGap,
          marginTop: getComputedStyle(title).marginTop,
        };
        main.remove();
        return result;
      }, modified);
    // On the computer nothing changes
    expect(await measure(true)).toEqual(expected ?? (await measure(false)));
  });
}
