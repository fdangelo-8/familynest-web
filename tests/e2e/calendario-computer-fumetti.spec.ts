import type { Locator, Page } from "@playwright/test";
import {
  createEvent,
  day,
  dayArea,
  dayPath,
  desktopOnly,
  expect,
  grid,
  laneCards,
  MEMBERS,
  openComputer,
  panel,
  test,
  withNest,
  type CasaNest,
} from "../fixtures/calendario-computer";

// #1200: balloon of the lanes and of «Occupato», the balloon that closes when
// the event opens and follows its element, and no edge towards an event without
// people (#1194). Week of 7 June 2021, Thursday 10.

desktopOnly();

const EDGE = /(^| )blocco-orario--stessa-ora( |$)/;

const event = (
  nest: CasaNest,
  title: string,
  from: string,
  to: string,
  participants: string[],
  visibility?: "busy",
) =>
  createEvent(nest, visibility ? "Laura" : "Marco", {
    title,
    day: day(10),
    from,
    to,
    participants,
    ...(visibility ? { visibility } : {}),
  });

async function seed(nest: CasaNest) {
  await event(nest, "Commercialista", "17:00", "18:30", ["Marco"]);
  await event(nest, "Porti Tommaso a calcio", "17:40", "19:00", [
    "Tommaso",
    "Marco",
  ]);
  await event(nest, "Idraulico", "10:00", "11:00", ["Marco"]);
  await event(nest, "Privato uno", "15:00", "16:00", ["Laura"], "busy");
  await event(nest, "Privato due", "15:30", "16:30", ["Laura"], "busy");
  await event(nest, "Privato solo", "20:00", "21:00", ["Laura"], "busy");
  await event(nest, "Toelettatura", "17:30", "18:30", ["Laura"]);
  await event(nest, "Privato tre", "18:00", "19:00", ["Laura"], "busy");
}

async function focusByKeyboard(page: Page, target: Locator) {
  await target.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
}

/** The balloon sits `--space-1` under the element, or above it. */
async function expectAttached(page: Page, target: Locator) {
  await expect
    .poll(async () => {
      const balloon = await page.getByRole("tooltip").boundingBox();
      const element = await target.boundingBox();
      if (!balloon || !element) return Infinity;
      const gap = await page.evaluate(() =>
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(
            "--space-1",
          ),
        ),
      );
      return Math.min(
        Math.abs(balloon.y - (element.y + element.height + gap)),
        Math.abs(element.y - gap - (balloon.y + balloon.height)),
      );
    })
    .toBeLessThanOrEqual(1);
}

/** The left edge of the balloon is the one of the element (there is room). */
async function expectAligned(page: Page, target: Locator) {
  await expect
    .poll(async () => {
      const balloon = await page.getByRole("tooltip").boundingBox();
      const element = await target.boundingBox();
      if (!balloon || !element) return Infinity;
      return Math.abs(balloon.x - element.x);
    })
    .toBeLessThanOrEqual(1);
}

/** A timed block of Thursday in the week with the hours, found by its title. */
const weekBlock = (page: Page, title: string) =>
  grid(page)
    .getByTestId(`colonna-${day(10)}`)
    .locator("a[data-blocco]")
    .filter({
      has: page.locator(".blocco-orario__titolo", { hasText: title }),
    });

test("#1200 CA-14: senza posto sotto il fumetto torna sopra il blocco, fuori dal pannello", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await withNest(MEMBERS, async (nest) => {
    await seed(nest);
    await openComputer(page, baseURL, nest, { lens: "io", width: 1440 });
    const balloon = page.getByRole("tooltip");
    const block = weekBlock(page, "Commercialista");
    await block.hover();
    await expect(balloon).toBeVisible();
    await block.click();
    await expect(panel(page)).toBeVisible();
    await expect(balloon).toHaveCount(0);

    // The block goes to the foot of the hours, at the foot of the window. The
    // hours can still change height after the panel opens, and `hover()` would
    // then scroll the block back to the middle: the mouse goes where it is.
    const hours = grid(page).locator(".griglia-settimana__ore");
    await expect(async () => {
      await page.mouse.move(0, 0);
      await block.evaluate((node) => node.scrollIntoView({ block: "end" }));
      const spot = (await block.boundingBox())!;
      await page.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2);
      await expect(balloon).toBeVisible({ timeout: 1500 });
      const element = (await block.boundingBox())!;
      const area = (await hours.boundingBox())!;
      expect(
        Math.abs(area.y + area.height - (element.y + element.height)),
      ).toBeLessThanOrEqual(2);
    }).toPass({ timeout: 20_000 });
    await expect
      .poll(async () => {
        const box = (await balloon.boundingBox())!;
        const element = (await block.boundingBox())!;
        const gap = await page.evaluate(() =>
          parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue(
              "--space-1",
            ),
          ),
        );
        return Math.abs(element.y - gap - (box.y + box.height));
      })
      .toBeLessThanOrEqual(1);
    const box = (await balloon.boundingBox())!;
    const aside = (await panel(page).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(aside.x + 1);
  });
});

