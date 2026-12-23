import type { Page } from "@playwright/test";
import { CORS, type CasaNest } from "../fixtures/casa";
import { expect, open, reopen, test } from "../fixtures/oggi";
import {
  CI,
  checkedAtOf,
  doneAtOf,
  expectDone,
  expectLatteTaken,
  expectLatteUntaken,
  expectStays,
  expectUndone,
  LATTE,
  REGALO,
  SAVE_FAILED_CHECK,
  seedHome,
  slowWrites,
  takenAt,
  tickShopping,
  tickTodo,
  TOAST_RUN_MS,
  tile,
  toastOf,
  topCount,
  undoOf,
  type Ids,
} from "../fixtures/oggi-a1b";

// Oggi A1b (#1001) and #925: the check of a row in the boxes of the house. The
// write starts at once with the single writer and the database always ends
// with the last choice, even if the page is left (CA-10 … CA-28). The clock of
// the page is stopped on the Tuesday of the test at 15:52 (Rome): the message
// closes with `page.clock.runFor`. Both projects run these tests: 390 px and
// 1280 px (CA-26).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const miniature = (page: Page, count: string) =>
  tile(page, "Le mie cose")
    .getByRole("heading", { level: 2 })
    .filter({
      hasText: new RegExp(`${count} da fare$`),
    });

async function start(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
): Promise<Ids> {
  const ids = await seedHome(casa);
  await open(page, baseURL, casa, "Marco", { lens: "io" });
  await expect(tickTodo(page)).toBeVisible();
  return ids;
}

const patches = (page: Page, pattern: RegExp, bodies: string[]) =>
  page.on("request", (request) => {
    if (request.method() === "PATCH" && pattern.test(request.url())) {
      bodies.push(request.postData() ?? "");
    }
  });

const answers = (page: Page, pattern: RegExp, statuses: number[]) =>
  page.on("response", (response) => {
    const method = response.request().method();
    if (method === "PATCH" && pattern.test(response.url())) {
      statuses.push(response.status());
    }
  });

/**
 * Lets the `count`-th write held by `slowWrites` leave and waits for its
 * answer. The delay runs on the page clock, which is stopped, and it may be set
 * well after the tap: a new choice waits for the answer to the one before. So
 * the clock moves until the request has left, not once after the tap.
 */
async function letWriteGo(
  page: Page,
  bodies: string[],
  statuses: number[],
  count: number,
): Promise<void> {
  await expect
    .poll(async () => {
      if (bodies.length < count) await page.clock.runFor(1100);
      return bodies.length;
    })
    .toBe(count);
  await expect.poll(() => statuses.length).toBe(count);
}

