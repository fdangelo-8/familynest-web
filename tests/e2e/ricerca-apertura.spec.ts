import { createEvent } from "../fixtures/impegni";
import { waitHydrated } from "../fixtures/profilo";
import {
  T,
  expect,
  expectReady,
  field,
  isMobile,
  openSearch,
  palette,
  recordSearch,
  ringOf,
  surface,
  test,
  typeSearch,
  filters,
  pressedChips,
  chipTexts,
} from "../fixtures/ricerca";

// Ricerca (#40): how it opens, the normal state and the field (CA-1 ... CA-13, CA-61).
// Data: a throwaway Nest per test; dates relative to T, a Tuesday (fixtures/ricerca.ts).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const MAIN_NAV = { name: "Navigazione principale" };
// The field «Cerca» of the computer bar (F5 #506); the shortcut is «/».
const LENS_DESKTOP = "Cerca";

test.describe("accesso e apertura", () => {
  test("CA-1: senza sessione /ricerca porta a /accesso", async ({ page }) => {
    await page.goto("/ricerca");
    await expect(page).toHaveURL(/\/accesso$/);
  });

  test("CA-2: da /calendario la lente apre la pagina: titolo, campo vuoto con il fuoco, h1 nascosto, «Indietro» e nessuna barra di navigazione", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(!isMobile(), "La pagina intera c'è solo su mobile (390 px)");
    await nest.signIn(page, baseURL, "Marco");
    await page.goto("/calendario");
    const lens = page.getByRole("link", {
      name: "Cerca",
      exact: true,
    });
    await waitHydrated(lens);
    await lens.click();

    await expect(page).toHaveURL(/\/ricerca$/);
    await expect(page).toHaveTitle("FamilyNest · Ricerca");
    await expectReady(page);
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue("");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(
      page.getByRole("heading", { level: 1, name: "Cerca in casa" }),
    ).toHaveCount(1);
    await expect(page.getByRole("navigation", MAIN_NAV)).toHaveCount(0);
    // #544: the header holds only the arrow «Indietro».
    await expect(page.locator("header.testata")).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: "Indietro", exact: true }),
    ).toHaveCount(1);
    for (const name of ["Notifiche", "Cerca", "Annulla"]) {
      await expect(
        page.getByRole("link", { name, exact: true }),
        name,
      ).toHaveCount(0);
    }
  });

  test("CA-3: su mobile la lente c'è in Oggi, Casa, Calendario mese e Spazi; non in Nest e dettaglio impegno", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(!isMobile(), "La lente nella barra c'è solo su mobile (390 px)");
    const eventId = await createEvent(nest, "Marco", {
      title: "Riunione di classe",
      day: T,
      from: "17:00",
      to: "18:00",
      members: ["Sofia"],
    });
    await nest.signIn(page, baseURL, "Marco");
    const lens = page.getByRole("link", {
      name: "Cerca",
      exact: true,
    });
    const without = ["/nest", `/impegni/${eventId}`];
    for (const path of without) {
      await page.goto(path);
      await expect(page.getByRole("main"), path).toBeVisible();
      await expect(lens, path).toHaveCount(0);
    }
    const withLens = [
      "/oggi",
      "/casa/spesa",
      "/casa/da-fare",
      "/casa/scadenze",
      "/calendario/mese",
      "/spazi",
    ];
    for (const path of withLens) {
      await page.goto(path);
      await expect(lens, path).toBeVisible();
    }
  });

  test("CA-4: su desktop «/» apre il dialogo modale con il fuoco nel campo e «Calendario» resta attivo", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(isMobile(), "La palette c'è solo su desktop (1280 px)");
    await nest.signIn(page, baseURL, "Marco");
    await page.goto("/calendario");
    await expect(async () => {
      await page.keyboard.press("/");
      await expect(palette(page)).toBeVisible({ timeout: 1500 });
    }).toPass();
    await expect(palette(page)).toHaveAttribute("aria-modal", "true");
    await expect(field(page)).toBeFocused();
    await expect(page).toHaveURL(/\/ricerca$/);
    await expect(
      page
        .getByRole("navigation", MAIN_NAV)
        .getByRole("link", { name: "Calendario" }),
    ).toHaveAttribute("aria-current", /^(page|true)$/);
  });

  test("CA-5: su desktop Esc chiude il dialogo (non svuota il campo), l'indirizzo torna e il fuoco va alla lente", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(isMobile(), "La palette c'è solo su desktop (1280 px)");
    await nest.signIn(page, baseURL, "Marco");
    await page.goto("/casa/spesa");
    const lens = page.getByRole("link", { name: LENS_DESKTOP, exact: true });
    await waitHydrated(lens);
    await lens.click();
    await expect(palette(page)).toBeVisible();
    await expect(field(page)).toBeFocused();
    await typeSearch(page, "nuoto");
    await page.keyboard.press("Escape");

    await expect(palette(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/casa\/spesa$/);
    await expect(lens).toBeFocused();
  });

  test("CA-6: su desktop /ricerca aperto a mano è il dialogo sopra Oggi; Esc porta a /oggi", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(isMobile(), "La palette c'è solo su desktop (1280 px)");
    await openSearch(page, baseURL, nest);
    await expect(palette(page)).toBeVisible();
    // F5 (#506, §2): the row of `/ricerca` lights no entry (it used to light Oggi).
    await expect(
      page.getByRole("navigation", MAIN_NAV).locator("[aria-current]"),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(palette(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/oggi$/);
  });

  test("CA-7: con il dialogo aperto Control+K e Meta+K non lo chiudono né lo riaprono: il testo resta", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(isMobile(), "La palette c'è solo su desktop (1280 px)");
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "nuoto");
    const input = field(page);
    await input.press("Control+k");
    await input.press("Meta+k");
    await expect(palette(page)).toBeVisible();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("nuoto");
    await expect(page).toHaveURL(/\/ricerca$/);
  });

  test("CA-8: su mobile «Indietro» torna alla pagina di partenza; aperta a mano porta a /oggi, anche con Esc", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(!isMobile(), "La freccia «Indietro» c'è solo su mobile (390 px)");
    await nest.signIn(page, baseURL, "Marco");
    await page.goto("/casa/da-fare");
    const lens = page.getByRole("link", {
      name: "Cerca",
      exact: true,
    });
    await waitHydrated(lens);
    await lens.click();
    await expect(page).toHaveURL(/\/ricerca$/);
    await expectReady(page);
    await page.getByRole("link", { name: "Indietro", exact: true }).click();
    await expect(page).toHaveURL(/\/casa\/da-fare$/);

    await page.goto("/ricerca");
    await expectReady(page);
    await page.getByRole("link", { name: "Indietro", exact: true }).click();
    await expect(page).toHaveURL(/\/oggi$/);

    await page.goto("/ricerca");
    await expectReady(page);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/oggi$/);
  });
});

