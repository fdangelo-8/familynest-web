import { expect } from "@playwright/test";
import { signInAs } from "../fixtures/auth";
import {
  addShopping,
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
