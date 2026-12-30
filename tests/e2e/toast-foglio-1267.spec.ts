import type { Locator, Page } from "@playwright/test";
import {
  confirmOf,
  openCasaPage,
  sheet as thingSheet,
  shoppingOf,
} from "../fixtures/aggiungi-casa";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { CORS, expect, pauseClock, test } from "../fixtures/casa";
import {
  activeLinksOf,
  copyLinkButton,
  createList,
  insertIdea,
  listPath,
  openShare,
  toastWith,
} from "../fixtures/desideri";
import { withFigli } from "../fixtures/figlio";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// A sheet that opens on the phone closes the toast without a button (#1267).
// Here the rule on every sheet: the gallery `/design-system` (CA-5, CA-6, CA-7,
// a sheet over a sheet, the live region) and two real actions inside an open
// sheet (CA-6). CA-1…CA-4 are in `calendari-collegati-toast-foglio.spec.ts`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const REGION =
  'div.zona-toast[role="status"][aria-live="polite"][aria-atomic="true"]';
const PLAIN = "Link copiato. Mandalo a Laura dove preferisci.";

const isPhone = () => test.info().project.name === "mobile";
const onlyPhone = () => test.skip(!isPhone(), "Criterio della forma telefono");
const onlyComputer = () =>
  test.skip(isPhone(), "Criterio della forma computer");

const toast = (page: Page) => page.getByTestId("toast");
const region = (page: Page) => page.locator(".zona-toast");
const galleryDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Aggiungi", exact: true });
/** The sheet with a second sheet above it (`ds-foglio-sopra`). */
const below = (page: Page) =>
  page.getByRole("dialog", { name: "Nuova scadenza", exact: true });
const above = (page: Page) =>
  page.getByRole("dialog", { name: "Si ripete", exact: true });

async function openBelow(page: Page) {
  await page
    .getByTestId("ds-foglio-sopra")
    .getByRole("button", { name: "Apri Nuova scadenza sopra" })
    .dispatchEvent("click");
  await expect(below(page)).toBeVisible();
}

/** `dispatchEvent`: a toast born in the lower sheet may stand over the row. */
async function openAbove(page: Page) {
  await below(page)
    .getByRole("button", { name: /Si ripete/ })
    .dispatchEvent("click");
  await expect(above(page)).toBeVisible();
}

/** The gallery, hydrated, with the clock stopped: a toast never expires. */
async function openGallery(page: Page) {
  await page.clock.install();
  await page.goto("/design-system");
  await expect
    .poll(() =>
      page
        .getByTestId("toast-mostra")
        .evaluate((node) =>
          Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
        ),
    )
    .toBe(true);
  await pauseClock(page);
}

/** Clicks a button of the gallery even when a sheet or its veil covers it. */
const press = (page: Page, testId: string) =>
  page.getByTestId(testId).dispatchEvent("click");

async function show(page: Page, testId: string) {
  await press(page, testId);
  await expect(toast(page)).toBeVisible();
}

async function openSheet(page: Page): Promise<Locator> {
  await press(page, "foglio-apri");
  await expect(galleryDialog(page)).toBeVisible();
  return galleryDialog(page);
}

/** Time passes well inside the 5 seconds of the toast, so a sheet can move. */
async function settleSheet(page: Page) {
  await page.clock.runFor(500);
  await waitForAnimationsToEnd(page);
}

const PLAIN_TOASTS = [
  ["toast-mostra-altro", "un messaggio con icona assente"],
  ["toast-mostra-senza-icona", "con la parte in grassetto"],
  ["toast-mostra-lungo", "di 6 secondi"],
] as const;

