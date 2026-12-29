import { type Page } from "@playwright/test";
import {
  CORS,
  expect,
  isMobileProject,
  SAVE_FAILED,
  switcherVoice,
  test,
  column,
  type CasaNest,
} from "../fixtures/casa";
import { statusMessages } from "../fixtures/status";

// Casa · Da fare, #921: the last choice («Fatto» or «Annulla») always reaches
// the database, even when the page is left right after it. The writes go
// through the single writer `src/lib/pending-checks.ts` (#949).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PATH = "/casa/da-fare";
const T4 = "Chiamare l'idraulico";
const SLOW_MS = 1000;

const col = (page: Page) => column(page, "Da fare");
const titleOf = (page: Page) =>
  col(page).getByRole("heading", { level: 2, name: /^Da fare/ });
const countOf = (page: Page) => titleOf(page).locator(".titolo-gruppo__conto");
const rows = (page: Page) => col(page).getByTestId("da-fare-riga");
const tick = (page: Page, title: string) =>
  page.getByRole("checkbox", { name: `Segna come fatto: ${title}` }).first();
const untick = (page: Page, title: string) =>
  page.getByRole("checkbox", { name: `Rimetti da fare: ${title}` }).first();
const toast = (page: Page) =>
  statusMessages(page).filter({ hasText: "Fatto:" });
const undo = (page: Page) =>
  toast(page).getByRole("button", { name: "Annulla" });

/** Marco's open things: T4 is his, the others are Laura's or nobody's. */
async function seed(casa: CasaNest, onlyT4 = false): Promise<void> {
  if (!onlyT4) {
    await casa.todo("Marco", {
      title: "Pagare la mensa",
      assignee: "Laura",
    });
    await casa.todo("Marco", {
      title: "Prenotare il parrucchiere",
      assignee: "Laura",
    });
    await casa.todo("Marco", {
      title: "Rinnovare la tessera della biblioteca",
      assignee: "Laura",
    });
  }
  await casa.todo("Marco", { title: T4, assignee: "Marco" });
  if (!onlyT4) {
    await casa.todo("Marco", { title: "Firmare il modulo della gita" });
    await casa.todo("Marco", { title: "Portare le giacche in lavanderia" });
  }
}

async function open(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
): Promise<void> {
  await casa.signIn(page, baseURL, "Marco");
  await page.goto(PATH);
  await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/**
 * The normal writes on `todos` leave 1 s late, in this page and in the ones
 * after a reload. The delay is inside the page (a request held by the test
 * runner would die with the page and hide what the browser does); a
 * `keepalive` request, the one sent when the page goes away, is not held.
 */
async function slowWrites(page: Page): Promise<void> {
  const install = (delay: number) => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      if (
        method === "PATCH" &&
        url.includes("/rest/v1/todos") &&
        init?.keepalive !== true
      ) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
      return original(input, init);
    };
  };
  await page.context().addInitScript(install, SLOW_MS);
  // Loaded again so that the page starts with the slow `fetch`.
  await page.reload();
  await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

async function doneAtOf(casa: CasaNest): Promise<string | null> {
  const row = (await casa.todoRows()).find((r) => r.title === T4);
  return row?.done_at ?? null;
}

/**
 * The answer to the «Annulla» write. To be asked before the clicks and awaited
 * when the page stays: `done_at` is empty also before «Fatto» has arrived, so
 * reading the database too early would pass and then see «Fatto» land.
 */
function undoAnswered(page: Page) {
  return page.waitForResponse(
    (response) =>
      /\/rest\/v1\/todos/.test(response.url()) &&
      response.request().method() === "PATCH" &&
      (response.request().postData() ?? "").includes('"done_at":null'),
  );
}

async function expectUndone(casa: CasaNest): Promise<void> {
  await expect.poll(() => doneAtOf(casa), { timeout: 15_000 }).toBeNull();
  // Stays so: no late write brings it back.
  await new Promise((resolve) => setTimeout(resolve, 2000));
  expect(await doneAtOf(casa)).toBeNull();
}

