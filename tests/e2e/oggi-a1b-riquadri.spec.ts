import type { Page } from "@playwright/test";
import { watchNetwork } from "../fixtures/calendario";
import {
  at,
  d,
  ev,
  expect,
  expectNeverSeen,
  open,
  reopen,
  T,
  test,
} from "../fixtures/oggi";
import {
  ANTIPARASSITARIO,
  ASSICURAZIONE,
  BOLLO,
  BURRO,
  CI,
  dateBlock,
  LATTE,
  MENSA,
  REGALO,
  seedHome,
  tickShopping,
  tickTodo,
  tile,
  topCount,
} from "../fixtures/oggi-a1b";

// Oggi A1b (#1001): the boxes of the house in Oggi (CA-1 … CA-9), what never
// reaches the browser (CA-40) and the isolation between Nests (CA-41). Data of
// #534 §11, with the dates of the test: the page runs with the clock stopped
// on the Tuesday of the test at 15:52 (Rome).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const phoneOnly = (name: string) =>
  test.skip(name !== "mobile", "disposizione del telefono");
const computerOnly = (name: string) =>
  test.skip(name === "mobile", "disposizione del computer");

const rowsOf = (page: Page, title: string) =>
  tile(page, title).getByRole("listitem");

test.describe("riquadri in Oggi", () => {
  test("CA-1: «Le mie cose», «Spesa» e «Scadenze» dopo «La giornata», con le loro righe e i loro conti", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });

    const mine = tile(page, "Le mie cose");
    await expect(mine.getByRole("heading", { level: 2 })).toHaveText(
      /^Le mie cose\s+2 da fare$/,
    );
    await expect(rowsOf(page, "Le mie cose")).toHaveCount(2);
    await expect(rowsOf(page, "Le mie cose").nth(0)).toContainText(CI);
    await expect(rowsOf(page, "Le mie cose").nth(0)).toContainText(
      "Entro venerdì",
    );
    await expect(rowsOf(page, "Le mie cose").nth(1)).toContainText(REGALO);

    const shopping = tile(page, "Spesa");
    await expect(shopping.getByRole("heading", { level: 2 })).toHaveText(
      /^Spesa\s+6$/,
    );
    await expect(rowsOf(page, "Spesa")).toHaveCount(3);
    await expect(rowsOf(page, "Spesa").nth(0)).toContainText(LATTE);
    await expect(rowsOf(page, "Spesa").nth(0)).toContainText("2 bottiglie");
    await expect(rowsOf(page, "Spesa").nth(1)).toContainText("Pane integrale");
    await expect(rowsOf(page, "Spesa").nth(2)).toContainText("Uova");
    await expect(rowsOf(page, "Spesa").nth(2)).toContainText(
      "Una confezione da 6",
    );
    const more = shopping.getByRole("link", {
      name: "Altre 3 cose",
      exact: true,
    });
    await expect(more).toHaveAttribute("href", "/casa/spesa");
    await expect(page.getByText(BURRO)).toHaveCount(0);

    const deadlines = tile(page, "Scadenze");
    await expect(deadlines.getByRole("heading", { level: 2 })).toHaveText(
      /^Scadenze\s+3$/,
    );
    await expect(rowsOf(page, "Scadenze")).toHaveCount(2);
    const first = rowsOf(page, "Scadenze").nth(0);
    await expect(first).toContainText(ANTIPARASSITARIO);
    await expect(first).toContainText("Ogni mese");
    await expect(first.locator(".riga-lista__data-giorno")).toHaveText(
      dateBlock(d(7)).weekday,
    );
    await expect(first.locator(".riga-lista__data-numero")).toHaveText(
      dateBlock(d(7)).number,
    );
    const second = rowsOf(page, "Scadenze").nth(1);
    await expect(second).toContainText(BOLLO);
    await expect(second).toContainText("Ogni anno");
    await expect(page.getByText(ASSICURAZIONE)).toHaveCount(0);

    // The order of the boxes in the page.
    const order = await page
      .locator("main [data-tile]")
      .evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.tile),
      );
    expect(order).toEqual(["my_things", "shopping", "deadlines"]);
  });

  test("CA-2: con la lente «Nest» il riquadro è «Da fare in casa», con CI e la mensa e senza la cosa privata", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "nest" });
    const house = tile(page, "Da fare in casa");
    await expect(house.getByRole("heading", { level: 2 })).toHaveText(
      /^Da fare in casa\s+2 da fare$/,
    );
    await expect(house).toContainText(CI);
    await expect(house).toContainText(MENSA);
    await expect(house).not.toContainText(REGALO);
    await expect(tile(page, "Le mie cose")).toHaveCount(0);
  });

  test("CA-3: con quattro cose aperte «Altre» dice «Un'altra cosa»; con tre non c'è", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    const admin = casa.users["Marco"]!.admin;
    const take = async (names: string[]) => {
      const { error } = await admin
        .from("shopping_items")
        .update({ checked_at: new Date().toISOString() })
        .eq("household_id", casa.householdId)
        .in("name", names);
      if (error) throw new Error("Cose prese di prova non segnate");
    };
    await take(["Detersivo", "Caffè"]);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const shopping = tile(page, "Spesa");
    await expect(shopping.getByRole("heading", { level: 2 })).toHaveText(
      /^Spesa\s+4$/,
    );
    await expect(rowsOf(page, "Spesa")).toHaveCount(3);
    await expect(
      shopping.getByRole("link", { name: "Un'altra cosa", exact: true }),
    ).toHaveAttribute("href", "/casa/spesa");

    await take(["Mele"]);
    await reopen(page);
    await expect(
      tile(page, "Spesa").getByRole("heading", { level: 2 }),
    ).toHaveText(/^Spesa\s+3$/);
    await expect(
      tile(page, "Spesa").getByRole("link", { name: /^(Altre|Un'altra)/ }),
    ).toHaveCount(0);
  });

  test("CA-4: il «+», i titoli e le righe portano dove devono", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(
      page.getByRole("link", { name: "Aggiungi a Le mie cose", exact: true }),
    ).toHaveAttribute("href", "/aggiungi?tipo=da-fare");
    await expect(
      page.getByRole("link", { name: "Aggiungi a Spesa", exact: true }),
    ).toHaveAttribute("href", "/aggiungi?tipo=spesa");
    await expect(
      page.getByRole("link", { name: "Aggiungi a Scadenze", exact: true }),
    ).toHaveAttribute("href", "/aggiungi?tipo=scadenza");
    await expect(
      tile(page, "Le mie cose").getByRole("link", { name: new RegExp(CI) }),
    ).toHaveAttribute("href", `/aggiungi?tipo=da-fare&modifica=${ids.ci}`);
    await expect(
      tile(page, "Spesa").getByRole("link", { name: new RegExp(LATTE) }),
    ).toHaveAttribute("href", `/aggiungi?tipo=spesa&modifica=${ids.latte}`);
    const bollo = tile(page, "Scadenze").getByRole("link", {
      name: new RegExp(BOLLO),
    });
    await expect(bollo).toHaveAttribute("href", "/casa/scadenze");

    // And one tap really goes there.
    await page.clock.resume();
    await page
      .getByRole("link", { name: "Aggiungi a Spesa", exact: true })
      .click();
    await expect(page).toHaveURL(/\/aggiungi\?tipo=spesa$/);
  });

  test("CA-5: senza righe il riquadro non c'è e il conto lo dice; gli altri restano", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    const admin = casa.users["Marco"]!.admin;
    const now = new Date().toISOString();
    for (const title of [CI, REGALO]) {
      const { error } = await admin
        .from("todos")
        .update({ done_at: now })
        .eq("household_id", casa.householdId)
        .eq("title", title);
      if (error) throw new Error("Cose fatte di prova non segnate");
    }
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(tile(page, "Le mie cose")).toHaveCount(0);
    await expect(topCount(page, "Niente da fare")).toBeVisible();
    await expect(tile(page, "Spesa")).toBeVisible();
    await expect(tile(page, "Scadenze")).toBeVisible();

    // The shopping all taken: the box goes, the count says it.
    const { error: takeAll } = await admin
      .from("shopping_items")
      .update({ checked_at: now })
      .eq("household_id", casa.householdId);
    if (takeAll) throw new Error("Spesa di prova non presa");
    // No deadlines from today on.
    const { error: noDeadlines } = await admin
      .from("deadlines")
      .delete()
      .eq("household_id", casa.householdId);
    if (noDeadlines) throw new Error("Scadenze di prova non tolte");
    await reopen(page);
    await expect(topCount(page, "Spesa vuota")).toBeVisible();
    await expect(tile(page, "Spesa")).toHaveCount(0);
    await expect(tile(page, "Scadenze")).toHaveCount(0);
    await expect(tile(page, "Le mie cose")).toHaveCount(0);
  });
});