test("#1200 CA-16 nella settimana: cambiando la finestra il fumetto segue il blocco", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await withNest(MEMBERS, async (nest) => {
    await seed(nest);
    await openComputer(page, baseURL, nest, { lens: "io", width: 1440 });
    const block = weekBlock(page, "Commercialista");
    await focusByKeyboard(page, block);
    await expect(page.getByRole("tooltip")).toContainText("Commercialista");
    await expectAttached(page, block);
    await expectAligned(page, block);
    const wide = (await block.boundingBox())!;

    await page.setViewportSize({ width: 1280, height: 800 });
    // The block really moved: a balloon left where it was would not pass.
    await expect
      .poll(async () => Math.abs((await block.boundingBox())!.x - wide.x))
      .toBeGreaterThan(2);
    await expectAttached(page, block);
    await expectAligned(page, block);

    await page.setViewportSize({ width: 1440, height: 800 });
    await expectAttached(page, block);
    await expectAligned(page, block);
  });
});

test("#1200 CA-6,CA-7, CA-8, CA-13, CA-15 e CA-16: il fumetto delle corsie", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(150_000);
  await withNest(MEMBERS, async (nest) => {
    await seed(nest);
    await openComputer(page, baseURL, nest, { lens: "nest", width: 1280 });
    const balloon = page.getByRole("tooltip");
    const second = balloon.locator(".fumetto-impegno__dettaglio");
    const card = laneCards(page, "Marco", 3).filter({
      hasText: "Commercialista",
    });
    const withOther =
      "Giovedì 10, 17:00–18:30 · alla stessa ora di «Porti Tommaso a calcio»";

    await card.hover();
    await expect(second).toHaveText(withOther);
    await page.mouse.move(0, 0);
    await expect(balloon).toHaveCount(0);

    await laneCards(page, "Marco", 3).filter({ hasText: "Idraulico" }).hover();
    await expect(second).toHaveText("Giovedì 10, 10:00–11:00");
    await page.mouse.move(0, 0);
    await expect(balloon).toHaveCount(0);

    await laneCards(page, "Laura", 3)
      .filter({ hasText: "Toelettatura" })
      .hover();
    await expect(second).toHaveText(
      "Giovedì 10, 17:30–18:30 · alla stessa ora di «Occupato»",
    );
    await expect(balloon).not.toContainText("Privato");
    await page.mouse.move(0, 0);
    await expect(balloon).toHaveCount(0);

    await focusByKeyboard(page, card);
    await expect(second).toHaveText(withOther);
    await page.keyboard.press("Enter");
    await expect(panel(page)).toBeVisible();
    await expect(balloon).toHaveCount(0);
    await expect(card).toBeFocused();
    await expect(card).toHaveAttribute("aria-current", "true");

    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(card).toBeFocused();
    await expect(second).toHaveText(withOther);
    await expectAttached(page, card);

    await page.setViewportSize({ width: 1440, height: 800 });
    await expectAttached(page, card);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expectAttached(page, card);
  });
});

test("#1200 CA-14: dopo il clic il fumetto torna solo uscendo e rientrando, fuori dal pannello", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await withNest(MEMBERS, async (nest) => {
    await seed(nest);
    await openComputer(page, baseURL, nest, { lens: "io", width: 1440 });
    const balloon = page.getByRole("tooltip");
    const block = grid(page)
      .getByTestId(`colonna-${day(10)}`)
      .locator("a[data-blocco]")
      .filter({
        has: page.locator(".blocco-orario__titolo", {
          hasText: "Commercialista",
        }),
      });
    await block.hover();
    await expect(balloon).toBeVisible();
    await block.click();
    await expect(panel(page)).toBeVisible();
    // Longer than the delay of the mouse: it must not come back by itself.
    await page.waitForTimeout(700);
    await expect(balloon).toHaveCount(0);

    await page.mouse.move(0, 0);
    await block.hover();
    await expect(balloon).toBeVisible();
    await expectAttached(page, block);
    const box = (await balloon.boundingBox())!;
    const aside = (await panel(page).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(aside.x + 1);
  });
});

/** The day in columns with the panel open on «Commercialista» (CA-9). */
async function openDayWithPanel(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
) {
  await openComputer(page, baseURL, nest, { path: dayPath(10), width: 1280 });
  const opened = dayArea(page)
    .getByTestId("colonna-Marco")
    .getByRole("link", { name: /^17:00 Commercialista, / });
  await opened.click();
  await expect(panel(page)).toBeVisible();
  await page.mouse.move(0, 0);
  return opened;
}

test("#1200 CA-10: a pannello aperto Esc toglie solo il fumetto di «Occupato», il secondo chiude il pannello", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await withNest(MEMBERS, async (nest) => {
    await seed(nest);
    const opened = await openDayWithPanel(page, baseURL, nest);
    const balloon = page.getByRole("tooltip");
    await dayArea(page)
      .getByTestId("colonna-Laura")
      .locator(".blocco-orario--neutro")
      .filter({ hasText: "15:00–16:00" })
      .hover();
    await expect(balloon).toContainText("Occupato");

    await page.keyboard.press("Escape");
    await expect(balloon).toHaveCount(0);
    // A closing panel goes away within a frame: give it the time to.
    await page.waitForTimeout(500);
    await expect(panel(page)).toBeVisible();
    await expect(opened).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
  });
});

