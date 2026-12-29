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
  test,
  withNest,
  type CasaNest,
} from "../fixtures/calendario-computer";

// #1190: on the computer the red edge of «Alla stessa ora» goes on each block in
// conflict (same column, real times that cross), «Occupato» included. The data
// of the designer's CA-1 … CA-8 are moved to Thursday 10 June 2021; the cases
// that must not have the edge are on Friday 11 and Saturday 12.

desktopOnly();

const EDGE = /(^| )blocco-orario--stessa-ora( |$)/;
const CARD_EDGE = /(^| )corsie__scheda--stessa-ora( |$)/;
const OTHER = "alla stessa ora di un altro impegno";

async function seed(nest: CasaNest) {
  const add = (
    title: string,
    n: number,
    from: string,
    to: string,
    participants: string[],
    who = "Marco",
    visibility?: "busy",
  ) =>
    createEvent(nest, who, {
      title,
      day: day(n),
      from,
      to,
      participants,
      ...(visibility ? { visibility } : {}),
    });
  const busy = (title: string, n: number, from: string, to: string) =>
    add(title, n, from, to, ["Laura"], "Laura", "busy");

  await add("Telefonata", 10, "16:50", "17:00", ["Marco"]);
  await add("Commercialista", 10, "17:00", "18:30", ["Marco"]);
  await add("Porti Tommaso a calcio", 10, "17:40", "19:00", [
    "Tommaso",
    "Marco",
  ]);
  await busy("Privato uno", 10, "15:00", "16:00");
  await busy("Privato due", 10, "15:30", "16:30");
  await add("Porta Biscotto alla toelettatura", 10, "17:30", "18:30", [
    "Laura",
  ]);
  await busy("Privato tre", 10, "18:00", "19:00");
  // They only touch.
  await busy("Privato quattro", 11, "15:00", "16:00");
  await busy("Privato cinque", 11, "16:00", "17:00");
  // Different people at the same time.
  await add("Revisione auto", 12, "17:00", "18:30", ["Marco"]);
  await add("Visita veterinaria", 12, "17:30", "18:30", ["Laura"]);
}

/** The «Occupato» blocks of a day column, found by their hidden name. */
const busyBlock = (column: Locator, time: string) =>
  column
    .locator(".blocco-orario--neutro")
    .filter({ hasText: `è occupato, Giovedì 10, ${time}` });

async function focusByKeyboard(page: Page, target: Locator) {
  await target.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
}

/** The computed colour of a token. */
const colorOf = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("div");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, token);

