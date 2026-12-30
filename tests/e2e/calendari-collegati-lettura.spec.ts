import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page, Request } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import {
  GOOGLE,
  PATH,
  SAVE_ERROR,
  accountLinks,
  addDays,
  addSheet,
  alerts,
  answer,
  at,
  beforeSheet,
  busyBlocks,
  button,
  calendarRow,
  clock,
  eventBlocks,
  expect,
  expectSwitch,
  failCalendarWrites,
  h1,
  inNewPage,
  linkInBackground,
  needsFake,
  openAccount,
  openCalendars,
  openDay,
  romeDay,
  rowChoice,
  rowSummary,
  rowSwitch,
  startLink,
  test,
  today,
  visibilityButton,
  waitHydrated,
  watchBodies,
  withLinker,
  withLinkerRita,
  type AccountSpec,
  type Linker,
  type RitaLinker,
} from "../fixtures/calendari-collegati";
import { scanSource } from "../fixtures/i18n-scan";

// A12 (#545), «Calendari collegati» in sola lettura: i criteri CA-1 ... CA-36
// che le spec della #34 non coprivano (o coprivano solo in parte). Dati di §10
// della specifica: U («Ilaria») fa da Laura, Rita fa da Marco. CA-33 (vincoli
// del database) è dei pgTAP della PR #1128.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 150_000 });

const BUDGET = "Riunione budget";

const LAURA: AccountSpec = {
  provider: "google",
  email: GOOGLE.email,
  calendars: [
    { id: "lavoro", name: "Lavoro", primary: true },
    { id: "personale", name: "Personale" },
    { id: "feste", name: "Festività in Italia", readOnly: true },
  ],
};

const MARCO: AccountSpec = {
  provider: "outlook",
  email: "marco.verdi@example.test",
  calendars: [
    { id: "calendario", name: "Calendario", primary: true },
    { id: "privato", name: "Privato" },
  ],
};

/** «Lavoro» busy (primary), «Personale» household, «Festività» off. */
async function seedLaura(browser: Browser, u: Linker, spec = LAURA) {
  await u.prepare(spec);
  await linkInBackground(browser, u, "google");
  const second = spec.calendars[1]!.name;
  await u.setCalendar(second, { is_enabled: true, visibility: "household" });
  await waitFirstSync(u);
}

/**
 * The first synchronisation starts after the answer of the link and ends by
 * writing `last_synced_at`: waited, or it lands on what the test writes next.
 */
async function waitFirstSync(u: Linker) {
  await expect
    .poll(async () => (await u.accounts())[0]?.last_synced_at ?? null, {
      timeout: 30_000,
    })
    .not.toBeNull();
}

/** «Calendario» busy, «Privato» only for him. */
async function seedMarco(browser: Browser, u: RitaLinker) {
  await u.asRita.prepare(MARCO);
  await linkInBackground(browser, u.asRita, "outlook");
  await u.asRita.setCalendar("Privato", {
    is_enabled: true,
    visibility: "private",
  });
}

async function patchAccount(u: Linker, values: Record<string, string>) {
  const [account] = await u.accounts();
  const { error } = await u.user.admin
    .from("calendar_accounts")
    .update(values)
    .eq("id", account!.id);
  expect(error).toBeNull();
}

/** Answers «synchronise now» without doing anything; counts the calls. */
async function stubSync(page: Page) {
  const calls: Request[] = [];
  await page.route("**/calendari-collegati/sincronizza", async (route) => {
    calls.push(route.request());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    });
  });
  return calls;
}

const ago = (milliseconds: number) =>
  new Date(Date.now() - milliseconds).toISOString();

const budget = () => ({
  id: "budget",
  title: BUDGET,
  startsAt: at(today(), 10),
  endsAt: at(today(), 11),
});

const notFound = (page: Page) =>
  page.getByRole("main").getByText("Pagina non trovata", { exact: true });

async function openAccountById(page: Page, id: string) {
  await page.goto(`${PATH}/account/${id}`);
}

const visibleText = (page: Page) => page.locator("body").innerText();

