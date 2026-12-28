import type { Page } from "@playwright/test";
import {
  dayArea,
  dayPath,
  desktopOnly,
  expect,
  grid,
  h1,
  lanes,
  laneCards,
  laneRow,
  main,
  NEXT_WEEK,
  openComputer,
  panel,
  sidebar,
  test,
  WEEK,
  WEEK_PATH,
  widthOf,
} from "../fixtures/calendario-computer";
import { chooseLens } from "../fixtures/giorno";

// A4c (#671), shape, lens, grid with the hours, lanes, day and keyboard on the
// computer. The panel, the states and the privacy are in the other
// calendario-computer-*.spec.ts.

desktopOnly();

const faces = (page: Page) => page.getByRole("group", { name: "Chi vedo" });
const whoButton = (page: Page) => page.getByTestId("chi-vedo");
const switcher = (page: Page) =>
  page.getByRole("group", { name: "Vista del calendario" });
const NAMES = ["Marco", "Laura", "Sofia", "Tommaso", "Biscotto", "Miele"];

/**
 * The address changes before the page is drawn again, and the shortcuts read
 * what is drawn: a key pressed in between would start from the old week.
 */
async function shownWeek(page: Page, key: string, heading: string) {
  await expect(page).toHaveURL(new RegExp(`settimana=${key}$`));
  await expect(h1(page)).toHaveText(heading);
}