test("#1200 a pannello aperto, Esc sul fumetto di un blocco col fuoco da tastiera lascia pannello e fuoco", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await withNest(MEMBERS, async (nest) => {
    await seed(nest);
    await openDayWithPanel(page, baseURL, nest);
    const balloon = page.getByRole("tooltip");
    const other = dayArea(page)
      .getByTestId("colonna-Marco")
      .getByRole("link", { name: /^17:40 Porti Tommaso/ });
    await focusByKeyboard(page, other);
    await expect(balloon).toContainText("Porti Tommaso a calcio");

    await page.keyboard.press("Escape");
    await expect(balloon).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(panel(page)).toBeVisible();
    await expect(other).toBeFocused();
  });
});

test("#1200 CA-9, CA-10, CA-11 e CA-12: «Occupato» affiancato", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(150_000);
  await withNest(MEMBERS, async (nest) => {
    await seed(nest);
    await openComputer(page, baseURL, nest, {
      path: dayPath(10),
      width: 1280,
    });
    const laura = dayArea(page).getByTestId("colonna-Laura");
    const blocks = laura.locator(".blocco-orario--neutro");
    const busy = (time: string) =>
      blocks.filter({ hasText: `è occupato, Giovedì 10, ${time}` });
    const first = busy("15:00–16:00");
    const second = busy("15:30–16:30");

    const checkSideBySide = async () => {
      for (const [block, time] of [
        [first, "15:00"],
        [second, "15:30"],
      ] as const) {
        await expect(block.locator(".blocco-orario__ora")).toHaveText(time);
        await expect(block.locator(".blocco-orario__titolo")).toHaveText(
          "Occupato",
        );
        // No line is cut in height, nothing leaves the block.
        expect(
          await block.evaluate((node) => {
            const outer = node.getBoundingClientRect();
            return [...node.querySelectorAll("[class^='blocco-orario__']")]
              .filter(
                (part) => !part.classList.contains("blocco-orario__fermo"),
              )
              .every((part) => {
                const inner = part.getBoundingClientRect();
                return (
                  part.scrollHeight <= part.clientHeight + 1 &&
                  inner.bottom <= outer.bottom + 1 &&
                  inner.right <= outer.right + 1
                );
              });
          }),
        ).toBe(true);
      }
    };

    // Alone: still the interval, no balloon.
    const alone = busy("20:00–21:00");
    await expect(alone.locator(".blocco-orario__ora")).toHaveText(
      "20:00–21:00",
    );
    await alone.hover();
    await page.waitForTimeout(700);
    await expect(page.getByRole("tooltip")).toHaveCount(0);

    await dayArea(page)
      .getByTestId("colonna-Marco")
      .getByRole("link", { name: /^17:00 Commercialista, / })
      .click();
    await expect(panel(page)).toBeVisible();
    await checkSideBySide();

    await page.mouse.move(0, 0);
    await first.hover();
    const balloon = page.getByRole("tooltip");
    await expect(balloon.locator(".fumetto-impegno__titolo")).toHaveText(
      "Occupato",
    );
    await expect(balloon.locator(".fumetto-impegno__dettaglio")).toHaveText(
      "Giovedì 10, 15:00–16:00 · alla stessa ora di un altro impegno",
    );
    await expect(first).not.toHaveAttribute("tabindex", /.*/);

    await openComputer(page, baseURL, nest, {
      path: dayPath(10),
      width: 1280,
    });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    // The day stays in columns at any text size (§1).
    await expect(dayArea(page)).toBeVisible();
    await checkSideBySide();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});

test("#1194 CA-3 sul computer: l'impegno senza persone non è «alla stessa ora» di nessuno", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await withNest(MEMBERS, async (nest) => {
    // Marco only wrote it: it comes first in his column and must be skipped.
    await event(nest, "Ritiro della bici", "9:45", "10:45", []);
    await event(nest, "Riunione", "10:00", "11:00", ["Marco"]);
    await event(nest, "Palestra", "10:30", "11:30", ["Marco"]);
    await openComputer(page, baseURL, nest, {
      lens: "io",
      path: dayPath(10),
      width: 1440,
    });
    const column = dayArea(page).getByTestId("colonna-Marco");
    const byTitle = (title: string) =>
      column.locator("a[data-blocco]").filter({
        has: page.locator(".blocco-orario__titolo", { hasText: title }),
      });
    await expect(byTitle("Riunione")).toHaveClass(EDGE);
    await expect(byTitle("Riunione")).toHaveAccessibleName(
      /alla stessa ora di «Palestra»$/,
    );
    await expect(byTitle("Ritiro della bici")).toBeVisible();
    await expect(byTitle("Ritiro della bici")).not.toHaveClass(EDGE);
    await expect(byTitle("Ritiro della bici")).not.toHaveAccessibleName(
      /alla stessa ora/,
    );
  });
});
