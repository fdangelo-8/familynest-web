import { expect, test, type Page, type Response } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { hasTestUser, signInAs } from "../fixtures/visual-login";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import {
  FIXED_NOW,
  baseURL,
  failWrites,
  fakeDeletion,
  freezePasswordDate,
  openProfile,
  shoot,
  throwawayWithNest,
  waitForHydratedRows,
} from "../fixtures/profilo-visuale";
import { statusMessages } from "../fixtures/status";

// PR #235 (#38): references of «Il tuo profilo» (/profilo) at 390 and 1280 px,
// for every state of the specification (v2 and v2.1): normal, loading, the three
// choice sheets, the saved choices, the errors of colour / preference / file,
// the «I tuoi dati» wait and toast, the «Esci» and «Elimina l'account» dialogs
// (all three texts, errors, FN003) and the notice on /accesso.
// The whole-page error cannot be provoked from the browser (the database reads
// happen on the server): checked by hand, no reference.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
  acceptDownloads: true,
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

type Key = "A" | "B" | "B2";
async function signIn(page: Page, key: Key) {
  const ok =
    hasTestUser(key as "A") &&
    (await signInAs(page.context(), baseURL(), key as "A"));
  test.skip(!ok, `Utente di prova ${key} non disponibile`);
}

/** The first colour that is not chosen and not taken by someone else. */
const freeColor = (page: Page) =>
  page.locator('[role="radio"][aria-checked="false"]:not([disabled])').first();

/** The alerts of the page (the route announcer of Next is a `role="alert"` too). */
const alerts = (page: Page) =>
  page.locator('[role="alert"]:not(#__next-route-announcer__)');

const dialog = (page: Page) => page.getByRole("alertdialog");

/** «Esci» on the phone, «Esci da questo computer» on a computer. */
const signOutRow = (page: Page) =>
  page.getByRole("button", { name: /^Esci( da questo computer)?$/ });

/** Opens a sheet by the name of its action and waits for the end of the slide. */
async function openSheet(page: Page, action: string, title: string) {
  await page.getByRole("button", { name: action, exact: true }).click();
  await expect(page.getByRole("dialog", { name: title })).toBeVisible();
  await waitForAnimationsToEnd(page);
}