test.describe("la spunta (CA-10, CA-11)", () => {
  test("CA-10: «Fatto» con «Annulla», i conti scendono, la scrittura parte subito e chiuso il messaggio la riga esce", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await tickTodo(page).click();
    const toast = toastOf(page, "Fatto:");
    await expect(toast).toContainText(`Fatto: ${CI}`);
    await expect(undoOf(page, "Fatto:")).toBeVisible();
    await expect(miniature(page, "1")).toBeVisible();
    await expect(topCount(page, "1 da fare")).toBeVisible();
    // The row is barred and stays; the write does not wait for the message.
    await expect(tickTodo(page)).toHaveAttribute("aria-checked", "true");
    await expect.poll(() => doneAtOf(casa), { timeout: 2000 }).not.toBeNull();
    const row = (await casa.todoRows()).find((r) => r.title === CI);
    expect(row?.done_by_member_id).toBe(casa.members["Marco"]);

    await page.clock.runFor(TOAST_RUN_MS);
    await expect(toast).toHaveCount(0);
    await expect(tile(page, "Le mie cose")).not.toContainText(CI);
    await expect(miniature(page, "1")).toBeVisible();
  });

  test("CA-10: con «Annulla» torna «2 da fare» e due secondi dopo done_at è nullo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await expect(miniature(page, "2")).toBeVisible();
    await expect(topCount(page, "2 da fare")).toBeVisible();
    await expect(tickTodo(page)).toHaveAttribute("aria-checked", "false");
    await expectUndone(casa);
  });

  test("CA-11: «Preso» nella spesa: il conto dice «5 in spesa», il riquadro «5»; chiuso il messaggio il Latte esce e «Altre» dice 2", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await tickShopping(page).click();
    await expect(toastOf(page, "Preso:")).toContainText(`Preso: ${LATTE}`);
    await expect(topCount(page, "5 in spesa")).toBeVisible();
    await expect(
      tile(page, "Spesa").getByRole("heading", { level: 2 }),
    ).toHaveText(/^Spesa\s+5$/);
    await expect
      .poll(() => checkedAtOf(casa), { timeout: 2000 })
      .not.toBeNull();
    // Barred, still there: the link counts what is not on screen.
    await expect(tile(page, "Spesa")).toContainText(LATTE);
    await page.clock.runFor(TOAST_RUN_MS);
    await expect(tile(page, "Spesa")).not.toContainText(LATTE);
    await expect(
      tile(page, "Spesa").getByRole("link", { name: "Altre 2 cose" }),
    ).toBeVisible();
  });

  test("il secondo tocco sul tondo della riga barrata la rimette com'era e chiude il messaggio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await tickTodo(page).click();
    await expect(toastOf(page, "Fatto:")).toBeVisible();
    await tickTodo(page).click();
    await expect(tickTodo(page)).toHaveAttribute("aria-checked", "false");
    await expect(toastOf(page, "Fatto:")).toHaveCount(0);
    await expect(miniature(page, "2")).toBeVisible();
    await expectUndone(casa);
  });

  test("dopo la spunta il fuoco passa alla riga dopo quando la riga esce", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await tickTodo(page).focus();
    await page.keyboard.press("Space");
    await expect(toastOf(page, "Fatto:")).toBeVisible();
    await page.clock.runFor(TOAST_RUN_MS);
    await expect(tile(page, "Le mie cose")).not.toContainText(CI);
    await expect(tickTodo(page, REGALO)).toBeFocused();
  });
});

test.describe("errori (CA-12, CA-13)", () => {
  test("CA-13: «Annulla» rifiutata con anche la rilettura che fallisce: la riga esce da sola e il conto dice «1 da fare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    try {
      let patches = 0;
      let failing = false;
      await page.route(/\/rest\/v1\/todos/, async (route) => {
        const method = route.request().method();
        if (method === "OPTIONS") {
          await route.fulfill({ status: 204, headers: CORS });
          return;
        }
        const refuse = () =>
          route.fulfill({
            status: 500,
            contentType: "application/json",
            headers: CORS,
            body: JSON.stringify({ code: "XX000", message: "boom" }),
          });
        if (method === "PATCH") {
          patches += 1;
          if (patches === 1) {
            await route.continue();
            // From now on nothing can be read or written again.
            failing = true;
            return;
          }
          await refuse();
          return;
        }
        if (failing) {
          await refuse();
          return;
        }
        await route.continue();
      });
      await tickTodo(page).click();
      await expect.poll(() => doneAtOf(casa)).not.toBeNull();
      await undoOf(page, "Fatto:").click();
      await expect(page.getByText(SAVE_FAILED_CHECK)).toBeVisible();
      // The page must say what the database has, with no reading at all.
      await expect(tile(page, "Le mie cose")).not.toContainText(CI);
      await expect(miniature(page, "1")).toBeVisible();
      await expect(topCount(page, "1 da fare")).toBeVisible();
      expect(await doneAtOf(casa)).not.toBeNull();
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-12: la scrittura rifiutata: compare il messaggio, la riga torna, «2 da fare» e done_at è nullo", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    try {
      await page.route(/\/rest\/v1\/todos/, async (route) => {
        if (route.request().method() !== "PATCH") {
          await route.continue();
          return;
        }
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({ code: "XX000", message: "boom" }),
        });
      });
      await tickTodo(page).click();
      await expect(page.getByText(SAVE_FAILED_CHECK)).toBeVisible();
      await expect(tickTodo(page)).toHaveAttribute("aria-checked", "false");
      await expect(miniature(page, "2")).toBeVisible();
      expect(await doneAtOf(casa)).toBeNull();
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-13: «Annulla» rifiutata: il messaggio, la riga resta fatta e «1 da fare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    try {
      let count = 0;
      await page.route(/\/rest\/v1\/todos/, async (route) => {
        if (route.request().method() !== "PATCH") {
          await route.continue();
          return;
        }
        count += 1;
        if (count === 1) {
          await route.continue();
          return;
        }
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({ code: "XX000", message: "boom" }),
        });
      });
      await tickTodo(page).click();
      await expect.poll(() => doneAtOf(casa)).not.toBeNull();
      await undoOf(page, "Fatto:").click();
      await expect(page.getByText(SAVE_FAILED_CHECK)).toBeVisible();
      await expect(tile(page, "Le mie cose")).not.toContainText(CI);
      await expect(miniature(page, "1")).toBeVisible();
      expect(await doneAtOf(casa)).not.toBeNull();
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });
});