async function expectDone(casa: CasaNest): Promise<void> {
  await expect
    .poll(async () => (await doneAtOf(casa)) !== null, { timeout: 15_000 })
    .toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 2000));
  expect(await doneAtOf(casa)).not.toBeNull();
}

test.describe("uscita subito dopo «Fatto» e «Annulla» (#921)", () => {
  test("CA-1: spunta, «Annulla» e ricarica subito con le scritture rallentate", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await slowWrites(page);
    await tick(page, T4).click();
    await undo(page).click();
    await page.reload();
    await expectUndone(casa);
    await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
    await expect(tick(page, T4)).toHaveAttribute("aria-checked", "false");
    await expect(countOf(page)).toHaveText(
      isMobileProject() ? "6" : "6 aperte",
    );
    await expect(
      col(page)
        .locator("section.gruppo-righe")
        .filter({ has: page.locator("h3", { hasText: "Marco ·" }) }),
    ).toContainText(T4);
  });

  test("CA-2: «Fatto» già risposto, «Annulla» e ricarica entro 100 ms", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    const answered = page.waitForResponse(
      (response) =>
        /\/rest\/v1\/todos/.test(response.url()) &&
        response.request().method() === "PATCH",
    );
    await tick(page, T4).click();
    await answered;
    await undo(page).click();
    await page.waitForTimeout(50);
    await page.reload();
    await expectUndone(casa);
  });

  test("CA-3: spunta, «Annulla» e poi la scheda «Spesa»", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Le schede ci sono solo sul telefono");
    await seed(casa);
    await open(page, baseURL, casa);
    await slowWrites(page);
    const undone = undoAnswered(page);
    await tick(page, T4).click();
    await undo(page).click();
    await switcherVoice(page, "Spesa").click();
    await expect(page).toHaveURL(/\/casa\/spesa/);
    expect((await undone).ok()).toBe(true);
    await expectUndone(casa);
    await switcherVoice(page, "Da fare").click();
    await expect(titleOf(page)).toBeVisible();
    await expect(tick(page, T4)).toHaveAttribute("aria-checked", "false");
  });

  test("CA-4: spunta, «Annulla», pagina nascosta e scheda chiusa", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await slowWrites(page);
    const answered = page.waitForResponse(
      (response) =>
        /\/rest\/v1\/todos/.test(response.url()) &&
        response.request().method() === "PATCH",
    );
    await tick(page, T4).click();
    // «Fatto» has arrived; «Annulla» is still on its way when the page goes.
    await answered;
    await expect.poll(() => doneAtOf(casa)).not.toBeNull();
    await undo(page).click();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.close({ runBeforeUnload: false });
    await expect.poll(() => doneAtOf(casa), { timeout: 15_000 }).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect(await doneAtOf(casa)).toBeNull();
  });

  test("CA-5: spunta e ricarica subito: la cosa resta fatta da Marco", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await slowWrites(page);
    await tick(page, T4).click();
    await page.reload();
    await expectDone(casa);
    const row = (await casa.todoRows()).find((r) => r.title === T4);
    expect(row?.done_by_member_id).not.toBeNull();
    await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
    await expect(
      col(page)
        .locator("section.gruppo-righe")
        .filter({
          has: page.locator("h3", { hasText: "Fatte questa settimana" }),
        }),
    ).toContainText(T4);
  });

  test("CA-6: spunta, «Annulla», spunta e ricarica: fatta; con un secondo «Annulla»: da fare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await slowWrites(page);
    await tick(page, T4).click();
    await undo(page).click();
    await tick(page, T4).click();
    await page.reload();
    await expectDone(casa);

    await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
    await untick(page, T4).click();
    await expect.poll(() => doneAtOf(casa), { timeout: 15_000 }).toBeNull();

    await tick(page, T4).click();
    await undo(page).click();
    await tick(page, T4).click();
    await undo(page).click();
    await page.reload();
    await expectUndone(casa);
  });

  test("CA-7: «Annulla» rifiutata dal server: avviso e la cosa resta fatta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    try {
      let patches = 0;
      await page.route(/\/rest\/v1\/todos/, async (route) => {
        if (route.request().method() !== "PATCH") {
          await route.continue();
          return;
        }
        patches += 1;
        if (patches === 1) {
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
      await tick(page, T4).click();
      await undo(page).click();
      await expect(page.getByText(SAVE_FAILED)).toBeVisible();
      await expect(untick(page, T4)).toHaveAttribute("aria-checked", "true");
      await expectDone(casa);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("Spesa e ritorno: la scelta ancora in viaggio vince sulla lettura", async ({
    page,
    baseURL,
    casa,
  }) => {
    test.skip(!isMobileProject(), "Le schede ci sono solo sul telefono");
    await seed(casa);
    await open(page, baseURL, casa);
    await slowWrites(page);
    await tick(page, T4).click();
    await switcherVoice(page, "Spesa").click();
    await expect(page).toHaveURL(/\/casa\/spesa/);
    await switcherVoice(page, "Da fare").click();
    await expect(titleOf(page)).toBeVisible();
    await expect(
      col(page)
        .locator("section.gruppo-righe")
        .filter({
          has: page.locator("h3", { hasText: "Fatte questa settimana" }),
        }),
    ).toContainText(T4);
    await expectDone(casa);
    await expect(
      col(page)
        .locator("section.gruppo-righe")
        .filter({
          has: page.locator("h3", { hasText: "Fatte questa settimana" }),
        }),
    ).toContainText(T4);
  });

  test("CA-8: unica cosa aperta: dopo la ricarica non c'è «Niente da fare»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa, true);
    await open(page, baseURL, casa);
    await slowWrites(page);
    await tick(page, T4).click();
    await undo(page).click();
    await page.reload();
    await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
    await expect(col(page).getByTestId("da-fare-vuoto")).toHaveCount(0);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText(T4);
    await expectUndone(casa);
  });

  test("CA-9: senza rete spunta e «Annulla»; tornata la rete l'avviso sparisce e la cosa è da fare", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    await page.context().setOffline(true);
    await tick(page, T4).click();
    await undo(page).click();
    await expect(page.getByText("Sei senza rete.")).toBeVisible();
    await page.context().setOffline(false);
    await expect(page.getByText("Sei senza rete.")).toHaveCount(0, {
      timeout: 15_000,
    });
    await expectUndone(casa);
  });

  test("CA-10: niente nel browser e le richieste portano solo done_at", async ({
    page,
    baseURL,
    casa,
  }) => {
    await seed(casa);
    await open(page, baseURL, casa);
    const bodies: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "PATCH" &&
        /\/rest\/v1\/todos/.test(request.url())
      ) {
        bodies.push(request.postData() ?? "");
      }
    });
    await slowWrites(page);
    const undone = undoAnswered(page);
    await tick(page, T4).click();
    await undo(page).click();
    // The requests are seen while the page is still there; then it is left.
    expect((await undone).ok()).toBe(true);
    await expectUndone(casa);
    await page.reload();
    await expect(titleOf(page)).toBeVisible({ timeout: 20_000 });
    const id = (await casa.todoRows()).find((r) => r.title === T4)!.id;
    const stored = await page.evaluate(() =>
      JSON.stringify({
        local: { ...window.localStorage },
        session: { ...window.sessionStorage },
      }),
    );
    const cookies = JSON.stringify(await page.context().cookies());
    for (const text of [stored, cookies]) {
      expect(text).not.toContain(id);
      expect(text).not.toContain(T4);
    }
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      expect(Object.keys(JSON.parse(body) as object)).toEqual(["done_at"]);
    }
  });

  test("CA-11: Giulia di un altro Nest non cambia la cosa di Marco", async ({
    casa,
    bianchi,
  }) => {
    await casa.todo("Marco", {
      title: T4,
      assignee: "Marco",
      doneAt: new Date(),
    });
    const id = (await casa.todoRows()).find((r) => r.title === T4)!.id;
    const giulia = bianchi.users["Giulia"]!.client;
    const result = await giulia
      .from("todos")
      .update({ done_at: null }, { count: "exact" })
      .eq("id", id);
    expect(result.count ?? 0).toBe(0);
    expect(await doneAtOf(casa)).not.toBeNull();
  });
});
