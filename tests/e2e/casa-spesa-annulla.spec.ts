import { expect, type Page } from "@playwright/test";
import { signInAs } from "../fixtures/auth";
import { addShopping, readShopping, test } from "../fixtures/spesa";

// Casa · Spesa (#995, CA-12 of #941): the strappo and «Annulla» survive the
// exit from the page. The functions are slowed down by one second INSIDE the
// page (wrapped `fetch`): only the normal requests wait, a `keepalive` request
// goes out at once, as it does when the page is going away.

const field = (page: Page) =>
  page.getByRole("textbox", {
    name: /^(Aggiungi alla spesa…|Cosa manca in casa\?)$/,
  });

async function slowFunctions(page: Page, names: string[]): Promise<void> {
  await page.addInitScript((slow: string[]) => {
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const isSlow = slow.some((name) => url.includes(`/rpc/${name}`));
      if (!isSlow || init?.keepalive) return original(input, init);
      return new Promise<Response>((resolve, reject) => {
        window.setTimeout(() => {
          original(input, init).then(resolve, reject);
        }, 1000);
      });
    };
  }, names);
}

async function openSpesa(page: Page, baseURL: string | undefined) {
  await signInAs(page.context(), baseURL as string, "A");
  await page.goto("/casa/spesa");
  await expect(field(page)).toBeVisible({ timeout: 20_000 });
}

/** Takes Latte, waits for the tick to arrive and for the row to settle. */
async function takeLatte(page: Page): Promise<void> {
  const arrived = page.waitForResponse(
    (response) =>
      /\/rest\/v1\/shopping_items/.test(response.url()) &&
      response.request().method() === "PATCH" &&
      response.ok(),
  );
  await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
  await arrived;
  await expect(
    page.getByRole("button", { name: /^Togli dalla lista/ }),
  ).toBeVisible();
  await page.waitForTimeout(700);
}

const tear = (page: Page) =>
  page.getByRole("button", { name: /^Togli dalla lista/ });
const undo = (page: Page) =>
  page.locator(".toast").getByRole("button", { name: "Annulla" });

test.describe("strappo, Annulla e uscita immediata (#995)", () => {
  test("strappo, then reload at once: the items are cleared", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane"]);
      await slowFunctions(page, ["clear_checked_shopping_items"]);
      await openSpesa(page, baseURL);
      await takeLatte(page);
      await tear(page).click();
      await page.reload();
      await expect
        .poll(async () => await readShopping("A"), { timeout: 10_000 })
        .toEqual({ toTake: ["Pane"], taken: [] });
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("strappo, Annulla while the strappo is on its way, reload at once: the items stay", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane"]);
      await slowFunctions(page, [
        "clear_checked_shopping_items",
        "restore_shopping_items",
      ]);
      await openSpesa(page, baseURL);
      await takeLatte(page);
      await tear(page).click();
      await undo(page).click();
      await page.reload();
      await page.waitForTimeout(1500);
      await expect
        .poll(async () => await readShopping("A"), { timeout: 10_000 })
        .toEqual({ toTake: ["Pane"], taken: ["Latte"] });
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("strappo arrived, slow Annulla, reload at once: the items are restored", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane"]);
      await slowFunctions(page, ["restore_shopping_items"]);
      await openSpesa(page, baseURL);
      await takeLatte(page);
      const cleared = page.waitForResponse(
        (response) =>
          /clear_checked_shopping_items/.test(response.url()) && response.ok(),
      );
      await tear(page).click();
      await cleared;
      await undo(page).click();
      await page.reload();
      await expect
        .poll(async () => await readShopping("A"), { timeout: 10_000 })
        .toEqual({ toTake: ["Pane"], taken: ["Latte"] });
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("strappo arrived, slow Annulla, leaving for another page: the items are restored", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane"]);
      await slowFunctions(page, ["restore_shopping_items"]);
      await openSpesa(page, baseURL);
      await takeLatte(page);
      const cleared = page.waitForResponse(
        (response) =>
          /clear_checked_shopping_items/.test(response.url()) && response.ok(),
      );
      await tear(page).click();
      await cleared;
      await undo(page).click();
      await page.goto("/casa/da-fare");
      await expect
        .poll(async () => await readShopping("A"), { timeout: 10_000 })
        .toEqual({ toTake: ["Pane"], taken: ["Latte"] });
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("strappo arrived, slow Annulla, then «Rimetti in lista»: Latte goes back to the things to take", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane"]);
      await slowFunctions(page, ["restore_shopping_items"]);
      await openSpesa(page, baseURL);
      await takeLatte(page);
      const cleared = page.waitForResponse(
        (response) =>
          /clear_checked_shopping_items/.test(response.url()) && response.ok(),
      );
      await tear(page).click();
      await cleared;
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
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });
});