test.describe("A12 (#545) · accesso ed elenco", () => {
  test("CA-1 (#545): la pagina di un account chiede l'accesso a un visitatore e il Nest a chi non ce l'ha", async ({
    page,
    baseURL,
  }) => {
    test.skip(!usersConfigured("C"), skipReason("C"));
    const path = `${PATH}/account/00000000-0000-4000-8000-000000000000`;
    await page.goto(path);
    await expect(page).toHaveURL(/\/accesso(\?.*)?$/);

    await signInAs(page.context(), baseURL as string, "C");
    await page.goto(path);
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test("CA-2, CA-3, CA-4, CA-5, CA-12, CA-13, CA-36 (#545): elenco, «Come li vedono gli altri» e pagina dell'account con i dati di §10", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      await seedLaura(browser, u);
      await seedMarco(browser, u);
      await patchAccount(u, { last_synced_at: ago(3 * 60_000) });

      await u.signIn(page);
      const syncs = await stubSync(page);
      await openCalendars(page);

      // CA-2
      const main = page.getByRole("main");
      await expect(main).toContainText("Li leggiamo soltanto.");
      // What is read aloud has its own test below.
      await expect(
        page.getByRole("heading", { level: 2, name: /^Collegati\s*1/ }),
      ).toBeVisible();
      await expect(accountLinks(page)).toHaveCount(1);
      const row = accountLinks(page, "google");
      await expect(row).toContainText("Google di Ilaria");
      await expect(row).toContainText("2 calendari · aggiornato 3 minuti fa");
      await expect(button(page, "Collega un altro calendario")).toBeVisible();

      // CA-3
      const others = page.locator("section").filter({
        has: page.getByRole("heading", { name: "Come li vedono gli altri" }),
      });
      const items = others.getByRole("listitem");
      await expect(items).toHaveCount(2);
      await expect(items.nth(0)).toContainText("Con il titolo");
      await expect(items.nth(0).locator(".riga-lista__info")).toHaveText(
        "«Personale» di Ilaria",
      );
      await expect(items.nth(1)).toContainText("Solo come «occupato»");
      await expect(items.nth(1).locator(".riga-lista__info")).toHaveText(
        "«Lavoro» di Ilaria, «Calendario» di Rita",
      );
      await expect(others).toContainText(
        "Ognuno collega i suoi e decide come farli vedere.",
      );
      await expect(main).not.toContainText("Festività in Italia");
      await expect(main).not.toContainText("Privato");
      const listText = await visibleText(page);
      expect(syncs).toHaveLength(0);

      // CA-4
      await row.click();
      const [account] = await u.accounts();
      await expect(page).toHaveURL(
        new RegExp(`${PATH}/account/${account!.id}$`),
      );
      await expect(h1(page)).toHaveText("Google di Ilaria");
      await waitHydrated(h1(page));
      await expect(main).toContainText(
        `${LAURA.email} · aggiornato 3 minuti fa`,
      );
      const switches = main.getByRole("switch");
      await expect(switches).toHaveCount(3);
      const expected = [
        ["Lavoro", "Gli altri vedono solo «occupato»", true],
        ["Personale", "Gli altri vedono il titolo", true],
        ["Festività in Italia", "Non portato", false],
      ] as const;
      for (const [index, [name, summary, on]] of expected.entries()) {
        await expect(switches.nth(index)).toHaveAccessibleName(`Porta ${name}`);
        await expect(rowSummary(calendarRow(main, name))).toHaveText(summary);
        await expectSwitch(calendarRow(main, name), name, on);
      }

      // CA-5
      await expect(
        visibilityButton(page, "Lavoro", "Solo «occupato»"),
      ).toHaveAttribute("aria-pressed", "true");
      // A click on the row, away from the switch.
      await rowChoice(calendarRow(main, "Personale")).click();
      await expect(
        visibilityButton(page, "Personale", "Con il titolo"),
      ).toHaveAttribute("aria-pressed", "true");

      // CA-12
      const read = page.locator("section").filter({
        has: page.getByRole("heading", { name: "Che cosa leggiamo" }),
      });
      await expect(read.getByRole("listitem")).toHaveText([
        /Leggiamo\s*Titolo, orario, luogo/,
        /Non leggiamo\s*Invitati, note, allegati/,
        /Scriviamo\s*Niente: è in sola lettura/,
      ]);

      // CA-13: neither page has the old choices.
      const accountText = await visibleText(page);
      for (const gone of [
        "Direzione",
        "Entrata e uscita",
        "Solo in entrata",
        "Dove vanno i nuovi impegni",
        "Conta per",
        "Solo giorni feriali",
        "Solo io",
        "Sincronizza",
        "Anche su",
      ]) {
        expect(listText, `elenco: «${gone}»`).not.toContain(gone);
        expect(accountText, `account: «${gone}»`).not.toContain(gone);
      }
      // #36: the intro of the list names iCloud; a Google account never does.
      expect(accountText).not.toContain("iCloud");

      // CA-36
      const title = await page.title();
      for (const word of [
        "Ilaria",
        "Google",
        LAURA.email,
        "Lavoro",
        "Personale",
        "Festività",
      ]) {
        expect(title).not.toContain(word);
      }
    });
  });

  test("CA-2 (#545): il titolo di «Collegati» si legge «Collegati 1 account» (specifica grafica §7)", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await seedLaura(browser, u);
      await u.signIn(page);
      await openCalendars(page);
      await expect(
        page.getByRole("heading", { level: 2, name: /^Collegati/ }),
      ).toHaveAccessibleName("Collegati 1 account");
    });
  });

  test("CA-16, CA-17, CA-18, CA-22 (#545): stato vuoto, «Prima di collegare» dei due servizi e permesso negato", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await u.signIn(page);
      await openCalendars(page);
      const main = page.getByRole("main");

      // CA-16
      await expect(main).toContainText("Nessun calendario collegato");
      for (const text of [
        "Google Calendar",
        "Calendario personale",
        "Outlook",
        "Lavoro e calendari condivisi",
        "Si può fare anche dopo. Il resto funziona lo stesso.",
      ]) {
        await expect(main).toContainText(text);
      }
      await expect(main).not.toContainText("Collegati");
      await expect(main).not.toContainText("Come li vedono gli altri");
      await expect(button(page, "Collega un altro calendario")).toHaveCount(0);

      // CA-17: the whole row answers, not only the pill.
      // A real click on the line of text: the hit area of the pill covers it.
      // By role: while the page streams in, React keeps a second copy of it in
      // a hidden `div`, which is not in the accessibility tree (#1300).
      const line = await main
        .getByRole("listitem")
        .getByText("Lavoro e calendari condivisi", { exact: true })
        .boundingBox();
      await page.mouse.click(line!.x + 4, line!.y + line!.height / 2);
      const outlook = beforeSheet(page, "outlook");
      await expect(outlook).toBeVisible();
      for (const text of [
        "Ti portiamo sulla pagina di Microsoft per l'accesso.",
        "Leggiamo titolo, orario e luogo",
        "Non leggiamo invitati, note e allegati",
        "Parte come «solo occupato»",
        "Lo scolleghi quando vuoi",
        "La password la scrivi solo sulla pagina di Microsoft.",
      ]) {
        await expect(outlook).toContainText(text);
      }
      await expect(button(outlook, "Continua su Microsoft")).toBeVisible();
      await outlook
        .getByRole("button", { name: "Chiudi", exact: true })
        .click();
      await expect(outlook).toBeHidden();
      expect(new URL(page.url()).pathname).toBe(PATH);
      await expect(button(page, "Collega Outlook")).toBeFocused();

      // CA-18
      await button(page, "Collega Google Calendar").click();
      const google = beforeSheet(page, "google");
      for (const text of [
        "Ti portiamo sulla pagina di Google per l'accesso.",
        "E non scriviamo niente su Google Calendar",
      ]) {
        await expect(google).toContainText(text);
      }
      await button(google, "Continua su Google").click();
      await expect(page).toHaveURL(/\/fornitore-finto\//);

      // CA-22: only the pill of Google becomes «Riprova».
      await answer(page, "Nega");
      await expect(button(page, "Riprova Google Calendar")).toBeVisible();
      await expect(button(page, "Collega Outlook")).toBeVisible();
      expect(await u.accounts()).toHaveLength(0);
    });
  });
});