test.describe("stato normale", () => {
  test("CA-9: su mobile a campo vuoto: chip dei filtri senza numeri e la riga dei 3 mesi; niente Persone né Prova a cercare (#544 CA-1)", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(!isMobile(), "I chip ci sono solo su mobile");
    await openSearch(page, baseURL, nest);
    await expect
      .poll(() => chipTexts(page))
      .toEqual(["Tutto", "Impegni", "Spesa", "Da fare", "Scadenze"]);
    await expect.poll(() => pressedChips(page)).toEqual(["Tutto"]);
    const chips = filters(page).getByRole("button");
    await expect(chips.first()).toHaveAttribute("aria-pressed", "true");
    for (const index of [1, 2, 3, 4]) {
      await expect(chips.nth(index)).toHaveAttribute("aria-pressed", "false");
    }
    await expect(surface(page)).toContainText("Cerchi negli ultimi 3 mesi.");
    await expect(page.getByTestId("ricerca-recenti")).toHaveCount(0);
    for (const gone of ["Persone", "Prova a cercare", "Annulla"]) {
      await expect(surface(page).getByText(gone), gone).toHaveCount(0);
    }
  });

  test("CA-10: su desktop a campo vuoto non ci sono chip dei filtri né esempi; c'è la riga dei 3 mesi", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(isMobile(), "La palette c'è solo su desktop (1280 px)");
    await openSearch(page, baseURL, nest);
    await expect(
      palette(page).getByText("Cerchi negli ultimi 3 mesi."),
    ).toBeVisible();
    await expect(page.getByTestId("ricerca-filtri")).toHaveCount(0);
    await expect(palette(page).getByText("Prova a cercare")).toHaveCount(0);
    await expect(palette(page).getByText("Persone")).toHaveCount(0);
  });

  test("CA-11: il nome di una persona fa trovare il gruppo «Persone», mai gli animali (#544 CA-15, CA-16)", async ({
    page,
    baseURL,
    nest,
  }) => {
    await openSearch(page, baseURL, nest);
    await typeSearch(page, "sof");
    const people = page.getByTestId("ricerca-gruppo-person");
    await expect(people.locator(".riga-lista__titolo")).toHaveText(["Sofia"]);
    await expect(people.locator("a")).toHaveAttribute(
      "href",
      `/figli/${nest.members["Sofia"]}`,
    );

    // «Biscotto» is the pet of the Nest: no row for him.
    await typeSearch(page, "biscot");
    await expect(page.getByTestId("ricerca-vuoto")).toBeVisible();
    await expect(people).toHaveCount(0);

    await typeSearch(page, "laur");
    await expect(people.locator(".riga-lista__titolo")).toHaveText(["Laura"]);
    await expect(people.locator("a")).toHaveAttribute("href", "/nest");
  });

  test("CA-12: con un solo carattere non parte nessuna richiesta e restano i chip e la riga dei 3 mesi", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(!isMobile(), "I chip ci sono solo su mobile");
    await openSearch(page, baseURL, nest);
    const search = recordSearch(page);
    await typeSearch(page, "n");
    // The clock is installed by openSearch: this moves it past the 250 ms of the wait.
    await page.clock.runFor(2000);
    await expect(filters(page)).toBeVisible();
    await expect(surface(page)).toContainText("Cerchi negli ultimi 3 mesi.");
    await expect(page.getByTestId("ricerca-caricamento")).toHaveCount(0);
    expect(search.calls).toEqual([]);
  });

  test("CA-6 (#544): «Cancella il testo» c'è solo con del testo, svuota il campo e il fuoco resta lì", async ({
    page,
    baseURL,
    nest,
  }) => {
    test.skip(!isMobile(), "La ⓧ c'è solo sul telefono");
    await openSearch(page, baseURL, nest);
    const clear = page.getByRole("button", { name: "Cancella il testo" });
    await expect(clear).toHaveCount(0);
    await typeSearch(page, "nuoto");
    await clear.click();
    await expect(field(page)).toHaveValue("");
    await expect(field(page)).toBeFocused();
    await expect(clear).toHaveCount(0);
  });

  test("CA-13: il campo accetta al massimo 100 caratteri", async ({
    page,
    baseURL,
    nest,
  }) => {
    await openSearch(page, baseURL, nest);
    const input = field(page);
    await input.pressSequentially("a".repeat(120));
    await expect(input).toHaveValue("a".repeat(100));
    await expect(input).toHaveAttribute("maxlength", "100");
  });
});

