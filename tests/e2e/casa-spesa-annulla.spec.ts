import { expect, type Page } from "@playwright/test";
import { signInAs } from "../fixtures/auth";
import { addShopping, readShopping, test } from "../fixtures/spesa";

// Casa · Spesa (#995, CA-12 of #941): the strappo and «Annulla» survive the
// exit from the page. The functions are slowed down by one second INSIDE the
// page (wrapped `fetch`, no `page.route`): only the normal requests wait, a
// `keepalive` request goes out at once, as it does when the page is going away.

const field = (page: Page) =>
  page.getByRole("textbox", {
    name: /^(Aggiungi alla spesa…|Cosa manca in casa\?)$/,
  });
const SAVE_FAILED =
  "Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.";

/**
 * Delays the normal requests of the functions by `ms` and the `keepalive`
 * ones by `keepaliveMs` (0 = at once).
 */
async function slowFunctions(
  page: Page,
  names: string[],
  { ms = 1000, keepaliveMs = 0 }: { ms?: number; keepaliveMs?: number } = {},
): Promise<void> {
  await page.addInitScript(
    (config: { slow: string[]; ms: number; keepaliveMs: number }) => {
      const original = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        const isSlow = config.slow.some((name) => url.includes(`/rpc/${name}`));
        const delay = init?.keepalive ? config.keepaliveMs : config.ms;
        if (!isSlow || delay === 0) return original(input, init);
        return new Promise<Response>((resolve, reject) => {
          window.setTimeout(() => {
            original(input, init).then(resolve, reject);
          }, delay);
        });
      };
    },
    { slow: names, ms, keepaliveMs },
  );
}

/** The normal request of a function, refused because the keepalive was first. */
const refusedNormal = (page: Page, name: string) =>
  page.waitForResponse(
    (response) => response.url().includes(`/rpc/${name}`) && !response.ok(),
  );

async function openSpesa(page: Page, baseURL: string | undefined) {
  await signInAs(page.context(), baseURL as string, "A");
  await page.goto("/casa/spesa");
  await expect(field(page)).toBeVisible({ timeout: 20_000 });
}

