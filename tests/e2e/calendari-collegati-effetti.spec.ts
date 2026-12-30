import type { Page } from "@playwright/test";
import {
  GOOGLE,
  at,
  createNestEvent,
  expect,
  linkInBackground,
  needsFake,
  test,
  today,
  tomorrow,
  waitHydrated,
  withLinker,
  withLinkerRita,
  type Linker,
} from "../fixtures/calendari-collegati";
import {
  barEditButton,
  buttonOf,
  detailPath,
  editDialog,
  fieldOf,
  groupOf,
  openForm,
  pageEditButton,
  pressSave,
  toastOf,
} from "../fixtures/impegni";
import { expectReady, rowsOf, typeSearch } from "../fixtures/ricerca";

// «Calendari collegati» (#34, parte 2): effetti sulle altre pagine (CA-45 ...
// CA-48, CA-53, CA-54, CA-57). Con A12 (#545) i calendari sono in sola lettura:
// «Anche su» non c'è più. Fornitore finto, utenti usa e getta: U
// (amministratore) e Rita (seconda adulta dello stesso Nest). Ogni test pulisce
// nel `finally`.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 120_000 });

const VISITA = "Visita in banca";
const NUOTO = "Nuoto Sofia";

/** U with Google linked, «Personale» ready for the events given. */
async function linkedWithVisit(
  browser: Parameters<typeof linkInBackground>[0],
  u: Linker,
  visibility: "private" | "busy" | "household" = "busy",
  startHour = 10,
  day = today(),
) {
  await u.prepare(GOOGLE);
  await linkInBackground(browser, u, "google");
  await u.setCalendar("Personale", { visibility });
  await u.provide(GOOGLE, "personale", [
    {
      id: "visita",
      title: VISITA,
      location: "Via Roma 1",
      startsAt: at(day, startHour),
      endsAt: at(day, startHour + 1),
    },
  ]);
  await u.fake.sync(u.user.id);
  await u.waitForEvents(VISITA, 1);
}

/**
 * Records the answers of the functions that tell where an event comes from,
 * as the browser of an adult sees them (LEZIONI: the network, not only the DOM).
 */
function watchSourceAnswers(page: Page) {
  const pending: Promise<string>[] = [];
  const rpc =
    /\/rest\/v1\/rpc\/(list_household_events_with_source|list_calendar_events|get_event_calendar_link|search_household)$/;
  page.on("response", (response) => {
    if (!rpc.test(new URL(response.url()).pathname)) return;
    pending.push(response.text().catch(() => ""));
  });
  return {
    count: () => pending.length,
    /** Fails if any answer names the provider, the calendar or the mail. */
    async expectNoOrigin() {
      for (const text of await Promise.all(pending)) {
        expect(text).not.toMatch(/google|outlook|personale|u\.finto@example/i);
      }
    },
  };
}

async function visitId(u: Linker): Promise<string> {
  return (await u.events(VISITA))[0]!.id;
}

/**
 * The row of the linked calendars in the profile. By role: while the page
 * streams in, React keeps a second copy of it in a hidden `div`, which is not
 * in the accessibility tree (a selector on the class matches both, #1297).
 */
const calendarsRow = (page: Page) =>
  page.getByRole("link", { name: /^Calendari collegati/ });

test.describe("righe di Profilo e Nest", () => {
  test("CA-54: senza account collegati il profilo dice «Nessuno collegato» senza numero e il Nest non ha più la riga (A13)", async ({
    page,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.signIn(page);
      await page.goto("/profilo");
      const row = calendarsRow(page);
      await expect(row).toBeVisible();
      await expect(row.locator(".riga-lista__info")).toHaveText(
        "Nessuno collegato",
      );
      await expect(row.locator(".riga-lista__valore")).toHaveCount(0);

      // A13 (#546, CA-10): «Il tuo Nest» has no «Calendari collegati» row any more.
      await page.goto("/nest");
      await expect(
        page.getByRole("heading", { level: 2, name: /^Persone \d+$/ }),
      ).toBeVisible();
      await expect(page.getByText("Calendari collegati")).toHaveCount(0);
    });
  });

  test("CA-53: con Google collegato il profilo dice «Google» senza numero, il Nest non ha più la riga «Google · n attivi» (A13)", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await linkInBackground(browser, u, "google");
      await u.setCalendar("Tennis", { is_enabled: true });
      const on = (await u.calendars()).filter((c) => c.is_enabled).length;
      expect(on).toBe(2);

      await u.signIn(page);
      await page.goto("/profilo");
      const row = calendarsRow(page);
      await expect(row.locator(".riga-lista__info")).toHaveText("Google");
      // The simplified profile (#550) shows only the services, with no number.
      await expect(row.locator(".riga-lista__valore")).toHaveCount(0);

      // A13 (#546, CA-10): the Nest has no row of the linked calendars any more,
      // so «Google · n attivi» is not shown there.
      await page.goto("/nest");
      await expect(
        page.getByRole("heading", { level: 2, name: /^Persone \d+$/ }),
      ).toBeVisible();
      await expect(page.getByText("Calendari collegati")).toHaveCount(0);
      await expect(page.getByText(`Google · ${on} attivi`)).toHaveCount(0);
    });
  });
});