async function expectA4(page: Page) {
  await expect(page.getByRole("group", { name: "Chi vedi" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Vedi a corsie" }),
  ).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
}

test.describe("forma, lente e barra", () => {
  test("CA-1: la barra della vista e le corsie, senza i pezzi del telefono; «Nuovo impegno» sta nella barra in alto", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    for (const name of [
      "Settimana precedente",
      "Settimana successiva",
      "Oggi",
      "Manda la settimana",
    ]) {
      await expect(
        main(page).getByRole("button", { name, exact: true }),
      ).toBeVisible();
    }
    await expect(h1(page)).toHaveText("7 – 13 giugno");
    await expect(whoButton(page)).toHaveText("Chi vedo");
    await expect(faces(page)).toHaveCount(0);
    for (const name of ["Giorno", "Settimana", "Mese"]) {
      await expect(switcher(page).getByText(name)).toBeVisible();
    }
    await expect(
      switcher(page).locator('[aria-current], [aria-pressed="true"]'),
    ).toHaveText("Settimana");
    await expect(lanes(page).locator("tbody tr")).toHaveCount(6);
    await expect(lanes(page).locator(".corsie__persona-nome")).toHaveText(
      NAMES,
    );
    await expect(lanes(page).locator("thead th.corsie__giorno")).toHaveCount(7);
    await expect(
      page.getByRole("button", { name: "Vedi a corsie" }),
    ).toHaveCount(0);
    await expect(
      main(page).getByRole("link", { name: "Nuovo impegno" }),
    ).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Chi vedi" })).toHaveCount(0);

    // «Nuovo impegno» is in the top bar, on the week and on the day.
    const add = page
      .getByTestId("barra-alto")
      .getByRole("link", { name: "Nuovo impegno" });
    await expect(add).toHaveAttribute("href", "/aggiungi");
    await openComputer(page, baseURL, week.nest, { path: dayPath(9) });
    await expect(add).toHaveAttribute("href", "/aggiungi");
  });

  test("CA-2: la lente sceglie la vista senza ricaricare e sulla stessa settimana", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    await page.evaluate(() => {
      (window as unknown as { marker: boolean }).marker = true;
    });
    await chooseLens(page, "Io");
    await expect(grid(page)).toBeVisible();
    await expect(lanes(page)).toHaveCount(0);
    expect(new URL(page.url()).search).toBe(`?settimana=${WEEK}`);
    await expect(faces(page)).toHaveCount(0);
    await expect(whoButton(page)).toHaveCount(0);
    const me = page.locator(".barra-vista__io");
    await expect(me).toHaveCount(1);
    await expect(me.locator("button, a, [tabindex]")).toHaveCount(0);
    await chooseLens(page, "Nest");
    await expect(lanes(page)).toBeVisible();
    await expect(grid(page)).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as unknown as { marker?: boolean }).marker,
      ),
    ).toBe(true);
  });

  test("CA-3 e CA-40: a 899 × 844, a 1280 × 560 e con il testo al 200% c'è l'elenco di A4", async ({
    page,
    baseURL,
    week,
  }) => {
    for (const [width, height] of [
      [899, 844],
      [1280, 560],
    ] as const) {
      await openComputer(page, baseURL, week.nest, {
        width,
        height,
        settle: false,
      });
      await expectA4(page);
    }
    await openComputer(page, baseURL, week.nest);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expectA4(page);
    await expect(lanes(page)).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      )
      .toBeLessThanOrEqual(0);
  });

  test("CA-4 e CA-14: a 1024 barra a icone e «Chi vedo» con una casella per persona; a 1440 i sei volti", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { width: 1024, height: 768 });
    expect(await widthOf(sidebar(page))).toBeLessThan(120);
    await expect(lanes(page).locator("tbody tr")).toHaveCount(6);
    await expect(faces(page)).toHaveCount(0);
    await whoButton(page).click();
    const items = page
      .getByRole("menu", { name: "Chi vedo" })
      .getByRole("menuitemcheckbox");
    await expect(items).toHaveCount(6);
    await items.filter({ hasText: "Miele" }).click();
    await expect(laneRow(page, "Miele")).toHaveCount(0);
    await expect(lanes(page).locator("tbody tr")).toHaveCount(5);

    await openComputer(page, baseURL, week.nest, { width: 1440, height: 900 });
    await expect(faces(page).getByRole("button")).toHaveCount(6);
    await expect(whoButton(page)).toHaveCount(0);
  });

  test("CA-13: il volto di Laura lascia la sua sola riga", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { width: 1440, height: 900 });
    const laura = faces(page).getByRole("button", { name: "Laura" });
    await laura.click();
    await expect(laura).toHaveAttribute("aria-pressed", "true");
    await expect(lanes(page).locator(".corsie__persona-nome")).toHaveText([
      "Laura",
    ]);
    await laura.click();
    await expect(lanes(page).locator("tbody tr")).toHaveCount(6);
  });

  test("CA-39: a 1040 la barra sta su due righe e con il pannello resta l'elenco di A4", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { width: 1040 });
    expect(await widthOf(sidebar(page))).toBeLessThan(120);
    const top = async (selector: string) =>
      (await main(page).locator(selector).first().boundingBox())!.y;
    const first = await top(".barra-vista__periodo");
    expect(Math.abs((await top(".barra-vista__viste")) - first)).toBeLessThan(
      12,
    );
    expect(await top(".barra-vista__azioni")).toBeGreaterThan(first + 24);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(1040);
    // The icon sidebar has no «Io» button to read: the lens of the session.
    await openComputer(page, baseURL, week.nest, { width: 1040, lens: "io" });
    await expect(grid(page).locator(".griglia-settimana__colonna")).toHaveCount(
      7,
    );
    await grid(page)
      .getByRole("link", { name: /Riunione di progetto/ })
      .click();
    await expect(panel(page)).toBeVisible();
    await expectA4(page);
    await expect(panel(page)).toBeVisible();
  });

  test("CA-41: il menu «Chi vedo» da tastiera", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    await whoButton(page).focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu", { name: "Chi vedo" });
    const items = menu.getByRole("menuitemcheckbox");
    await expect(items).toHaveCount(6);
    for (const item of await items.all()) {
      await expect(item).toHaveAttribute("aria-checked", "true");
    }
    await expect(items.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await expect(menu).toBeVisible();
    await expect(laneRow(page, "Laura")).toHaveCount(0);
    await expect(whoButton(page)).toHaveText("Chi vedo · 5");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(whoButton(page)).toBeFocused();
  });

  test("CA-32: senza la pagina dei Turni non c'è «Chi porta, chi riprende»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    await expect(page.getByText("Chi porta, chi riprende")).toHaveCount(0);
    await expect(page.locator('a[href="/turni"]')).toHaveCount(0);
  });
});