test.describe("utenti del seed", () => {
  test("#38: normale (Marco)", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await expect(page.getByText("Nessuno collegato")).toBeVisible();
    await shoot(page, "profilo-normale.png");
  });

  test("#550: normale, scuro (Marco)", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await expect(page.getByText("Nessuno collegato")).toBeVisible();
    await shoot(page, "profilo-normale-scuro.png");
  });

  test("#38: caricamento (scheletro)", async ({ page }) => {
    await signIn(page, "A");
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    // Only the real navigation is held; the prefetch of the link goes on.
    await page.route(/\/profilo(\?|$)/, async (route) => {
      if (!route.request().headers()["next-router-prefetch"]) await gate;
      await route.continue();
    });
    // The router asks twice: first the tree of the route (segment `/_tree`),
    // then the data of the segments, with the skeleton of the profile.
    const isPrefetch = (r: Response) =>
      /\/profilo(\?|$)/.test(r.url()) &&
      !!r.request().headers()["next-router-prefetch"];
    const isTree = (r: Response) =>
      r.request().headers()["next-router-segment-prefetch"] === "/_tree";
    const prefetched = Promise.all([
      page.waitForResponse((r) => isPrefetch(r) && isTree(r)),
      page.waitForResponse((r) => isPrefetch(r) && !isTree(r)),
    ]);
    await page.goto("/nest");
    const own = page.getByRole("main").getByRole("link", { name: /\sTu$/ });
    await expect(own).toBeVisible();
    await page.waitForLoadState("load");
    // Both requests: the router must have the skeleton of the profile before
    // the click. Clicking after the first one only, the router shows the
    // generic skeleton of the frame (844 px, not 918) and the profile one
    // never replaces it (#886). The body of the second one stays open: do not
    // wait for its end.
    await prefetched;
    await own.click();
    await expect(page.getByText("Caricamento in corso")).toBeAttached();
    // The generic skeleton has the same hidden text: shoot only when the
    // skeleton of the profile (it has the two exit rows) is on the page.
    await expect(
      page.getByText("Elimina l'account", { exact: true }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await shoot(page, "profilo-caricamento.png");
    release();
    await expect(
      page.getByRole("heading", { level: 1, name: "Marco D'Angelo" }),
    ).toBeVisible();
  });

  test("#550: foglio «Il tuo nome»", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await openSheet(page, "Modifica Nome", "Il tuo nome");
    await shoot(page, "profilo-foglio-nome.png", false);
  });

  test("#550: foglio «Il tuo nome», nome vuoto", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await openSheet(page, "Modifica Nome", "Il tuo nome");
    await page.getByRole("textbox", { name: "Nome" }).fill("");
    await page.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(page.getByText("Scrivi il tuo nome.")).toBeVisible();
    await shoot(page, "profilo-foglio-nome-vuoto.png", false);
  });

  test("#550: foglio «Il tuo colore»", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await openSheet(page, "Cambia Colore", "Il tuo colore");
    await shoot(page, "profilo-foglio-colore.png", false);
  });

  test("#38: dialogo «Esci»", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await signOutRow(page).click();
    await expect(dialog(page)).toContainText("Uscire da FamilyNest?");
    await waitForAnimationsToEnd(page);
    await shoot(page, "profilo-dialogo-esci.png", false);
  });

  test("#38: dialogo «Esci», non riuscito", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await page.route("**/auth/signout", (route) => route.abort("failed"));
    await signOutRow(page).click();
    await dialog(page).getByRole("button", { name: "Esci" }).click();
    await expect(dialog(page)).toContainText(
      "Non siamo riusciti a farti uscire. Controlla la connessione e riprova.",
    );
    await shoot(page, "profilo-dialogo-esci-errore.png", false);
  });

  test("#38: dialogo «Elimina l'account», ultimo adulto (Marco)", async ({
    page,
  }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await page.getByRole("button", { name: "Elimina l'account" }).click();
    await expect(dialog(page)).toContainText(
      "Perderai impegni, liste e impostazioni. Non si può annullare.",
    );
    await expect(
      dialog(page).getByRole("button", { name: "Esci e cancella la casa" }),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "profilo-dialogo-elimina-ultimo.png", false);
  });

  test("#38: dialogo «Elimina l'account», resta un altro adulto, nuovo amministratore (Giulia)", async ({
    page,
  }) => {
    await signIn(page, "B");
    await openProfile(page);
    await page.getByRole("button", { name: "Elimina l'account" }).click();
    await expect(dialog(page)).toContainText("resterà a");
    await expect(dialog(page)).toContainText("da ora la gestirà");
    await waitForAnimationsToEnd(page);
    await shoot(page, "profilo-dialogo-elimina-resta-admin.png", false);
  });

  test("#38: dialogo «Elimina l'account», resta un altro adulto (Paolo)", async ({
    page,
  }) => {
    await signIn(page, "B2");
    await openProfile(page);
    await page.getByRole("button", { name: "Elimina l'account" }).click();
    await expect(dialog(page)).toContainText("resterà a");
    await expect(dialog(page)).not.toContainText("da ora la gestirà");
    await waitForAnimationsToEnd(page);
    await shoot(page, "profilo-dialogo-elimina-resta.png", false);
  });

  test("#38: dialogo «Elimina l'account», errore del server", async ({
    page,
  }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await fakeDeletion(page, "server");
    await page.getByRole("button", { name: "Elimina l'account" }).click();
    await dialog(page)
      .getByRole("button", { name: "Esci e cancella la casa" })
      .click();
    await expect(dialog(page)).toContainText(
      "Non siamo riusciti a eliminare l'account per un problema nostro. Non è cambiato niente: riprova tra qualche minuto.",
    );
    await shoot(page, "profilo-dialogo-elimina-errore-server.png", false);
  });

  test("#38: dialogo «Elimina l'account», errore di rete", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await fakeDeletion(page, "network");
    await page.getByRole("button", { name: "Elimina l'account" }).click();
    await dialog(page)
      .getByRole("button", { name: "Esci e cancella la casa" })
      .click();
    await expect(dialog(page)).toContainText(
      "Non siamo riusciti a eliminare l'account. Controlla la connessione e riprova.",
    );
    await shoot(page, "profilo-dialogo-elimina-errore-rete.png", false);
  });

  test("#38: FN003, il dialogo si riapre con il testo nuovo (Giulia)", async ({
    page,
  }) => {
    await signIn(page, "B");
    await openProfile(page);
    // While the dialog is open the others left: Giulia is now the last adult.
    await fakeDeletion(page, {
      outlook: {
        isLastAdultWithAccount: true,
        remainingNames: [],
        newAdministratorName: null,
      },
    });
    await page.getByRole("button", { name: "Elimina l'account" }).click();
    await dialog(page)
      .getByRole("button", { name: "Elimina l'account" })
      .click();
    await expect(
      dialog(page).getByRole("button", { name: "Esci e cancella la casa" }),
    ).toBeVisible();
    await expect(dialog(page)).toContainText(
      "Perderai impegni, liste e impostazioni. Non si può annullare.",
    );
    await expect(
      dialog(page).getByRole("button", { name: "Annulla" }),
    ).toBeFocused();
    await waitForAnimationsToEnd(page);
    await shoot(page, "profilo-dialogo-elimina-fn003.png", false);
  });

  test("#38: colore, salvataggio non riuscito (rete)", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await failWrites(page, "household_members", "network");
    await openSheet(page, "Cambia Colore", "Il tuo colore");
    await freeColor(page).click();
    await expect(alerts(page)).toContainText(
      "Non siamo riusciti a cambiare il colore. Controlla la connessione e riprova.",
    );
    await shoot(page, "profilo-colore-errore-rete.png", false);
  });

  test("#38: colore, salvataggio non riuscito (server)", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await failWrites(page, "household_members", "server");
    await openSheet(page, "Cambia Colore", "Il tuo colore");
    await freeColor(page).click();
    await expect(alerts(page)).toContainText(
      "Non siamo riusciti a cambiare il colore per un problema nostro. Riprova tra qualche minuto.",
    );
    await shoot(page, "profilo-colore-errore-server.png", false);
  });

  test("#38: colore preso nel frattempo", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await failWrites(page, "household_members", "taken");
    await openSheet(page, "Cambia Colore", "Il tuo colore");
    await freeColor(page).click();
    await expect(alerts(page)).toContainText(
      "Questo colore l'ha appena preso qualcun altro: scegline un altro.",
    );
    await shoot(page, "profilo-colore-preso.png", false);
  });

  test("#550: nome, salvataggio non riuscito (rete)", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await failWrites(page, "profiles", "network");
    await openSheet(page, "Modifica Nome", "Il tuo nome");
    await page.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(alerts(page)).toContainText(
      "Non siamo riusciti a salvare il nome. Controlla la connessione e riprova.",
    );
    await shoot(page, "profilo-nome-errore-rete.png", false);
  });

  test("#550: nome, salvataggio non riuscito (server)", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await failWrites(page, "profiles", "server");
    await openSheet(page, "Modifica Nome", "Il tuo nome");
    await page.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(alerts(page)).toContainText(
      "Non siamo riusciti a salvare il nome per un problema nostro. Riprova tra qualche minuto.",
    );
    await shoot(page, "profilo-nome-errore-server.png", false);
  });

  test("#38: «I tuoi dati» in preparazione", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/profilo/dati", async (route) => {
      await gate;
      await route.fulfill({ status: 500, json: { ok: false } });
    });
    const row = page.getByRole("button", { name: /^Esporta i miei dati/ });
    await row.click();
    await expect(row).toHaveAttribute("aria-busy", "true");
    await shoot(page, "profilo-dati-in-preparazione.png");
    release();
    await expect(alerts(page)).toBeVisible();
  });

  test("#38: «I tuoi dati», non riusciti (server)", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await page.route("**/profilo/dati", (route) =>
      route.fulfill({ status: 500, json: { ok: false } }),
    );
    await page.getByRole("button", { name: /^Esporta i miei dati/ }).click();
    await expect(alerts(page)).toContainText(
      "Non siamo riusciti a preparare i tuoi dati per un problema nostro. Riprova tra qualche minuto.",
    );
    await shoot(page, "profilo-dati-errore-server.png");
  });

  test("#38: «I tuoi dati», non riusciti (rete)", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    await page.route("**/profilo/dati", (route) => route.abort("failed"));
    await page.getByRole("button", { name: /^Esporta i miei dati/ }).click();
    await expect(alerts(page)).toContainText(
      "Non siamo riusciti a preparare i tuoi dati. Controlla la connessione e riprova.",
    );
    await shoot(page, "profilo-dati-errore-rete.png");
  });

  test("#38: «I tuoi dati» scaricati (toast)", async ({ page }) => {
    await signIn(page, "A");
    await openProfile(page, "Marco D'Angelo");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /^Esporta i miei dati/ }).click();
    // The server builds the name with the real date (the page clock does not
    // reach it), so accept any day.
    expect((await download).suggestedFilename()).toMatch(
      /^familynest-i-tuoi-dati-\d{4}-\d{2}-\d{2}\.json$/,
    );
    await expect(statusMessages(page)).toContainText(
      "Dati scaricati: trovi il file tra i download.",
    );
    await waitForAnimationsToEnd(page);
    await shoot(page, "profilo-dati-scaricati.png", false);
  });
});

