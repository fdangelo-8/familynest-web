import type { Page } from "@playwright/test";
import { watchNetwork } from "../fixtures/calendario";
import { CORS, type CasaNest } from "../fixtures/casa";
import {
  expect,
  expectNeverSeen,
  failReads,
  open,
  READ_DEADLINES,
  reopen,
  test,
} from "../fixtures/oggi";
import {
  SAVE_FAILED_LAYOUT,
  seedHome,
  setLayout,
  tile,
  topCount,
} from "../fixtures/oggi-a1b";
import { statusMessages } from "../fixtures/status";

// Oggi A1b (#1001): «Personalizza Oggi» (CA-29 … CA-38 and CA-43), with the
// numbers of the issue. The page has its own address, `/oggi/personalizza`.
// What the member chooses lives in `today_tiles` and is read here with
// `get_today_layout`, as the page does.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

type Row = { tile: string; enabled: boolean; position: number; size: string };

async function layoutOf(casa: CasaNest, who = "Marco"): Promise<Row[]> {
  const { data, error } = await casa.users[who]!.client.rpc("get_today_layout");
  if (error) throw new Error("Lettura delle preferenze fallita");
  return (data as Row[])
    .filter((row) =>
      ["day", "my_things", "shopping", "deadlines"].includes(row.tile),
    )
    .filter((row) => row.enabled)
    .sort((a, b) => a.position - b.position);
}

const orderOf = async (casa: CasaNest) =>
  (await layoutOf(casa)).map((row) => row.tile);

const inToday = (page: Page) => page.getByRole("region", { name: /^In Oggi/ });
const outOfToday = (page: Page) =>
  page.getByRole("region", { name: /^Non in Oggi/ });
const handle = (page: Page, title: string) =>
  page.getByRole("button", { name: `Sposta ${title}`, exact: true });
const sizeButton = (page: Page, title: string, size: string) =>
  page.getByRole("button", {
    name: `Misura di ${title}: ${size}`,
    exact: true,
  });
const status = (page: Page) =>
  statusMessages(page).filter({ hasNot: page.locator("button") });
const rowsInToday = (page: Page) => inToday(page).getByRole("listitem");

const PERSONALIZE = {
  lens: "io",
  path: "/oggi/personalizza",
  pause: false,
  settle: false,
} as const;

async function openPersonalize(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
) {
  await seedHome(casa);
  await open(page, baseURL, casa, "Marco", PERSONALIZE);
  await expect(
    page.getByRole("heading", { level: 1, name: "Personalizza Oggi" }),
  ).toBeVisible();
  await expect(inToday(page)).toBeVisible();
}

/** The calls to `set_today_layout` that the page makes. */
function countLayoutWrites(page: Page): () => number {
  let calls = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      /\/rest\/v1\/rpc\/set_today_layout/.test(request.url())
    ) {
      calls += 1;
    }
  });
  return () => calls;
}

const tileOrderInOggi = (page: Page) =>
  page
    .locator("main [data-tile]")
    .evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).dataset.tile),
    );

/** Records the animations that the page starts with WAAPI (CA-43). */
async function recordAnimations(page: Page) {
  await page.addInitScript(() => {
    const seen: { duration: number; easing: string }[] = [];
    (window as unknown as { __anim: typeof seen }).__anim = seen;
    const original = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (typeof options === "object" && options !== null) {
        seen.push({
          duration: Number(options.duration),
          easing: String(options.easing ?? ""),
        });
      }
      return original.call(this, keyframes, options);
    };
  });
}

const recorded = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __anim: { duration: number; easing: string }[] })
        .__anim,
  );

