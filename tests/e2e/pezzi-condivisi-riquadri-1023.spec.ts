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
      // Circle 26 (#1028): its area ends at +9, the link starts at +12
      roundRightEdge: at(t.right + 8, yt),
      linkLeftEdge: at(a.left + 1, ya),
      between: at(t.right + 10, yt),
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

for (const tile of ["spesa", "da-fare", "scadenze"]) {
  test(`#1023: i quattro angoli dell'area del «+» rispondono al «+» (${tile})`, async ({
    page,
  }) => {
    await open(page);
    const missed = await page
      .getByTestId(`ds-riquadro-${tile}`)
      .evaluate((node) => {
        // Without person and arrow the text of the first row reaches the right
        // edge, under the «+», as in a row of the page with nobody assigned
        const link = node.querySelector("li a.riquadro-casa__testo")!;
        while (link.nextElementSibling) link.nextElementSibling.remove();
        const plus = node.querySelector(".riquadro-casa__aggiungi")!;
        plus.scrollIntoView({ block: "center" });
        const box = plus.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        // 1 px inside the square of 44 px centred on the button
        const reach = 22 - 1;
        return [
          [-reach, -reach],
          [reach, -reach],
          [-reach, reach],
          [reach, reach],
        ].filter(
          ([dx, dy]) =>
            !plus.contains(document.elementFromPoint(x + dx!, y + dy!)),
        );
      });
    expect(missed).toEqual([]);
  });
}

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
  await expect
    .poll(() =>
      tile
        .locator("li")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().height),
        ),
    )
    .toEqual([64, 59, 64]);
  await expect
    .poll(async () => Math.abs((await tile.boundingBox())!.height - 291))
    .toBeLessThanOrEqual(1);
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

/** Tile height, gaps under the last row and margin of the list of rows. */
function bottomOfTile(tile: Locator) {
  return tile.evaluate((node) => {
    const list = node.querySelector(".riquadro-casa__righe")!;
    const last = list.querySelector("li:last-child")!;
    const info = last.querySelector(".riquadro-casa__riga-info")!;
    // An empty inline block sits on the baseline of the text
    const probe = document.createElement("span");
    probe.style.display = "inline-block";
    info.append(probe);
    const baseline = probe.getBoundingClientRect().bottom;
    probe.remove();
    const box = node.getBoundingClientRect();
    const border = parseFloat(getComputedStyle(node).borderBottomWidth);
    return {
      height: box.height,
      underRow: box.bottom - last.getBoundingClientRect().bottom,
      // Down to the border, as in the sum of componenti.md (#1023, point 2)
      underBaseline: box.bottom - border - baseline,
    };
  });
}

test("#1023 CA-T8: senza «Altre» il riquadro è alto 187, 21 sotto la linea di base", async ({
  page,
}) => {
  await open(page);
  const tile = page.getByTestId("ds-riquadro-da-fare");
  await expect
    .poll(async () => Math.abs((await bottomOfTile(tile)).height - 187))
    .toBeLessThanOrEqual(1);
  // 5 of padding left under the row, plus the 1 px line of the tile
  await expect
    .poll(async () => (await bottomOfTile(tile)).underRow)
    .toBeCloseTo(6, 0);
  await expect
    .poll(async () => Math.abs((await bottomOfTile(tile)).underBaseline - 21))
    .toBeLessThanOrEqual(1);
  await expect
    .poll(() => css(tile.locator(".riquadro-casa__righe"), "margin-bottom"))
    .toBe("-11px");
  // With «Altre» nothing changes
  const spesa = page
    .getByTestId("ds-riquadro-spesa")
    .locator(".riquadro-casa__righe");
  await expect.poll(() => css(spesa, "margin-bottom")).toBe("0px");
});

test("#1023 CA-T4: l'area di tocco non esce dalla sua riga", async ({
  page,
}) => {
  await open(page);
  const links = page.locator("#oggi-a1b li > a.riquadro-casa__testo");
  // Spesa 3, Da fare in casa 2, Scadenze 2
  await expect(links).toHaveCount(7);
  await expect
    .poll(() =>
      links.evaluateAll((nodes) =>
        nodes
          .map((node) => {
            const area = parseFloat(getComputedStyle(node, "::before").height);
            const link = node.getBoundingClientRect();
            const row = node.closest("li")!.getBoundingClientRect();
            const middle = link.top + link.height / 2;
            return {
              link: link.height,
              area,
              inside:
                middle - area / 2 >= row.top - 0.5 &&
                middle + area / 2 <= row.bottom + 0.5,
            };
          })
          // 11 above and below the link, never under 44: 44 for one line, 64
          // for two, more when the title wraps (the whole row)
          .filter((a) => !a.inside || a.area !== Math.max(a.link + 22, 44)),
      ),
    )
    .toEqual([]);
});

