import { column, expect, test } from "../fixtures/casa";

// Casa · Da fare (#1170): a background reading never moves the focus. The list
// is read, then drawn again a moment later: who moves in between must stay
// where they went.

const LEFT = "Portare le giacche in lavanderia";
const CHOSEN = "Chiamare l'idraulico";
const ADDED = "Pagare la mensa";

test.describe("rilettura in sottofondo e fuoco (#1170)", () => {
  test("il fuoco spostato mentre arriva una rilettura resta dove è andato", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.todo("Marco", { title: LEFT });
    await casa.todo("Marco", { title: CHOSEN });
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/da-fare");
    const tick = (title: string) =>
      column(page, "Da fare").getByRole("checkbox", {
        name: `Segna come fatto: ${title}`,
      });
    await expect(tick(CHOSEN)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

    await tick(LEFT).focus();

    // The reading that finds the focus on the first row writes the key of that
    // row in a selector (`CSS.escape`): right after it, and before the list is
    // drawn again, the focus moves to the other row. Done once.
    await tick(LEFT).evaluate((checkbox, nextName) => {
      const key =
        checkbox.closest<HTMLElement>("[data-item-key]")?.dataset.itemKey;
      const next = [
        ...document.querySelectorAll<HTMLElement>('[role="checkbox"]'),
      ].find(
        (node) =>
          node.getAttribute("aria-label") === nextName &&
          node.getClientRects().length > 0,
      );
      const escape = CSS.escape.bind(CSS);
      CSS.escape = (value: string) => {
        if (value === key) {
          CSS.escape = escape;
          queueMicrotask(() => next?.focus());
        }
        return escape(value);
      };
    }, `Segna come fatto: ${CHOSEN}`);

    // Someone else adds a thing. This list has no realtime channel: it is read
    // again when the connection comes back (the page is ready, so it listens).
    await casa.todo("Marco", { title: ADDED });
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(tick(ADDED)).toBeVisible({ timeout: 20_000 });
    await expect(tick(CHOSEN)).toBeFocused();
  });
});
