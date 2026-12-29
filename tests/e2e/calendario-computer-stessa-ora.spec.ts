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

const shadowOf = (target: Locator) =>
  target.evaluate((node) => getComputedStyle(node).boxShadow);

/** Width in px of the focus ring (0 when there is none). */
const ringWidth = (target: Locator) =>
  target.evaluate((node) => {
    const style = getComputedStyle(node);
    return style.outlineStyle === "none" ? 0 : parseFloat(style.outlineWidth);
  });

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
    // #1200 CA-5: at 1440 every part is in view, there is no «altri N».
    await expect(page.locator(".blocco-orario__altri")).toHaveCount(0);

    const red = await colorOf(page, "--color-allerta");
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
    expect(await ringWidth(accountant)).toBeGreaterThanOrEqual(2);
    expect(await shadowOf(accountant)).toContain(red);

    // Day in columns: CA-3, CA-4.
    await openComputer(page, baseURL, nest, { path: dayPath(10) });
    const laura = dayArea(page).getByTestId("colonna-Laura");
    for (const time of ["15:00–16:00", "15:30–16:30"]) {
      const block = busyBlock(laura, time);
      await expect(block).toHaveClass(EDGE);
      // The hidden name is the last text of the block, and it ends there.
      await expect(block).toHaveText(
        new RegExp(`Laura è occupato, Giovedì 10, ${time}, ${OTHER}$`),
      );
      await expect(block).not.toContainText("Privato");
      // The class alone is not enough: the edge is painted over the stripes.
      expect(await shadowOf(block)).toContain(red);
    }
    await expect(busyBlock(laura, "18:00–19:00")).toHaveClass(EDGE);
    expect(await shadowOf(busyBlock(laura, "18:00–19:00"))).toContain(red);
    const grooming = laura.getByRole("link", { name: /toelettatura/ });
    await expect(grooming).toHaveClass(EDGE);
    await expect(grooming).toHaveAccessibleName(
      /alla stessa ora di «Occupato»$/,
    );
    expect(await shadowOf(grooming)).toContain(red);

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

/** One event of the Nest, written by Marco, on a day of the week of test. */
const marcoEvent = (
  nest: CasaNest,
  title: string,
  n: number,
  from: string,
  to: string,
  participants = ["Marco"],
) =>
  createEvent(nest, "Marco", {
    title,
    day: day(n),
    from,
    to,
    participants,
  });

test("#1200 CA-1, CA-2, CA-3 e CA-5 a 1280 px: «altri N» ha il filo solo se nasconde un conflitto", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await withNest(MEMBERS, async (nest) => {
    // Thursday: the data of CA-2, three parts in a column that holds two.
    await marcoEvent(nest, "Telefonata", 10, "16:50", "17:00");
    await marcoEvent(nest, "Commercialista", 10, "17:00", "18:30");
    await marcoEvent(nest, "Porti Tommaso a calcio", 10, "17:40", "19:00", [
      "Tommaso",
      "Marco",
    ]);
    // Friday: the block that stays in view is in conflict with the hidden ones.
    await marcoEvent(nest, "Riunione lunga", 11, "10:00", "12:00");
    await marcoEvent(nest, "Chiamata breve", 11, "10:30", "11:00");
    await marcoEvent(nest, "Chiamata due", 11, "10:45", "11:30");

    // Wednesday: three short ones that only touch, crowded at 44 px high.
    await marcoEvent(nest, "Telefonata breve", 9, "16:50", "17:00");
    await marcoEvent(nest, "Caffè con Giorgio", 9, "17:00", "17:10");
    await marcoEvent(nest, "Spesa", 9, "17:10", "17:20");

    await openComputer(page, baseURL, nest, { lens: "io", width: 1280 });
    const red = await colorOf(page, "--color-allerta");
    const MORE_EDGE = /(^| )blocco-orario__altri--stessa-ora( |$)/;

    const thursday = grid(page).getByTestId(`colonna-${day(10)}`);
    const call = thursday.locator("a[data-blocco]", { hasText: "Telefonata" });
    const others = thursday.locator(".blocco-orario__altri");
    await expect(others).toHaveAccessibleName("altri 2, alla stessa ora");
    await expect(others).toHaveText("altri 2");
    await expect(thursday.locator("a[data-blocco]")).toHaveCount(1);
    await expect(call).not.toHaveClass(EDGE);
    expect(await shadowOf(call)).not.toContain(red);
    await expect(others).toHaveClass(MORE_EDGE);
    expect(await shadowOf(others)).toContain(red);
    await expect(page.locator(".sovrapposti--settimana")).toHaveCount(0);

    // CA-5: same box with and without the edge, the focus ring is added.
    const withEdge = (await others.boundingBox())!;
    await others.evaluate((node) =>
      node.classList.remove("blocco-orario__altri--stessa-ora"),
    );
    const without = (await others.boundingBox())!;
    await others.evaluate((node) =>
      node.classList.add("blocco-orario__altri--stessa-ora"),
    );
    for (const side of ["x", "y", "width", "height"] as const) {
      expect(Math.abs(withEdge[side] - without[side])).toBeLessThan(1);
    }
    await focusByKeyboard(page, others);
    expect(await ringWidth(others)).toBeGreaterThanOrEqual(2);
    expect(await shadowOf(others)).toContain(red);

    const wednesday = grid(page)
      .getByTestId(`colonna-${day(9)}`)
      .locator(".blocco-orario__altri");
    await expect(wednesday).toHaveAccessibleName("altri 2");
    await expect(wednesday).not.toHaveClass(MORE_EDGE);
    expect(await shadowOf(wednesday)).not.toContain(red);

    const friday = grid(page).getByTestId(`colonna-${day(11)}`);
    const shown = friday.locator("a[data-blocco]", {
      hasText: "Riunione lunga",
    });
    const rest = friday.getByRole("link", { name: "altri 2" });
    await expect(rest).toBeVisible();
    await expect(friday.locator("a[data-blocco]")).toHaveCount(1);
    await expect(shown).toHaveClass(EDGE);
    await expect(shown).toHaveAccessibleName(
      /alla stessa ora di «Chiamata breve»$/,
    );
    expect(await shadowOf(shown)).toContain(red);
    await expect(rest).toHaveAccessibleName("altri 2, alla stessa ora");
    await expect(rest).toHaveClass(MORE_EDGE);
    expect(await shadowOf(rest)).toContain(red);
  });
});

