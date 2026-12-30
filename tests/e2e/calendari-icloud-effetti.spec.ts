import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import {
  ICLOUD,
  accountLinks,
  at,
  busyBlocks,
  button,
  createNestEvent,
  deleteOwnAccount,
  eventBlocks,
  expect,
  h1,
  inNewPage,
  leftovers,
  needsFake,
  openCalendars,
  openDay,
  ritaRemovesU,
  snapshot,
  test,
  today,
  tomorrow,
  waitHydrated,
  watchBodies,
  withLinker,
  withLinkerRita,
  type FakeEvent,
  type Linker,
} from "../fixtures/calendari-collegati";
import {
  WRONG_PASSWORD,
  attempts,
  failICloud,
  linkByRoute,
  logins,
  mailField,
  passwordField,
  postRoute,
  sheetOf,
} from "../fixtures/calendari-icloud";
import {
  detailPath,
  fieldOf,
  openForm,
  pressSave,
  toastOf,
} from "../fixtures/impegni";

// iCloud once linked (#36): what comes in, «Ricollega», «Scollega», deletion
// and isolation. Fake provider, throwaway users only.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 150_000 });

const CENA = "Cena con Anna";
const NOTE = "Portare il dolce";

const cena = (): FakeEvent => ({
  id: "cena",
  title: CENA,
  startsAt: at(tomorrow(), 20),
  endsAt: at(tomorrow(), 22),
  isPrivate: true,
  description: NOTE,
});

/** The calendars of the standard account, with «Cena con Anna» in «Casa». */
const withCena = () =>
  ICLOUD.calendars.map((calendar) =>
    calendar.id === "casa" ? { ...calendar, events: [cena()] } : calendar,
  );

async function importCena(u: Linker) {
  await u.fake.sync(u.user.id);
  await u.waitForEvents(CENA, 1);
}

