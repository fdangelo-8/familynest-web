import { expect, test, type Page } from "@playwright/test";
import { ICON_PATHS } from "../../src/components/ui/Icon/icon-paths";

// A1b shared pieces (#1002, for #1001 and #534): icons, home tiles and
// Personalizza in the gallery section #oggi-a1b, against
// docs/specifiche/534-oggi-grafica.md §2 and §6.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

async function open(page: Page, width: number, height = 800) {
  await page.setViewportSize({ width, height });
  await page.goto("/design-system?oggi-a1b=1");
  await expect(page.locator("#oggi-a1b")).toBeVisible();
}

test("#1002: le icone grip-vertical, rows-2 e minus sono nello sprite una volta sola", async ({
  page,
}) => {
  await open(page, 390, 844);
  for (const name of ["grip-vertical", "rows-2", "minus"]) {
    expect(ICON_PATHS, name).toHaveProperty(name);
    await expect(page.locator(`svg.sprite-icone #i-${name}`), name).toHaveCount(
      1,
    );
  }
  expect(ICON_PATHS["minus"]).toBe('<path d="M5 12h14" />');
  expect(ICON_PATHS["rows-2"]).toBe(
    '<rect width="18" height="18" x="3" y="3" rx="2" /> <path d="M3 12h18" />',
  );
  await expect(page.locator("svg.sprite-icone symbol")).toHaveCount(
    Object.keys(ICON_PATHS).length,
  );
});

test("#1002: il riquadro di casa ha filo, raggio 16, padding 16 e nessuna ombra", async ({
  page,
}) => {
  await open(page, 390, 844);
  const tile = page.getByTestId("ds-riquadro-spesa");
  const style = await tile.evaluate((node) => {
    const cs = getComputedStyle(node);
    return {
      border: cs.borderTopWidth,
      radius: cs.borderTopLeftRadius,
      padding: cs.paddingTop,
      shadow: cs.boxShadow,
      borderColor: cs.borderTopColor,
    };
  });
  expect(style.border).toBe("1px");
  expect(style.radius).toBe("16px");
  expect(style.padding).toBe("16px");
  expect(style.shadow).toBe("none");
  const filo = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.color = "var(--color-filo-2)";
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  expect(style.borderColor).toBe(filo);
});

test("#1002: il + leggero è un cerchio da 32 con area da 44, il titolo pesa 700 e il conto 400", async ({
  page,
}) => {
  await open(page, 390, 844);
  const tile = page.getByTestId("ds-riquadro-spesa");
  const plus = tile.getByRole("button", { name: "Aggiungi alla spesa" });
  const box = await plus.boundingBox();
  expect(box!.width).toBe(32);
  expect(box!.height).toBe(32);
  const circle = await plus.evaluate((node) => {
    const cs = getComputedStyle(node);
    const area = getComputedStyle(node, "::before");
    return {
      width: area.width,
      height: area.height,
      border: cs.borderTopWidth,
      radius: cs.borderTopLeftRadius,
    };
  });
  // The area of touch is the ::before
  expect(circle.width).toBe("44px");
  expect(circle.height).toBe("44px");
  expect(circle.border).toBe("1px");
  expect(parseFloat(circle.radius)).toBeGreaterThanOrEqual(16);
  const title = await tile
    .locator(".riquadro-casa__titolo")
    .evaluate((node) => {
      const cs = getComputedStyle(node);
      const count = getComputedStyle(
        node.querySelector(".riquadro-casa__conto")!,
      );
      return {
        weight: cs.fontWeight,
        size: cs.fontSize,
        line: cs.lineHeight,
        countWeight: count.fontWeight,
      };
    });
  expect(title).toEqual({
    weight: "700",
    size: "16px",
    line: "22px",
    countWeight: "400",
  });
});

test("#1002: «Altre 3 cose» è un collegamento sottolineato con area da 44", async ({
  page,
}) => {
  await open(page, 390, 844);
  const more = page
    .getByTestId("ds-riquadro-spesa")
    .getByRole("link", { name: "Altre 3 cose", exact: true });
  await expect(more).toBeVisible();
  const box = await more.boundingBox();
  // The line of text is 22 high and starts at the edge of the rows (x = 40)
  expect(box!.height).toBe(22);
  const tile = await page.getByTestId("ds-riquadro-spesa").boundingBox();
  expect(box!.x - tile!.x).toBe(17);
  const area = await more.evaluate((node) => {
    const cs = getComputedStyle(node, "::before");
    return parseFloat(cs.height);
  });
  expect(area).toBeGreaterThanOrEqual(44);
  expect(
    await more.evaluate((node) => getComputedStyle(node).textDecorationLine),
  ).toBe("underline");
});

