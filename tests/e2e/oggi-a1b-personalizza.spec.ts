import type { Page } from "@playwright/test";
import { CORS, type CasaNest } from "../fixtures/casa";
import { expect, failReads, open, reopen, test } from "../fixtures/oggi";
import { SAVE_FAILED_LAYOUT, seedHome, tile } from "../fixtures/oggi-a1b";

// Oggi A1b (#1001): «Personalizza Oggi» (CA-29 … CA-39 and CA-43). The page
// has its own address, `/oggi/personalizza`. What the member chooses lives in
// `today_tiles` and is read here with `get_today_layout`, as the page does.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

type Row = { tile: string; enabled: boolean; position: number; size: string };

async function layoutOf(casa: CasaNest): Promise<Row[]> {
  const { data, error } =
    await casa.users["Marco"]!.client.rpc("get_today_layout");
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
  page.getByRole("status").filter({ hasNot: page.locator("button") });

async function openPersonalize(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
) {
  await seedHome(casa);
  await open(page, baseURL, casa, "Marco", {
    lens: "io",
    path: "/oggi/personalizza",
    pause: false,
    settle: false,
  });
  await expect(
    page.getByRole("heading", { level: 1, name: "Personalizza Oggi" }),
  ).toBeVisible();
  await expect(inToday(page)).toBeVisible();
}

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

test.describe("la pagina", () => {
  test("CA-29: dal link di Oggi si arriva a «Personalizza Oggi» con h1, frase, «Torna a Oggi» e i due gruppi", async ({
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
    await expect(
      page.getByText(
        "Scegli che cosa vedi in Oggi e in che ordine. Vale solo per te.",
      ),
    ).toBeVisible();
    await expect(page).toHaveTitle(/Personalizza Oggi/);
    await expect(inToday(page)).toContainText("4");
    await expect(inToday(page).getByRole("listitem")).toHaveText([
      /La giornata[\s\S]*Sempre in cima[\s\S]*Esteso/,
      /Le mie cose[\s\S]*Le cose da fare che toccano a te/,
      /Spesa[\s\S]*Le prime tre cose/,
      /Scadenze[\s\S]*Le prossime due/,
    ]);
    // With all the boxes in Oggi the second group is not there.
    await expect(outOfToday(page)).toHaveCount(0);
  });

  test("CA-30: «La giornata» non ha la maniglia e non si apre", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await expect(handle(page, "La giornata")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Misura di La giornata/ }),
    ).toHaveCount(0);
    await inToday(page).getByRole("listitem").first().click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("spostare (CA-31, CA-32, CA-43)", () => {
  test("CA-31: con la tastiera «Scadenze» sale sopra «Spesa»; la voce lo annuncia e le preferenze restano", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await handle(page, "Scadenze").focus();
    await page.keyboard.press("Space");
    await expect(status(page)).toContainText("Scadenze preso, posto 4 di 4");
    await page.keyboard.press("ArrowUp");
    await expect(status(page)).toContainText("Scadenze al posto 3 di 4");
    await page.keyboard.press("Space");
    await expect(status(page)).toContainText(
      "Scadenze lasciato al posto 3 di 4",
    );
    await expect(handle(page, "Scadenze")).toBeFocused();
    await expect(inToday(page).getByRole("listitem")).toHaveText([
      /La giornata/,
      /Le mie cose/,
      /Scadenze/,
      /Spesa/,
    ]);
    await expect
      .poll(() => orderOf(casa), { timeout: 10_000 })
      .toEqual(["day", "my_things", "deadlines", "shopping"]);
    await reopen(page, "/oggi/personalizza");
    await expect(inToday(page).getByRole("listitem")).toHaveText([
      /La giornata/,
      /Le mie cose/,
      /Scadenze/,
      /Spesa/,
    ]);
  });

  test("CA-31: «Esc» rimette tutto com'era e non scrive niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    const before = await orderOf(casa);
    await handle(page, "Spesa").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(status(page)).toContainText("Spostamento annullato");
    await expect(inToday(page).getByRole("listitem")).toHaveText([
      /La giornata/,
      /Le mie cose/,
      /Spesa/,
      /Scadenze/,
    ]);
    expect(await orderOf(casa)).toEqual(before);
  });

  test("CA-31: nessuna riga va sopra «La giornata»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await handle(page, "Le mie cose").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Space");
    await expect(inToday(page).getByRole("listitem").first()).toContainText(
      "La giornata",
    );
    await expect.poll(async () => (await orderOf(casa))[0]).toBe("day");
  });

  test("CA-32: la scrittura rifiutata rimette l'ordine di prima e mostra il messaggio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    try {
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
      await handle(page, "Scadenze").focus();
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Space");
      await expect(page.getByText(SAVE_FAILED_LAYOUT)).toBeVisible();
      await expect(inToday(page).getByRole("listitem")).toHaveText([
        /La giornata/,
        /Le mie cose/,
        /Spesa/,
        /Scadenze/,
      ]);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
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
    await expect(inToday(page).getByRole("listitem")).toHaveText([
      /La giornata/,
      /Le mie cose/,
      /Scadenze/,
      /Spesa/,
    ]);
    expect(await recorded(page)).toEqual([]);
    await page.keyboard.press("Escape");
  });
});