test.describe("Toast e fogli · telefono (#1267)", () => {
  for (const [testId, what] of PLAIN_TOASTS) {
    test(`CA-1: aprendo un foglio il toast senza pulsante si chiude e non torna (${what})`, async ({
      page,
    }) => {
      onlyPhone();
      await openGallery(page);
      await show(page, testId);
      const sheet = await openSheet(page);
      await expect(toast(page)).toHaveCount(0);
      await settleSheet(page);
      await page.keyboard.press("Escape");
      await page.clock.runFor(500);
      await expect(sheet).toHaveCount(0);
      await expect(toast(page)).toHaveCount(0);
    });
  }

  test("un dialogo centrato non è un foglio: il toast resta", async ({
    page,
  }) => {
    onlyPhone();
    await openGallery(page);
    await show(page, "toast-mostra-altro");
    await press(page, "dialogo-apri");
    await expect(page.getByTestId("dialogo-aperto")).toBeVisible();
    await expect(toast(page)).toContainText(PLAIN);
  });

  test("CA-5: un toast con «Annulla» resta sopra il foglio e «Annulla» funziona", async ({
    page,
  }) => {
    onlyPhone();
    await openGallery(page);
    await show(page, "toast-mostra");
    const sheet = await openSheet(page);
    await settleSheet(page);
    await expect(toast(page)).toContainText("Chiamare il commercialista");
    // A real click: it fails if the sheet or its veil covers «Annulla».
    await toast(page)
      .getByRole("button", { name: "Annulla", exact: true })
      .click();
    await expect(page.getByTestId("toast-annullato")).toHaveText(
      "Annullato: 1",
    );
    await expect(toast(page)).toHaveCount(0);
    await expect(sheet).toBeVisible();
  });

  test("CA-6: con il foglio già aperto il toast senza pulsante si vede", async ({
    page,
  }) => {
    onlyPhone();
    await openGallery(page);
    await openSheet(page);
    await settleSheet(page);
    await show(page, "toast-mostra-altro");
    await expect(toast(page)).toContainText(PLAIN);
    // Stays while the sheet is used: it was not there when the sheet opened.
    await galleryDialog(page)
      .getByRole("textbox", { name: "Titolo" })
      .fill("Nuoto");
    await page.clock.runFor(1000);
    await expect(toast(page)).toContainText(PLAIN);
    await expect(toast(page)).toBeInViewport();
  });

  test("foglio sopra un foglio: il secondo chiude il toast senza pulsante nato nel primo", async ({
    page,
  }) => {
    onlyPhone();
    await openGallery(page);
    await openBelow(page);
    await settleSheet(page);
    await show(page, "toast-mostra-altro");
    await openAbove(page);
    await expect(toast(page)).toHaveCount(0);
    await settleSheet(page);
    await page.keyboard.press("Escape");
    await page.clock.runFor(500);
    await expect(above(page)).toHaveCount(0);
    await expect(below(page)).toBeVisible();
    await expect(toast(page)).toHaveCount(0);
  });

  test("foglio sopra un foglio: il toast con «Annulla» resta con tutti e due aperti", async ({
    page,
  }) => {
    onlyPhone();
    await openGallery(page);
    await show(page, "toast-mostra");
    await openBelow(page);
    await settleSheet(page);
    await openAbove(page);
    await expect(toast(page)).toContainText("Chiamare il commercialista");
  });

  test("annunci: la regione aria-live resta, si svuota e riceve il toast successivo nello stesso nodo", async ({
    page,
  }) => {
    onlyPhone();
    await openGallery(page);
    await region(page).evaluate((node) => {
      (node as HTMLElement & { __prova?: number }).__prova = 1;
    });
    await show(page, "toast-mostra-altro");
    await openSheet(page);
    await expect(page.locator(REGION)).toHaveCount(1);
    await expect(region(page)).toBeEmpty();
    await settleSheet(page);
    await show(page, "toast-mostra-altro");
    await expect(region(page)).toHaveText(PLAIN);
    expect(
      await region(page).evaluate(
        (node) => (node as HTMLElement & { __prova?: number }).__prova,
      ),
    ).toBe(1);
    // Nothing that hides it from a screen reader while the sheet is open
    expect(
      await region(page).evaluate(
        (node) => node.closest('[aria-hidden="true"], [inert]') !== null,
      ),
    ).toBe(false);
  });
});

test.describe("Toast e fogli · computer (#1267)", () => {
  test("CA-7: la finestra che si apre lascia il toast senza pulsante", async ({
    page,
  }) => {
    onlyComputer();
    await openGallery(page);
    await show(page, "toast-mostra-altro");
    const window = await openSheet(page);
    await expect(window).toHaveClass(/\bmodale\b/);
    await settleSheet(page);
    await expect(toast(page)).toContainText(PLAIN);
  });

  test("CA-7: anche una finestra sopra un'altra lascia il toast", async ({
    page,
  }) => {
    onlyComputer();
    await openGallery(page);
    await openBelow(page);
    await settleSheet(page);
    await show(page, "toast-mostra-altro");
    await openAbove(page);
    await expect(toast(page)).toContainText(PLAIN);
  });
});

test.describe("Toast nato nel foglio · azioni vere (#1267)", () => {
  test.beforeEach(() => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
  });

  test("CA-6: «Copia il link» nel foglio «Condividi» mostra «Link copiato.» con il foglio aperto", async ({
    page,
    baseURL,
  }) => {
    await withFigli(async (ctx) => {
      const listId = await createList(ctx, ctx.mia);
      await insertIdea(ctx, listId, {
        title: "Pattini a rotelle",
        occasion: "christmas",
      });
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await ctx.nest.signIn(page, baseURL, "Ugo");
      await page.goto(`${listPath(ctx.mia)}?occasione=natale`);
      const sheet = await openShare(page, "Mia");
      await copyLinkButton(sheet).click();
      await expect(toastWith(page, "Link copiato.")).toBeVisible();
      await expect(sheet).toBeVisible();
      expect(await activeLinksOf(ctx)).toHaveLength(1);
    });
  });

  test("CA-6 errore: eliminazione fallita nel foglio, il toast d'errore resta visibile", async ({
    page,
    baseURL,
    casa,
  }) => {
    const failed =
      "Non siamo riusciti a eliminare. Riprova tra qualche secondo.";
    const inserted = await casa.users["Marco"]!.client.from(
      "shopping_items",
    ).insert({ name: "Latte" });
    expect(inserted.error).toBeNull();
    await openCasaPage(page, baseURL, casa, "Marco", "/casa/spesa");
    const edit = thingSheet(page, "edit");
    const name = page.getByRole("button", {
      name: "Modifica: Latte",
      exact: true,
    });
    await expect(async () => {
      await name.click();
      await expect(edit.dialog).toBeVisible({ timeout: 2000 });
    }).toPass();
    await page.route(
      (url) => url.pathname.endsWith("/rest/v1/shopping_items"),
      async (route) => {
        if (route.request().method() !== "DELETE") return route.fallback();
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({ code: "XX000", message: "fake failure" }),
        });
      },
    );
    await edit.button("Elimina dalla spesa").click();
    const confirm = confirmOf(page, "Latte");
    await confirm
      .getByRole("button", { name: "Elimina dalla spesa", exact: true })
      .click();
    await expect(toast(page)).toHaveText(failed);
    await expect(toast(page)).toBeVisible();
    await expect(confirm).toBeVisible();
    expect(await shoppingOf(casa, "Marco")).toHaveLength(1);
  });
});
