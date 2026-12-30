import type { Page } from "@playwright/test";
import {
  GOOGLE,
  ICLOUD,
  addSheet,
  browserKeeps,
  button,
  calendarRow,
  clock,
  expect,
  expectSwitch,
  h1,
  linkAs,
  needsFake,
  openCalendars,
  rowSummary,
  test,
  watchBodies,
  withLinker,
  withLinkerRita,
} from "../fixtures/calendari-collegati";
import {
  LINKED_TOAST,
  REFUSED,
  ROUTE,
  UNAVAILABLE,
  WRONG_PASSWORD,
  attempts,
  expectNoSecret,
  failICloud,
  linkByRoute,
  logins,
  mailField,
  openSheet,
  passwordField,
  postRoute,
  prepareICloud,
  send,
  sheetOf,
} from "../fixtures/calendari-icloud";
import { fakeCalendar } from "../fixtures/calendar-fake";
import {
  LAURA,
  button as stepButton,
  openStep,
  signIn,
  withCreator,
} from "../fixtures/primo-avvio";

// «Collega iCloud» (#36): where it appears, the sheet and its fields, linking,
// the limit of the attempts, the password and the route. The provider is the
// fake iCloud; every test uses throwaway users only.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 120_000 });

const SERVICES = ["Google Calendar", "Outlook", "iCloud"];
const ACCOUNT_URL = /\/calendari-collegati\/account\/[0-9a-f-]+$/;
const EMAIL_MISSING = "Scrivi la mail del tuo account Apple.";
const EMAIL_INVALID =
  "Questa mail non sembra completa: controlla la @ e il punto.";
const PASSWORD_MISSING = "Incolla la password per app che hai creato su Apple.";
const PASSWORD_INVALID =
  "La password per app ha 16 lettere, come abcd-efgh-ijkl-mnop. Copiala di nuovo da Apple.";
const NETWORK =
  "Non siamo riusciti a collegare iCloud. Controlla la connessione e riprova.";

async function rowNames(page: Page) {
  return (
    await page.locator(".riga-collega .riga-collega__nome").allTextContents()
  ).map((name) => name.trim());
}

test.describe("dove compare iCloud", () => {
  test("CA-1: nello stato vuoto le righe sono Google Calendar, Outlook, iCloud con il testo di iCloud", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      await openCalendars(page);
      await expect(page.locator(".riga-collega")).toHaveCount(3);
      expect(await rowNames(page)).toEqual(SERVICES);
      await expect(page.locator(".riga-collega").nth(2)).toContainText(
        "Calendario di iPhone e Mac",
      );
      await expect(
        page.getByText(
          "Se hai già gli impegni su Google, Outlook o iCloud, collegali: compaiono qui e gli altri sanno quando sei occupato.",
          { exact: true },
        ),
      ).toBeVisible();
    });
  });

  test("CA-2: il «+» di chi ha Google apre il foglio con le stesse tre righe", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await linkAs(u, page, GOOGLE);
      await openCalendars(page);
      await button(page, "Collega un altro calendario").click();
      const add = addSheet(page);
      await expect(add.locator(".riga-collega")).toHaveCount(3);
      expect(await rowNames(page)).toEqual(SERVICES);
      await expect(add.locator(".riga-collega").nth(2)).toContainText(
        "Calendario di iPhone e Mac",
      );
      // Mai due fogli insieme: quello del + lascia il posto a quello di iCloud.
      await button(add, "Collega iCloud").click();
      await expect(mailField(sheetOf(page))).toBeFocused();
      await expect(page.getByRole("dialog")).toHaveCount(1);
    });
  });

  test("CA-3: in Onboarding · Calendario si collega iCloud e la riga risulta collegata", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withCreator("couple", [LAURA], async (creator) => {
      const fake = fakeCalendar(baseURL as string);
      const userId = creator.user.id;
      try {
        await fake.setup({ userId, ...ICLOUD });
        await signIn(page, creator.user, baseURL);
        await openStep(
          page,
          "/onboarding/calendario",
          "Porta qui il tuo calendario",
        );
        await stepButton(page, "Collega iCloud").click();
        const sheet = sheetOf(page);
        await expect(mailField(sheet)).toBeFocused();
        await send(sheet, ICLOUD.appPassword);
        await expect(sheet).toHaveCount(0);
        const row = page
          .getByRole("list", { name: "Calendari da collegare" })
          .locator("li")
          .nth(2);
        await expect(row).toContainText("iCloud");
        await expect(row.getByTestId("collega-stato")).toContainText(
          "Collegato",
        );
        await expect(row.getByRole("button")).toHaveCount(0);
        await expect(page).toHaveURL(/\/onboarding\/calendario$/);
      } finally {
        await fake.reset(userId);
      }
    });
  });
});

