import { expect, test, type Page } from "@playwright/test";
import { it } from "../../src/lib/i18n/messages/it";
import {
  NEW_PASSWORD,
  PASSWORD,
  createPasswordUser,
  keysConfigured,
  keysSkipReason,
  submitMailForm,
} from "../fixtures/accesso-password";
import {
  TEXT,
  confirmPath,
  confirmWithButton,
  linkFor,
  signupLinkFor,
  tokenFor,
} from "../fixtures/conferma-link";
import { waitHydrated } from "../fixtures/esplora";

// #553 · step after the confirmation of the address, kept by the database
// (#1105): while it is open, a protected page opened by hand goes to it, and
// only a session opened from a link of the mail can end it.

const PASSWORD_STEP = /\/accesso\/nuova-password$/;
const CONSENTS_STEP = /\/accesso\/consensi$/;
const LINK_NEEDED = /\/accesso\/password-dimenticata\?motivo=link$/;
const PROTECTED = ["/oggi", "/onboarding", "/"];

async function expectStep(page: Page, step: RegExp) {
  for (const path of PROTECTED) {
    await page.goto(path);
    await expect(page, path).toHaveURL(step);
  }
}

async function savePassword(page: Page, password: string) {
  const save = page.getByRole("button", { name: "Salva la password" });
  await waitHydrated(save);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await save.click();
}

async function acceptConsents(page: Page) {
  const terms = page.locator("#accesso-consenso-termini");
  await waitHydrated(terms);
  await terms.check();
  await page.locator("#accesso-consenso-adulto").check();
  await page.getByRole("button", { name: TEXT.next, exact: true }).click();
}

/** A new account: the link of the mail is what confirms its address. */
async function unconfirmedUser() {
  test.skip(!keysConfigured(), keysSkipReason);
  return createPasswordUser({ confirmed: false, name: "Carla" });
}

test("conferma, password, consensi: poi le pagine protette si aprono", async ({
  page,
}) => {
  const user = await unconfirmedUser();
  try {
    await confirmWithButton(page, (await linkFor(user.email)).path);

    await expectStep(page, PASSWORD_STEP);
    await savePassword(page, NEW_PASSWORD);
    await expect(page).toHaveURL(CONSENTS_STEP);

    await expectStep(page, CONSENTS_STEP);
    await acceptConsents(page);
    await expect(page).toHaveURL(/\/onboarding$/);

    // The step is over: the pages open again.
    await page.goto("/oggi");
    await expect(page).toHaveURL(/\/onboarding$/);
  } finally {
    await user.remove();
  }
});

test("rientro con la password e passo aperto: serve il link della mail", async ({
  page,
  context,
}) => {
  const user = await unconfirmedUser();
  try {
    await confirmWithButton(
      page,
      (await signupLinkFor(user.email, PASSWORD)).path,
    );
    await context.clearCookies();

    // Signed in with mail and password, the step is still there.
    await page.goto("/accesso");
    await submitMailForm(
      page,
      { mode: "Entra", email: user.email, password: PASSWORD },
      () => expect(page).toHaveURL(PASSWORD_STEP, { timeout: 10_000 }),
    );
    await expectStep(page, PASSWORD_STEP);

    // This session cannot end it: «Password dimenticata», with the reason.
    await savePassword(page, NEW_PASSWORD);
    await expect(page).toHaveURL(LINK_NEEDED);
    await expect(page.getByText(it.accessoA20.linkNeeded)).toBeVisible();
    await expectStep(page, PASSWORD_STEP);

    // The link of the new password opens a session that can.
    const token = await tokenFor(user.email, "recovery");
    await page.goto(confirmPath(token, { type: "recovery" }));
    const open = page.getByRole("button", {
      name: it.accessoA20.recoveryButton,
      exact: true,
    });
    await waitHydrated(open);
    await open.click();
    await expect(page).toHaveURL(PASSWORD_STEP);
    await savePassword(page, "una-terza-password-di-prova");
    await expect(page).toHaveURL(CONSENTS_STEP);
    await acceptConsents(page);
    await expect(page).toHaveURL(/\/onboarding$/);
  } finally {
    await user.remove();
  }
});
