import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// #748: the shared pieces left after A5, in the gallery with ?giorno-dopo-a5=1.

test.use({ reducedMotion: "reduce" });

test("a11y: la sezione «condivisi dopo A5» non ha violazioni serious o critical", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-dopo-a5=1");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("#giorno-dopo-a5")).toBeVisible();
  const results = await new AxeBuilder({ page })
    .include("#giorno-dopo-a5")
    .analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});

test("a11y: l'ol dei blocchi è una lista con un elemento per blocco", async ({
  page,
}) => {
  await page.goto("/design-system?giorno-dopo-a5=1");
  const list = page.getByTestId("giorno-elenco");
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await expect(list.getByRole("link")).toHaveCount(4);
});

// The ring of the focus (2 px of offset and 2 of line) must be whole above and
// below the block, also on 38 px (45 minutes) where half the difference from
// 44 px is only 3. A band of 3 px just outside the block changes when the
// ring is drawn: the screenshot with and without the focus differ.
for (const [id, label] of [
  ["blocco-tocco-isolato", "da mezz'ora (24 px)"],
  ["blocco-tocco-45", "da 45 minuti (38 px)"],
] as const) {
  test(`a11y: blocco ${label}, area da 44 px e anello del fuoco intero`, async ({
    page,
  }) => {
    await page.goto("/design-system?giorno-dopo-a5=1");
    const block = page.getByTestId(id);
    await block.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const area = await block.evaluate((el) =>
      parseFloat(getComputedStyle(el, "::before").height),
    );
    expect(area).toBeGreaterThanOrEqual(44);
    const box = (await block.boundingBox())!;
    expect(box.height).toBeLessThan(44);
    const x = box.x + box.width / 2 - 20;
    const bands = [
      { x, y: box.y - 4, width: 40, height: 3 },
      { x, y: box.y + box.height + 1, width: 40, height: 3 },
    ];
    await page.mouse.move(0, 0);
    const without = await Promise.all(
      bands.map((clip) => page.screenshot({ clip })),
    );
    await block.focus();
    await expect(block).toBeFocused();
    const style = await block.evaluate(
      (el) => getComputedStyle(el).outlineStyle,
    );
    expect(style).not.toBe("none");
    const withRing = await Promise.all(
      bands.map((clip) => page.screenshot({ clip })),
    );
    expect(withRing[0]!.equals(without[0]!)).toBe(false);
    expect(withRing[1]!.equals(without[1]!)).toBe(false);
  });
}