test("#1002: le righe del riquadro hanno il filo tra l'una e l'altra e la spunta tonda con area da 44", async ({
  page,
}) => {
  await open(page, 390, 844);
  const rows = page.getByTestId("ds-riquadro-spesa").locator("li");
  await expect(rows).toHaveCount(3);
  const lines = await rows.evaluateAll((nodes) =>
    nodes.map((node) => getComputedStyle(node).boxShadow),
  );
  expect(lines[0]).toBe("none");
  expect(lines[1]).toContain("inset");
  expect(lines[2]).toContain("inset");
  // Measures of og1-14 (2x): two lines 64, one line 59, the
  // «Spesa» tile 291 high and the first row 53 from the edge of the tile
  const heights = await rows.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().height),
  );
  expect(heights).toEqual([64, 59, 64]);
  const tile = page.getByTestId("ds-riquadro-spesa");
  const tileBox = await tile.boundingBox();
  const firstBox = await rows.first().boundingBox();
  expect(firstBox!.y - tileBox!.y).toBe(53);
  expect(tileBox!.height).toBe(291);
  const check = rows
    .first()
    .getByRole("checkbox", { name: "Segna «Latte intero» come preso" });
  await expect(check).toHaveAttribute("aria-checked", "false");
  await check.click();
  await expect(check).toHaveAttribute("aria-checked", "true");
  const area = await check.evaluate((node) => {
    const cs = getComputedStyle(node, "::before");
    return [cs.width, cs.height];
  });
  expect(area).toEqual(["44px", "44px"]);
});

test("#1002: il blocco data della scadenza mette «mar» sopra «24»", async ({
  page,
}) => {
  await open(page, 390, 844);
  const date = page
    .getByTestId("ds-riquadro-scadenze")
    .locator(".riga-lista__data")
    .first();
  const day = await date.locator(".riga-lista__data-giorno").boundingBox();
  const number = await date.locator(".riga-lista__data-numero").boundingBox();
  expect(day!.y).toBeLessThan(number!.y);
  await expect(date).toContainText("mar");
  await expect(date).toContainText("24");
});

test("#1002: «solo il conto» è una riga sola, un collegamento con la freccia", async ({
  page,
}) => {
  await open(page, 390, 844);
  const tile = page.getByTestId("ds-riquadro-solo-conto");
  await expect(tile.getByRole("link")).toHaveCount(1);
  await expect(tile.getByRole("link")).toHaveText("Scadenze · 2");
  await expect(tile.locator("a svg.riga-lista__freccia")).toHaveCount(1);
  const link = await tile.getByRole("link").boundingBox();
  const box = await tile.boundingBox();
  expect(link!.width).toBeCloseTo(box!.width - 2, 0);
  expect(link!.height).toBeGreaterThanOrEqual(64);
});