test.describe("A12 (#545) · collegare e scegliere", () => {
  test("CA-19, CA-9 (#545): un solo POST, il toast, solo il principale acceso; accendere parte con una sincronizzazione; l'app non scrive «direction»", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(LAURA);
      await u.signIn(page);
      const posts: string[] = [];
      const writes: string[] = [];
      page.on("request", (request) => {
        const { pathname } = new URL(request.url());
        if (request.method() === "GET") return;
        if (pathname === "/calendari-collegati/collega/google") {
          posts.push(request.method());
        }
        if (pathname.startsWith("/rest/v1/")) {
          writes.push(`${pathname} ${request.postData() ?? ""}`);
        }
      });
      await openCalendars(page);
      await startLink(page, "google", "vuoto");
      await answer(page, "Consenti");

      // CA-19
      const [account] = await u.accounts();
      await expect(page).toHaveURL(
        new RegExp(`${PATH}/account/${account!.id}$`),
      );
      await expect(
        page
          .getByRole("status")
          .filter({ hasText: "Scegli quali calendari portare qui." }),
      ).toContainText("Google");
      expect(posts).toEqual(["POST"]);
      const main = page.getByRole("main");
      await expectSwitch(calendarRow(main, "Lavoro"), "Lavoro", true);
      await expect(rowSummary(calendarRow(main, "Lavoro"))).toHaveText(
        "Gli altri vedono solo «occupato»",
      );
      await expectSwitch(calendarRow(main, "Personale"), "Personale", false);

      // CA-9
      const feste = calendarRow(main, "Festività in Italia");
      await waitHydrated(rowSwitch(feste, "Festività in Italia"));
      const sync = page.waitForRequest(
        (request) =>
          request.method() === "POST" &&
          request.url().endsWith("/calendari-collegati/sincronizza"),
      );
      await rowSwitch(feste, "Festività in Italia").click();
      await expect(rowSummary(feste)).toHaveText(
        "Gli altri vedono solo «occupato»",
      );
      expect((await sync).postDataJSON()).toEqual({ accountId: account!.id });
      await page.reload();
      await expectSwitch(
        calendarRow(main, "Festività in Italia"),
        "Festività in Italia",
        true,
      );

      // Read only: nothing the browser writes names a direction or «Anche su».
      expect(writes.length).toBeGreaterThan(0);
      for (const write of writes) {
        expect(write).not.toMatch(
          /direction|is_new_events_target|set_new_events_calendar|set_event_also_on/,
        );
      }
    });
  });

  test("CA-6, CA-7, CA-8 (#545): con «occupato» l'altro adulto non ha il titolo; con «Con il titolo» lo ha, e la scelta fatta su un impegno resta", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      const own = "Visita medica";
      await seedLaura(browser, u);
      await u.provide(LAURA, "lavoro", [
        budget(),
        {
          id: "visita",
          title: own,
          startsAt: at(today(), 15),
          endsAt: at(today(), 16),
        },
      ]);
      await u.fake.sync(u.user.id);
      await u.waitForEvents(BUDGET, 1);
      await u.waitForEvents(own, 1);

      // CA-6
      await inNewPage(browser, u.asRita, async (rita) => {
        const bodies = watchBodies(rita);
        await openDay(rita, today());
        await expect(busyBlocks(rita)).toHaveCount(2);
        await expect(
          busyBlocks(rita).filter({ hasText: "dalle 10:00 alle 11:00" }),
        ).toContainText("Ilaria ha un impegno");
        await expect(eventBlocks(rita, BUDGET)).toHaveCount(0);
        const seen = [await rita.content(), ...(await bodies.texts())];
        expect(seen.join("\n")).not.toContain(BUDGET);
      });

      // CA-8: U changes «Chi lo vede» of one imported event only.
      const change = await u.user.client
        .from("events")
        .update({ visibility: "private" })
        .eq("title", own);
      expect(change.error).toBeNull();

      // CA-7
      await u.signIn(page);
      await openCalendars(page);
      const main = await openAccount(page, "google");
      await visibilityButton(page, "Lavoro", "Con il titolo").click();
      await expect(rowSummary(calendarRow(main, "Lavoro"))).toHaveText(
        "Gli altri vedono il titolo",
      );
      await expect
        .poll(async () => (await u.events(BUDGET))[0]?.visibility)
        .toBe("household");
      await page.reload();
      await expect(rowSummary(calendarRow(main, "Lavoro"))).toHaveText(
        "Gli altri vedono il titolo",
      );
      await openCalendars(page);
      await expect(
        page.getByRole("listitem").filter({ hasText: "Con il titolo" }),
      ).toContainText("«Lavoro» di Ilaria");

      expect((await u.events(own))[0]?.visibility).toBe("private");
      await inNewPage(browser, u.asRita, async (rita) => {
        await openDay(rita, today());
        await expect(eventBlocks(rita, BUDGET)).toHaveCount(1);
        await expect(eventBlocks(rita, own)).toHaveCount(0);
      });
    });
  });

  test("CA-10, CA-11 (#545): spegnere toglie gli impegni a tutti e «Annulla» riaccende; un salvataggio fallito torna com'era", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      const title = "Cena dai nonni";
      await seedLaura(browser, u);
      await u.provide(LAURA, "personale", [{ ...budget(), title }]);
      await u.fake.sync(u.user.id);
      await u.waitForEvents(title, 1);

      await u.signIn(page);
      await openCalendars(page);
      const main = await openAccount(page, "google");
      const personale = calendarRow(main, "Personale");
      const lavoro = calendarRow(main, "Lavoro");

      // CA-11
      await failCalendarWrites(page);
      await rowSwitch(personale, "Personale").click();
      await expect(alerts(page).filter({ hasText: SAVE_ERROR })).toBeVisible();
      await expectSwitch(personale, "Personale", true);
      const withTitle = visibilityButton(page, "Lavoro", "Con il titolo");
      await withTitle.click();
      await expect(alerts(page).filter({ hasText: SAVE_ERROR })).toBeVisible();
      await expect(withTitle).toHaveAttribute("aria-pressed", "false");
      await page.unrouteAll({ behavior: "wait" });
      await page.reload();
      await waitHydrated(h1(page));
      await expectSwitch(personale, "Personale", true);
      await expect(rowSummary(lavoro)).toHaveText(
        "Gli altri vedono solo «occupato»",
      );

      // CA-10
      await rowSwitch(personale, "Personale").click();
      await expect(rowSummary(personale)).toHaveText("Non portato");
      const toast = page
        .getByRole("status")
        .filter({ hasText: "non è più sincronizzato." });
      await expect(toast).toContainText("Personale");
      await u.waitForEvents(title, 0);
      for (const who of [u, u.asRita]) {
        await inNewPage(browser, who, async (other) => {
          await openDay(other, today());
          await expect(eventBlocks(other, title)).toHaveCount(0);
          await expect(busyBlocks(other)).toHaveCount(0);
        });
      }
      await button(page, "Annulla").click();
      await expectSwitch(personale, "Personale", true);
      await expect
        .poll(
          async () =>
            (await u.calendars()).find((c) => c.name === "Personale")
              ?.is_enabled,
        )
        .toBe(true);
    });
  });

  test("CA-14, CA-15 (#545): uno scollegamento fallito lascia il dialogo aperto; quello riuscito toglie gli impegni anche all'altro adulto", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      await seedLaura(browser, u);
      await u.provide(LAURA, "personale", [budget()]);
      await u.fake.sync(u.user.id);
      await u.waitForEvents(BUDGET, 1);

      await u.signIn(page);
      await openCalendars(page);
      const main = await openAccount(page, "google");
      await page.route("**/rest/v1/calendar_accounts*", (route) =>
        route.request().method() === "DELETE"
          ? route.fulfill({ status: 500, body: "{}" })
          : route.fallback(),
      );
      await button(main, "Scollega l'account Google").click();
      const confirm = page.getByRole("alertdialog");
      await button(confirm, "Scollega").click();
      await expect(confirm).toContainText(
        "Non siamo riusciti a scollegare l'account. Controlla la connessione e riprova.",
      );
      expect(await u.accounts()).toHaveLength(1);

      await page.unrouteAll({ behavior: "wait" });
      await button(confirm, "Scollega").click();
      await expect(page).toHaveURL(/\/calendari-collegati$/);
      await expect(
        page.getByText("Google scollegato.", { exact: false }),
      ).toBeVisible();
      await expect(page.getByRole("main")).toContainText(
        "Nessun calendario collegato",
      );
      await u.waitForEvents(BUDGET, 0);
      await inNewPage(browser, u.asRita, async (rita) => {
        await openDay(rita, today());
        await expect(busyBlocks(rita)).toHaveCount(0);
        await expect(eventBlocks(rita, BUDGET)).toHaveCount(0);
      });
    });
  });

  test("CA-20 (#545): dal «+» il foglio di scelta si chiude e si apre «Collega Google Calendar»", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await seedLaura(browser, u);
      await u.signIn(page);
      await openCalendars(page);
      await button(page, "Collega un altro calendario").click();
      await expect(
        button(addSheet(page), "Collega Google Calendar"),
      ).toBeVisible();
      await expect(button(addSheet(page), "Collega Outlook")).toBeVisible();
      await button(addSheet(page), "Collega Google Calendar").click();
      await expect(addSheet(page)).toBeHidden();
      await expect(beforeSheet(page, "google")).toBeVisible();
    });
  });
});