test.describe("settimana con le ore («Io»)", () => {
  test("CA-5 e CA-6: gli impegni in cui Marco c'entra, con orario e titolo interi", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { lens: "io" });
    for (const name of [
      /Spesa grande/,
      /Riunione di progetto/,
      /^17:00 Commercialista, /,
      /Colloquio di lavoro/,
      /^18:30 Riprendi · Nuoto Sofia, /,
      // Beside «Commercialista»: the start time alone (CA-7).
      /^18:00 Porti, Calcio Tommaso, /,
    ]) {
      await expect(grid(page).getByRole("link", { name })).toHaveCount(1);
    }
    // The trips are written with their time and the whole sentence.
    await expect(
      grid(page).getByRole("link", { name: /^18:30 Riprendi/ }),
    ).toHaveText("18:30 Riprendi · Nuoto Sofia");
    await expect(
      grid(page).getByRole("link", { name: /^18:00 Porti/ }),
    ).toHaveText("18:00 Porti · Calcio Tommaso");
    const together = grid(page)
      .getByTestId(`colonna-2021-06-09`)
      .locator(".blocco-orario--insieme");
    await expect(together).toContainText("dalle 18:30");
    await expect(together).toContainText("Liberi insieme");
    // «Giornata al mare»: only in the row «Tutto il giorno».
    await expect(
      grid(page).locator(".griglia-settimana__intera-voce"),
    ).toHaveText(["Giornata al mare"]);
    await expect(
      grid(page)
        .locator(".griglia-settimana__colonna")
        .getByText("Giornata al mare"),
    ).toHaveCount(0);
    for (const title of [
      "Corso di inglese",
      "Scuola",
      "Pranzo con Chiara",
      "Danza Sofia",
      "Toelettatura Biscotto",
      "Laura ha un impegno",
    ]) {
      await expect(grid(page)).not.toContainText(title);
    }
    const meeting = grid(page).getByRole("link", {
      name: /Riunione di progetto/,
    });
    await expect(meeting).toContainText("9:30–11:00");
    const title = meeting.locator(".blocco-orario__titolo");
    await expect(title).toHaveText("Riunione di progetto");
    expect(
      await title.evaluate(
        (node) =>
          node.scrollWidth <= node.clientWidth + 1 &&
          node.scrollHeight <= node.clientHeight + 1,
      ),
    ).toBe(true);
  });

  test("CA-5: con il testo al 150% e al 175% il «Riprendi» non copre la scritta «Liberi insieme»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, {
      lens: "io",
      width: 1440,
      height: 900,
    });
    const column = grid(page).getByTestId("colonna-2021-06-09");
    const words = column.locator(
      ".blocco-orario--insieme .blocco-orario__titolo",
    );
    const trip = column.getByRole("link", { name: /^18:30 Riprendi/ });
    for (const size of ["150%", "175%"]) {
      await page.evaluate((value) => {
        document.documentElement.style.fontSize = value;
      }, size);
      await expect(grid(page)).toBeVisible();
      // How far the trip reaches into the words, in pixels.
      await expect
        .poll(
          async () => {
            const above = (await trip.boundingBox())!;
            const text = (await words.boundingBox())!;
            return above.y + above.height - text.y;
          },
          { message: size },
        )
        .toBeLessThanOrEqual(1);
    }
  });

  test("CA-7 e CA-8: due impegni affiancati nel contorno rosso, con il fumetto al mouse e al Tab", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { lens: "io" });
    const column = grid(page).getByTestId("colonna-2021-06-10");
    const accountant = column.getByRole("link", {
      name: /^17:00 Commercialista, /,
    });
    const trip = column.getByRole("link", { name: /^18:00 Porti, / });
    await expect(column.locator(".sovrapposti")).toHaveCount(1);
    const columnWidth = await widthOf(column);
    for (const block of [accountant, trip]) {
      expect(await widthOf(block)).toBeLessThanOrEqual(columnWidth / 2 + 1);
    }
    const contour = (await column.locator(".sovrapposti").boundingBox())!;
    // Both belong to that one contour. The criterion sets no pixel: up to one
    // spacing step (4 px) is let through, since a block of minimum height ends
    // a little below the line (reported on the PR, a matter of drawing).
    for (const block of [accountant, trip]) {
      const box = (await block.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(contour.y - 4);
      expect(box.y + box.height).toBeLessThanOrEqual(
        contour.y + contour.height + 4,
      );
    }
    await expect(accountant.locator(".blocco-orario__ora")).toHaveText("17:00");
    await expect(trip.locator(".blocco-orario__ora")).toHaveText("18:00");
    // The hour is on screen, not only in the page (a narrow block once hid it
    // by shrinking it to one pixel), on the narrower computer too.
    const shownHours = async () => {
      for (const block of [accountant, trip]) {
        await expect
          .poll(() => widthOf(block.locator(".blocco-orario__ora")))
          .toBeGreaterThan(20);
      }
    };
    await shownHours();
    await page.setViewportSize({ width: 1024, height: 768 });
    await shownHours();
    await page.setViewportSize({ width: 1280, height: 800 });

    const balloon = page.getByRole("tooltip");
    const detail =
      "Giovedì 10, 18:00–19:00 · alla stessa ora di «Commercialista»";
    await trip.hover();
    await expect(balloon).toContainText("Porti · Calcio Tommaso");
    await expect(balloon).toContainText(detail);
    await page.mouse.move(0, 0);
    await expect(balloon).toHaveCount(0);

    await accountant.focus();
    await page.keyboard.press("Tab");
    await expect(trip).toBeFocused();
    await expect(balloon).toContainText("Porti · Calcio Tommaso");
    await expect(balloon).toContainText(detail);
    await page.keyboard.press("Escape");
    await expect(balloon).toHaveCount(0);
    await expect(trip).toBeFocused();
  });

  test("CA-9: la linea di adesso, l'apertura alle 9:00 e lo scorrimento delle sole ore", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { lens: "io", pause: true });
    const line = grid(page).getByRole("img", { name: "Adesso, 15:52" });
    await expect(line).toHaveCount(1);
    await expect(
      grid(page)
        .getByTestId("colonna-2021-06-09")
        .getByRole("img", { name: "Adesso, 15:52" }),
    ).toHaveCount(1);
    const column = grid(page).getByTestId("colonna-2021-06-09");
    const box = (await column.boundingBox())!;
    const expected = box.y + ((15 + 52 / 60) * box.height) / 24;
    const lineBox = (await line.boundingBox())!;
    expect(
      Math.abs(lineBox.y + lineBox.height / 2 - expected),
    ).toBeLessThanOrEqual(3);

    const area = page.getByRole("region", { name: "Le ore della settimana" });
    await expect
      .poll(() =>
        area.evaluate((node) => {
          const hours = node.querySelector<HTMLElement>(
            ".griglia-settimana__colonna",
          )!;
          return node.scrollTop / (hours.offsetHeight / 24);
        }),
      )
      .toBeCloseTo(9, 1);
    const headTop = (await h1(page).boundingBox())!.y;
    await area.hover();
    await page.mouse.wheel(0, 2000);
    await expect
      .poll(() => area.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(9 * 45);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect((await h1(page).boundingBox())!.y).toBe(headTop);
  });

  test("CA-10: il doppio clic su un'ora vuota di martedì apre «Aggiungi» su quel giorno", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { lens: "io" });
    const column = grid(page).getByTestId("colonna-2021-06-08");
    const box = (await column.boundingBox())!;
    await column.dblclick({
      position: { x: box.width / 2, y: (14 * box.height) / 24 + 4 },
    });
    await expect(page).toHaveURL(/\/aggiungi\?giorno=2021-06-08/);
  });

  test("CA-31: la settimana vuota tiene la griglia e il testo di A4 al centro, senza pulsante", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, {
      lens: "io",
      path: "/calendario?settimana=2021-06-21",
    });
    await expect(grid(page)).toBeVisible();
    const empty = page.locator(".calendario-computer__vuoto");
    await expect(
      empty.getByRole("heading", { name: "Una settimana tutta libera" }),
    ).toBeVisible();
    await expect(empty).toContainText(
      "In calendario non c'è niente dal 21 al 27 giugno.",
    );
    await expect(empty.getByRole("button")).toHaveCount(0);
    await expect(empty.getByRole("link")).toHaveCount(0);
    const area = (await grid(page).boundingBox())!;
    const box = (await empty.boundingBox())!;
    expect(
      Math.abs(box.x + box.width / 2 - (area.x + area.width / 2)),
    ).toBeLessThanOrEqual(40);
  });
});