test("#1002: Personalizza ha due gruppi con titolo 700 21/27 e conto 400", async ({
  page,
}) => {
  await open(page, 390, 844);
  await expect(
    page.getByRole("heading", { name: "In Oggi 5", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Non in Oggi 3", exact: true }),
  ).toBeVisible();
  const style = await page.locator("#ds-in-oggi").evaluate((node) => {
    const cs = getComputedStyle(node);
    const count = getComputedStyle(
      node.querySelector(".gruppo-personalizza__conto")!,
    );
    return {
      weight: cs.fontWeight,
      size: cs.fontSize,
      line: cs.lineHeight,
      countWeight: count.fontWeight,
    };
  });
  expect(style).toEqual({
    weight: "700",
    size: "21px",
    line: "27px",
    countWeight: "400",
  });
  await expect(page.getByTestId("ds-gruppo-in-oggi").locator("li")).toHaveCount(
    5,
  );
  await expect(
    page.getByTestId("ds-gruppo-non-in-oggi").locator("li"),
  ).toHaveCount(3);
});

test("#1002: la maniglia è un pulsante con area da 44 e la misura sta a destra", async ({
  page,
}) => {
  await open(page, 390, 844);
  const row = page.getByTestId("ds-personalizza-giornata");
  const handle = row.getByRole("button", { name: "Sposta La giornata" });
  const area = await handle.evaluate((node) => {
    const cs = getComputedStyle(node, "::before");
    const own = getComputedStyle(node);
    return [own.width, own.height, cs.width, cs.height];
  });
  expect(area).toEqual(["24px", "24px", "44px", "44px"]);
  await expect(handle).toHaveAttribute(
    "aria-describedby",
    "ds-personalizza-aiuto",
  );
  const size = row.getByRole("button", {
    name: "Misura di La giornata: Esteso",
    exact: true,
  });
  const sizeBox = await size.boundingBox();
  const rowBox = await row.boundingBox();
  expect(sizeBox!.x + sizeBox!.width).toBeCloseTo(rowBox!.x + rowBox!.width, 0);
  const sizeArea = await size.evaluate((node) =>
    parseFloat(getComputedStyle(node, "::before").height),
  );
  expect(sizeArea).toBeGreaterThanOrEqual(44);
  const handleBox = await handle.boundingBox();
  expect(handleBox!.x).toBeLessThan(sizeBox!.x);
});

test("#1002: le righe da aggiungere hanno il cerchio + con area da 44 e il titolo in 600", async ({
  page,
}) => {
  await open(page, 390, 844);
  const add = page
    .getByTestId("ds-gruppo-non-in-oggi")
    .getByRole("button", { name: "Metti Animali in Oggi" });
  const style = await add.evaluate((node) => {
    const cs = getComputedStyle(node);
    const area = getComputedStyle(node, "::before");
    const title = getComputedStyle(
      node.parentElement!.querySelector(".riga-personalizza__titolo")!,
    );
    return {
      width: cs.width,
      radius: cs.borderTopLeftRadius,
      area: [area.width, area.height],
      weight: title.fontWeight,
    };
  });
  expect(style.width).toBe("40px");
  expect(parseFloat(style.radius)).toBeGreaterThanOrEqual(20);
  expect(style.area).toEqual(["44px", "44px"]);
  expect(style.weight).toBe("600");
});

test("#1002: le righe di Personalizza hanno il passo di 71 (og1-15) e la riga presa non ha fondo", async ({
  page,
}) => {
  await open(page, 390, 844);
  for (const group of ["ds-gruppo-in-oggi", "ds-gruppo-non-in-oggi"]) {
    const tops = await page
      .getByTestId(group)
      .locator("li")
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().top));
    // The first row has no line above it (70); the others are 71
    for (let i = 2; i < tops.length; i += 1) {
      expect(tops[i]! - tops[i - 1]!, group).toBe(71);
    }
  }
  const background = await page
    .getByTestId("ds-personalizza-spesa")
    .evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(background).toBe("rgba(0, 0, 0, 0)");
});

test("#1002: la riga presa si alza di 2 px in 200 ms; con movimento ridotto resta ferma", async ({
  page,
}) => {
  await open(page, 390, 844);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const taken = page.getByTestId("ds-personalizza-spesa");
  await expect(taken).toHaveClass(/riga-personalizza--presa/);
  // The change of preference starts the 200 ms transition: wait for its end
  await expect
    .poll(() => taken.evaluate((node) => getComputedStyle(node).transform))
    .toBe("matrix(1, 0, 0, 1, 0, -2)");
  const duration = await taken.evaluate(
    (node) => getComputedStyle(node).transitionDuration,
  );
  expect(duration).toContain("0.2s");
  const resting = await page
    .getByTestId("ds-personalizza-giornata")
    .evaluate((node) => getComputedStyle(node).transform);
  expect(resting).toBe("none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await taken.evaluate((node) => {
    const cs = getComputedStyle(node);
    return { transform: cs.transform, duration: cs.transitionDuration };
  });
  expect(reduced.transform).toBe("none");
  expect(reduced.duration).toBe("0s");
});

for (const width of [390, 1280]) {
  test(`#1002: a ${width} px la sezione non fa scorrere la pagina di lato`, async ({
    page,
  }) => {
    await open(page, width, width === 390 ? 844 : 800);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
