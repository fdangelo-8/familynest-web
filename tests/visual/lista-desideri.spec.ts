import { expect, test, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";
import {
  CHILD,
  FIXED_NOW,
  LINK_EXPIRES_AT,
  answerListReads,
  answerPublicReads,
  openPublic,
  openWishlist,
  PINNED_SHARE_CODE,
  pinIdeaDates,
  pinLinkExpiry,
  pinShareCode,
  settle,
  shoot,
  tallWindow,
  wishNest,
  type WishNest,
} from "../fixtures/lista-desideri-visuale";

// PR #279 (#32 and #33): references of the wish list of a child
// (/figli/<id>/lista-desideri) and of the public page (/desideri/<code>) at 390
// and 1280 px (and 768 px for the main states): ideas, empty, all taken, the
// sheet «Condividi» in its states, the sheets of adding and editing, the
// dialogs, loading, errors, offline; public: normal, with photos, all taken,
// empty, link not active, error, loading, offline, the sheet «Lo regalo io» and
// the idea taken. Every date is counted from the pinned clock of the browser.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
});

test.describe("con un utente usa e getta", () => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);

  let user: ThrowawayUser | null = null;
  test.afterEach(async () => {
    await user?.remove();
    user = null;
  });

  async function parents(
    page: Page,
    options: Parameters<typeof wishNest>[1] = {},
    expiry: string | null = LINK_EXPIRES_AT,
  ): Promise<WishNest> {
    const nest = await wishNest(page, { login: true, ...options });
    user = nest.user;
    if (expiry) await pinLinkExpiry(page, expiry);
    await pinIdeaDates(page);
    await openWishlist(page, nest.childId);
    return nest;
  }

  async function addButton(page: Page) {
    const button = page.getByRole("button", { name: /^Aggiungi un'idea per / });
    await button.click();
    const dialog = page.getByRole("dialog", { name: "Nuova idea per Sofia" });
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    return dialog;
  }

  // ---- parents' page: the list ------------------------------------------

  test("#32: lista con idee, link attivo", async ({ page }) => {
    await parents(page, { share: "attivo" });
    await expect(page.getByText("Casco per la bici")).toBeVisible();
    await shoot(page, "lista-normale.png");
  });

  test("A15: lista con idee, tema scuro", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await parents(page, { share: "attivo" });
    await expect(page.getByText("Casco per la bici")).toBeVisible();
    await shoot(page, "lista-normale-scuro.png");
  });

  test("A15: lista vuota, tema scuro", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await parents(page, { ideas: "nessuna" });
    await expect(
      page.getByRole("heading", { name: "Ancora nessuna idea" }),
    ).toBeVisible();
    await shoot(page, "lista-vuota-scuro.png");
  });

  test("#32: lista con le foto del negozio", async ({ page }) => {
    await parents(page, { ideas: "mockup-con-foto", share: "attivo" });
    await shoot(page, "lista-con-foto.png");
  });

  test("#32: lista vuota", async ({ page }) => {
    await parents(page, { ideas: "nessuna" });
    await expect(
      page.getByRole("heading", { name: "Ancora nessuna idea" }),
    ).toBeVisible();
    await shoot(page, "lista-vuota.png");
  });

  test("#32: tutte le idee già prese", async ({ page }) => {
    await parents(page, { ideas: "tutte-prese", share: "attivo" });
    await expect(page.getByText("Prenotato").first()).toBeVisible();
    await shoot(page, "lista-tutte-prese.png");
  });

  // ---- the sheet «Condividi» (A15 part 4, #1013) -------------------------

  async function openShareSheet(page: Page) {
    await page
      .getByRole("button", { name: "Condividi la lista", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Condividi la lista di Sofia",
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS("opacity", "1");
    await waitForAnimationsToEnd(page);
    return dialog;
  }

  test("#1013: foglio «Condividi», link acceso", async ({ page }) => {
    await parents(page, { share: "attivo" });
    await openShareSheet(page);
    await shoot(page, "foglio-condividi-acceso.png", false);
  });

  test("#1013: foglio «Condividi», link spento", async ({ page }) => {
    await parents(page, { share: "mai" });
    await openShareSheet(page);
    await shoot(page, "foglio-condividi-spento.png", false);
  });

  test("#1013: foglio «Condividi», tema scuro", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await parents(page, { share: "attivo" });
    await openShareSheet(page);
    await shoot(page, "foglio-condividi-scuro.png", false);
  });

  test("#1013: foglio «Condividi», errore", async ({ page }) => {
    await parents(page, { share: "mai" });
    const dialog = await openShareSheet(page);
    await page.context().setOffline(true);
    await dialog.getByRole("switch", { name: "Link acceso" }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "foglio-condividi-errore.png", false);
  });

  test("#32: «Condividi», copia a mano", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: () => Promise.reject(new Error("no")) },
        configurable: true,
      });
    });
    // The code of the link is random: the picture shows the end of it.
    await pinShareCode(page);
    await parents(page, { share: "mai" });
    const sheet = await openShareSheet(page);
    await sheet
      .getByRole("button", { name: "Copia il link", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Il link della lista" });
    await expect(dialog).toBeVisible();
    const field = dialog.getByRole("textbox");
    await expect(field).toHaveValue(new RegExp(`${PINNED_SHARE_CODE}$`));
    // The sheet selects the address a moment after opening: wait for it.
    await expect
      .poll(() =>
        field.evaluate(
          (el: HTMLInputElement) =>
            el.selectionStart === 0 && el.selectionEnd === el.value.length,
        ),
      )
      .toBe(true);
    await expect(dialog).toHaveCSS("opacity", "1");
    await waitForAnimationsToEnd(page);
    await expect(dialog).toBeVisible();
    await shoot(page, "condividi-copia-a-mano.png");
  });

  // ---- sheets and dialogs ------------------------------------------------

  test("A15: foglio «Nuova idea»", async ({ page }) => {
    await parents(page, { share: "attivo" });
    await addButton(page);
    await shoot(page, "foglio-aggiungi.png", false);
  });

  test("A15: foglio «Nuova idea» con errore", async ({ page }) => {
    await parents(page, { share: "attivo" });
    const dialog = await addButton(page);
    await dialog.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(
      dialog.getByText("Scrivi che cosa vorrebbe Sofia."),
    ).toBeVisible();
    await shoot(page, "foglio-aggiungi-errore.png", false);
  });

  test("A15: foglio «Nuova idea» compilato", async ({ page }) => {
    await parents(page, { share: "attivo" });
    const dialog = await addButton(page);
    await dialog
      .getByLabel("Che cosa", { exact: true })
      .fill("Corso di pattinaggio");
    await dialog
      .getByLabel("Nota", { exact: true })
      .fill("lo chiede da un anno");
    await dialog.getByLabel("Solo per noi", { exact: true }).fill("n. 33");
    await dialog.getByLabel("Costa circa", { exact: true }).fill("45");
    await shoot(page, "foglio-aggiungi-compilato.png", false);
  });

  // ---- A15 part 3 (#1012): the page of an idea, the panel, the sheet «Modifica
  // l'idea» and the confirmation «Elimina l'idea» ---------------------------

  const isMobile = () => test.info().project.name === "mobile";

  async function ideaId(nest: WishNest, title: string): Promise<string> {
    const { data, error } = await nest.user.admin
      .from("wishlist_items")
      .select("id")
      .eq("household_id", nest.householdId)
      .eq("title", title)
      .single();
    if (error || !data) throw new Error("Idea di prova non trovata");
    return data.id;
  }

  /** Opens the page of an idea (390 px) or its panel over the list (1280 px). */
  async function openIdea(
    page: Page,
    title: string,
    options: Parameters<typeof wishNest>[1] = { share: "attivo" },
  ): Promise<WishNest> {
    const nest = await wishNest(page, { login: true, ...options });
    user = nest.user;
    await pinLinkExpiry(page, LINK_EXPIRES_AT);
    await pinIdeaDates(page);
    const id = await ideaId(nest, title);
    await expect(async () => {
      await page.goto(`/figli/${nest.childId}/lista-desideri/${id}`);
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    await settle(page);
    await waitForAnimationsToEnd(page);
    return nest;
  }

  async function editSheet(page: Page) {
    await page.getByRole("button", { name: "Modifica", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Modifica l'idea" });
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    return dialog;
  }

  test("A15: pagina dell'idea libera (390) e pannello (1280)", async ({
    page,
  }) => {
    await openIdea(page, "Diario segreto con lucchetto");
    if (!isMobile()) {
      // The side bar and the panel are as high as the window (they stay in
      // place when the page scrolls): the window is as high as the page, so the
      // full-page picture shows them all the way down, as in board 02.
      const height = await page.evaluate(
        () => document.documentElement.scrollHeight,
      );
      await page.setViewportSize({ width: 1280, height });
      await settle(page);
    }
    await shoot(page, isMobile() ? "idea-libera.png" : "idea-pannello.png");
  });

  test("A15: pagina dell'idea prenotata", async ({ page }) => {
    await tallWindow(page);
    await openIdea(page, "Casco per la bici");
    await expect(page.getByText(/^Prenotato da /)).toBeVisible();
    await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
    await shoot(page, "idea-prenotata.png");
  });

  test("A15: pagina dell'idea, caricamento (scheletro)", async ({ page }) => {
    await tallWindow(page);
    const nest = await wishNest(page, { login: true, share: "attivo" });
    user = nest.user;
    await pinLinkExpiry(page, LINK_EXPIRES_AT);
    const id = await ideaId(nest, "Diario segreto con lucchetto");
    let release: () => void = () => {};
    const hold = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/rest/v1/wishlist_items?*", async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      await hold;
      return route.fallback();
    });
    // The held route also holds the counts of the left column, which the panel
    // hides at 1280 px (#1039): ask for the skeleton of the idea, and on a
    // computer for the one in the panel (the server draws the phone).
    const skeleton = (
      isMobile() ? page : page.getByTestId("idea-pannello")
    ).locator(".idea-desideri__scheletro");
    try {
      await page.goto(`/figli/${nest.childId}/lista-desideri/${id}`);
      await expect(skeleton.filter({ visible: true })).toBeVisible();
      if (!isMobile()) {
        // The list next to the panel is not held: it is part of the picture.
        await expect(
          page.getByRole("button", {
            name: "Condividi la lista",
            exact: true,
          }),
        ).toBeVisible();
      }
      await page.evaluate(() => document.fonts.ready);
      await shoot(page, "idea-caricamento.png");
    } finally {
      release();
    }
    await expect(
      page.getByRole("heading", {
        name: "Diario segreto con lucchetto",
        exact: true,
      }),
    ).toBeVisible();
    await expect(skeleton).toHaveCount(0);
  });

  test("A15: pagina dell'idea, errore di lettura", async ({ page }) => {
    await tallWindow(page);
    const nest = await wishNest(page, { login: true, share: "attivo" });
    user = nest.user;
    await pinLinkExpiry(page, LINK_EXPIRES_AT);
    const id = await ideaId(nest, "Diario segreto con lucchetto");
    await page.route("**/rest/v1/wishlist_items?*", async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      return route.fulfill({
        status: 500,
        headers: { "access-control-allow-origin": "*" },
        contentType: "application/json",
        body: JSON.stringify({ message: "boom" }),
      });
    });
    await page.goto(`/figli/${nest.childId}/lista-desideri/${id}`);
    await expect(
      page.getByRole("heading", { name: "L'idea non si è caricata" }),
    ).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    await shoot(page, "idea-errore.png");
  });

  test("A15: foglio «Modifica l'idea»", async ({ page }) => {
    await openIdea(page, "Diario segreto con lucchetto");
    await editSheet(page);
    await shoot(page, "foglio-modifica.png", false);
  });

  test("A15: foglio «Modifica l'idea» con errore", async ({ page }) => {
    await openIdea(page, "Diario segreto con lucchetto");
    const dialog = await editSheet(page);
    await dialog.getByLabel("Che cosa", { exact: true }).fill("");
    await dialog.getByRole("button", { name: "Salva", exact: true }).click();
    await expect(
      dialog.getByText("Scrivi che cosa vorrebbe Sofia."),
    ).toBeVisible();
    await shoot(page, "foglio-modifica-errore.png", false);
  });

  test("A15: conferma «Elimina l'idea» di un'idea prenotata", async ({
    page,
  }) => {
    await openIdea(page, "Casco per la bici");
    const remove = isMobile()
      ? page.getByRole("button", { name: "Elimina l'idea", exact: true })
      : page.getByRole("button", { name: "Elimina", exact: true });
    await remove.click();
    await expect(
      page.getByRole("alertdialog", { name: "Eliminare «Casco per la bici»?" }),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "idea-elimina-conferma.png", false);
  });

  // ---- loading, errors, offline ------------------------------------------

  test("#32: caricamento (scheletro)", async ({ page }) => {
    const nest = await wishNest(page, { login: true, share: "attivo" });
    user = nest.user;
    let release: () => void = () => {};
    const hold = new Promise<void>((resolve) => (release = resolve));
    await answerListReads(page, { hold });
    try {
      const asked = page.waitForRequest(
        (r) => /\/rest\/v1\/wishlists/.test(r.url()) && r.method() === "GET",
      );
      await page.goto(`/figli/${nest.childId}/lista-desideri`);
      await asked;
      // The route's loading screen and the page's own skeleton can both carry
      // the label for a moment while one hands over to the other: ask that
      // the label is there, not that it is there once.
      await expect(
        page.getByText("Caricamento in corso").first(),
      ).toBeAttached();
      await page.evaluate(() => document.fonts.ready);
      await shoot(page, "lista-caricamento.png");
    } finally {
      release();
    }
    await expect(
      page.getByRole("button", { name: `Aggiungi un'idea per ${CHILD}` }),
    ).toBeVisible();
  });

  test("#32: errore della pagina", async ({ page }) => {
    const nest = await wishNest(page, { login: true });
    user = nest.user;
    await answerListReads(page, "error");
    await expect(async () => {
      await page.goto(`/figli/${nest.childId}/lista-desideri`);
      await expect(
        page.getByRole("heading", { name: "Le liste non si sono caricate" }),
      ).toBeVisible({ timeout: 15_000 });
    }).toPass({ timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
    await shoot(page, "lista-errore.png");
  });

  test("#32: offline con la pagina aperta", async ({ page }) => {
    await parents(page, { share: "attivo" });
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.getByText(/^Sei offline\./)).toBeVisible();
    await shoot(page, "lista-offline.png");
  });

  // ---- 768 px --------------------------------------------------------------

  test("#32: lista a 768 px", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 768, height: 1024 });
    await parents(page, { share: "attivo" });
    await shoot(page, "lista-768.png");
  });

  test("#32: lista vuota a 768 px", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 768, height: 1024 });
    await parents(page, { ideas: "nessuna" });
    await shoot(page, "lista-vuota-768.png");
  });

  test("#32: foglio «Aggiungi un'idea» a 768 px", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 768, height: 1024 });
    await parents(page, { share: "attivo" });
    await addButton(page);
    await shoot(page, "foglio-aggiungi-768.png", false);
  });

  // ---- public page --------------------------------------------------------

  async function publicPage(
    page: Page,
    options: Parameters<typeof wishNest>[1] = {},
  ): Promise<WishNest> {
    const nest = await wishNest(page, { share: "attivo", ...options });
    user = nest.user;
    await openPublic(page, nest.code!);
    return nest;
  }

  test("#33: pagina pubblica, normale", async ({ page }) => {
    await publicPage(page);
    await shoot(page, "pubblica-normale.png");
  });

  // #548 D2 (grafica §7): a Christmas link changes only the texts.
  async function christmasPage(page: Page) {
    const nest = await wishNest(page, {
      share: "attivo",
      occasion: "christmas",
    });
    user = nest.user;
    await openPublic(page, nest.code!, `Il Natale di ${CHILD}`);
  }

  test("#548: pagina pubblica, link di Natale", async ({ page }) => {
    await christmasPage(page);
    await shoot(page, "pubblica-natale.png");
  });

  test("#548: foglio «Lo regalo io», link di Natale", async ({ page }) => {
    await christmasPage(page);
    await page
      .getByRole("button", { name: /^Lo regalo io/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/30 giorni dopo Natale\./)).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "pubblica-natale-foglio.png", false);
  });

  test("#33: pagina pubblica, con le foto", async ({ page }) => {
    await publicPage(page, { ideas: "mockup-con-foto" });
    await shoot(page, "pubblica-con-foto.png");
  });

  test("#33: pagina pubblica, tutto preso", async ({ page }) => {
    await publicPage(page, { ideas: "tutte-prese" });
    await shoot(page, "pubblica-tutto-preso.png");
  });

  test("#33: pagina pubblica, senza idee", async ({ page }) => {
    const nest = await wishNest(page, { share: "attivo" });
    user = nest.user;
    const removed = await nest.user.admin
      .from("wishlist_items")
      .delete()
      .eq("household_id", nest.householdId);
    expect(removed.error).toBeNull();
    await openPublic(page, nest.code!);
    await expect(
      page.getByText("Ancora nessuna idea").locator("visible=true"),
    ).toBeVisible();
    await shoot(page, "pubblica-vuota.png");
  });

  test("#33: pagina pubblica, link non attivo", async ({ page }) => {
    const nest = await wishNest(page, { share: "disattivato" });
    user = nest.user;
    await page.goto(`/desideri/${nest.code}`);
    await expect(
      page.getByRole("heading", { name: "Questa lista non è più attiva" }),
    ).toBeVisible();
    await settle(page);
    await shoot(page, "pubblica-non-attiva.png");
  });

  test("#33: pagina pubblica, errore di caricamento", async ({ page }) => {
    const nest = await wishNest(page, { share: "attivo" });
    user = nest.user;
    await answerPublicReads(page, "error");
    await page.goto(`/desideri/${nest.code}`);
    await expect(
      page.getByRole("heading", { name: "Questa pagina non si è caricata" }),
    ).toBeVisible();
    await settle(page);
    await shoot(page, "pubblica-errore.png");
  });

  test("#33: pagina pubblica, caricamento (scheletro)", async ({ page }) => {
    const nest = await wishNest(page, { share: "attivo" });
    user = nest.user;
    let release: () => void = () => {};
    const hold = new Promise<void>((resolve) => (release = resolve));
    await answerPublicReads(page, { hold });
    try {
      const asked = page.waitForRequest((r) =>
        /\/rest\/v1\/rpc\/get_public_wishlist$/.test(r.url()),
      );
      await page.goto(`/desideri/${nest.code}`);
      await asked;
      await expect(
        page.getByText("Caricamento in corso").first(),
      ).toBeAttached();
      await page.evaluate(() => document.fonts.ready);
      await shoot(page, "pubblica-caricamento.png");
    } finally {
      release();
    }
  });

  test("#33: pagina pubblica, offline con la pagina aperta", async ({
    page,
  }) => {
    await publicPage(page);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Sei offline" })
        .locator("visible=true"),
    ).toContainText("Sei offline. Per segnare un regalo serve la connessione.");
    await shoot(page, "pubblica-offline.png");
  });

  test("#33: foglio «Lo regalo io»", async ({ page }) => {
    await publicPage(page);
    await page
      .getByRole("button", { name: /^Lo regalo io/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "pubblica-foglio.png", false);
  });

  test("#33: foglio «Lo regalo io» con errore", async ({ page }) => {
    await publicPage(page);
    await page
      .getByRole("button", { name: /^Lo regalo io/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Lo regalo io" }).click();
    await expect(
      dialog.getByText(
        "Scrivi il tuo nome, così gli adulti di casa sanno chi lo regala.",
      ),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "pubblica-foglio-errore.png", false);
  });

  test("#33: regalo segnato («Lo regali tu»)", async ({ page }) => {
    await publicPage(page);
    await page
      .getByRole("button", { name: /^Lo regalo io/ })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Come ti chiami?").fill("Nonno Piero");
    await dialog.getByRole("button", { name: "Lo regalo io" }).click();
    await expect(page.getByText("Segnato a tuo nome.")).toBeVisible();
    await expect(
      page.getByText("Lo regali tu").locator("visible=true"),
    ).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "pubblica-regalo-segnato.png");
  });

  test("#33: pagina pubblica a 768 px", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 768, height: 1024 });
    await publicPage(page);
    await shoot(page, "pubblica-normale-768.png");
  });

  test("#33: pagina pubblica non attiva a 768 px", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 768, height: 1024 });
    const nest = await wishNest(page, { share: "disattivato" });
    user = nest.user;
    await page.goto(`/desideri/${nest.code}`);
    await expect(
      page.getByRole("heading", { name: "Questa lista non è più attiva" }),
    ).toBeVisible();
    await settle(page);
    await shoot(page, "pubblica-non-attiva-768.png");
  });

  test("#33: foglio «Lo regalo io» a 768 px", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 768, height: 1024 });
    await publicPage(page);
    await page
      .getByRole("button", { name: /^Lo regalo io/ })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "pubblica-foglio-768.png", false);
  });

  // #702: 900 px (narrow layout, sheet as a centred window) and dark theme.
  test("#702: pagina pubblica a 900 px", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 900, height: 1000 });
    await publicPage(page);
    await shoot(page, "pubblica-normale-900.png");
  });

  test("#702: foglio «Lo regalo io» a 900 px", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "una sola volta");
    await page.setViewportSize({ width: 900, height: 1000 });
    await publicPage(page);
    await page
      .getByRole("button", { name: /^Lo regalo io/ })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "pubblica-foglio-900.png", false);
  });

  test("#702: pagina pubblica, tema scuro", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await publicPage(page);
    await shoot(page, "pubblica-normale-scuro.png");
  });

  test("#702: foglio «Lo regalo io», tema scuro", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await publicPage(page);
    await page
      .getByRole("button", { name: /^Lo regalo io/ })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await waitForAnimationsToEnd(page);
    await shoot(page, "pubblica-foglio-scuro.png", false);
  });
});