test.describe("A12 (#545) · stati", () => {
  test("CA-24 (#545): in ritardo, con l'ora dell'ultimo aggiornamento, la nota e nessun avviso", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await seedLaura(browser, u);
      // Twenty minutes ago, or now when that would fall on yesterday.
      let last = ago(20 * 60_000);
      if (romeDay(new Date(last)) !== romeDay()) last = ago(0);
      await patchAccount(u, {
        status: "temporary_error",
        failing_since: last,
        last_synced_at: last,
      });
      await u.signIn(page);
      await stubSync(page);
      await openCalendars(page);
      const row = accountLinks(page, "google");
      await expect(row).toContainText("In ritardo");
      await expect(row).toContainText(
        new RegExp(
          `Google non risponde: riproviamo ogni 15 minuti · ultimo aggiornamento alle 0?${clock(last)}`,
        ),
      );
      await expect(page.getByRole("main")).toContainText(
        "Quando un calendario è in ritardo",
      );
      await expect(alerts(page)).toHaveCount(0);
    });
  });

  test("CA-25 (#545): accesso scaduto ieri alle 18:20 e «Collega di nuovo» va diritto al servizio", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(MARCO);
      await linkInBackground(browser, u, "outlook");
      await waitFirstSync(u);
      const yesterday = at(addDays(today(), -1), 18, 20);
      await patchAccount(u, {
        status: "reconnect",
        failing_since: yesterday,
        last_synced_at: yesterday,
      });
      await u.signIn(page);
      await openCalendars(page);
      const alert = alerts(page).filter({ hasText: "non si aggiorna più" });
      await expect(alert).toContainText(
        "Outlook di Ilaria non si aggiorna più: l'accesso è scaduto ieri alle 18:20. Gli impegni già arrivati restano.",
      );
      const row = accountLinks(page, "outlook");
      await expect(row).toContainText("Da ricollegare");
      await expect(row).toContainText("Accesso scaduto");

      await u.prepare(MARCO);
      const post = page.waitForRequest(
        (request) =>
          request.method() === "POST" &&
          request.url().endsWith("/calendari-collegati/collega/outlook"),
      );
      await button(alert, "Collega di nuovo").click();
      await post;
      await expect(page).toHaveURL(/\/fornitore-finto\/outlook/);
    });
  });

  test("CA-26, CA-27 (#545): «adesso», «1 minuto», «59 minuti», «oggi alle», «ieri alle» e la sincronizzazione solo oltre i 5 minuti", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await seedLaura(browser, u);
      await u.signIn(page);
      const syncs = await stubSync(page);
      const row = accountLinks(page, "google");

      const shows = async (last: string, text: string | RegExp) => {
        await patchAccount(u, { last_synced_at: last });
        await openCalendars(page);
        await expect(row).toContainText(text);
      };

      await shows(ago(20_000), "aggiornato adesso");
      await shows(ago(65_000), "aggiornato 1 minuto fa");
      await shows(ago(3 * 60_000), "aggiornato 3 minuti fa");
      expect(syncs).toHaveLength(0);

      await shows(ago(59 * 60_000 + 5_000), "aggiornato 59 minuti fa");
      await expect.poll(() => syncs.length).toBe(1);

      const hourAgo = ago(61 * 60_000);
      // Only when an hour ago is still today in Rome.
      if (romeDay(new Date(hourAgo)) === romeDay()) {
        await shows(
          hourAgo,
          new RegExp(`aggiornato oggi alle 0?${clock(hourAgo)}`),
        );
      }
      await shows(
        at(addDays(today(), -1), 14, 20),
        "aggiornato ieri alle 14:20",
      );
      await expect(page.getByText(/Sincronizzazione in corso/)).toHaveCount(0);
    });
  });

  test("CA-28 (#545): senza rete «+», interruttori, segmenti e «Scollega» sono inattivi", async ({
    page,
    browser,
    baseURL,
    context,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await seedLaura(browser, u);
      await u.signIn(page);
      await openCalendars(page);
      await context.setOffline(true);
      await expect(page.getByRole("main")).toContainText("Sei offline.");
      const plus = button(page, "Collega un altro calendario");
      await expect(plus).toHaveAttribute("aria-disabled", "true");
      await plus.click({ force: true });
      await expect(addSheet(page)).toHaveCount(0);
      await context.setOffline(false);
      await expect(plus).not.toHaveAttribute("aria-disabled", "true");

      const main = await openAccount(page, "google");
      await context.setOffline(true);
      await expect(main).toContainText("Sei offline.");
      for (const control of [
        ...(await main.getByRole("switch").all()),
        visibilityButton(page, "Lavoro", "Con il titolo"),
        visibilityButton(page, "Lavoro", "Solo «occupato»"),
      ]) {
        await expect(control).toHaveAttribute("aria-disabled", "true");
      }
      const unlink = button(main, "Scollega l'account Google");
      await expect(unlink).toHaveAttribute("aria-disabled", "true");
      await unlink.click({ force: true });
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await context.setOffline(false);
    });
  });

  test("CA-28 (#545): senza rete anche «Collega» dello stato vuoto è inattivo", async ({
    page,
    baseURL,
    context,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      await openCalendars(page);
      await context.setOffline(true);
      await expect(page.getByRole("main")).toContainText("Sei offline.");
      for (const name of ["Collega Google Calendar", "Collega Outlook"]) {
        await expect(button(page, name)).toHaveAttribute(
          "aria-disabled",
          "true",
        );
      }
      await button(page, "Collega Outlook").click({ force: true });
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await context.setOffline(false);
    });
  });

  test("CA-29 (#545): se la lettura degli account fallisce c'è l'errore di pagina con «Riprova», senza righe", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await seedLaura(browser, u);
      // The reads are made by the server, out of reach of `page.route`: a time
      // that the page cannot read makes the loading of the accounts fail.
      await patchAccount(u, { last_synced_at: "infinity" });
      await u.signIn(page);
      await stubSync(page);
      await page.goto(PATH);
      const retry = page.getByRole("button", { name: "Riprova", exact: true });
      await expect(retry).toBeVisible();
      await expect(accountLinks(page)).toHaveCount(0);
      await expect(page.getByRole("main")).not.toContainText(LAURA.email);

      await patchAccount(u, { last_synced_at: ago(60_000) });
      await waitHydrated(retry);
      await retry.click();
      await expect(accountLinks(page, "google")).toHaveCount(1);
    });
  });
});