test.describe("la pagina (CA-29)", () => {
  test("CA-29: dal link di Oggi si arriva a «Personalizza Oggi»: h1, quattro righe tutte «Esteso», nessun «Non in Oggi»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await page.clock.resume();
    await page
      .getByRole("link", { name: "Personalizza Oggi", exact: true })
      .click();
    await expect(page).toHaveURL(/\/oggi\/personalizza$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Personalizza Oggi",
    );
    await expect(page).toHaveTitle(/Personalizza Oggi/);
    await expect(inToday(page).getByRole("heading", { level: 2 })).toHaveText(
      /^In Oggi\s+4$/,
    );
    await expect(rowsInToday(page)).toHaveText([
      /La giornata[\s\S]*Sempre in cima[\s\S]*Esteso/,
      /Le mie cose[\s\S]*Esteso/,
      /Spesa[\s\S]*Esteso/,
      /Scadenze[\s\S]*Esteso/,
    ]);
    // «La giornata» has no handle; the three boxes have one.
    await expect(handle(page, "La giornata")).toHaveCount(0);
    for (const title of ["Le mie cose", "Spesa", "Scadenze"]) {
      await expect(handle(page, title)).toBeVisible();
    }
    await expect(outOfToday(page)).toHaveCount(0);
    // What the page does not have.
    for (const word of [
      "Animali",
      "Stasera",
      "Compleanni",
      "Tempo insieme",
      "Sfondo di Oggi",
    ]) {
      await expect(page.getByText(word)).toHaveCount(0);
    }
  });

  test("regola: «La giornata» non si apre e nessuna riga va sopra di lei", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await rowsInToday(page).first().click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await handle(page, "Le mie cose").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Space");
    await expect(rowsInToday(page).first()).toContainText("La giornata");
    await expect.poll(async () => (await orderOf(casa))[0]).toBe("day");
  });

  test("regola: un solo h1", async ({ page, baseURL, casa }) => {
    await openPersonalize(page, baseURL, casa);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });
});

test.describe("misura e presenza (CA-30, CA-31, CA-32)", () => {
  test("CA-30: «Solo il conto» di «Scadenze»: la riga lo dice e in Oggi il riquadro è il solo link «Scadenze · 3»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await sizeButton(page, "Scadenze", "Esteso").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "In Oggi" })).toBeChecked();
    await dialog.getByRole("radio", { name: /Solo il conto/ }).check();
    await dialog.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(sizeButton(page, "Scadenze", "Solo il conto")).toBeVisible();
    await expect
      .poll(
        async () =>
          (await layoutOf(casa)).find((row) => row.tile === "deadlines")?.size,
      )
      .toBe("count_only");
    await reopen(page);
    const deadlines = tile(page, "Scadenze");
    await expect(deadlines).toBeVisible();
    await expect(deadlines).toContainText("Scadenze · 3");
    await expect(deadlines.getByRole("listitem")).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Scadenze · 3", exact: true }),
    ).toHaveAttribute("href", "/casa/scadenze");
  });

  test("CA-31: «In Oggi» spento su «Spesa»: «Non in Oggi 1», in Oggi senza il riquadro e «6 in spesa»; il «+» la riporta ultima ed «Esteso»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await sizeButton(page, "Spesa", "Esteso").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("switch", { name: "In Oggi" }).uncheck();
    await dialog.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      outOfToday(page).getByRole("heading", { level: 2 }),
    ).toHaveText(/^Non in Oggi\s+1$/);
    await expect(outOfToday(page)).toContainText("Spesa");
    await expect(inToday(page)).not.toContainText("Spesa");
    await expect
      .poll(() => orderOf(casa))
      .toEqual(["day", "my_things", "deadlines"]);

    await reopen(page);
    await expect(tile(page, "Scadenze")).toBeVisible();
    await expect(tile(page, "Spesa")).toHaveCount(0);
    await expect(topCount(page, "6 in spesa")).toBeVisible();

    await reopen(page, "/oggi/personalizza");
    await outOfToday(page)
      .getByRole("button", { name: "Aggiungi Spesa a Oggi", exact: true })
      .click();
    await expect(outOfToday(page)).toHaveCount(0);
    await expect(rowsInToday(page).last()).toContainText("Spesa");
    await expect(sizeButton(page, "Spesa", "Esteso")).toBeVisible();
    await expect
      .poll(() => orderOf(casa))
      .toEqual(["day", "my_things", "deadlines", "shopping"]);
  });

  for (const closing of ["Annulla", "la X", "Esc"] as const) {
    test(`CA-32: il foglio chiuso con ${closing} non cambia niente, nemmeno dopo il ricaricamento, e non parte nessuna chiamata`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await openPersonalize(page, baseURL, casa);
      const writes = countLayoutWrites(page);
      const before = await layoutOf(casa);
      await sizeButton(page, "Spesa", "Esteso").click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("radio", { name: /Solo il conto/ }).check();
      await dialog.getByRole("switch", { name: "In Oggi" }).uncheck();
      if (closing === "Annulla") {
        await dialog
          .getByRole("button", { name: "Annulla", exact: true })
          .click();
      } else if (closing === "la X") {
        await dialog.getByRole("button", { name: "Chiudi" }).click();
      } else {
        await page.keyboard.press("Escape");
      }
      await expect(dialog).toHaveCount(0);
      await expect(sizeButton(page, "Spesa", "Esteso")).toBeVisible();
      await expect(outOfToday(page)).toHaveCount(0);
      await reopen(page, "/oggi/personalizza");
      await expect(sizeButton(page, "Spesa", "Esteso")).toBeVisible();
      expect(await layoutOf(casa)).toEqual(before);
      expect(writes()).toBe(0);
    });
  }
});