/** The headings and the link of the blocks, in the order of the page. */
async function blocksOf(page: Page): Promise<string[]> {
  return page.locator("main h2, main a").evaluateAll((nodes) => {
    const wanted = [
      "La giornata",
      "Le mie cose",
      "Spesa",
      "Scadenze",
      "Domani",
      "Personalizza Oggi",
    ];
    return nodes.flatMap((node) => {
      const text = (node.textContent ?? "").trim();
      const found = wanted.find(
        (name) => text === name || text.startsWith(`${name} `),
      );
      return found ? [found] : [];
    });
  });
}

test.describe("dove stanno", () => {
  test("CA-6: sul telefono La giornata, i riquadri, Domani e il link «Personalizza Oggi»", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(tile(page, "Scadenze")).toBeVisible();
    expect(await blocksOf(page)).toEqual([
      "La giornata",
      "Le mie cose",
      "Spesa",
      "Scadenze",
      "Domani",
      "Personalizza Oggi",
    ]);
  });

  test("CA-6: alle 20:10 «Domani» sta tra «La giornata» e «Le mie cose»", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    phoneOnly(testInfo.project.name);
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      now: at(T, "20:10"),
    });
    await expect(tile(page, "Scadenze")).toBeVisible();
    expect(await blocksOf(page)).toEqual([
      "La giornata",
      "Domani",
      "Le mie cose",
      "Spesa",
      "Scadenze",
      "Personalizza Oggi",
    ]);
  });

  test("CA-7: a 1280 px a sinistra La giornata e i riquadri, a destra I prossimi giorni, senza Domani e con il link", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    computerOnly(testInfo.project.name);
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const day = page.getByRole("region", { name: "La giornata", exact: true });
    const upcoming = page.getByRole("heading", {
      name: "I prossimi giorni",
      exact: true,
    });
    await expect(day).toBeVisible();
    await expect(upcoming).toBeVisible();
    const dayBox = (await day.boundingBox())!;
    const upcomingBox = (await upcoming.boundingBox())!;
    expect(upcomingBox.x).toBeGreaterThan(dayBox.x + dayBox.width - 1);
    let top = dayBox.y + dayBox.height;
    for (const title of ["Le mie cose", "Spesa", "Scadenze"]) {
      const box = (await tile(page, title).boundingBox())!;
      // Same column as the day, one under the other, in order.
      expect(Math.abs(box.x - dayBox.x)).toBeLessThanOrEqual(1);
      expect(box.y).toBeGreaterThanOrEqual(top - 1);
      top = box.y + box.height;
    }
    await expect(
      page.getByRole("heading", { name: "Domani", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Personalizza Oggi", exact: true }),
    ).toBeVisible();
  });

  test("CA-8: a 1440 px tre colonne con lo stesso bordo alto; a 1040 px una sotto l'altra", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    computerOnly(testInfo.project.name);
    await seedHome(casa);
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const day = page.getByRole("region", { name: "La giornata", exact: true });
    const mine = tile(page, "Le mie cose");
    const upcoming = page.getByRole("heading", {
      name: "I prossimi giorni",
      exact: true,
    });
    await expect(mine).toBeVisible();
    const boxes = {
      day: (await day.boundingBox())!,
      mine: (await mine.boundingBox())!,
      upcoming: (await upcoming.boundingBox())!,
    };
    expect(Math.abs(boxes.day.y - boxes.mine.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(boxes.mine.y - boxes.upcoming.y)).toBeLessThanOrEqual(24);
    expect(boxes.day.x).toBeLessThan(boxes.mine.x);
    expect(boxes.mine.x).toBeLessThan(boxes.upcoming.x);

    await page.setViewportSize({ width: 1040, height: 800 });
    await expect(mine).toBeVisible();
    await expect
      .poll(async () => {
        const a = (await day.boundingBox())!;
        const b = (await mine.boundingBox())!;
        const c = (await upcoming.boundingBox())!;
        return a.y < b.y && b.y < c.y && Math.abs(a.x - b.x) <= 1;
      })
      .toBe(true);
  });

  test("CA-9: a 1280 px un impegno si apre nel pannello, I prossimi giorni scende sotto i riquadri e con Esc il fuoco torna sulla riga", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    computerOnly(testInfo.project.name);
    await seedHome(casa);
    await ev(casa, "Marco", {
      title: "Nuoto Sofia",
      from: "17:00",
      to: "18:30",
      members: ["Sofia"],
    });
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    const row = page.getByRole("link", { name: /Nuoto Sofia/ });
    await row.click();
    await expect(page.locator(".guscio--pannello")).toBeVisible();
    const upcoming = page.getByRole("heading", {
      name: "I prossimi giorni",
      exact: true,
    });
    await expect(upcoming).toBeVisible();
    const last = (await tile(page, "Scadenze").boundingBox())!;
    expect((await upcoming.boundingBox())!.y).toBeGreaterThanOrEqual(
      last.y + last.height - 1,
    );
    await page.keyboard.press("Escape");
    await expect(page.locator(".guscio--pannello")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Nuoto Sofia/ })).toBeFocused();
  });
});