test.describe("A12 (#545) · isolamento e calendari «Solo io»", () => {
  test("CA-30, CA-32 (#545): Laura non ha nulla dell'account di Marco; Marco vede «Gli altri non lo vedono»", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      await seedLaura(browser, u);
      await seedMarco(browser, u);
      const [marco] = await u.asRita.accounts();

      // CA-30
      await u.signIn(page);
      const bodies = watchBodies(page);
      await openCalendars(page);
      await expect(accountLinks(page)).toHaveCount(1);
      await expect(accountLinks(page, "outlook")).toHaveCount(0);
      const listHtml = await page.content();
      await openAccountById(page, marco!.id);
      await expect(notFound(page)).toBeVisible();
      await expect(page.getByRole("switch")).toHaveCount(0);
      const notFoundText = await visibleText(page);
      expect(notFoundText).not.toContain(MARCO.email);
      expect(notFoundText).not.toContain("Privato");
      // The id is in the address asked for: it must not be in the list.
      expect(listHtml).not.toContain(marco!.id);
      const all = [listHtml, ...(await bodies.texts())].join("\n");
      expect(all).not.toContain(MARCO.email);
      expect(all).not.toContain("Privato");

      // CA-32
      await inNewPage(browser, u.asRita, async (own) => {
        await openCalendars(own);
        const main = await openAccount(own, "outlook");
        const privato = calendarRow(main, "Privato");
        await rowChoice(privato).click();
        await expect(rowSummary(privato)).toHaveText("Gli altri non lo vedono");
        for (const label of ["Con il titolo", "Solo «occupato»"]) {
          await expect(visibilityButton(own, "Privato", label)).toHaveAttribute(
            "aria-pressed",
            "false",
          );
        }
      });
    });
  });

  test("CA-31 (#545): un adulto di un altro Nest non trova l'account e non riceve nessun dato", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    test.skip(!usersConfigured("B"), skipReason("B"));
    await withLinker(baseURL, async (u) => {
      // Names that no fixed text of the page contains.
      const spec: AccountSpec = {
        provider: "google",
        email: "laura.bianchi@example.test",
        calendars: [
          { id: "a", name: "Studio Zeta", primary: true },
          { id: "b", name: "Orto Kappa" },
        ],
      };
      await seedLaura(browser, u, spec);
      const [account] = await u.accounts();

      await signInAs(page.context(), baseURL as string, "B");
      const bodies = watchBodies(page);
      await openAccountById(page, account!.id);
      await expect(notFound(page)).toBeVisible();
      const first = await page.content();
      await openCalendars(page);
      await expect(accountLinks(page)).toHaveCount(0);
      const all = [first, await page.content(), ...(await bodies.texts())].join(
        "\n",
      );
      for (const word of [
        spec.email,
        "Studio Zeta",
        "Orto Kappa",
        "Ilaria",
        "Rita",
      ]) {
        expect(all, `«${word}»`).not.toContain(word);
      }
    });
  });
});

test.describe("A12 (#545) · testi", () => {
  test("CA-i18n (#545): nessun testo scritto nei componenti dell'area", async () => {
    const folders = [
      "src/components/calendari-collegati",
      "src/app/(app)/calendari-collegati",
    ];
    const files = folders.flatMap((folder) =>
      readdirSync(join(process.cwd(), folder), { recursive: true })
        .map(String)
        .filter((file) => /\.tsx?$/.test(file))
        .map((file) => `${folder}/${file}`),
    );
    expect(files.length).toBeGreaterThan(8);
    const found = files.flatMap((path) =>
      scanSource(readFileSync(join(process.cwd(), path), "utf8"), {
        path,
        onlyRules: ["jsx-text", "jsx-attr", "metadata", "literal"],
      }).map(
        (finding) => `${path}:${finding.line} ${finding.rule} ${finding.text}`,
      ),
    );
    expect(found).toEqual([]);
  });
});