test.describe("lettura", () => {
  test("CA-20: U vede «Cena con Anna» con l'etichetta «iCloud», Rita solo «Occupato», le note non sono salvate", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      await inNewPage(browser, u, async (other) => {
        await linkByRoute(other, u);
      });
      await u.setCalendar("Casa", { visibility: "household" });
      await u.fake.setEvents({
        userId: u.user.id,
        provider: "icloud",
        email: ICLOUD.email,
        calendarId: "casa",
        events: [cena()],
      });
      await importCena(u);

      // /calendario on the phone: the week with its rows.
      await u.signIn(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/calendario?settimana=${tomorrow()}`);
      const row = page.getByRole("link", { name: new RegExp(CENA) }).first();
      await expect(row).toBeVisible({ timeout: 20_000 });
      await expect(row).toContainText("iCloud");

      await page.goto("about:blank");
      await page.context().clearCookies();
      await u.rita.signInContext(page.context(), u.baseURL);
      const bodies = watchBodies(page);
      await openDay(page, tomorrow());
      await expect(busyBlocks(page)).toHaveCount(1);
      await expect(busyBlocks(page)).toContainText(
        "Ilaria ha un impegno, dalle 20:00 alle 22:00",
      );
      await expect(eventBlocks(page, CENA)).toHaveCount(0);
      const received = [await page.content(), ...(await bodies.texts())].join(
        "\n",
      );
      expect(received).not.toContain(CENA);
      expect(received).not.toContain(NOTE);
      expect(received).not.toContain(ICLOUD.email);

      for (const table of [
        "events",
        "calendar_accounts",
        "external_calendars",
      ]) {
        const { data, error } = await u.user.admin
          .from(table)
          .select("*")
          .eq("household_id", u.householdId);
        expect(error).toBeNull();
        expect(data!.length).toBeGreaterThan(0);
        expect(JSON.stringify(data)).not.toContain(NOTE);
      }
      const links = await u.user.admin
        .from("event_external_links")
        .select("*")
        .in(
          "calendar_id",
          (await u.calendars()).map((c) => c.id),
        );
      expect(links.error).toBeNull();
      expect(links.data!.length).toBeGreaterThan(0);
      expect(JSON.stringify(links.data)).not.toContain(NOTE);
    });
  });

  test("CA-23: creare, modificare e cancellare un impegno non scrive su iCloud, e non c'è «Anche su iCloud»", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await linkByRoute(page, u);
      await createNestEvent(u, "Nuoto", today(), [17, 0], [18, 0]);
      const id = (await u.events("Nuoto"))[0]!.id;
      // A sync never links a FamilyNest event to iCloud: it is not sent. Read
      // before the deletion, which would drop the links anyway.
      const expectNotSent = async () => {
        expect((await u.fake.sync(u.user.id)).results).toEqual(["ok"]);
        const links = await u.user.admin
          .from("event_external_links")
          .select("id")
          .eq("event_id", id);
        expect(links.error).toBeNull();
        expect(links.data).toHaveLength(0);
      };
      await expectNotSent();

      await page.goto(detailPath(id));
      await waitHydrated(page.getByRole("heading", { level: 1 }));
      await expect(page.getByRole("main")).not.toContainText("Anche su");
      const dialog = await openForm(page);
      await expect(dialog).not.toContainText("Anche su");
      await fieldOf(dialog, "Titolo").fill("Nuoto 2");
      await pressSave(page);
      await expect(toastOf(page, "Modifiche salvate")).toBeVisible();
      await expectNotSent();

      const removal = await u.user.client.from("events").delete().eq("id", id);
      expect(removal.error).toBeNull();
      expect(await u.events("Nuoto 2")).toHaveLength(0);
      await u.fake.sync(u.user.id);

      const log = await u.fake.log(u.user.id);
      expect(log.filter((entry) => entry.action !== "login")).toEqual([]);
      expect(await logins(u)).toBe(1);
    });
  });
});

test.describe("ricollega, scollega, cancellazione", () => {
  for (const from of ["elenco", "pagina dell'account"] as const) {
    test(`CA-24: «Da ricollegare» dall'${from}: foglio con la mail fissa, poi «ricollegato»`, async ({
      page,
      baseURL,
    }) => {
      needsFake();
      await withLinker(baseURL, async (u) => {
        const accountId = await linkByRoute(page, u);
        await failICloud(u, {
          refuseFrom: new Date(Date.now() - 1_000).toISOString(),
        });
        expect((await u.fake.sync(u.user.id)).results).toEqual(["auth_error"]);

        if (from === "elenco") {
          await openCalendars(page);
          await expect(
            page.getByRole("link", { name: /^iCloud di / }),
          ).toContainText("Da ricollegare");
        } else {
          await page.goto(`/calendari-collegati/account/${accountId}`);
          await waitHydrated(h1(page));
        }
        const again = button(page, "Collega di nuovo");
        await again.click();
        const sheet = sheetOf(page, "Ricollega iCloud");
        await expect(sheet).toContainText(ICLOUD.email);
        await expect(mailField(sheet)).toHaveCount(0);
        await expect(sheet.locator("input")).toHaveCount(1);
        await expect(passwordField(sheet)).toHaveValue("");
        await expect(passwordField(sheet)).toBeFocused();

        // Still refused: the password is emptied and the sheet stays.
        await passwordField(sheet).fill(ICLOUD.appPassword);
        await button(sheet, "Ricollega iCloud").click();
        await expect(sheet.getByRole("alert")).toContainText(
          "Apple non ha accettato",
        );
        await expect(passwordField(sheet)).toHaveValue("");
        await expect(passwordField(sheet)).toBeFocused();

        await failICloud(u, { refuseFrom: null });
        await passwordField(sheet).fill(ICLOUD.appPassword);
        await button(sheet, "Ricollega iCloud").click();
        await expect(
          page.getByText(`${ICLOUD.email} ricollegato.`),
        ).toBeVisible();
        await expect(sheet).toHaveCount(0);
        await expect(again).toHaveCount(0);
        await openCalendars(page);
        await expect(
          page.getByRole("link", { name: /^iCloud di / }),
        ).toHaveCount(1);
        await expect(page.getByText("Da ricollegare")).toHaveCount(0);
        expect(await u.accounts()).toHaveLength(1);
      });
    });
  }

  test("CA-25: «Scollega l'account iCloud» toglie tutto e propone account.apple.com", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const accountId = await linkByRoute(page, u, withCena());
      await importCena(u);
      const before = await snapshot(u);

      await page.goto(`/calendari-collegati/account/${accountId}`);
      await waitHydrated(h1(page));
      await button(page, "Scollega l'account iCloud").click();
      const confirm = page.getByRole("alertdialog", {
        name: `Scollegare «${ICLOUD.email}»?`,
        exact: true,
      });
      await expect(confirm).toContainText(
        "Gli impegni di iCloud spariscono da FamilyNest e cancelliamo la password per app. Su iCloud non cambia niente.",
      );
      await button(confirm, "Scollega").click();

      await expect(page).toHaveURL(/\/calendari-collegati$/);
      await expect(page.getByText("iCloud scollegato.")).toBeVisible();
      const link = page.getByRole("link", {
        name: /^Apri account\.apple\.com/,
      });
      await expect(link).toHaveAttribute("href", "https://account.apple.com/");
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      await expect(page.getByRole("link", { name: /^iCloud di / })).toHaveCount(
        0,
      );

      await openDay(page, tomorrow());
      await expect(eventBlocks(page, CENA)).toHaveCount(0);
      expect(await leftovers(u, before)).toEqual({
        accounts: 0,
        calendars: 0,
        links: 0,
        events: 0,
        queue: 0,
      });
      expect(await u.accounts()).toEqual([]);
    });
  });

  for (const who of ["U elimina l'account", "Rita toglie U dal Nest"]) {
    test(`CA-26: se ${who} non restano credenziali, impegni, tentativi né righe in coda`, async ({
      page,
      browser,
      baseURL,
    }) => {
      needsFake();
      await withLinkerRita(
        baseURL,
        async (u) => {
          await inNewPage(browser, u, async (other) => {
            await linkByRoute(other, u, withCena());
            const refused = await postRoute(other, u, WRONG_PASSWORD);
            expect(refused.body.outcome).toBe("refused");
          });
          await importCena(u);
          const before = await snapshot(u);
          expect(before.eventIds.length).toBeGreaterThan(0);
          expect(await attempts(u)).toHaveLength(1);

          if (who === "U elimina l'account") await deleteOwnAccount(u, page);
          else await ritaRemovesU(u, page);

          expect(await leftovers(u, before)).toEqual({
            accounts: 0,
            calendars: 0,
            links: 0,
            events: 0,
            queue: 0,
          });
          expect(await attempts(u)).toHaveLength(0);
        },
        { notCouple: true },
      );
    });
  }
});