test.describe("corsie («Nest»)", () => {
  test("CA-11 e CA-12: le schede di ogni persona, «Occupato» fermo e la frase delle sere", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    const titles = (name: string, weekday: number) =>
      laneCards(page, name, weekday).locator(".corsie__scheda-titolo");
    await expect(titles("Laura", 2)).toHaveText([
      "Porta · Scuola",
      "Pranzo con Chiara",
      "Occupato",
      "Porta · Nuoto Sofia",
    ]);
    const busy = laneCards(page, "Laura", 2).nth(2);
    await expect(busy).toContainText("15:00–16:00");
    await expect(busy.locator("a, button")).toHaveCount(0);
    await expect(titles("Marco", 2)).toHaveText([
      "Riunione di progetto",
      "Riprendi · Nuoto Sofia",
    ]);
    await expect(titles("Biscotto", 5)).toHaveText(["Toelettatura Biscotto"]);
    await expect(laneRow(page, "Miele").locator(".corsie__scheda")).toHaveCount(
      0,
    );
    await expect(main(page)).not.toContainText("Regalo per Marco");
    // The free evenings, Wednesday first (the other free ones follow it).
    await expect(
      main(page).locator(".calendario-computer__insieme"),
    ).toHaveText(
      /^Mercoledì dalle 18:30(, [a-zì]+ dalle \d{1,2}:\d{2})*( e [a-zì]+ dalle \d{1,2}:\d{2})?: liberi insieme$/,
    );
  });
});