test.describe("il foglio e i campi", () => {
  test("CA-4: dialogo «Collega iCloud» con campi, guida di Apple e modulo senza «name»", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      const sheet = await openSheet(page);
      await expect(passwordField(sheet)).toHaveAttribute("type", "password");
      await expect(passwordField(sheet)).toHaveAttribute("autocomplete", "off");
      const guide = sheet.getByRole("link", {
        name: /^Leggi la guida di Apple/,
      });
      await expect(guide).toHaveAttribute(
        "href",
        "https://support.apple.com/it-it/102654",
      );
      await expect(guide).toHaveAttribute("target", "_blank");
      await expect(guide).toHaveAttribute("rel", "noopener noreferrer");
      await expect(button(sheet, "Collega iCloud")).toBeVisible();
      const form = sheet.locator("form");
      await expect(form).toHaveAttribute("method", "post");
      await expect(form).toHaveAttribute("action", ROUTE);
      await expect(sheet.locator("input")).toHaveCount(2);
      await expect(sheet.locator("input[name]")).toHaveCount(0);
    });
  });

  test("CA-5: X, Esc e velo chiudono senza effetti, il fuoco torna al pulsante e la password non resta", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      await openCalendars(page);
      const trigger = button(page, "Collega iCloud");
      const sheet = sheetOf(page);
      const closings = [
        () => sheet.getByRole("button", { name: "Chiudi" }).click(),
        () => page.keyboard.press("Escape"),
        () => page.locator(".velo").click({ position: { x: 5, y: 5 } }),
      ];
      for (const close of closings) {
        await trigger.click();
        await expect(mailField(sheet)).toBeFocused();
        await expect(passwordField(sheet)).toHaveValue("");
        await passwordField(sheet).fill(ICLOUD.appPassword);
        await close();
        await expect(sheet).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }
      expect(await logins(u)).toBe(0);
      expect(await u.accounts()).toHaveLength(0);
    });
  });

  test("CA-6: con i campi vuoti i due errori sono collegati ai campi e Apple non è chiamata", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      const sheet = await openSheet(page);
      await button(sheet, "Collega iCloud").click();
      for (const [field, text] of [
        [mailField(sheet), EMAIL_MISSING],
        [passwordField(sheet), PASSWORD_MISSING],
      ] as const) {
        await expect(sheet.getByText(text, { exact: true })).toBeVisible();
        await expect(field).toHaveAttribute("aria-invalid", "true");
        await expect(field).toHaveAccessibleDescription(
          new RegExp(text.replaceAll(".", "\\.")),
        );
      }
      await expect(mailField(sheet)).toBeFocused();
      expect(await logins(u)).toBe(0);
    });
  });

  test("CA-7: mail incompleta, password corta e mail di 255 caratteri danno errore senza chiamare Apple", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      const sheet = await openSheet(page);
      await send(sheet, "abcd-efgh-ij", "u.apple@example");
      await expect(
        sheet.getByText(EMAIL_INVALID, { exact: true }),
      ).toBeVisible();
      await expect(
        sheet.getByText(PASSWORD_INVALID, { exact: true }),
      ).toBeVisible();

      // Good values first, so that the two errors go away on a new send.
      const long = `${"a".repeat(255 - "@example.test".length)}@example.test`;
      expect(long).toHaveLength(255);
      await passwordField(sheet).fill("");
      // `maxlength` stops typing: a value written by the browser (autofill) not.
      await mailField(sheet).evaluate((input, value) => {
        const set = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )!.set!;
        set.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }, long);
      await button(sheet, "Collega iCloud").click();
      await expect(
        sheet.getByText(PASSWORD_MISSING, { exact: true }),
      ).toBeVisible();
      await expect(
        sheet.getByText(EMAIL_INVALID, { exact: true }),
      ).toBeVisible();
      await expect(mailField(sheet)).toHaveAttribute("aria-invalid", "true");
      expect(await logins(u)).toBe(0);
    });
  });
});

