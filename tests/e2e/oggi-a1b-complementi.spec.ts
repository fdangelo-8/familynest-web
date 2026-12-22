import type { Page } from "@playwright/test";
import { watchNetwork } from "../fixtures/calendario";
import { expect, expectNeverSeen, open, reopen, test } from "../fixtures/oggi";
import {
  BOLLO,
  CI,
  LATTE,
  MENSA,
  REGALO,
  seedHome,
  setLayout,
  tile,
} from "../fixtures/oggi-a1b";

// Oggi A1b (#1001): complements that close the gaps found by the functional
// test on the PR. The criteria are the ones of the issue: CA-29 (keys that are
// not boxes of the house never show), CA-38 (the bar of the computer) and
// CA-41 (what Paolo of the Nest B sees in «Personalizza Oggi»).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const inToday = (page: Page) => page.getByRole("region", { name: /^In Oggi/ });
const rowsInToday = (page: Page) => inToday(page).getByRole("listitem");

const NOT_BOXES_OF_THE_HOUSE = [
  "Animali",
  "Stasera",
  "Compleanni",
  "Tempo insieme",
  "Sfondo di Oggi",
];

test.describe("complementi di Personalizza (CA-29, CA-38, CA-41)", () => {
  test("CA-29: con «pets» e «birthdays» accesi nelle preferenze, né Oggi né Personalizza li mostrano", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    // The database keeps the two keys of the first design: the page drops them.
    await setLayout(casa, "Marco", [
      { tile: "day", size: "expanded" },
      { tile: "pets", size: "expanded" },
      { tile: "my_things", size: "expanded" },
      { tile: "birthdays", size: "expanded" },
      { tile: "shopping", size: "expanded" },
      { tile: "deadlines", size: "expanded" },
    ]);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await expect(tile(page, "Scadenze")).toBeVisible();
    expect(
      await page
        .locator("main [data-tile]")
        .evaluateAll((nodes) =>
          nodes.map((node) => (node as HTMLElement).dataset.tile),
        ),
    ).toEqual(["my_things", "shopping", "deadlines"]);
    for (const word of NOT_BOXES_OF_THE_HOUSE) {
      await expect(page.getByText(word), `Oggi: ${word}`).toHaveCount(0);
    }

    await reopen(page, "/oggi/personalizza");
    await expect(inToday(page)).toBeVisible();
    await expect(inToday(page).getByRole("heading", { level: 2 })).toHaveText(
      /^In Oggi\s+4$/,
    );
    await expect(rowsInToday(page)).toHaveText([
      /La giornata/,
      /Le mie cose/,
      /Spesa/,
      /Scadenze/,
    ]);
    await expect(
      page.getByRole("region", { name: /^Non in Oggi/ }),
    ).toHaveCount(0);
    for (const word of NOT_BOXES_OF_THE_HOUSE) {
      await expect(page.getByText(word), `Personalizza: ${word}`).toHaveCount(
        0,
      );
    }
  });

  test("CA-38: a 1280 px la barra in alto ha «Indietro», il titolo «Oggi» e nessun «Nuovo impegno»", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "barra del computer");
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      path: "/oggi/personalizza",
      pause: false,
      settle: false,
    });
    await expect(inToday(page)).toBeVisible();
    const bar = page.getByTestId("barra-alto");
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("link", { name: "Indietro" })).toHaveAttribute(
      "href",
      "/oggi",
    );
    await expect(bar).toContainText("Oggi");
    await expect(bar.getByText("Oggi", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Nuovo impegno", exact: true }),
    ).toHaveCount(0);
  });

  test("CA-41: Paolo del Nest B ha in Personalizza i valori di partenza e nessuna risposta porta qualcosa del Nest A", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    const ids = await seedHome(casa);
    // Marco chooses his own layout: Paolo must never see it.
    await setLayout(casa, "Marco", [
      { tile: "day", size: "expanded" },
      { tile: "deadlines", size: "count_only" },
      { tile: "shopping", size: "expanded" },
    ]);
    const { data: tileRows } = await casa.users["Marco"]!.admin.from(
      "today_tiles",
    )
      .select("id")
      .eq("household_id", casa.householdId);
    expect((tileRows ?? []).length).toBeGreaterThan(0);
    await bianchi.shopping("Paolo", ["Farina"]);

    const net = watchNetwork(page);
    await open(page, baseURL, bianchi, "Paolo", {
      lens: "io",
      path: "/oggi/personalizza",
      pause: false,
      settle: false,
    });
    await expect(
      page.getByRole("heading", { level: 1, name: "Personalizza Oggi" }),
    ).toBeVisible();
    await expect(inToday(page).getByRole("heading", { level: 2 })).toHaveText(
      /^In Oggi\s+4$/,
    );
    await expect(rowsInToday(page)).toHaveText([
      /La giornata[\s\S]*Sempre in cima[\s\S]*Esteso/,
      /Le mie cose[\s\S]*Esteso/,
      /Spesa[\s\S]*Esteso/,
      /Scadenze[\s\S]*Esteso/,
    ]);
    await expect(
      page.getByRole("region", { name: /^Non in Oggi/ }),
    ).toHaveCount(0);
    await expectNeverSeen(page, net.bodies, [
      CI,
      MENSA,
      REGALO,
      LATTE,
      BOLLO,
      "Marco",
      "Laura",
      ids.ci,
      ids.latte,
      "count_only",
      ...(tileRows ?? []).map((row) => row.id as string),
    ]);
  });
});