test.describe("spostare (CA-33, CA-34, CA-43)", () => {
  test("CA-33: con la tastiera «Scadenze» sale al posto 2: ordine, voce, Oggi e pagina ricaricata", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await handle(page, "Scadenze").focus();
    await page.keyboard.press("Space");
    await expect(status(page)).toContainText("Scadenze preso, posto 4 di 4");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Space");
    await expect(status(page)).toContainText(
      "Scadenze lasciato al posto 2 di 4",
    );
    await expect(handle(page, "Scadenze")).toBeFocused();
    await expect(rowsInToday(page)).toHaveText([
      /La giornata/,
      /Scadenze/,
      /Le mie cose/,
      /Spesa/,
    ]);
    await expect
      .poll(() => orderOf(casa), { timeout: 10_000 })
      .toEqual(["day", "deadlines", "my_things", "shopping"]);
    await reopen(page, "/oggi/personalizza");
    await expect(rowsInToday(page)).toHaveText([
      /La giornata/,
      /Scadenze/,
      /Le mie cose/,
      /Spesa/,
    ]);
    await reopen(page);
    await expect(tile(page, "Spesa")).toBeVisible();
    expect(await tileOrderInOggi(page)).toEqual([
      "deadlines",
      "my_things",
      "shopping",
    ]);
  });

  test("CA-34: «Spesa» presa con Spazio e spostata con ↑: Esc rimette l'ordine, la voce lo dice e non parte nessuna chiamata", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    const writes = countLayoutWrites(page);
    const before = await orderOf(casa);
    await handle(page, "Spesa").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await expect(rowsInToday(page)).toHaveText([
      /La giornata/,
      /Spesa/,
      /Le mie cose/,
      /Scadenze/,
    ]);
    await page.keyboard.press("Escape");
    await expect(status(page)).toContainText("Spostamento annullato");
    await expect(rowsInToday(page)).toHaveText([
      /La giornata/,
      /Le mie cose/,
      /Spesa/,
      /Scadenze/,
    ]);
    expect(await orderOf(casa)).toEqual(before);
    expect(writes()).toBe(0);
  });

  test("CA-43: le altre righe si fanno posto in 200 ms con la curva del sistema", async ({
    page,
    baseURL,
    casa,
  }) => {
    await recordAnimations(page);
    await openPersonalize(page, baseURL, casa);
    await handle(page, "Scadenze").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await expect
      .poll(async () => (await recorded(page)).length)
      .toBeGreaterThan(0);
    for (const item of await recorded(page)) {
      expect(item.duration).toBe(200);
      expect(item.easing).not.toBe("");
    }
    await page.keyboard.press("Escape");
  });

  test("CA-43: con il movimento ridotto il cambio è immediato e non parte nessuna animazione", async ({
    page,
    baseURL,
    casa,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await recordAnimations(page);
    await openPersonalize(page, baseURL, casa);
    await handle(page, "Scadenze").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await expect(status(page)).toContainText("Scadenze al posto 3 di 4");
    await expect(rowsInToday(page)).toHaveText([
      /La giornata/,
      /Le mie cose/,
      /Scadenze/,
      /Spesa/,
    ]);
    expect(await recorded(page)).toEqual([]);
    await page.keyboard.press("Escape");
  });
});

test.describe("isolamento delle preferenze (CA-35)", () => {
  test("CA-35: Giulia, dello stesso Nest di Paolo, vede i valori di partenza e nessuna risposta porta le preferenze di Paolo", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    // Paolo chooses his own layout: «Scadenze» second and as a count.
    await setLayout(bianchi, "Paolo", [
      { tile: "day", size: "expanded" },
      { tile: "deadlines", size: "count_only" },
      { tile: "shopping", size: "expanded" },
    ]);
    const { data: paoloRows } = await bianchi.users["Paolo"]!.admin.from(
      "today_tiles",
    )
      .select("id")
      .eq("household_id", bianchi.householdId);
    expect((paoloRows ?? []).length).toBeGreaterThan(0);
    const net = watchNetwork(page);
    await open(page, baseURL, bianchi, "Giulia", {
      lens: "io",
      pause: false,
    });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await reopen(page, "/oggi/personalizza");
    await expect(rowsInToday(page)).toHaveText([
      /La giornata/,
      /Le mie cose[\s\S]*Esteso/,
      /Spesa[\s\S]*Esteso/,
      /Scadenze[\s\S]*Esteso/,
    ]);
    await expectNeverSeen(page, net.bodies, [
      // The id of Paolo as a member of the Nest is not private (the Nest's
      // own people are listed); his choices and their rows are.
      "count_only",
      ...(paoloRows ?? []).map((row) => row.id as string),
    ]);
  });
});