test.describe("giorno a colonne", () => {
  test("CA-15: giovedì ha sei colonne, «Tu» per prima, con il contorno rosso; «Io» lascia solo «Tu»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { path: dayPath(10) });
    await expect(h1(page)).toHaveText("Giovedì 10");
    await expect(page.locator(".giorno-computer__nome")).toHaveText([
      "Tu",
      "Laura",
      "Sofia",
      "Tommaso",
      "Biscotto",
      "Miele",
    ]);
    await expect(
      page.getByRole("button", { name: "Vedi insieme" }),
    ).toHaveCount(0);
    const mine = dayArea(page).getByTestId("colonna-Marco");
    await expect(mine.locator(".sovrapposti")).toHaveCount(1);
    await expect(
      mine.getByRole("link", { name: /^17:00 Commercialista, / }),
    ).toBeVisible();
    await expect(
      mine.getByRole("link", { name: /^18:00 Porti, / }),
    ).toBeVisible();
    await chooseLens(page, "Io");
    await expect(page.locator(".giorno-computer__nome")).toHaveText(["Tu"]);
    await expect(
      dayArea(page).locator(".giorno-computer__colonna"),
    ).toHaveCount(1);
  });

  test("#1104 CA-20, CA-21 e CA-22: «Liberi insieme» con «Io» in «Tu», non si apre, e senza sera libera non c'è", async ({
    page,
    baseURL,
    week,
  }) => {
    const together = () => dayArea(page).locator(".blocco-orario--insieme");
    await openComputer(page, baseURL, week.nest, {
      path: dayPath(9),
      lens: "io",
    });
    await expect(together()).toHaveCount(1);
    await expect(
      dayArea(page)
        .getByTestId("colonna-Marco")
        .locator(".blocco-orario--insieme"),
    ).toHaveCount(1);
    await expect(together()).not.toContainText("tutti e");

    // Only the adults: one block, not interactive, its text written once.
    await openComputer(page, baseURL, week.nest, {
      path: dayPath(9),
      width: 1600,
    });
    await faces(page).getByRole("button", { name: "Marco" }).click();
    await faces(page).getByRole("button", { name: "Laura" }).click();
    await expect(together()).toHaveCount(1);
    await expect(together().locator(".avatar")).toHaveCount(2);
    expect(
      await together().evaluate((node) => ({
        tag: node.tagName,
        focusable: node.matches("[tabindex]"),
        inside: node.querySelectorAll("a, button, [tabindex]").length,
      })),
    ).toEqual({ tag: "DIV", focusable: false, inside: 0 });
    await expect(page.getByText("Liberi insieme")).toHaveCount(1);
    await together().click({ position: { x: 20, y: 10 } });
    await expect(panel(page)).toHaveCount(0);
    expect(new URL(page.url()).searchParams.has("impegno")).toBe(false);

    // A past day has no free evening: no block, with adults only too.
    await openComputer(page, baseURL, week.nest, {
      path: dayPath(8),
      width: 1600,
    });
    await faces(page).getByRole("button", { name: "Marco" }).click();
    await faces(page).getByRole("button", { name: "Laura" }).click();
    await expect(together()).toHaveCount(0);
  });
});