test.describe("collegare", () => {
  test("CA-8: spazi e maiuscole si tolgono; pagina dell'account con «Casa» accesa e niente «Spesa»", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      const sheet = await openSheet(page);
      await send(sheet, "ABCD EFGH IJKL MNOP", ` ${ICLOUD.email} `);
      await expect(page).toHaveURL(ACCOUNT_URL);
      await expect(h1(page)).toHaveText("iCloud di Ilaria");
      await expect(page.getByText(LINKED_TOAST)).toBeVisible();
      const main = page.getByRole("main");
      await expect(main).toContainText(ICLOUD.email);
      await expect(main.getByRole("switch")).toHaveCount(3);
      const casa = calendarRow(main, "Casa");
      await expect(rowSummary(casa)).toHaveText(
        "Gli altri vedono solo «occupato»",
      );
      await expectSwitch(casa, "Casa", true);
      for (const name of ["Condiviso da Anna", "Famiglia"]) {
        const row = calendarRow(main, name);
        await expect(rowSummary(row)).toHaveText("Non portato");
        await expectSwitch(row, name, false);
      }
      await expect(main).not.toContainText("Spesa");
      await expect(main).toContainText("Niente: è in sola lettura");
    });
  });

  // Il testo arriva con la richiesta condivisa #1283: oggi la pagina scrive
  // «Non leggiamo».
  test.fixme("spec §2 (#1283): per iCloud la riga è «Non salviamo» · «Invitati, note, allegati»", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await linkByRoute(page, u);
      await page.goto(`/calendari-collegati/account/${id}`);
      const main = page.getByRole("main");
      await expect(main).toContainText(
        /Non salviamo\s*Invitati, note, allegati/,
      );
      await expect(main).not.toContainText("Non leggiamo");
    });
  });

  test("CA-9: collegare di nuovo dal «+» dice «è già collegato», una sola riga e credenziale nuova", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await linkByRoute(page, u);
      const [before] = await u.accounts();
      await openCalendars(page);
      await button(page, "Collega un altro calendario").click();
      await button(addSheet(page), "Collega iCloud").click();
      const sheet = sheetOf(page);
      await expect(mailField(sheet)).toBeFocused();
      await send(sheet, ICLOUD.appPassword);
      await expect(
        page.getByText(`${ICLOUD.email} è già collegato.`),
      ).toBeVisible();
      await expect(sheet).toHaveCount(0);
      await expect(page).toHaveURL(/\/calendari-collegati$/);
      await expect(page.getByRole("link", { name: /^iCloud di / })).toHaveCount(
        1,
      );
      const after = await u.accounts();
      expect(after).toHaveLength(1);
      expect(after[0]!.credentials_ciphertext).not.toBe(
        before!.credentials_ciphertext,
      );
    });
  });

  test("CA-10: Apple rifiuta: foglio aperto con l'avviso, password vuota e a fuoco, nessun account", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      const sheet = await openSheet(page);
      await send(sheet, WRONG_PASSWORD);
      await expect(sheet.getByRole("alert")).toHaveText(REFUSED);
      await expect(passwordField(sheet)).toHaveValue("");
      await expect(passwordField(sheet)).toBeFocused();
      await expect(mailField(sheet)).toHaveValue(ICLOUD.email);
      expect(await u.accounts()).toHaveLength(0);
    });
  });

  test("CA-11: iCloud irraggiungibile per 6 volte non conta, il settimo tentativo collega", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await failICloud(u, { unreachable: true });
      await u.signIn(page);
      const sheet = await openSheet(page);
      for (let i = 1; i <= 6; i += 1) {
        const answer = page.waitForResponse((r) => r.url().includes(ROUTE));
        await send(sheet, ICLOUD.appPassword);
        await answer;
        await expect(passwordField(sheet)).toHaveValue("");
        await expect(sheet.getByRole("alert")).toHaveText(UNAVAILABLE);
        await expect(sheet.getByRole("alert")).toBeVisible();
      }
      expect(await u.accounts()).toHaveLength(0);
      expect(await attempts(u)).toHaveLength(0);

      await failICloud(u, { unreachable: false });
      await send(sheet, ICLOUD.appPassword);
      await expect(page).toHaveURL(ACCOUNT_URL);
      expect(await u.accounts()).toHaveLength(1);
    });
  });
});