test.describe("errori (CA-36, CA-37)", () => {
  test("CA-36: spostando una riga con la scrittura rifiutata la pagina torna com'era e compare il messaggio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    try {
      await rejectLayoutWrites(page);
      await handle(page, "Scadenze").focus();
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Space");
      await expect(page.getByText(SAVE_FAILED_LAYOUT)).toBeVisible();
      await expect(rowsInToday(page)).toHaveText([
        /La giornata/,
        /Le mie cose/,
        /Spesa/,
        /Scadenze/,
      ]);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-36: salvando un foglio con la scrittura rifiutata la pagina torna com'era e compare il messaggio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    try {
      await rejectLayoutWrites(page);
      await sizeButton(page, "Spesa", "Esteso").click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("radio", { name: /Solo il conto/ }).check();
      await dialog.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(page.getByText(SAVE_FAILED_LAYOUT)).toBeVisible();
      await expect(sizeButton(page, "Spesa", "Esteso")).toBeVisible();
      await expect(outOfToday(page)).toHaveCount(0);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  for (const [name, pattern] of [
    ["get_today_layout", "**/rest/v1/rpc/get_today_layout*"],
    ["deadlines", READ_DEADLINES],
  ] as const) {
    test(`CA-37: su /oggi la prima lettura di ${name} con risposta 500: «Non riusciamo a caricare la giornata» con «Riprova», senza riquadri`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await seedHome(casa);
      const reads = await failReads(page, [pattern]);
      await open(page, baseURL, casa, "Marco", {
        lens: "io",
        pause: false,
        settle: false,
      });
      await expect(
        page.getByText("Non riusciamo a caricare la giornata").first(),
      ).toBeVisible({ timeout: 20_000 });
      await expect(page.locator("main [data-tile]")).toHaveCount(0);
      await expect(
        page.getByRole("list", { name: "Conti di oggi" }),
      ).toHaveCount(0);
      reads.recover();
      await page
        .getByRole("button", { name: "Riprova", exact: true })
        .first()
        .click();
      await expect(tile(page, "Scadenze")).toBeVisible({ timeout: 20_000 });
    });
  }

  test("CA-37: su /oggi/personalizza la stessa risposta 500 dà «Questa pagina non si è caricata» con «Riprova» e nessuna riga", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    const reads = await failReads(page, ["**/rest/v1/rpc/get_today_layout*"]);
    await open(page, baseURL, casa, "Marco", PERSONALIZE);
    await expect(page.getByText("Questa pagina non si è caricata")).toBeVisible(
      { timeout: 20_000 },
    );
    await expect(
      page.getByRole("link", { name: "Torna a Oggi", exact: true }),
    ).toBeVisible();
    await expect(inToday(page)).toHaveCount(0);
    reads.recover();
    await page.getByRole("button", { name: "Riprova", exact: true }).click();
    await expect(inToday(page)).toBeVisible();
  });
});

test.describe("«Indietro» e le barre (CA-38)", () => {
  test("CA-38: da una scheda nuova «Indietro» porta a /oggi; sul telefono la barra in basso ha Oggi attivo, sul computer la barra in alto non ha «Nuovo impegno»", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    await seedHome(casa);
    await open(page, baseURL, casa, "Marco", PERSONALIZE);
    await expect(inToday(page)).toBeVisible();
    const back = page
      .getByRole("link", { name: "Indietro", exact: true })
      .filter({ visible: true });
    await expect(back).toHaveCount(1);
    if (testInfo.project.name === "mobile") {
      await expect(
        page
          .getByRole("navigation", { name: "Navigazione principale" })
          .getByRole("link", { name: "Oggi" })
          .filter({ visible: true }),
      ).toHaveAttribute("aria-current", /^(page|true)$/);
    } else {
      await expect(
        page.getByRole("link", { name: "Nuovo impegno", exact: true }),
      ).toHaveCount(0);
    }
    await back.click();
    await expect(page).toHaveURL(/\/oggi$/);
  });
});

/** Every write of the layout answers 500 with a database error. */
async function rejectLayoutWrites(page: Page) {
  await page.route(/\/rest\/v1\/rpc\/set_today_layout/, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({ code: "XX000", message: "boom" }),
    });
  });
}
