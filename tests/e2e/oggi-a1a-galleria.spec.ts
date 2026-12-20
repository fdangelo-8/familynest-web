import { expect, test, type Page } from "@playwright/test";

// A1a shared pieces (#820, for #534): geometry of the gallery section
// #oggi-a1a against docs/specifiche/534-oggi-grafica.md §2.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

async function open(page: Page, width: number, height = 800) {
  await page.setViewportSize({ width, height });
  await page.goto("/design-system?oggi-a1a=1");
  await expect(page.locator("#oggi-a1a")).toBeVisible();
}

function columnsOf(page: Page) {
  return page
    .getByTestId("ds-colonne-oggi")
    .evaluate(
      (node) =>
        getComputedStyle(node).gridTemplateColumns.split(" ").filter(Boolean)
          .length,
    );
}

test("#820: colonne di Oggi, una, due e tre a seconda della larghezza", async ({
  page,
}) => {
  await open(page, 1000);
  expect(await columnsOf(page)).toBe(1);
  await open(page, 1280);
  expect(await columnsOf(page)).toBe(2);
  expect(
    await page
      .getByTestId("ds-colonne-oggi")
      .evaluate((node) => getComputedStyle(node).columnGap),
  ).toBe("32px");
  expect(
    await page
      .locator("#oggi-a1a .fascia-oggi .cima-oggi__data")
      .evaluate((node) => {
        const cs = getComputedStyle(node);
        return [cs.fontSize, cs.lineHeight];
      }),
  ).toEqual(["15px", "20px"]);
  await open(page, 1440);
  expect(await columnsOf(page)).toBe(3);
});

test("#820: i conti sono tre colonne con il filo, il numero pesa 700 a 24/28", async ({
  page,
}) => {
  await open(page, 390, 844);
  const counts = page.getByTestId("ds-conti").first();
  const style = await counts.evaluate((node) => {
    const cs = getComputedStyle(node);
    const number = getComputedStyle(node.querySelector(".conti__numero")!);
    return {
      columns: cs.gridTemplateColumns.split(" ").length,
      top: cs.borderTopWidth,
      bottom: cs.borderBottomWidth,
      weight: number.fontWeight,
      size: number.fontSize,
      line: number.lineHeight,
    };
  });
  expect(style).toEqual({
    columns: 3,
    top: "1px",
    bottom: "1px",
    weight: "700",
    size: "24px",
    line: "28px",
  });
});

test("#820: «adesso» ha il filo di 2 px e la pastiglia sul giallo", async ({
  page,
}) => {
  await open(page, 390, 844);
  const now = page.getByTestId("ds-oggi-adesso");
  const style = await now.evaluate((node) => {
    const line = getComputedStyle(node, "::before");
    const pill = getComputedStyle(node.querySelector(".adesso__ora")!);
    return {
      line: line.height,
      lineColor: line.backgroundColor,
      pill: pill.backgroundColor,
      text: pill.color,
      weight: pill.fontWeight,
    };
  });
  expect(style.line).toBe("2px");
  expect(style.lineColor).toBe(style.pill);
  expect(style.text).toBe("rgb(16, 38, 42)");
  expect(style.weight).toBe("600");
});

test("#820: la testa della giornata ha il titolo a sinistra e il + a destra", async ({
  page,
}) => {
  await open(page, 390, 844);
  const head = page.locator("#oggi-a1a .testa-giornata").first();
  const title = await head.locator(".testa-giornata__titolo").boundingBox();
  const plus = await head
    .getByRole("link", { name: "Nuovo impegno" })
    .boundingBox();
  const box = await head.boundingBox();
  expect(title!.x).toBeLessThan(plus!.x);
  expect(plus!.x + plus!.width).toBeCloseTo(box!.x + box!.width, 0);
  expect(plus!.width).toBe(44);
});

test("#820: sul computer il + della giornata è leggero: cerchio 32 a filo, area 44", async ({
  page,
}) => {
  await open(page, 1280);
  const plus = page
    .locator("#oggi-a1a .testa-giornata")
    .first()
    .getByRole("link", { name: "Nuovo impegno" });
  const style = await plus.evaluate((node) => {
    const cs = getComputedStyle(node);
    const ring = getComputedStyle(node, "::before");
    return {
      background: cs.backgroundColor,
      shadow: cs.boxShadow,
      width: cs.width,
      ring: ring.width,
      ringBorder: ring.borderTopWidth,
    };
  });
  expect(style).toEqual({
    background: "rgba(0, 0, 0, 0)",
    shadow: "none",
    width: "44px",
    ring: "32px",
    ringBorder: "1px",
  });
});