test.describe("limite di tentativi", () => {
  test("CA-12: dopo 5 rifiuti si vede l'ora, Apple non è chiamata, 16 minuti dopo si collega", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      for (let i = 0; i < 5; i += 1) {
        const { body } = await postRoute(page, u, WRONG_PASSWORD);
        expect(body.outcome).toBe("refused");
      }
      const rows = await attempts(u);
      expect(rows).toHaveLength(5);
      // Il quinto più recente di cinque è il più vecchio.
      const until = clock(
        new Date(Date.parse(rows[0]!.created_at) + 15 * 60_000),
      );

      const sheet = await openSheet(page);
      await send(sheet, ICLOUD.appPassword);
      await expect(sheet.getByRole("alert")).toHaveText(
        `Troppi tentativi. Riprova dalle ${until}.`,
      );
      await expect(passwordField(sheet)).toHaveValue("");
      expect(await logins(u)).toBe(5);

      for (const row of rows) {
        const { error } = await u.user.admin
          .from("calendar_link_attempts")
          .update({
            created_at: new Date(
              Date.parse(row.created_at) - 16 * 60_000,
            ).toISOString(),
          })
          .eq("id", row.id);
        expect(error).toBeNull();
      }
      await send(sheet, ICLOUD.appPassword);
      await expect(page).toHaveURL(ACCOUNT_URL);
    });
  });

  test("CA-13: 8 richieste in parallelo con la password sbagliata: al massimo 5 arrivano ad Apple", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      // Apple answers slowly, so the requests really overlap.
      await failICloud(u, { slowMs: 2_000 });
      await u.signIn(page);
      const answers = await Promise.all(
        Array.from({ length: 8 }, () => postRoute(page, u, WRONG_PASSWORD)),
      );
      const outcomes = answers.map((a) => a.body.outcome);
      expect(await logins(u)).toBeLessThanOrEqual(5);
      expect(
        outcomes.filter((o) => o === "too_many").length,
      ).toBeGreaterThanOrEqual(3);
      expect(
        outcomes.filter((o) => o !== "too_many" && o !== "refused"),
      ).toEqual([]);
      expect((await attempts(u)).length).toBeLessThanOrEqual(5);
    });
  });

  test("CA-14: il blocco di U non tocca Rita, e un collegamento riuscito azzera il conto", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      for (let i = 0; i < 5; i += 1) await postRoute(page, u, WRONG_PASSWORD);
      expect((await postRoute(page, u)).body.outcome).toBe("too_many");

      const context = await browser.newContext({ baseURL: u.baseURL });
      try {
        const rita = await context.newPage();
        await linkByRoute(rita, u.asRita);
      } finally {
        await context.close();
      }
    });

    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await page.context().clearCookies();
      await u.signIn(page);
      for (let i = 0; i < 4; i += 1) await postRoute(page, u, WRONG_PASSWORD);
      expect(await attempts(u)).toHaveLength(4);
      expect((await postRoute(page, u)).body.outcome).toBe("linked");
      expect(await attempts(u)).toHaveLength(0);
    });
  });
});