test.describe("privacy e isolamento", () => {
  for (const lens of ["io", "nest"] as const) {
    test(`CA-40: la cosa da fare e la scadenza «solo mia» di Paolo non arrivano a Giulia (lente ${lens})`, async ({
      page,
      baseURL,
      bianchi,
    }) => {
      const todoTitle = "Regalo di compleanno per Giulia";
      const deadlineTitle = "Visita dal dentista di Paolo";
      const todoId = await bianchi.todo("Paolo", {
        title: todoTitle,
        assignee: "Paolo",
        priv: true,
      });
      const deadlineId = await bianchi.deadline("Paolo", {
        title: deadlineTitle,
        due: d(5),
        priv: true,
      });
      const net = watchNetwork(page);
      await open(page, baseURL, bianchi, "Giulia", { lens });
      await expect(tile(page, "Le mie cose")).toHaveCount(0);
      await expect(tile(page, "Da fare in casa")).toHaveCount(0);
      await expect(tile(page, "Scadenze")).toHaveCount(0);
      await expectNeverSeen(page, net.bodies, [
        todoTitle,
        deadlineTitle,
        todoId,
        deadlineId,
      ]);
    });
  }

  test("CA-41: Paolo del Nest B vede solo la sua spesa, le preferenze di partenza e niente del Nest A", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    const ids = await seedHome(casa);
    // Marco chooses his own layout: Paolo must never see it.
    const { error } = await casa.users["Marco"]!.client.rpc(
      "set_today_layout",
      {
        p_tiles: ["day", "deadlines", "shopping"],
        p_sizes: ["expanded", "count_only", "expanded"],
      },
    );
    expect(error).toBeNull();
    const { data: tileRows } = await casa.users["Marco"]!.admin.from(
      "today_tiles",
    )
      .select("id")
      .eq("household_id", casa.householdId);
    await bianchi.shopping("Paolo", ["Farina"]);
    const net = watchNetwork(page);
    await open(page, baseURL, bianchi, "Paolo", { lens: "io" });
    const shopping = tile(page, "Spesa");
    await expect(shopping.getByRole("heading", { level: 2 })).toHaveText(
      /^Spesa\s+1$/,
    );
    await expect(rowsOf(page, "Spesa")).toHaveCount(1);
    await expect(rowsOf(page, "Spesa")).toContainText("Farina");
    await expect(tile(page, "Le mie cose")).toHaveCount(0);
    await expect(tile(page, "Scadenze")).toHaveCount(0);
    const order = await page
      .locator("main [data-tile]")
      .evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.tile),
      );
    expect(order).toEqual(["shopping"]);
    await expectNeverSeen(page, net.bodies, [
      CI,
      MENSA,
      REGALO,
      LATTE,
      BOLLO,
      ANTIPARASSITARIO,
      "Marco",
      "Laura",
      ids.ci,
      ids.latte,
      ...(tileRows ?? []).map((row) => row.id as string),
    ]);
  });
});

