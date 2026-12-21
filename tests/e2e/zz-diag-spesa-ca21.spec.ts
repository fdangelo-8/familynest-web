import { expect, type Page } from "@playwright/test";
import { signInAs } from "../fixtures/auth";
import { addShopping, readShopping, takeShopping, test } from "../fixtures/spesa";

// TEMPORARY diagnostic for #690: repeats CA-21 and logs the state on failure.
const toast = (page: Page) => page.getByTestId("toast");
const blade = (page: Page) =>
  page.getByRole("button", { name: /^Togli dalla lista/ });

for (let n = 0; n < 60; n++) {
  test(`diag ${n}: dopo «Annulla» il fuoco va sulle forbici`, async ({
    page,
    baseURL,
  }) => {
    await addShopping("A", ["Latte", "Pane"]);
    await takeShopping("A", ["Latte"]);
    await signInAs(page.context(), baseURL as string, "A");
    await page.goto("/casa/spesa");
    await expect(
      page.getByRole("textbox", { name: /^(Aggiungi alla spesa…|Cosa manca in casa\?)$/ }),
    ).toBeVisible({ timeout: 20_000 });
    await blade(page).click();
    await expect(toast(page)).toBeVisible();
    await toast(page).hover();
    await expect
      .poll(async () => (await readShopping("A")).taken, { timeout: 15_000 })
      .toEqual([]);
    await toast(page).getByRole("button", { name: "Annulla" }).click();
    try {
      await expect(blade(page)).toBeFocused({ timeout: 5_000 });
    } catch (error) {
      const state = await page.evaluate(() => {
        const a = document.activeElement;
        return {
          active: a
            ? `${a.tagName}.${a.className} [${a.getAttribute("aria-label") ?? a.textContent?.slice(0, 40)}]`
            : null,
          bladeCount: document.querySelectorAll(".strappo__lama").length,
          takenHtml:
            document.querySelector('[data-testid="spesa-presi"]')?.outerHTML.slice(0, 600) ?? "none",
          toasts: document.querySelectorAll('[data-testid="toast"]').length,
        };
      });
      console.log("DIAG-FAIL " + n + " " + JSON.stringify(state));
      throw error;
    }
  });
}