test.describe("il foglio dopo ogni risposta", () => {
  test("la password si svuota dopo ogni risposta del server, anche senza rete, e l'avviso è quello giusto", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      const sheet = await openSheet(page);
      const cases: Array<[number, Record<string, unknown> | null, RegExp]> = [
        [200, { outcome: "refused" }, /^Apple non ha accettato/],
        [200, { outcome: "unavailable" }, /^iCloud non risponde/],
        [
          200,
          { outcome: "too_many", retryAt: "9:05" },
          /^Troppi tentativi\. Riprova dalle 9:05\.$/,
        ],
        [200, { outcome: "limit" }, /^Hai già collegato 5 account/],
        [200, { outcome: "not_configured" }, /^Per ora non è possibile/],
        [500, { outcome: "error" }, new RegExp(`^${NETWORK}$`)],
        // No answer at all: the network.
        [0, null, new RegExp(`^${NETWORK}$`)],
      ];
      let current = cases[0]!;
      await page.route(`**${ROUTE}`, (route) =>
        current[0] === 0
          ? route.abort()
          : route.fulfill({ status: current[0], json: current[1] }),
      );
      for (const next of cases) {
        current = next;
        await send(sheet, ICLOUD.appPassword);
        await expect(sheet.getByRole("alert")).toHaveText(next[2]);
        await expect(passwordField(sheet)).toHaveValue("");
        await expect(passwordField(sheet)).toHaveAttribute("type", "password");
        await expect(mailField(sheet)).toHaveValue(ICLOUD.email);
      }
      // Anche un 422 del server svuota la password.
      current = [422, { outcome: "invalid", fields: ["email"] }, /./];
      await send(sheet, ICLOUD.appPassword);
      await expect(
        sheet.getByText(EMAIL_INVALID, { exact: true }),
      ).toBeVisible();
      await expect(passwordField(sheet)).toHaveValue("");
    });
  });

  test("durante l'invio il foglio è bloccato, i campi in sola lettura e parte una richiesta sola", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      const sheet = await openSheet(page);
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      let requests = 0;
      await page.route(`**${ROUTE}`, async (route) => {
        requests += 1;
        await gate;
        await route.fulfill({ json: { outcome: "unavailable" } });
      });
      await send(sheet, ICLOUD.appPassword);
      const submit = sheet.locator('button[type="submit"]');
      await expect(submit).toHaveAttribute("aria-busy", "true");
      await expect(mailField(sheet)).toHaveAttribute("readonly", "");
      await expect(passwordField(sheet)).toHaveAttribute("readonly", "");
      await submit.click({ force: true });
      await passwordField(sheet).press("Enter");
      await page.keyboard.press("Escape");
      await expect(sheet).toBeVisible();
      release();
      await expect(sheet.getByRole("alert")).toHaveText(UNAVAILABLE);
      expect(requests).toBe(1);
    });
  });

  test("senza rete il pulsante è inattivo con la nota, e non parte niente", async ({
    page,
    context,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      const sheet = await openSheet(page);
      await context.setOffline(true);
      const submit = button(sheet, "Collega iCloud");
      await expect(submit).toHaveAttribute("aria-disabled", "true");
      await expect(
        sheet.getByText(
          "Sei offline: per collegare iCloud serve la connessione.",
          { exact: true },
        ),
      ).toBeVisible();
      await mailField(sheet).fill(ICLOUD.email);
      await passwordField(sheet).fill(ICLOUD.appPassword);
      await submit.click({ force: true });
      await context.setOffline(false);
      await expect(submit).not.toHaveAttribute("aria-disabled", "true");
      expect(await logins(u)).toBe(0);
    });
  });
});