test.describe("etichetta della fonte", () => {
  test("CA-45: «Visita in banca» importata ha l'etichetta «Google» per U e nessuna riga con «Google» per Rita", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      // The visit is at 9:30 and the page thinks it is 8:30, whatever the hour of the run.
      await linkedWithVisit(browser, u, "household", 9);
      await page.clock.setFixedTime(new Date(at(today(), 8, 30)));

      await u.signIn(page);
      await page.goto("/oggi");
      const next = page.getByRole("link", { name: new RegExp(VISITA) });
      await expect(next.first()).toBeVisible();
      await expect(next.first()).toContainText("Google");

      // Leave the app before dropping the session: a page left open can notice
      // it is gone, go to /accesso and interrupt the next `goto` (#1195).
      await page.goto("about:blank");
      await page.context().clearCookies();
      await u.rita.signInContext(page.context(), baseURL as string);
      const seen = watchSourceAnswers(page);
      await page.goto("/oggi");
      // With the lens «Io» Oggi shows only what is hers (A1a): the visit of
      // U is Rita's to see with the lens «Nest».
      await expect(async () => {
        await page.getByRole("button", { name: /Nest/ }).first().click();
        await expect(
          page.getByRole("link", { name: new RegExp(VISITA) }).first(),
        ).toBeVisible({ timeout: 2000 });
      }).toPass();
      await expect(page.getByRole("main")).not.toContainText("Google");
      // The network too: what reached Rita's browser has no provider, calendar or mail.
      await expect.poll(() => seen.count()).toBeGreaterThan(0);
      await seen.expectNoOrigin();
    });
  });
});

test.describe("etichetta della fonte nella ricerca", () => {
  test("CA-45: nella ricerca «Visita in banca» ha l'etichetta «Google» per U e non per Rita", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      await linkedWithVisit(browser, u, "household", 10, tomorrow());

      await u.signIn(page);
      await page.goto("/ricerca");
      await expectReady(page);
      await typeSearch(page, "Visita");
      await expect(rowsOf(page, "event").first()).toContainText(VISITA);
      await expect(rowsOf(page, "event").first()).toContainText("Google");

      await page.goto("about:blank");
      await page.context().clearCookies();
      await u.rita.signInContext(page.context(), baseURL as string);
      const seen = watchSourceAnswers(page);
      await page.goto("/ricerca");
      await expectReady(page);
      await typeSearch(page, "Visita");
      await expect(rowsOf(page, "event").first()).toContainText(VISITA);
      await expect(rowsOf(page, "event").first()).not.toContainText("Google");
      await expect.poll(() => seen.count()).toBeGreaterThan(0);
      await seen.expectNoOrigin();
    });
  });
});