test.describe("misura e presenza (CA-33 … CA-36)", () => {
  test("CA-33: la misura «Solo il conto» di «Spesa» si salva e in Oggi il riquadro è una riga sola", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await sizeButton(page, "Spesa", "Esteso").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "In Oggi" })).toBeChecked();
    await dialog.getByRole("radio", { name: /Solo il conto/ }).check();
    await dialog.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(sizeButton(page, "Spesa", "Solo il conto")).toBeVisible();
    await expect
      .poll(
        async () =>
          (await layoutOf(casa)).find((row) => row.tile === "shopping")?.size,
      )
      .toBe("count_only");
    await reopen(page);
    const shopping = tile(page, "Spesa");
    await expect(shopping).toBeVisible();
    await expect(shopping).toContainText("Spesa · 6");
    await expect(shopping.getByRole("listitem")).toHaveCount(0);
  });

  test("CA-34: «Annulla» e la chiusura con Esc non cambiano niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    const before = await layoutOf(casa);
    await sizeButton(page, "Spesa", "Esteso").click();
    await page
      .getByRole("dialog")
      .getByRole("radio", { name: /Solo il conto/ })
      .check();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Annulla", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(sizeButton(page, "Spesa", "Esteso")).toBeVisible();
    await sizeButton(page, "Spesa", "Esteso").click();
    await page
      .getByRole("dialog")
      .getByRole("radio", { name: /Solo il conto/ })
      .check();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(sizeButton(page, "Spesa", "Esteso")).toBeVisible();
    expect(await layoutOf(casa)).toEqual(before);
  });

  test("CA-35: «In Oggi» spento e «Salva» porta «Scadenze» in «Non in Oggi»; in Oggi il riquadro non c'è", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await sizeButton(page, "Scadenze", "Esteso").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("switch", { name: "In Oggi" }).uncheck();
    await dialog.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(outOfToday(page)).toContainText("Scadenze");
    await expect(inToday(page)).not.toContainText("Scadenze");
    await expect
      .poll(() => orderOf(casa))
      .toEqual(["day", "my_things", "shopping"]);
    await reopen(page);
    await expect(tile(page, "Scadenze")).toHaveCount(0);
    await expect(tile(page, "Spesa")).toBeVisible();
  });

  test("CA-36: il «+» di «Non in Oggi» riporta «Scadenze» in fondo a «In Oggi», esteso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await sizeButton(page, "Scadenze", "Esteso").click();
    await page
      .getByRole("dialog")
      .getByRole("switch", { name: "In Oggi" })
      .uncheck();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Salva", exact: true })
      .click();
    await expect(outOfToday(page)).toContainText("Scadenze");
    await outOfToday(page)
      .getByRole("button", { name: "Aggiungi Scadenze a Oggi", exact: true })
      .click();
    await expect(outOfToday(page)).toHaveCount(0);
    await expect(inToday(page).getByRole("listitem").last()).toContainText(
      "Scadenze",
    );
    await expect
      .poll(() => orderOf(casa))
      .toEqual(["day", "my_things", "shopping", "deadlines"]);
    await expect(sizeButton(page, "Scadenze", "Esteso")).toBeVisible();
  });
});

test.describe("stati (CA-37, CA-38)", () => {
  test("CA-37: la lettura fallisce: errore con «Riprova» e «Torna a Oggi»; con la rete di nuovo la pagina compare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    const reads = await failReads(page, ["**/rest/v1/rpc/get_today_layout*"]);
    await open(page, baseURL, casa, "Marco", {
      lens: "io",
      path: "/oggi/personalizza",
      pause: false,
      settle: false,
    });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Torna a Oggi", exact: true }),
    ).toBeVisible();
    reads.recover();
    await page.getByRole("button", { name: "Riprova", exact: true }).click();
    await expect(inToday(page)).toBeVisible();
  });

  test("CA-38: un solo h1 e la riga «La giornata» è sempre la prima", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openPersonalize(page, baseURL, casa);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(inToday(page).getByRole("listitem").first()).toContainText(
      "La giornata",
    );
  });
});