test.describe("password protetta", () => {
  test("CA-15: indirizzi, HTML, risposte, cookie e memoria del browser non hanno la password", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      const addresses: string[] = [];
      page.on("request", (request) => addresses.push(request.url()));
      page.on("framenavigated", (frame) => addresses.push(frame.url()));
      const bodies = watchBodies(page);
      const html: string[] = [];

      const sheet = await openSheet(page);
      await send(sheet, WRONG_PASSWORD);
      await expect(sheet.getByRole("alert")).toHaveText(REFUSED);
      html.push(await page.content());
      await send(sheet, ICLOUD.appPassword);
      await expect(page).toHaveURL(ACCOUNT_URL);
      await expect(page.getByText(LINKED_TOAST)).toBeVisible();
      html.push(await page.content());
      addresses.push(
        ...(await page.evaluate(() => [
          window.location.href,
          JSON.stringify(window.history.state),
          ...performance.getEntries().map((entry) => entry.name),
        ])),
      );

      expectNoSecret(addresses.join("\n"), "indirizzi e cronologia");
      expectNoSecret(html.join("\n"), "HTML");
      expectNoSecret((await bodies.texts()).join("\n"), "risposte");
      expectNoSecret(await browserKeeps(page), "cookie o memoria");
      expect(html.join("\n")).not.toContain(WRONG_PASSWORD);
      expect(addresses.join("\n")).not.toContain(ICLOUD.email);
      expect(addresses.join("\n")).not.toContain(
        encodeURIComponent(ICLOUD.email),
      );
    });
  });

  test("CA-16: il modulo inviato dal browser senza gli script non porta mail né password", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      const sheet = await openSheet(page);
      await mailField(sheet).fill(ICLOUD.email);
      await passwordField(sheet).fill(ICLOUD.appPassword);
      const sent = page.waitForRequest(
        (request) =>
          request.url().includes(ROUTE) && request.method() === "POST",
      );
      // `submit()` fires no submit event: the browser sends the form by itself,
      // as when the script of the page is not there yet.
      await sheet
        .locator("form")
        .evaluate((form) => (form as HTMLFormElement).submit());
      const request = await sent;
      expect(request.url()).not.toContain("example.test");
      expectNoSecret(request.url(), "indirizzo");
      expect(request.postData() ?? "").toBe("");
      await expect(page).toHaveURL(/\/calendari-collegati$/);
      await expect(h1(page)).toHaveText("Calendari collegati");
      expect(await logins(u)).toBe(0);
      expect(await u.accounts()).toHaveLength(0);
    });
  });

  test("CA-17: credenziale cifrata, illeggibile con la sessione di U come i tentativi", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await linkByRoute(page, u);
      const [account] = await u.accounts();
      const cipher = account!.credentials_ciphertext;
      expect(cipher).toMatch(/^v\d+:/);
      expectNoSecret(cipher, "credentials_ciphertext");
      expect(cipher).not.toContain(ICLOUD.email);

      const credentials = await u.user.client
        .from("calendar_accounts")
        .select("credentials_ciphertext");
      expect(credentials.error).not.toBeNull();
      expect(credentials.data).toBeNull();
      const tries = await u.user.client
        .from("calendar_link_attempts")
        .select("id");
      expect(tries.error).not.toBeNull();
      expect(tries.data).toBeNull();
    });
  });

  test("CA-19: la rotta risponde 405 a GET, 403 a un altro Origin, 401 senza sessione, 413 a 3 KB, mai in cache", async ({
    page,
    request,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await prepareICloud(u);
      await u.signIn(page);
      const origin = new URL(u.baseURL).origin;
      const data = { email: ICLOUD.email, password: ICLOUD.appPassword };
      const big = JSON.stringify({ ...data, filler: "x".repeat(3 * 1024) });

      const answers = [
        [405, await page.request.get(ROUTE, { maxRedirects: 0 })],
        [
          403,
          await page.request.post(ROUTE, {
            headers: { Origin: "https://altro.example" },
            data,
            maxRedirects: 0,
          }),
        ],
        [
          401,
          await request.post(ROUTE, {
            headers: { Origin: origin },
            data,
            maxRedirects: 0,
          }),
        ],
        [
          413,
          await page.request.post(ROUTE, {
            headers: { Origin: origin, "Content-Type": "application/json" },
            data: big,
            maxRedirects: 0,
          }),
        ],
      ] as const;
      for (const [status, response] of answers) {
        expect(response.status()).toBe(status);
        expect(response.headers()["cache-control"]).toContain("no-store");
        expectNoSecret(await response.text(), `risposta ${status}`);
      }
      expect(await logins(u)).toBe(0);
      expect(await u.accounts()).toHaveLength(0);
    });
  });
});