test.describe("uscire subito dalla pagina (CA-14 … CA-23, #925)", () => {
  test("CA-14: spunta, «Annulla» e ricarica subito con le scritture rallentate: la cosa è da fare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await reopen(page);
    await expectUndone(casa);
    await expect(tickTodo(page)).toHaveAttribute("aria-checked", "false");
    await expect(miniature(page, "2")).toBeVisible();
  });

  test("CA-15: «Fatto» già risposto, «Annulla» e ricarica subito", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    const answered = page.waitForResponse(
      (response) =>
        /\/rest\/v1\/todos/.test(response.url()) &&
        response.request().method() === "PATCH",
    );
    await tickTodo(page).click();
    await answered;
    await undoOf(page, "Fatto:").click();
    await reopen(page);
    await expectUndone(casa);
  });

  test("CA-16: spunta, secondo tocco sul tondo e ricarica subito", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickTodo(page).click();
    await tickTodo(page).click();
    await reopen(page);
    await expectUndone(casa);
  });

  test("CA-17: spunta, «Annulla» e il conto «2 da fare» in cima: la cosa è da fare anche in Casa", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await page.clock.resume();
    await topCount(page, "2 da fare").click();
    await expect(page).toHaveURL(/\/casa\/da-fare/);
    await expectUndone(casa);
    await page.reload();
    await expect(
      page.getByRole("checkbox", { name: `Segna come fatto: ${CI}` }).first(),
    ).toHaveAttribute("aria-checked", "false");
  });

  test("CA-18: spunta, «Annulla», pagina nascosta e scheda chiusa", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.close({ runBeforeUnload: false });
    await expectUndone(casa);
  });

  test("CA-19: spunta e ricarica subito: la cosa resta fatta da Marco e il riquadro dice «1 da fare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickTodo(page).click();
    await reopen(page);
    await expectDone(casa);
    const row = (await casa.todoRows()).find((r) => r.title === CI);
    expect(row?.done_by_member_id).toBe(casa.members["Marco"]);
    await expect(tile(page, "Le mie cose")).not.toContainText(CI);
    await expect(miniature(page, "1")).toBeVisible();
  });

  test("CA-20: spunta, «Annulla», spunta e ricarica: fatta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await tickTodo(page).click();
    await reopen(page);
    await expectDone(casa);
  });

  test("CA-20: spunta, «Annulla», spunta, «Annulla» e ricarica: da fare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await reopen(page);
    await expectUndone(casa);
  });

  test("CA-21: la risposta della spunta arriva dopo quella di «Annulla»: tre secondi dopo la cosa è da fare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    try {
      let count = 0;
      await page.route(/\/rest\/v1\/todos/, async (route) => {
        if (route.request().method() !== "PATCH") {
          await route.continue();
          return;
        }
        count += 1;
        if (count === 1) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
        await route.continue().catch(() => {});
      });
      await tickTodo(page).click();
      await undoOf(page, "Fatto:").click();
      await reopen(page);
      await expectUndone(casa);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-22: CI è l'unica cosa da fare: spunta e ricarica, «Niente da fare» e nessun riquadro", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    const { error } = await casa.users["Marco"]!.admin.from("todos")
      .update({ done_at: takenAt() })
      .eq("household_id", casa.householdId)
      .eq("title", REGALO);
    if (error) throw new Error("Cosa fatta di prova non segnata");
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await slowWrites(page);
    await tickTodo(page).click();
    await reopen(page);
    await expect(topCount(page, "Niente da fare")).toBeVisible();
    await expect(tile(page, "Le mie cose")).toHaveCount(0);
    await expectDone(casa);
  });

  test("CA-22: spunta, «Annulla» e ricarica: «1 da fare» e CI nel riquadro", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seedHome(casa);
    const { error } = await casa.users["Marco"]!.admin.from("todos")
      .update({ done_at: takenAt() })
      .eq("household_id", casa.householdId)
      .eq("title", REGALO);
    if (error) throw new Error("Cosa fatta di prova non segnata");
    await open(page, baseURL, casa, "Marco", { lens: "io" });
    await slowWrites(page);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await reopen(page);
    await expect(topCount(page, "1 da fare")).toBeVisible();
    await expect(tile(page, "Le mie cose")).toContainText(CI);
    await expectUndone(casa);
  });

  test("CA-23: il Latte: spunta, «Annulla» e ricarica: da prendere e «6»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickShopping(page).click();
    await undoOf(page, "Preso:").click();
    await reopen(page);
    await expectLatteUntaken(casa);
    await expect(
      tile(page, "Spesa").getByRole("heading", { level: 2 }),
    ).toHaveText(/^Spesa\s+6$/);
  });

  test("CA-23: il Latte: la sola spunta e ricarica subito: preso e «5»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await slowWrites(page);
    await tickShopping(page).click();
    await reopen(page);
    await expectLatteTaken(casa);
    await expect(
      tile(page, "Spesa").getByRole("heading", { level: 2 }),
    ).toHaveText(/^Spesa\s+5$/);
  });
});

