import { expect, test, type Page } from "@playwright/test";
import { button, signIn, withUser } from "../fixtures/primo-avvio";
import { heading, snap, snapBoth } from "./primo-avvio-helpers";

// First start, step 1 «Chi vive con te?» (A21 #554): one screenshot per state,
// at 390 and 1280 px (the two projects). «Continua» never reaches the
// database: the request of the server action is held or aborted by the test.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

const FAMILY = /In famiglia, con figli/;

async function open(page: Page) {
  await page.goto("/onboarding");
  await heading(page, "Chi vive con te?");
  await page.waitForLoadState("networkidle");
}

const choose = async (page: Page, name: RegExp) => {
  const radio = page.getByRole("radio", { name }).filter({ visible: true });
  await radio.click();
  await expect(radio).toHaveAttribute("aria-checked", "true");
  await radio.blur();
};

const isAction = (method: string) => method === "POST";

test("senza scelta e con la scelta", async ({ page, baseURL }) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await open(page);
    await snap(page, "nessuna-scelta");
    await choose(page, FAMILY);
    await snapBoth(page, "scelta-fatta");
    await choose(page, /Per conto mio/);
    await snap(page, "solo-io-scelto");
  });
});

test("invio in corso", async ({ page, baseURL }) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await open(page);
    await page.route("**/onboarding", async (route) => {
      if (!isAction(route.request().method())) return route.continue();
      await held;
      await route.abort();
    });
    await choose(page, FAMILY);
    await button(page, "Continua").click();
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
    await snap(page, "invio-in-corso");
    release();
  });
});

test("errore di rete", async ({ page, baseURL }) => {
  await withUser("Marco Bianchi", async (user) => {
    await signIn(page, user, baseURL);
    await open(page);
    await page.route("**/onboarding", (route) =>
      isAction(route.request().method()) ? route.abort() : route.continue(),
    );
    await choose(page, FAMILY);
    await button(page, "Continua").click();
    await expect(
      page.getByRole("alert").filter({ visible: true }).first(),
    ).toContainText("Controlla la connessione");
    await snap(page, "errore-di-rete");
  });
});