test.describe("fuoco del campo", () => {
  test("CA-61: con il fuoco nel campo il filo interno di .campo-ricerca passa da 1 a 2 px, senza anello fuori (#544)", async ({
    page,
    baseURL,
    nest,
  }) => {
    await openSearch(page, baseURL, nest);
    const container = page.locator(".campo-ricerca");
    // The colour of the line with the focus is the ink token, not any shade.
    const ink = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-inchiostro)";
      document.body.appendChild(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    const expectFocusSign = async () => {
      await expect(field(page)).toBeFocused();
      await expect
        .poll(() => ringOf(container))
        .toEqual({ outline: "none", inset: true, width: 2 });
      await expect
        .poll(() => container.evaluate((e) => getComputedStyle(e).boxShadow))
        .toContain(ink);
      // No ring on the input itself either: the line of the box is the sign.
      await expect(field(page)).toHaveCSS("outline-style", "none");
      await expect(field(page)).toHaveCSS("box-shadow", "none");
    };
    await expectFocusSign();

    await field(page).evaluate((input) => (input as HTMLElement).blur());
    await expect(field(page)).not.toBeFocused();
    await expect
      .poll(() => ringOf(container))
      .toEqual({ outline: "none", inset: true, width: 1 });

    // The focus given by the keyboard shows the same sign.
    await field(page).focus();
    await page.keyboard.press("n");
    await expectFocusSign();
  });
});
