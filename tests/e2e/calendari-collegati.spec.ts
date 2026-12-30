import type { Page } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import {
  EMPTY_TITLE,
  GOOGLE,
  OUTLOOK,
  PAGE_TITLE,
  PATH,
  accountLinks,
  addSheet,
  alerts,
  answer,
  beforeSheet,
  button,
  calendarRow,
  expect,
  expectSwitch,
  h1,
  isMobile,
  linkFromPage,
  linkWithForm,
  needsFake,
  openAccount,
  openCalendars,
  rowSummary,
  rowSwitch,
  startLink,
  test,
  visibilityButton,
  waitHydrated,
  withLinker,
} from "../fixtures/calendari-collegati";

// «Calendari collegati» (#34, parte 1; sola lettura e «Collega» forma 1 con
// A12, #545): accesso e testa, stato vuoto, «Prima di collegare», elenco e
// pagina dell'account. Il fornitore è quello finto; ogni test usa un utente
// usa e getta con il suo Nest e lo cancella alla fine.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 90_000 });

const INTRO =
  "Gli impegni che hai già su Google, Outlook o iCloud compaiono nel calendario di casa, senza riscriverli. Li leggiamo soltanto.";

/**
 * The title of the empty state, once and visible. While the page is being put
 * on screen a second, hidden copy of its content can be in the document for a
 * moment: `toBeVisible` fails at once on two matches (strict mode), while
 * `toHaveCount` waits for the final state. A copy that stays still fails.
 */
async function expectEmptyState(page: Page) {
  const title = page.getByText(EMPTY_TITLE, { exact: true });
  await expect(title).toHaveCount(1);
  await expect(title).toBeVisible();
}

test.describe("accesso e testa", () => {
  test("CA-1: Chiara senza Nest finisce su /onboarding, un visitatore su /accesso", async ({
    page,
    baseURL,
  }) => {
    test.skip(!usersConfigured("C"), skipReason("C"));
    await page.goto(PATH);
    await expect(page).toHaveURL(/\/accesso$/);

    await signInAs(page.context(), baseURL as string, "C");
    await page.goto(PATH);
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test("CA-2: titolo del browser, h1 e «Indietro» verso /nest (mobile)", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    test.skip(!isMobile(), "CA-2 riguarda il telefono");
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      await openCalendars(page);
      await expect(page).toHaveTitle(PAGE_TITLE);
      await expect(h1(page)).toHaveText("Calendari collegati");
      // Nello stato vuoto non c'è il testo sotto il titolo.
      await expect(page.getByText(INTRO, { exact: true })).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: "Indietro", exact: true }),
      ).toHaveAttribute("href", "/nest");
    });
  });

  test("CA-3: sul computer non c'è il menu delle impostazioni e il titolo c'è una volta", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    test.skip(isMobile(), "CA-3 riguarda il computer");
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      await openCalendars(page);
      await expect(h1(page)).toHaveCount(1);
      await expect(
        page.getByRole("navigation", { name: "Impostazioni", exact: true }),
      ).toHaveCount(0);
    });
  });
});

test.describe("stato vuoto", () => {
  test("CA-4: senza account ci sono «Google Calendar», «Outlook» e «iCloud», senza «+»", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      await openCalendars(page);
      await expectEmptyState(page);
      await expect(
        page.getByText(
          "Se hai già gli impegni su Google, Outlook o iCloud, collegali: compaiono qui e gli altri sanno quando sei occupato.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        page.getByText("Si può fare anche dopo. Il resto funziona lo stesso.", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(button(page, "Collega Google Calendar")).toBeVisible();
      await expect(button(page, "Collega Outlook")).toBeVisible();
      await expect(button(page, "Collega iCloud")).toBeVisible();
      await expect(button(page, "Collega un altro calendario")).toHaveCount(0);
      await expect(
        page.getByText("Come li vedono gli altri", { exact: true }),
      ).toHaveCount(0);
      await expect(accountLinks(page)).toHaveCount(0);
    });
  });
});