test("#1023 CA-T6: .riquadri-casa è una griglia a una colonna, 24 dal blocco prima", async ({
  page,
}) => {
  await open(page);
  const tiles = page.locator("#oggi-a1b .riquadri-casa");
  await expect.poll(() => css(tiles, "display")).toBe("grid");
  await expect.poll(() => css(tiles, "margin-top")).toBe("24px");
  await expect
    .poll(() =>
      tiles.evaluate((node) => {
        const width = node.getBoundingClientRect().width;
        const columns = getComputedStyle(node).gridTemplateColumns.split(" ");
        return columns.length === 1 && parseFloat(columns[0]!) === width;
      }),
    )
    .toBe(true);
  // As on the phone page: a plain block before, the margin gives the 24
  await expect
    .poll(() =>
      page.evaluate(() => {
        const host = document.createElement("div");
        const before = document.createElement("div");
        before.style.height = "50px";
        const block = document.createElement("div");
        block.className = "riquadri-casa";
        block.append(document.createElement("div"));
        host.append(before, block);
        document.body.append(host);
        const gap =
          block.getBoundingClientRect().top -
          before.getBoundingClientRect().bottom;
        host.remove();
        return gap;
      }),
    )
    .toBe(24);
});

/** The columns of Oggi on a bare element, with the three blocks of the page. */
function columns(page: Page, panel: boolean) {
  return page.evaluate((withPanel) => {
    const host = document.createElement("div");
    if (withPanel) host.className = "guscio--pannello";
    const grid = document.createElement("div");
    grid.className = "colonne colonne--oggi";
    const day = document.createElement("div");
    day.style.height = "100px";
    const tiles = document.createElement("div");
    tiles.className = "riquadri-casa";
    tiles.style.height = "100px";
    const next = document.createElement("div");
    next.style.height = "100px";
    grid.append(day, tiles, next);
    host.append(grid);
    document.body.append(host);
    const d = day.getBoundingClientRect();
    const t = tiles.getBoundingClientRect();
    const result = {
      marginTop: getComputedStyle(tiles).marginTop,
      // Tiles under the day, or at the top of their own column
      place:
        t.top === d.top ? "accanto" : `sotto ${Math.round(t.top - d.bottom)}`,
    };
    host.remove();
    return result;
  }, panel);
}

for (const [width, height, panel, place] of [
  [1000, 800, false, "sotto 24"],
  [1280, 800, false, "sotto 24"],
  [1280, 800, true, "sotto 24"],
  [1440, 900, false, "accanto"],
  [1440, 900, true, "sotto 24"],
] as const) {
  test(`#1023 CA-T7: riquadri sul computer a ${width} px${panel ? " con il pannello" : ""}`, async ({
    page,
  }) => {
    await open(page, width, height);
    await expect
      .poll(() => columns(page, panel))
      .toEqual({ marginTop: "0px", place });
  });
}

test("#1023 CA-T11: la galleria ha i riquadri in .riquadri-casa e uno senza «Altre»", async ({
  page,
}) => {
  await open(page);
  const block = page.locator("#oggi-a1b div.riquadri-casa");
  for (const tile of ["spesa", "da-fare", "scadenze", "solo-conto"]) {
    await expect(block.getByTestId(`ds-riquadro-${tile}`)).toBeVisible();
  }
  const without = block.getByTestId("ds-riquadro-da-fare");
  await expect(without.locator("li")).toHaveCount(2);
  await expect(without.locator(".riquadro-casa__altre")).toHaveCount(0);
  await expect(
    block.getByTestId("ds-riquadro-spesa").locator(".riquadro-casa__altre"),
  ).toHaveCount(1);
});

// The page «Personalizza Oggi» arrives with A1b (#1021): here the classes are
// measured on a bare element.
for (const [width, height, expected] of [
  [390, 844, { paddingTop: "6px", rowGap: "38px", marginTop: "0px" }],
  // Under 600 px of height the page keeps the shape of the phone (D8)
  [900, 500, { paddingTop: "6px", rowGap: "38px", marginTop: "0px" }],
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
    const wanted = expected ?? (await measure(false));
    await expect.poll(() => measure(true)).toEqual(wanted);
  });
}
