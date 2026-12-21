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

const settle = (page: Page) => page.waitForTimeout(2500);

test.describe("spunta e uscita immediata (#941)", () => {
  test("tick, then reload at once: the tick is saved", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane", "Mele"]);
    await openSpesa(page, baseURL);
    await slowWrites(page);
    await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
    await page.reload();
    await settle(page);
    expect((await readShopping("A")).taken).toEqual(["Latte"]);
    await expect(
      page.getByRole("checkbox", { name: "Rimetti in lista: Latte" }),
    ).toBeVisible({ timeout: 20_000 });
  });

  test("tick and untick, then reload at once: the last choice wins", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane", "Mele"]);
    await openSpesa(page, baseURL);
    await slowWrites(page);
    await page.getByRole("checkbox", { name: "Preso: Latte" }).click();
    await page
      .getByRole("checkbox", { name: "Rimetti in lista: Latte" })
      .click();
    await page.reload();
    await settle(page);
    expect(await readShopping("A")).toEqual({
      toTake: ["Latte", "Pane", "Mele"],
      taken: [],
    });
  });

  test("three taps and leaving for another page: the tick is saved", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane", "Mele"]);
    await openSpesa(page, baseURL);
    await slowWrites(page);
    const latte = page.getByRole("checkbox", { name: /: Latte$/ });
    await latte.click();
    await latte.click();
    await latte.click();
    await page.goto("/casa/da-fare");
    await settle(page);
    expect((await readShopping("A")).taken).toEqual(["Latte"]);
  });
});