test.describe("senza rete e privacy (CA-24, CA-25)", () => {
  test("CA-24: senza rete spunta e «Annulla»; tornata la rete la cosa è da fare e non compare l'errore", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await page.context().setOffline(true);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await page.context().setOffline(false);
    await expectUndone(casa);
    await expect(page.getByText(SAVE_FAILED_CHECK)).toHaveCount(0);
  });

  test("CA-24: senza rete la sola spunta parte al ritorno della rete", async ({
    page,
    baseURL,
    casa,
  }) => {
    await start(page, baseURL, casa);
    await page.context().setOffline(true);
    await tickTodo(page).click();
    await expect(toastOf(page, "Fatto:")).toBeVisible();
    await page.context().setOffline(false);
    await expectDone(casa);
    await expect(page.getByText(SAVE_FAILED_CHECK)).toHaveCount(0);
  });

  test("CA-25: niente nel browser e le richieste portano solo la colonna scritta", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await start(page, baseURL, casa);
    const todoBodies: string[] = [];
    const shoppingBodies: string[] = [];
    patches(page, /\/rest\/v1\/todos/, todoBodies);
    patches(page, /\/rest\/v1\/shopping_items/, shoppingBodies);
    await slowWrites(page);
    const todoAnswers: number[] = [];
    const shoppingAnswers: number[] = [];
    answers(page, /\/rest\/v1\/todos/, todoAnswers);
    answers(page, /\/rest\/v1\/shopping_items/, shoppingAnswers);
    await tickTodo(page).click();
    await letWriteGo(page, todoBodies, todoAnswers, 1);
    await undoOf(page, "Fatto:").click();
    await letWriteGo(page, todoBodies, todoAnswers, 2);
    await tickShopping(page).click();
    await letWriteGo(page, shoppingBodies, shoppingAnswers, 1);
    await undoOf(page, "Preso:").click();
    await letWriteGo(page, shoppingBodies, shoppingAnswers, 2);
    // The requests are seen while the page is still there; then it is left.
    await expectUndone(casa);
    await expectLatteUntaken(casa);
    await reopen(page);
    const stored = await page.evaluate(() =>
      JSON.stringify({
        local: { ...window.localStorage },
        session: { ...window.sessionStorage },
      }),
    );
    const cookies = JSON.stringify(await page.context().cookies());
    for (const text of [stored, cookies]) {
      for (const secret of [ids.ci, ids.latte, CI, LATTE]) {
        expect(text).not.toContain(secret);
      }
    }
    expect(todoBodies.length).toBeGreaterThan(0);
    expect(shoppingBodies.length).toBeGreaterThan(0);
    for (const body of todoBodies) {
      expect(Object.keys(JSON.parse(body) as object)).toEqual(["done_at"]);
    }
    for (const body of shoppingBodies) {
      expect(Object.keys(JSON.parse(body) as object)).toEqual(["checked_at"]);
    }
  });
});