test.describe("utenti usa e getta", () => {
  test.beforeEach(() => {
    test.skip(!throwawayConfigured(), throwawaySkipReason);
  });

  test("#550: nome e colore salvati", async ({ page }) => {
    const user = await throwawayWithNest(page);
    try {
      await openProfile(page, "Ilaria De Santis");
      await openSheet(page, "Cambia Colore", "Il tuo colore");
      await freeColor(page).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await openSheet(page, "Modifica Nome", "Il tuo nome");
      await page.getByRole("textbox", { name: "Nome" }).fill("Ilaria Rossi");
      await page.getByRole("button", { name: "Salva", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(
        page.getByRole("heading", { level: 1, name: "Ilaria Rossi" }),
      ).toBeVisible();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await shoot(page, "profilo-nome-colore-salvati.png");
    } finally {
      await user.remove();
    }
  });

  test("#38: nome e mail lunghi", async ({ page }) => {
    const user = await throwawayWithNest(page, "A".repeat(100));
    try {
      await openProfile(page);
      // The mail cannot be 254 characters long in the seed: written in the page.
      await waitForHydratedRows(page);
      await page.evaluate(() => {
        const mail = [...document.querySelectorAll(".riga-dato")]
          .find((row) => row.textContent?.startsWith("Mail"))
          ?.querySelector(".riga-dato__valore-testo");
        if (mail) mail.textContent = `${"lunga".repeat(48)}@esempio.test`;
      });
      await freezePasswordDate(page);
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot("profilo-testi-lunghi.png", {
        fullPage: true,
      });
      // Nothing leaves the column: no horizontal scroll.
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    } finally {
      await user.remove();
    }
  });
});

test.describe("accesso dopo l'eliminazione", () => {
  test("#38: avviso su /accesso?account=eliminato", async ({ page }) => {
    await page.goto("/accesso?account=eliminato");
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await expect(statusMessages(page)).toContainText(
      "Il tuo account è stato eliminato.",
    );
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("accesso-account-eliminato.png", {
      fullPage: true,
    });
  });
});
