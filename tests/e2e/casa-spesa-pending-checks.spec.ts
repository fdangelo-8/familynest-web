import { expect, type Page } from "@playwright/test";
import { signInAs } from "../fixtures/auth";
import { addShopping, readShopping, test } from "../fixtures/spesa";

// Casa · Spesa (#941): the tick is written at once by the single writer
// (`pending-checks`, #949) and the database always ends with the last choice,
// even if the page is left right after the tap. The writes are slowed down by
// one second so the page goes away while they are still on their way.

const field = (page: Page) =>
  page.getByRole("textbox", {
    name: /^(Aggiungi alla spesa…|Cosa manca in casa\?)$/,
  });
const SAVE_FAILED =
  "Non siamo riusciti a salvare la modifica. Riprova tra qualche secondo.";

async function slowWrites(page: Page): Promise<void> {
  await page.route(/\/rest\/v1\/shopping_items/, async (route) => {
    if (route.request().method() !== "PATCH") {
      await route.continue();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      await route.continue();
    } catch {
      // the page that sent the request is already gone
    }
  });
}

async function openSpesa(page: Page, baseURL: string | undefined) {
  await signInAs(page.context(), baseURL as string, "A");
  await page.goto("/casa/spesa");
  await expect(field(page)).toBeVisible({ timeout: 20_000 });
}

const isPatch = (response: {
  url(): string;
  request(): { method(): string };
}) =>
  /\/rest\/v1\/shopping_items/.test(response.url()) &&
  response.request().method() === "PATCH";

test.describe("spunta e uscita immediata (#941)", () => {
  test("tick, then reload at once: the tick is saved", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane", "Mele"]);
      await openSpesa(page, baseURL);
      await slowWrites(page);
      await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
      await page.reload();
      await expect
        .poll(async () => (await readShopping("A")).taken, { timeout: 10_000 })
        .toEqual(["Latte"]);
      await expect(
        page.getByRole("checkbox", { name: "Rimetti in lista: Latte" }),
      ).toBeVisible({ timeout: 20_000 });
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("untick after the tick arrived, then reload at once: the last choice wins", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane", "Mele"]);
      await openSpesa(page, baseURL);
      const arrived = page.waitForResponse(
        (response) => isPatch(response) && response.ok(),
      );
      await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
      await arrived;
      expect((await readShopping("A")).taken).toEqual(["Latte"]);
      await slowWrites(page);
      await page
        .getByRole("checkbox", { name: "Rimetti in lista: Latte" })
        .click();
      await page.reload();
      await expect
        .poll(async () => await readShopping("A"), { timeout: 10_000 })
        .toEqual({ toTake: ["Latte", "Pane", "Mele"], taken: [] });
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("three taps and leaving for another page: the tick is saved", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane", "Mele"]);
      await openSpesa(page, baseURL);
      await slowWrites(page);
      const latte = page.getByRole("checkbox", { name: /: Latte$/ });
      await latte.click();
      await latte.click();
      await latte.click();
      await page.goto("/casa/da-fare");
      await expect
        .poll(async () => (await readShopping("A")).taken, { timeout: 10_000 })
        .toEqual(["Latte"]);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("tick, then the strappo at once with a slow tick: the items are cleared without error", async ({
    page,
    baseURL,
  }) => {
    try {
      await addShopping("A", ["Latte", "Pane", "Mele"]);
      await openSpesa(page, baseURL);
      await slowWrites(page);
      await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
      // The row waits 600 ms, then goes down to «Presi» and can be torn.
      await expect(
        page.getByRole("button", { name: /^Togli dalla lista/ }),
      ).toBeVisible();
      await page.waitForTimeout(700);
      await page.getByRole("button", { name: /^Togli dalla lista/ }).click();
      await expect
        .poll(async () => await readShopping("A"), { timeout: 10_000 })
        .toEqual({ toTake: ["Pane", "Mele"], taken: [] });
      await expect(page.getByText(SAVE_FAILED)).toHaveCount(0);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });
});