test.describe("impegni importati in Dettaglio", () => {
  test("CA-46 e CA-47: U apre Modifica, i campi sono bloccati, «Chi lo vede» no, non c'è «Elimina impegno» né un interruttore; «Solo io» resta dopo una sincronizzazione", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await linkedWithVisit(browser, u);
      const id = await visitId(u);
      await u.signIn(page);
      await page.goto(detailPath(id));
      await waitHydrated(page.getByRole("heading", { level: 1 }));
      await expect(page.getByRole("main")).toContainText("Google");

      const dialog = await openForm(page);
      await expect(dialog).toContainText("Si cambia su Google");
      for (const label of ["Titolo", "Giorno", "Dalle", "Alle", "Dove"]) {
        await expect(fieldOf(dialog, label)).toBeDisabled();
      }
      await expect(fieldOf(dialog, "Si ripete")).toBeDisabled();
      const solo = groupOf(dialog, "Chi lo vede").getByRole("button", {
        name: "Solo io",
        exact: true,
      });
      await expect(solo).toBeEnabled();
      await expect(buttonOf(dialog, "Elimina impegno")).toHaveCount(0);
      await expect(dialog.getByRole("switch")).toHaveCount(0);

      await solo.click();
      await pressSave(page);
      await expect(toastOf(page, "Modifiche salvate")).toBeVisible();
      await expect(editDialog(page)).toHaveCount(0);
      expect((await u.events(VISITA))[0]?.visibility).toBe("private");

      await u.fake.sync(u.user.id);
      expect((await u.events(VISITA))[0]?.visibility).toBe("private");
      const calendar = (await u.calendars()).find(
        (c) => c.name === "Personale",
      );
      expect(calendar?.visibility).toBe("busy");
    });
  });

  test("CA-48: Rita vede l'impegno «Tutti» ma non ha «Modifica», e una modifica o una cancellazione con la sua sessione è rifiutata", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      await linkedWithVisit(browser, u, "household");
      const id = await visitId(u);
      await u.rita.signInContext(page.context(), baseURL as string);
      const seen = watchSourceAnswers(page);
      await page.goto(detailPath(id));
      await expect(
        page.getByRole("heading", { level: 1, name: VISITA }),
      ).toBeVisible();
      await expect(pageEditButton(page)).toHaveCount(0);
      await expect(barEditButton(page)).toHaveCount(0);
      await expect(page.getByRole("main")).not.toContainText("Google");
      await expect.poll(() => seen.count()).toBeGreaterThan(0);
      await seen.expectNoOrigin();

      const change = await u.rita.client
        .from("events")
        .update({ title: "Cambiato" })
        .eq("id", id);
      expect(change.error).not.toBeNull();
      const removal = await u.rita.client.from("events").delete().eq("id", id);
      expect(removal.error).not.toBeNull();
      const rows = await u.events(VISITA);
      expect(rows).toHaveLength(1);
    });
  });
});

test.describe("sola lettura (#545)", () => {
  test("CA-34 (#545): nel dettaglio e nel modulo di un impegno di U, con Google collegato, non c'è «Anche su» e salvando non parte niente verso Google", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await linkInBackground(browser, u, "google");
      await createNestEvent(u, NUOTO, today(), [17, 0], [18, 0]);
      const id = (await u.events(NUOTO))[0]!.id;
      await u.signIn(page);
      await page.goto(detailPath(id));
      await waitHydrated(page.getByRole("heading", { level: 1 }));
      await expect(page.getByRole("main")).not.toContainText("Anche su");
      await expect(page.getByRole("main").getByRole("switch")).toHaveCount(0);
      const dialog = await openForm(page);
      await expect(dialog.getByRole("switch")).toHaveCount(0);
      await expect(dialog).not.toContainText("Anche su");

      await fieldOf(dialog, "Titolo").fill(`${NUOTO} 2`);
      await pressSave(page);
      await expect(toastOf(page, "Modifiche salvate")).toBeVisible();
      // The event is not sent, not even by a sync; the adapters themselves
      // cannot write (#1139, `calendari-sola-lettura.spec.ts`).
      expect((await u.fake.sync(u.user.id)).results).toEqual(["ok"]);
      const links = await u.user.admin
        .from("event_external_links")
        .select("id")
        .eq("event_id", id);
      expect(links.error).toBeNull();
      expect(links.data).toHaveLength(0);
    });
  });
});

test.describe("«I tuoi dati»", () => {
  test("CA-57: il file ha la sezione dei calendari con Google, la mail e le impostazioni, e nessun token", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      await u.prepare(GOOGLE);
      await linkInBackground(browser, u, "google");
      await u.signIn(page);
      const response = await page.request.post("/profilo/dati");
      expect(response.status()).toBe(200);
      const text = await response.text();
      const file = JSON.parse(text) as {
        calendari_collegati: Array<{
          servizio: string;
          mail: string;
          calendari: Array<{ nome: string; chi_lo_vede: string }>;
        }>;
      };
      expect(file.calendari_collegati).toHaveLength(1);
      const account = file.calendari_collegati[0]!;
      expect(account.servizio).toBe("Google");
      expect(account.mail).toBe("u.finto@example.test");
      expect(account.calendari.map((c) => c.nome)).toContain("Personale");
      expect(account.calendari[0]).toHaveProperty("chi_lo_vede");
      for (const token of await u.tokens()) {
        expect(text).not.toContain(token);
      }
      expect(text).not.toContain("credentials");
    });
  });
});