test.describe("isolamento", () => {
  for (const viewer of ["Rita", "un adulto di un altro Nest"]) {
    test(`CA-27: ${viewer} sull'account iCloud di U riceve «non trovata» e nessun dato`, async ({
      page,
      browser,
      baseURL,
    }) => {
      needsFake();
      if (viewer !== "Rita") test.skip(!usersConfigured("A"), skipReason("A"));
      await withLinkerRita(baseURL, async (u) => {
        let accountId = "";
        await inNewPage(browser, u, async (other) => {
          accountId = await linkByRoute(other, u);
        });

        if (viewer === "Rita") {
          await u.rita.signInContext(page.context(), u.baseURL);
        } else {
          await signInAs(page.context(), u.baseURL, "A");
        }
        const bodies = watchBodies(page);
        if (viewer === "Rita") {
          await openCalendars(page);
          // A hidden copy of the content can be there for a moment while the
          // page is put on screen: the count waits for the final state.
          const empty = page.getByText("Nessun calendario collegato", {
            exact: true,
          });
          await expect(empty).toHaveCount(1);
          await expect(empty).toBeVisible();
          await expect(accountLinks(page)).toHaveCount(0);
          await expect(
            page.getByRole("link", { name: /^iCloud di / }),
          ).toHaveCount(0);
        }
        // No check on the HTTP status: with the progressive loading the page
        // answers 200. Decision on CA-27 in issue #36 (comment of 30/12/2026):
        // «non trovata» and no account data, email included, are what counts.
        await page.goto(`/calendari-collegati/account/${accountId}`);
        await expect(
          page.getByText("Pagina non trovata", { exact: true }),
        ).toBeVisible();
        const received = [await page.content(), ...(await bodies.texts())].join(
          "\n",
        );
        expect(received).not.toContain(ICLOUD.email);
      });
    });
  }
});