test.describe("testi", () => {
  test("CA-42: nessun testo italiano scritto nei componenti nuovi di Oggi", async () => {
    // Static check of the files of A1b: every string of the interface lives in
    // `messages/it.ts`. The reviewer reads the diff; here a guard against the
    // words that used to be written in the components.
    const { readFileSync } = await import("node:fs");
    const files = [
      "HomeTiles.tsx",
      "PersonalizePage.tsx",
      "TileSheet.tsx",
      "useChecks.ts",
      "tiles.ts",
      "personalize.ts",
    ];
    for (const file of files) {
      const text = readFileSync(`src/components/oggi/${file}`, "utf8");
      const code = text
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      for (const word of [
        "Personalizza",
        "Aggiungi",
        "Esteso",
        "Solo il conto",
        "Annulla",
        "Salva",
        "Non riusciamo",
        "Sposta",
        "Altre ",
        "Fatto:",
        "Preso:",
      ]) {
        expect(code, `${file}: «${word}»`).not.toContain(word);
      }
    }
  });
});

// A tap on the round box is in `oggi-a1b-spunta.spec.ts`; here only that it is
// there for the two boxes that have rows to check.
test("le righe di «Le mie cose» e «Spesa» hanno il tondo, quelle di «Scadenze» no", async ({
  page,
  baseURL,
  casa,
}) => {
  await seedHome(casa);
  await open(page, baseURL, casa, "Marco", { lens: "io" });
  await expect(tickTodo(page)).toHaveAttribute("aria-checked", "false");
  await expect(tickShopping(page)).toHaveAttribute("aria-checked", "false");
  await expect(tile(page, "Scadenze").getByRole("checkbox")).toHaveCount(0);
});