/** The page is only hidden (app or tab switched), not unloaded. */
async function setVisibility(
  page: Page,
  state: "hidden" | "visible",
): Promise<void> {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => value,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Takes a thing, waits for the tick to arrive and for the row to go down. */
async function take(page: Page, name: string): Promise<void> {
  const arrived = page.waitForResponse(
    (response) =>
      /\/rest\/v1\/shopping_items/.test(response.url()) &&
      response.request().method() === "PATCH" &&
      response.ok(),
  );
  await page.getByRole("checkbox", { name: `Preso: ${name}` }).click();
  await arrived;
  await expect(
    page
      .getByTestId("spesa-presi")
      .getByRole("checkbox", { name: `Rimetti in lista: ${name}` }),
  ).toBeVisible();
}

const tear = (page: Page) =>
  page.getByRole("button", { name: /^Togli dalla lista/ });
const undo = (page: Page) =>
  page.locator(".toast").getByRole("button", { name: "Annulla" });

async function tearAndWait(page: Page): Promise<void> {
  const cleared = page.waitForResponse(
    (response) =>
      /clear_checked_shopping_items/.test(response.url()) && response.ok(),
  );
  await tear(page).click();
  await cleared;
}

test.describe("strappo, Annulla e uscita immediata (#995)", () => {
  test("strappo, then reload at once: the items are cleared", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await slowFunctions(page, ["clear_checked_shopping_items"]);
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tear(page).click();
    await page.reload();
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Pane"], taken: [] });
  });

  test("two strappi in a row, then reload at once: both are cleared", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane", "Mele"]);
    await slowFunctions(page, ["clear_checked_shopping_items"]);
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tear(page).click();
    await take(page, "Pane");
    await tear(page).click();
    await page.reload();
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Mele"], taken: [] });
  });

  test("strappo, Annulla while the strappo is on its way, reload at once: the items stay", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await slowFunctions(page, [
      "clear_checked_shopping_items",
      "restore_shopping_items",
    ]);
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tear(page).click();
    await undo(page).click();
    await page.reload();
    await expect(field(page)).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Pane"], taken: ["Latte"] });
  });

  test("strappo arrived, slow Annulla, reload at once: the items are restored", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await slowFunctions(page, ["restore_shopping_items"]);
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tearAndWait(page);
    await undo(page).click();
    await page.reload();
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Pane"], taken: ["Latte"] });
  });

  test("strappo arrived, slow Annulla, leaving for another page: the items are restored", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await slowFunctions(page, ["restore_shopping_items"]);
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tearAndWait(page);
    await undo(page).click();
    // A full navigation (the page is unloaded), not a change inside the app.
    await page.goto("/casa/da-fare");
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Pane"], taken: ["Latte"] });
  });

  test("strappo arrived, slow Annulla, then «Rimetti in lista»: Latte goes back to the things to take", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await slowFunctions(page, ["restore_shopping_items"]);
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tearAndWait(page);
    await undo(page).click();
    await page
      .getByRole("checkbox", { name: "Rimetti in lista: Latte" })
      .click();
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Latte", "Pane"], taken: [] });
    await expect(
      page.getByRole("checkbox", { name: "Preso: Latte" }),
    ).toBeVisible();
  });

  test("page only hidden while the strappo is slow: no error, the list stays right", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await slowFunctions(page, ["clear_checked_shopping_items"]);
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tear(page).click();
    const refused = refusedNormal(page, "clear_checked_shopping_items");
    await setVisibility(page, "hidden");
    // The keepalive goes out at once and does the strappo.
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Pane"], taken: [] });
    // Hiding twice sends nothing more; back on screen the normal request
    // (refused by the database: already done) is not an error.
    await setVisibility(page, "hidden");
    await setVisibility(page, "visible");
    await refused;
    await expect(page.getByText(SAVE_FAILED)).toHaveCount(0);
    await expect(page.getByRole("checkbox", { name: /: Latte$/ })).toHaveCount(
      0,
    );
    expect(await readShopping("A")).toEqual({ toTake: ["Pane"], taken: [] });
  });

  test("page only hidden while Annulla is slow: no error, the items stay", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await slowFunctions(page, ["restore_shopping_items"]);
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tearAndWait(page);
    await undo(page).click();
    const refused = refusedNormal(page, "restore_shopping_items");
    await setVisibility(page, "hidden");
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Pane"], taken: ["Latte"] });
    await setVisibility(page, "hidden");
    await setVisibility(page, "visible");
    await refused;
    await expect(page.getByText(SAVE_FAILED)).toHaveCount(0);
    await expect(
      page
        .getByTestId("spesa-presi")
        .getByRole("checkbox", { name: "Rimetti in lista: Latte" }),
    ).toBeVisible();
    expect(await readShopping("A")).toEqual({
      toTake: ["Pane"],
      taken: ["Latte"],
    });
  });

  test("an old keepalive of the strappo does not overtake a later Annulla", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    // The normal strappo is a little slow (still on its way when the page is
    // hidden); its keepalive is held for 2 s, as a phone in the background.
    await slowFunctions(page, ["clear_checked_shopping_items"], {
      ms: 500,
      keepaliveMs: 2000,
    });
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    const answers: number[] = [];
    page.on("response", (response) => {
      if (/clear_checked_shopping_items/.test(response.url())) {
        answers.push(response.status());
      }
    });
    const cleared = page.waitForResponse(
      (response) =>
        /clear_checked_shopping_items/.test(response.url()) && response.ok(),
    );
    await tear(page).click();
    await setVisibility(page, "hidden");
    await setVisibility(page, "visible");
    await cleared;
    await undo(page).click();
    // First the held keepalive must have been answered (the normal request
    // and the keepalive: two answers), then the Latte must still be in «Presi».
    await expect.poll(() => answers.length, { timeout: 10_000 }).toBe(2);
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Pane"], taken: ["Latte"] });
    await expect(page.getByText(SAVE_FAILED)).toHaveCount(0);
  });

  test("page hidden with a strappo queued behind another, then Annulla: the things stay", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane", "Mele"]);
    // Long enough for the second strappo to wait behind the first.
    await slowFunctions(page, ["clear_checked_shopping_items"], { ms: 4000 });
    await openSpesa(page, baseURL);
    await take(page, "Latte");
    await tear(page).click();
    await take(page, "Pane");
    await tear(page).click();
    // The second strappo waits behind the first (still on its way).
    await setVisibility(page, "hidden");
    await expect
      .poll(async () => await readShopping("A"), { timeout: 10_000 })
      .toEqual({ toTake: ["Mele"], taken: [] });
    await setVisibility(page, "visible");
    // The database did it already: «Annulla» must still bring Pane back.
    await undo(page).click();
    await expect
      .poll(async () => await readShopping("A"), { timeout: 15_000 })
      .toEqual({ toTake: ["Mele"], taken: ["Pane"] });
    await expect(page.getByText(SAVE_FAILED)).toHaveCount(0);
    await expect(
      page
        .getByTestId("spesa-presi")
        .getByRole("checkbox", { name: "Rimetti in lista: Pane" }),
    ).toBeVisible();
  });
});