test.describe("tastiera", () => {
  test("CA-22: → T 1 3, niente con il fuoco in un campo, e l'elenco di «?»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest);
    await page.keyboard.press("?");
    const help = page.getByRole("dialog", { name: /Scorciatoie/ });
    await expect(help).toBeVisible();
    const keys = await help.locator("kbd").allTextContents();
    for (const key of ["←", "→", "T", "1", "2", "3"]) {
      expect(keys, key).toContain(key);
    }
    await page.keyboard.press("Escape");
    await expect(help).toHaveCount(0);

    // A field: a search box added to the content, as «Cerca» would be.
    await page.evaluate(() => {
      const field = document.createElement("input");
      field.setAttribute("aria-label", "campo di prova");
      document.getElementById("contenuto")!.prepend(field);
    });
    const field = page.getByRole("textbox", { name: "campo di prova" });
    await field.focus();
    for (const key of ["ArrowRight", "t", "1", "3"]) {
      await page.keyboard.press(key);
    }
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
      WEEK_PATH,
    );
    await field.blur();

    await page.keyboard.press("ArrowRight");
    await shownWeek(page, NEXT_WEEK, "14 – 20 giugno");
    await page.keyboard.press("t");
    await shownWeek(page, WEEK, "7 – 13 giugno");
    // «1» goes to the day the switcher points at: wait for it to be today.
    await expect(
      switcher(page).getByRole("link", { name: "Giorno" }),
    ).toHaveAttribute("href", "/calendario/giorno?giorno=2021-06-09");
    await page.keyboard.press("1");
    await expect(page).toHaveURL(/\/calendario\/giorno\?giorno=2021-06-09$/);
    await expect(dayArea(page)).toBeVisible();
    await page.keyboard.press("3");
    await expect(page).toHaveURL(/\/calendario\/mese/);
  });

  test("CA-43: con le scorciatoie a una lettera spente restano ← e →", async ({
    page,
    baseURL,
    week,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("single-letter-shortcuts", "off");
    });
    await openComputer(page, baseURL, week.nest);
    await page.keyboard.press("?");
    const help = page.getByRole("dialog", { name: /Scorciatoie/ });
    await expect(help).toBeVisible();
    const keys = await help.locator("kbd").allTextContents();
    for (const key of ["←", "→"]) expect(keys, key).toContain(key);
    for (const key of ["1", "2", "3"]) expect(keys, key).not.toContain(key);
    // «T» is also the global shortcut of «Oggi», listed by the shell.
    await expect(help).not.toContainText("Vai a oggi");
    await page.keyboard.press("Escape");
    await expect(help).toHaveCount(0);
    for (const key of ["t", "1", "2", "3"]) await page.keyboard.press(key);
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
      WEEK_PATH,
    );
    await page.keyboard.press("ArrowRight");
    await shownWeek(page, NEXT_WEEK, "14 – 20 giugno");
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(new RegExp(`settimana=${WEEK}$`));
  });

  test("CA-23: con la sola tastiera si raggiunge ogni blocco, si apre con Invio e il pannello è l'ultimo", async ({
    page,
    baseURL,
    week,
  }) => {
    await openComputer(page, baseURL, week.nest, { lens: "io" });
    const openable = grid(page).locator(
      "a[data-blocco], .griglia-settimana__striscia",
    );
    const expected = await grid(page)
      .locator("a[data-blocco]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-blocco")!),
      );
    expect(expected.length).toBeGreaterThanOrEqual(7);
    expect(await openable.count()).toBe(expected.length);

    const focused = () =>
      page.evaluate(
        () => document.activeElement?.getAttribute("data-blocco") ?? null,
      );
    await switcher(page).getByRole("link", { name: "Mese" }).focus();
    const reached: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press("Tab");
      const key = await focused();
      if (key) reached.push(key);
      if (reached.length === expected.length) break;
    }
    expect([...reached].sort()).toEqual([...expected].sort());

    // Enter on the last block opens the panel, which comes after the content.
    const last = reached.at(-1)!;
    await page.keyboard.press("Enter");
    await expect(panel(page).getByTestId("impegno-riga-quando")).toBeVisible();
    // Only once the sidebar has finished narrowing is the content settled.
    await expect.poll(() => widthOf(sidebar(page))).toBeLessThan(120);
    await expect(grid(page)).toBeVisible();
    // Opening the panel does not take the focus off the block.
    await expect(grid(page).locator(`[data-blocco="${last}"]`)).toBeFocused();
    let inPanel = false;
    for (let i = 0; i < 10 && !inPanel; i += 1) {
      await page.keyboard.press("Tab");
      expect(await focused()).toBeNull();
      inPanel = await page.evaluate(
        () => !!document.activeElement?.closest(".pannello"),
      );
    }
    expect(inPanel).toBe(true);
  });
});
