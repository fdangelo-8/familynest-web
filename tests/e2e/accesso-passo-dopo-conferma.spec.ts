import { expect, test, type Page } from "@playwright/test";
import {
  createPasswordUser,
  keysConfigured,
  keysSkipReason,
} from "../fixtures/accesso-password";
import { TEXT, confirmWithButton, linkFor } from "../fixtures/conferma-link";
import { waitHydrated } from "../fixtures/esplora";

// #553 · guard of the step after a confirmation: while the step is open, a
// protected page opened by hand goes to it.

const PASSWORD_STEP = /\/accesso\/nuova-password$/;
const CONSENTS_STEP = /\/accesso\/consensi$/;
const PROTECTED = ["/oggi", "/onboarding", "/"];

async function expectStep(page: Page, step: RegExp) {
  for (const path of PROTECTED) {
    await page.goto(path);
    await expect(page, path).toHaveURL(step);
  }
}

for (const nest of [false, true]) {
  test(`guardia del passo dopo la conferma: account ${nest ? "con" : "senza"} Nest`, async ({
    page,
  }) => {
    test.skip(!keysConfigured(), keysSkipReason);
    const user = await createPasswordUser({ nest, name: "Carla" });
    try {
      await confirmWithButton(page, (await linkFor(user.email)).path);

      await expectStep(page, PASSWORD_STEP);
      const save = page.getByRole("button", { name: "Salva la password" });
      await waitHydrated(save);
      await page.getByLabel("Password", { exact: true }).fill("pw-scelta-4812");
      await save.click();
      await expect(page).toHaveURL(CONSENTS_STEP);

      await expectStep(page, CONSENTS_STEP);
      const terms = page.locator("#accesso-consenso-termini");
      await waitHydrated(terms);
      await terms.check();
      await page.locator("#accesso-consenso-adulto").check();
      await page.getByRole("button", { name: TEXT.next, exact: true }).click();
      await expect(page).toHaveURL(nest ? /\/oggi$/ : /\/onboarding$/);

      // The step is over: the pages open again.
      await page.goto("/oggi");
      await expect(page).toHaveURL(nest ? /\/oggi$/ : /\/onboarding$/);
    } finally {
      await user.remove();
    }
  });
}