test("#1200 CA-4: nel giorno, a pannello aperto, «altri N» con un conflitto dentro ha il filo", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await withNest(MEMBERS, async (nest) => {
    await marcoEvent(nest, "Telefonata", 10, "16:50", "17:00");
    await marcoEvent(nest, "Commercialista", 10, "17:00", "18:30");
    await marcoEvent(nest, "Porti Tommaso a calcio", 10, "17:40", "19:00", [
      "Tommaso",
      "Marco",
    ]);
    // The event that opens the panel sits in another column.
    await marcoEvent(nest, "Corso di inglese", 10, "10:00", "11:00", ["Laura"]);

    await openComputer(page, baseURL, nest, {
      path: dayPath(10),
      width: 1280,
    });
    const column = dayArea(page).getByTestId("colonna-Marco");
    const others = column.locator(".blocco-orario__altri");
    // With the panel closed the column is wide enough for every part.
    await expect(column.locator("a[data-blocco]")).toHaveCount(3);
    await expect(others).toHaveCount(0);

    await dayArea(page)
      .getByTestId("colonna-Laura")
      // Alone in its column: the name starts with the whole interval.
      .getByRole("link", { name: /^10:00–11:00 Corso di inglese, / })
      .click();
    await expect(page.getByTestId("impegno-pannello")).toBeVisible();

    await expect(others).toHaveAccessibleName("altri 2, alla stessa ora");
    await expect(others).toHaveText("altri 2");
    await expect(others).toHaveClass(
      /(^| )blocco-orario__altri--stessa-ora( |$)/,
    );
    const red = await colorOf(page, "--color-allerta");
    expect(await shadowOf(others)).toContain(red);
    const call = column.locator("a[data-blocco]", { hasText: "Telefonata" });
    await expect(column.locator("a[data-blocco]")).toHaveCount(1);
    await expect(call).not.toHaveClass(EDGE);
    expect(await shadowOf(call)).not.toContain(red);
  });
});