test.describe("collegamento", () => {
  test("«Collega» apre «Prima di collegare», e chiuderlo non fa niente e rende il fuoco", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await openCalendars(page);
      const trigger = button(page, "Collega Google Calendar");
      await trigger.click();
      const sheet = beforeSheet(page, "google");
      await expect(sheet).toBeVisible();
      await expect(sheet).toContainText("Leggiamo titolo, orario e luogo");
      await expect(sheet).toContainText("E non scriviamo niente su Google");
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(trigger).toBeFocused();
      expect(new URL(page.url()).pathname).toBe(PATH);
      expect(await u.accounts()).toHaveLength(0);
    });
  });

  test("CA-5: «Consenti» porta alla pagina dell'account con i tre calendari in ordine", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await linkFromPage(page, "google");

      const main = await openAccount(page, "google");
      await expect(main).toContainText(GOOGLE.email);
      const switches = main.getByRole("switch");
      await expect(switches).toHaveCount(3);
      for (const [index, name] of [
        "Personale",
        "Festività in Italia",
        "Tennis",
      ].entries()) {
        await expect(switches.nth(index)).toHaveAccessibleName(`Porta ${name}`);
      }

      const personale = calendarRow(main, "Personale");
      await expect(rowSummary(personale)).toHaveText(
        "Gli altri vedono solo «occupato»",
      );
      await expectSwitch(personale, "Personale", true);
      for (const name of ["Festività in Italia", "Tennis"]) {
        const row = calendarRow(main, name);
        await expect(rowSummary(row)).toHaveText("Non portato");
        await expectSwitch(row, name, false);
      }
      await expect(
        visibilityButton(page, "Personale", "Solo «occupato»"),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(main).toContainText("Niente: è in sola lettura");
    });
  });

  test("CA-6: dopo il ritorno l'indirizzo è quello dell'account senza parametri e la cronologia non ha code= o state=", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await openCalendars(page);

      const visited: string[] = [];
      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame()) visited.push(frame.url());
      });
      await startLink(page, "google", "vuoto");
      await answer(page, "Consenti");

      const url = new URL(page.url());
      const [account] = await u.accounts();
      expect(url.pathname).toBe(`${PATH}/account/${account!.id}`);
      expect(url.search).toBe("");
      expect(url.hash).toBe("");
      const lastFake = visited.findLastIndex((entry) =>
        entry.includes("/fornitore-finto/"),
      );
      expect(lastFake).toBeGreaterThanOrEqual(0);
      const afterFake = visited.slice(lastFake + 1);
      expect(afterFake.length).toBeGreaterThan(0);
      for (const entry of afterFake) {
        expect(entry).not.toMatch(/[?&](code|state)=/);
      }
    });
  });

  test("CA-7: «Nega» riporta allo stato vuoto con l'avviso e «Riprova» sulla riga", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await linkFromPage(page, "google", "vuoto", "Nega");

      await expect(
        alerts(page).filter({
          hasText:
            "Collegamento con Google annullato: senza il tuo permesso non possiamo leggere il calendario.",
        }),
      ).toBeVisible();
      await expect(button(page, "Riprova Google Calendar")).toBeVisible();
      await expectEmptyState(page);
      expect(await u.accounts()).toHaveLength(0);

      // «Riprova» goes straight to the service, without the sheet.
      await waitHydrated(button(page, "Riprova Google Calendar"));
      await u.prepare(GOOGLE);
      await button(page, "Riprova Google Calendar").click();
      await expect(page).toHaveURL(/\/fornitore-finto\/google/);
    });
  });

  test("CA-8: «Consenti senza calendario»: avviso, stato vuoto, nessun account", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await linkFromPage(page, "google", "vuoto", "Consenti senza calendario");

      await expect(
        alerts(page).filter({
          hasText:
            "Google ci ha dato l'accesso all'account ma non al calendario. Riprova e lascia la spunta su «Calendario».",
        }),
      ).toBeVisible();
      await expectEmptyState(page);
      expect(await u.accounts()).toHaveLength(0);
    });
  });

  test("CA-9: collegare di nuovo lo stesso account lascia un solo account e le scelte com'erano", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await linkFromPage(page, "google");

      const main = await openAccount(page, "google");
      const tennis = calendarRow(main, "Tennis");
      await rowSwitch(tennis, "Tennis").click();
      await expectSwitch(tennis, "Tennis", true);
      await expect(rowSummary(tennis)).toHaveText(
        "Gli altri vedono solo «occupato»",
      );
      // la sincronizzazione partita dall'interruttore deve essere finita
      await expect
        .poll(async () => {
          const rows = await u.calendars();
          return rows.find((row) => row.name === "Tennis")?.last_synced_at;
        })
        .toBeTruthy();
      const before = await u.calendars();

      await u.prepare(GOOGLE);
      await openCalendars(page);
      await startLink(page, "google", "altro");
      await answer(page, "Consenti");

      // il toast lo dice con la mail
      await expect(
        page.getByText(`${GOOGLE.email} è già collegato.`),
      ).toBeVisible();
      await expect(accountLinks(page)).toHaveCount(1);
      expect(await u.accounts()).toHaveLength(1);
      const again = await openAccount(page, "google");
      await expectSwitch(calendarRow(again, "Tennis"), "Tennis", true);
      await expectSwitch(calendarRow(again, "Personale"), "Personale", true);
      const after = await u.calendars();
      const pick = (rows: typeof before) =>
        rows
          .map((row) => ({
            name: row.name,
            is_enabled: row.is_enabled,
            direction: row.direction,
            visibility: row.visibility,
            counts_for_free_time: row.counts_for_free_time,
            weekdays_only: row.weekdays_only,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
      expect(pick(after)).toEqual(pick(before));
    });
  });

  test("CA-10: con 5 account collegati il sesto dà un avviso di errore e restano 5 righe", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    test.setTimeout(180_000);
    await withLinker(baseURL, async (u) => {
      const specs = [1, 2, 3, 4, 5, 6].map((n) => ({
        ...GOOGLE,
        email: `u${n}.finto@example.test`,
      }));
      await u.signIn(page);
      await openCalendars(page);
      for (const spec of specs.slice(0, 5)) {
        await u.prepare(spec);
        await linkWithForm(page, "google");
      }
      await openCalendars(page);
      await expect(accountLinks(page)).toHaveCount(5);

      await u.prepare(specs[5]!);
      await linkWithForm(page, "google");
      await expect(
        alerts(page).filter({
          hasText:
            "Hai già collegato 5 account, il massimo. Scollegane uno per aggiungerne un altro.",
        }),
      ).toBeVisible();
      await expect(accountLinks(page)).toHaveCount(5);
      expect(await u.accounts()).toHaveLength(5);
    });
  });

  test("CA-11: il «+» apre la scelta del servizio, poi «Prima di collegare» porta alla pagina finta", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await linkFromPage(page, "google");
      await openCalendars(page);

      await button(page, "Collega un altro calendario").click();
      const dialog = addSheet(page);
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveClass(
        isMobile() ? /\bfoglio\b/ : /\bmodale\b/,
      );
      await expect(button(dialog, "Collega Google Calendar")).toBeVisible();
      await expect(button(dialog, "Collega Outlook")).toBeVisible();

      await button(dialog, "Collega Google Calendar").click();
      await expect(dialog).toBeHidden();
      await button(beforeSheet(page, "google"), "Continua su Google").click();
      await expect(page).toHaveURL(/\/fornitore-finto\/google/);
      await expect(
        page.getByRole("link", { name: "Consenti", exact: true }),
      ).toBeVisible();
    });
  });

  test("con un account l'elenco dice chi vede che cosa, e una pagina di account non mio non esiste", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await linkFromPage(page, "google");
      await openCalendars(page);
      await expect(page.getByText(INTRO, { exact: true })).toBeVisible();
      await expect(accountLinks(page, "google")).toContainText("1 calendario");
      await expect(
        page.getByRole("heading", { name: "Come li vedono gli altri" }),
      ).toBeVisible();
      await expect(page.getByRole("main")).toContainText("«Personale» di ");

      await page.goto(`${PATH}/account/00000000-0000-4000-8000-000000000000`);
      await expect(page.getByRole("switch")).toHaveCount(0);
      await expect(page.getByRole("main")).not.toContainText(GOOGLE.email);
    });
  });
});

test.describe("Outlook nella scelta", () => {
  test("la scelta del servizio ha anche Outlook e porta alla sua pagina finta", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.prepare(OUTLOOK, false);
      await u.signIn(page);
      await linkFromPage(page, "google");
      await openCalendars(page);
      await startLink(page, "outlook", "altro");
      await expect(
        page.getByRole("link", { name: "Consenti", exact: true }),
      ).toBeVisible();
    });
  });
});
