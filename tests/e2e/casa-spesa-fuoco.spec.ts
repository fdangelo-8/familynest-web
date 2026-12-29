import { expect, type Page, type Route } from "@playwright/test";
import { confirmOf, sheet } from "../fixtures/aggiungi-casa";
import { signInAs } from "../fixtures/auth";
import {
  addShopping,
  isPhone,
  resetShopping,
  spesaTitle,
  svuotaButton,
  test,
  waitSpesaReady,
  watchRealtime,
} from "../fixtures/spesa";

// Casa · Spesa (#1166): a background reading never moves the focus. The list is
// read, then drawn again a moment later: who moves in between must stay where
// they went.

test.describe("rilettura in sottofondo e fuoco (#1166)", () => {
  test("il fuoco spostato mentre arriva una rilettura resta dove è andato", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await signInAs(page.context(), baseURL as string, "A");
    const listens = watchRealtime(page);
    await page.goto("/casa/spesa");
    await waitSpesaReady(page);
    // A change made before the channel listens would never arrive.
    await expect.poll(listens, { timeout: 20_000 }).toBe(true);

    const left = page.getByRole("checkbox", { name: "Preso: Latte" });
    const chosen = page.getByRole("checkbox", { name: "Preso: Pane" });
    await left.focus();

    // The reading that finds the focus on «Latte» writes the key of the row in
    // a selector (`CSS.escape`): right after it, and before the list is drawn
    // again, the focus moves to «Pane». Done once.
    await left.evaluate((checkbox) => {
      const key =
        checkbox.closest<HTMLElement>("[data-item-key]")?.dataset.itemKey;
      const next = [
        ...document.querySelectorAll<HTMLElement>('[role="checkbox"]'),
      ].find((node) => node.getAttribute("aria-label") === "Preso: Pane");
      const escape = CSS.escape.bind(CSS);
      CSS.escape = (value: string) => {
        if (value === key) {
          CSS.escape = escape;
          queueMicrotask(() => next?.focus());
        }
        return escape(value);
      };
    });

    // Someone else adds a thing: the list is read and drawn again.
    await addShopping("A", ["Uova"]);
    await expect(
      page.getByRole("checkbox", { name: "Preso: Uova" }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(chosen).toBeFocused();
  });
});

// Casa · Spesa (#1175): the focus placed after an action stays where it is,
// however late the list is read.

/**
 * Takes control of the readings of the list (not the other requests on the
 * same table). From `hold()` on they wait for `release()`.
 */
async function controlListReads(page: Page) {
  let holding = false;
  const held: Route[] = [];
  await page.route(
    /\/rest\/v1\/shopping_items\?.*added_by_member_id/,
    async (route) => {
      if (holding && route.request().method() === "GET") held.push(route);
      else await route.continue();
    },
  );
  return {
    held,
    hold: () => {
      holding = true;
    },
    release: async () => {
      holding = false;
      for (const route of held.splice(0)) await route.continue();
    },
  };
}

/** Opens «Latte», the only thing, and asks to delete it (up to the confirm). */
async function askToDeleteLatte(page: Page) {
  await page
    .getByRole("button", { name: "Modifica: Latte", exact: true })
    .click();
  await sheet(page, "edit").button("Elimina dalla spesa").click();
  return confirmOf(page, "Latte").getByRole("button", {
    name: "Elimina dalla spesa",
    exact: true,
  });
}

test.describe("fuoco dopo l'eliminazione e dopo una spunta (#1175)", () => {
  test("computer: eliminata l'ultima cosa con la rilettura oltre i 3 secondi, il fuoco resta sul titolo", async ({
    page,
    baseURL,
  }) => {
    test.skip(isPhone(page), "solo computer");
    await addShopping("A", ["Latte"]);
    await signInAs(page.context(), baseURL as string, "A");
    const reads = await controlListReads(page);
    const listens = watchRealtime(page);
    await page.goto("/casa/spesa");
    await waitSpesaReady(page);
    await expect.poll(listens, { timeout: 20_000 }).toBe(true);

    const confirm = await askToDeleteLatte(page);
    reads.hold();
    await confirm.click();

    // The page gives up waiting for the list and places the focus.
    await expect(spesaTitle(page)).toBeFocused({ timeout: 15_000 });
    await reads.release();
    await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
    await expect(spesaTitle(page)).toBeFocused();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("computer: eliminata l'ultima cosa con una lettura vecchia in corso, il fuoco resta sul titolo", async ({
    page,
    baseURL,
  }) => {
    test.skip(isPhone(page), "solo computer");
    await addShopping("A", ["Latte"]);
    await signInAs(page.context(), baseURL as string, "A");
    const reads = await controlListReads(page);
    const listens = watchRealtime(page);
    await page.goto("/casa/spesa");
    await waitSpesaReady(page);
    await expect.poll(listens, { timeout: 20_000 }).toBe(true);

    const confirm = await askToDeleteLatte(page);
    // A reading starts before the delete (the page is back on screen) and gets
    // its answer, «Latte» included, which reaches the page only afterwards.
    reads.hold();
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect.poll(() => reads.held.length).toBeGreaterThan(0);
    const old = reads.held.splice(0);
    const answers = await Promise.all(old.map((route) => route.fetch()));

    const deleted = page.waitForResponse(
      (response) =>
        response.request().method() === "DELETE" &&
        response.url().includes("/rest/v1/shopping_items"),
    );
    await confirm.click();
    await deleted;
    for (const [index, route] of old.entries()) {
      await route.fulfill({ response: answers[index] });
    }

    // The new reading is still held: the focus is already on the title.
    await expect(spesaTitle(page)).toBeFocused({ timeout: 15_000 });
    await reads.release();
    await expect(page.getByTestId("spesa-vuoto")).toBeVisible();
    await expect(spesaTitle(page)).toBeFocused();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("un altro membro svuota la lista con il fuoco su «Svuota»: va sul titolo", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte"]);
    await signInAs(page.context(), baseURL as string, "A");
    const listens = watchRealtime(page);
    await page.goto("/casa/spesa");
    await waitSpesaReady(page);
    await expect.poll(listens, { timeout: 20_000 }).toBe(true);
    await svuotaButton(page).focus();
    await expect(svuotaButton(page)).toBeFocused();

    await resetShopping("A");

    await expect(page.getByTestId("spesa-vuoto")).toBeVisible({
      timeout: 20_000,
    });
    await expect(spesaTitle(page)).toBeFocused();
  });

  test("chi si sposta subito dopo una spunta resta dove è andato", async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane", "Uova"]);
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto("/casa/spesa");
    await waitSpesaReady(page);

    const milk = page.getByRole("checkbox", { name: "Preso: Latte" });
    const bread = page.getByRole("checkbox", { name: "Preso: Pane" });
    await milk.focus();
    // Tick and move in the same step, well before the row changes list.
    await milk.evaluate((checkbox) => {
      const next = [
        ...document.querySelectorAll<HTMLElement>('[role="checkbox"]'),
      ].find((node) => node.getAttribute("aria-label") === "Preso: Pane");
      (checkbox as HTMLElement).click();
      next?.focus();
    });

    const taken = page.getByTestId("spesa-presi");
    await expect(
      taken.getByRole("checkbox", { name: "Rimetti in lista: Latte" }),
    ).toBeVisible();
    await expect(bread).toBeFocused();

    // Who stays on the row still follows it into the other list.
    await page.keyboard.press("Space");
    const breadTaken = taken.getByRole("checkbox", {
      name: "Rimetti in lista: Pane",
    });
    await expect(breadTaken).toBeVisible();
    await expect(breadTaken).toBeFocused();
  });
});