test("#1190 CA-6, CA-7 e CA-8: «Occupato» da solo senza filo, impegno condiviso col filo solo nella colonna di chi è in conflitto, «Tutto il giorno» fuori", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(150_000);
  await withNest(MEMBERS, async (nest) => {
    // Thursday, as CA-6 writes it: Laura's «Occupato» is alone.
    await marcoEvent(nest, "Commercialista", 10, "17:00", "18:30");
    await marcoEvent(nest, "Porti Tommaso a calcio", 10, "17:40", "19:00", [
      "Tommaso",
      "Marco",
    ]);
    await createEvent(nest, "Laura", {
      title: "Privato",
      day: day(10),
      from: "15:00",
      to: "16:00",
      participants: ["Laura"],
      visibility: "busy",
    });
    // Friday: «Cena» is of both, only Marco has something else at that time.
    await marcoEvent(nest, "Cena insieme", 11, "20:00", "21:00", [
      "Marco",
      "Laura",
    ]);
    await marcoEvent(nest, "Palestra", 11, "20:30", "21:30");
    // Saturday: «Tutto il giorno» and an hour of the same day.
    await createEvent(nest, "Marco", {
      title: "Ferie",
      day: day(12),
      endDay: day(13),
      from: "0:00",
      to: "0:00",
      allDay: true,
      participants: ["Marco"],
    });
    await marcoEvent(nest, "Idraulico", 12, "10:00", "11:00");

    // Lanes.
    await openComputer(page, baseURL, nest, { lens: "nest" });
    const red = await colorOf(page, "--color-allerta");
    const marco = laneCards(page, "Marco", 3);
    await expect(marco).toHaveCount(2);
    for (const card of await marco.all()) {
      await expect(card).toHaveClass(CARD_EDGE);
      expect(await shadowOf(card)).toContain(red);
    }
    const alone = laneCards(page, "Laura", 3);
    await expect(alone).toHaveCount(1);
    await expect(alone).toContainText("Occupato");
    await expect(alone).not.toHaveClass(CARD_EDGE);
    await expect(alone).not.toContainText(OTHER);
    expect(await shadowOf(alone)).not.toContain(red);

    const saturday = laneCards(page, "Marco", 5);
    await expect(saturday).toHaveCount(2);
    for (const card of await saturday.all()) {
      await expect(card).not.toHaveClass(CARD_EDGE);
      expect(await shadowOf(card)).not.toContain(red);
    }

    // CA-7 on a card: the focus ring is added, the red edge stays.
    const first = marco.filter({ hasText: "Commercialista" });
    const atRest = (await first.boundingBox())!;
    await focusByKeyboard(page, first);
    expect(await ringWidth(first)).toBeGreaterThanOrEqual(2);
    expect(await shadowOf(first)).toContain(red);
    const focused = (await first.boundingBox())!;
    for (const side of ["width", "height"] as const) {
      expect(Math.abs(atRest[side] - focused[side])).toBeLessThan(1);
    }

    // Day in columns: the same event, two columns.
    await openComputer(page, baseURL, nest, { path: dayPath(11) });
    // By the written title: the name of «Palestra» says «Cena insieme» too.
    const shared = (who: string) =>
      dayArea(page)
        .getByTestId(`colonna-${who}`)
        .locator("a[data-blocco]")
        .filter({
          has: page.locator(".blocco-orario__titolo", {
            hasText: "Cena insieme",
          }),
        });
    await expect(shared("Marco")).toHaveClass(EDGE);
    await expect(shared("Marco")).toHaveAccessibleName(
      /alla stessa ora di «Palestra»$/,
    );
    await expect(shared("Laura")).toBeVisible();
    await expect(shared("Laura")).not.toHaveClass(EDGE);
    await expect(shared("Laura")).not.toHaveAccessibleName(/alla stessa ora/);
    expect(await shadowOf(shared("Laura"))).not.toContain(red);
  });
});

test("#1190 isolamento e stato vuoto: un altro Nest non ha fili né vede gli impegni del primo", async ({
  page,
  baseURL,
  browser,
}) => {
  test.setTimeout(180_000);
  await withNest(MEMBERS, async (first) => {
    await marcoEvent(first, "Commercialista", 10, "17:00", "18:30");
    await marcoEvent(first, "Porti Tommaso a calcio", 10, "17:40", "19:00", [
      "Tommaso",
      "Marco",
    ]);
    await openComputer(page, baseURL, first);
    await expect(laneCards(page, "Marco", 3)).toHaveCount(2);
    await expect(page.locator(".corsie__scheda--stessa-ora")).toHaveCount(2);

    await withNest(
      MEMBERS,
      async (second) => {
        const context = await browser.newContext();
        try {
          const other = await context.newPage();
          // Empty week: the lanes are there, with no card and no edge.
          await openComputer(other, baseURL, second);
          await expect(laneCards(other, "Marco", 3)).toHaveCount(0);
          await expect(other.locator(".corsie__scheda")).toHaveCount(0);
          await expect(
            other.locator(".corsie__scheda--stessa-ora"),
          ).toHaveCount(0);
          await expect(other.getByText("Commercialista")).toHaveCount(0);

          // One event at the same hour as those of the other Nest: no edge.
          await marcoEvent(second, "Giardiniere", 10, "17:00", "18:30");
          await openComputer(other, baseURL, second);
          const own = laneCards(other, "Marco", 3);
          await expect(own).toHaveCount(1);
          await expect(own).toContainText("Giardiniere");
          await expect(own).not.toHaveClass(CARD_EDGE);
          await expect(other.getByText("Commercialista")).toHaveCount(0);
          await expect(other.getByText("Porti Tommaso")).toHaveCount(0);
        } finally {
          await context.close();
        }
      },
      "Casa Verdi",
    );
  });
});