test.describe("computer, isolamento e tempo reale (CA-26, CA-27, CA-28)", () => {
  test("CA-26: sul computer la spunta e l'uscita subito dopo danno lo stesso risultato", async ({
    page,
    baseURL,
    casa,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "prova del computer");
    await start(page, baseURL, casa);
    expect(page.viewportSize()?.width).toBe(1280);
    await tickTodo(page).click();
    await expect(toastOf(page, "Fatto:")).toContainText(CI);
    await expect(miniature(page, "1")).toBeVisible();
    await expect.poll(() => doneAtOf(casa)).not.toBeNull();
    await undoOf(page, "Fatto:").click();
    await expectUndone(casa);

    await slowWrites(page);
    await tickTodo(page).click();
    await undoOf(page, "Fatto:").click();
    await reopen(page);
    await expectUndone(casa);
    await expect(miniature(page, "2")).toBeVisible();
  });

  test("CA-27: due PATCH di Paolo (Nest B), anche con keepalive, non cambiano CI né il Latte", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    const ids = await start(page, baseURL, casa);
    const paolo = bianchi.users["Paolo"]!;
    const now = new Date().toISOString();
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    const { data: session } = await paolo.client.auth.getSession();
    const token = session.session?.access_token ?? "";
    expect(token).not.toBe("");
    const send = (table: string, id: string, body: object) =>
      fetch(`${base}/rest/v1/${table}?id=eq.${id}`, {
        method: "PATCH",
        keepalive: true,
        headers: {
          apikey: key,
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          prefer: "return=minimal",
        },
        body: JSON.stringify(body),
      });
    await send("todos", ids.ci, { done_at: now });
    await send("shopping_items", ids.latte, { checked_at: now });
    const viaClient = await paolo.client
      .from("todos")
      .update({ done_at: now }, { count: "exact" })
      .eq("id", ids.ci);
    expect(viaClient.count ?? 0).toBe(0);
    await expectStays(
      () => doneAtOf(casa),
      (value) => value === null,
      2,
    );
    await expectStays(
      () => checkedAtOf(casa),
      (value) => value === null,
      2,
    );
    // The page of Marco does not change.
    await reopen(page);
    await expect(miniature(page, "2")).toBeVisible();
    await expect(tile(page, "Spesa")).toContainText(LATTE);
  });

  test("CA-28: un'altra sessione prende «Pane integrale»: entro 5 secondi il riquadro dice «5» e il conto «5 in spesa»", async ({
    page,
    baseURL,
    casa,
  }) => {
    const ids = await seedHome(casa);
    // The clock keeps running: the page reads again after a short pause.
    await open(page, baseURL, casa, "Marco", { lens: "io", pause: false });
    await expect(tickShopping(page, "Pane integrale")).toBeVisible();
    const { error } = await casa.users["Marco"]!.client.from("shopping_items")
      .update({ checked_at: takenAt() })
      .eq("id", ids.pane);
    expect(error).toBeNull();
    await expect(
      tile(page, "Spesa").getByRole("heading", { level: 2 }),
    ).toHaveText(/^Spesa\s+5$/, { timeout: 5000 });
    await expect(tile(page, "Spesa")).not.toContainText("Pane integrale");
    await expect(topCount(page, "5 in spesa")).toBeVisible();
  });
});