test("#1190 CA-1 … CA-8: il filo rosso su ogni blocco in conflitto, settimana, giorno e corsie", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await withNest(MEMBERS, async (nest) => {
    await seed(nest);

    // Week with the hours («Io»): CA-1, CA-2, CA-7.
    // 1440: at 1280 a week column holds two parts and the third goes in «altri».
    await openComputer(page, baseURL, nest, { lens: "io", width: 1440 });
    const column = grid(page).getByTestId(`colonna-${day(10)}`);
    const accountant = column.locator("a[data-blocco]", {
      hasText: "Commercialista",
    });
    const trip = column.locator("a[data-blocco]", { hasText: "Porti Tommaso" });
    const call = column.locator("a[data-blocco]", { hasText: "Telefonata" });
    await expect(accountant).toHaveClass(EDGE);
    await expect(trip).toHaveClass(EDGE);
    await expect(accountant).toHaveAccessibleName(
      /alla stessa ora di «Porti Tommaso a calcio»$/,
    );
    await expect(call).toHaveClass(/blocco-orario--affiancato/);
    await expect(call).not.toHaveClass(EDGE);
    await expect(call).not.toHaveAccessibleName(/alla stessa ora/);
    await expect(page.locator(".sovrapposti--settimana")).toHaveCount(0);

    const red = await colorOf(page, "--color-allerta");
    const shadowOf = (target: Locator) =>
      target.evaluate((node) => getComputedStyle(node).boxShadow);
    expect(await shadowOf(accountant)).toContain(red);
    expect(await shadowOf(call)).not.toContain(red);

    const withEdge = (await accountant.boundingBox())!;
    await accountant.evaluate((node) =>
      node.classList.remove("blocco-orario--stessa-ora"),
    );
    const without = (await accountant.boundingBox())!;
    await accountant.evaluate((node) =>
      node.classList.add("blocco-orario--stessa-ora"),
    );
    for (const side of ["x", "y", "width", "height"] as const) {
      expect(Math.abs(withEdge[side] - without[side])).toBeLessThan(1);
    }
    await focusByKeyboard(page, accountant);
    const ring = await colorOf(page, "--color-fuoco");
    expect(
      await accountant.evaluate((node) => {
        const style = getComputedStyle(node);
        return `${style.outlineStyle} ${style.outlineColor}`;
      }),
    ).toBe(`solid ${ring}`);
    expect(await shadowOf(accountant)).toContain(red);

    // Day in columns: CA-3, CA-4.
    await openComputer(page, baseURL, nest, { path: dayPath(10) });
    const laura = dayArea(page).getByTestId("colonna-Laura");
    for (const time of ["15:00–16:00", "15:30–16:30"]) {
      const block = busyBlock(laura, time);
      await expect(block).toHaveClass(EDGE);
      await expect(block).toContainText(
        `Laura è occupato, Giovedì 10, ${time}, ${OTHER}`,
      );
      await expect(block).not.toContainText("Privato");
    }
    await expect(busyBlock(laura, "18:00–19:00")).toHaveClass(EDGE);
    const grooming = laura.getByRole("link", { name: /toelettatura/ });
    await expect(grooming).toHaveClass(EDGE);
    await expect(grooming).toHaveAccessibleName(
      /alla stessa ora di «Occupato»$/,
    );

    // CA-5: two that only touch.
    await openComputer(page, baseURL, nest, { path: dayPath(11) });
    const touching = dayArea(page)
      .getByTestId("colonna-Laura")
      .locator(".blocco-orario--neutro");
    await expect(touching).toHaveCount(2);
    for (const block of await touching.all()) {
      await expect(block).not.toHaveClass(EDGE);
      await expect(block).not.toContainText(OTHER);
    }

    // CA-8: same hour, different columns.
    await openComputer(page, baseURL, nest, { path: dayPath(12) });
    const vet = dayArea(page)
      .getByTestId("colonna-Laura")
      .getByRole("link", { name: /Visita veterinaria/ });
    await expect(vet).toBeVisible();
    await expect(vet).not.toHaveClass(EDGE);

    // CA-6: lanes («Nest»).
    await openComputer(page, baseURL, nest, { lens: "nest" });
    const marco = laneCards(page, "Marco", 3);
    for (const title of ["Commercialista", "Porti Tommaso a calcio"]) {
      await expect(marco.filter({ hasText: title })).toHaveClass(CARD_EDGE);
    }
    await expect(marco.filter({ hasText: "Commercialista" })).toHaveAttribute(
      "aria-label",
      /alla stessa ora di «Porti Tommaso a calcio»$/,
    );
    await expect(marco.filter({ hasText: "Telefonata" })).not.toHaveClass(
      CARD_EDGE,
    );
    const thursdayBusy = laneCards(page, "Laura", 3).filter({
      hasText: "Occupato",
    });
    await expect(thursdayBusy).toHaveCount(3);
    for (const card of await thursdayBusy.all()) {
      await expect(card).toHaveClass(CARD_EDGE);
      await expect(card).toContainText(OTHER);
      expect(await shadowOf(card)).toContain(red);
    }
    const fridayBusy = laneCards(page, "Laura", 4).filter({
      hasText: "Occupato",
    });
    await expect(fridayBusy).toHaveCount(2);
    for (const card of await fridayBusy.all()) {
      await expect(card).not.toHaveClass(CARD_EDGE);
    }
  });
});
