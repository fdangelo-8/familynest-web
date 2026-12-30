import type { Browser, Page, Request, Route } from "@playwright/test";
import { signInAs, skipReason, usersConfigured } from "../fixtures/auth";
import {
  GOOGLE,
  PATH,
  alerts,
  calendarRow,
  expect,
  expectSwitch,
  h1,
  inNewPage,
  linkFromPage,
  needsFake,
  rowChoice,
  rowSummary,
  rowSwitch,
  test,
  waitHydrated,
  withLinker,
  withLinkerRita,
  type Linker,
} from "../fixtures/calendari-collegati";

// «Calendari collegati»: the page of an account never synchronised asks for one
// synchronisation and reads again (#1249, CA-1 ... CA-7). «Never synchronised»
// is made by emptying `last_synced_at` after the link; the POST is intercepted
// by the test (but one case goes to the real route).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 90_000 });

const SYNC_ROUTE = "**/calendari-collegati/sincronizza";
const WAITING = /in attesa del primo aggiornamento/;
const UPDATED = /aggiornato adesso/;
/** How long «no other POST» is watched (CA-2). */
const QUIET_MS = 5_000;

const isSync = (request: Request) =>
  request.method() === "POST" &&
  new URL(request.url()).pathname === "/calendari-collegati/sincronizza";

/** Every synchronisation the page asks for, with its body. */
function watchSyncs(page: Page): unknown[] {
  const bodies: unknown[] = [];
  page.on("request", (request) => {
    if (isSync(request)) bodies.push(request.postDataJSON());
  });
  return bodies;
}

/** No further synchronisation in the next five seconds. */
async function expectNoMoreSyncs(page: Page) {
  await expect(
    page.waitForRequest(isSync, { timeout: QUIET_MS }),
  ).rejects.toThrow();
}

/** Holds the POST of the page until `release`, then answers with `status`. */
async function holdSync(
  page: Page,
  status: number,
  beforeAnswer: () => Promise<void> = async () => undefined,
) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(SYNC_ROUTE, async (route: Route) => {
    await gate;
    await beforeAnswer();
    await route.fulfill({ status });
  });
  return { release };
}

async function setAccount(
  u: Linker,
  id: string,
  values: {
    last_synced_at?: string | null;
    status?: string;
    failing_since?: string;
  },
) {
  const { error } = await u.user.admin
    .from("calendar_accounts")
    .update(values)
    .eq("id", id);
  expect(error).toBeNull();
}

/**
 * Links Google for `u` in a browser of its own and returns the account once the
 * synchronisation of the link is over. The POST the new account page may send
 * is answered by the test, so nothing is left running on the server.
 */
async function linkedAccount(browser: Browser, u: Linker): Promise<string> {
  await u.prepare(GOOGLE);
  await inNewPage(browser, u, async (page) => {
    await page.route(SYNC_ROUTE, (route) => route.fulfill({ status: 204 }));
    await linkFromPage(page, "google");
    await expect
      .poll(async () => (await u.accounts())[0]?.last_synced_at, {
        timeout: 30_000,
      })
      .toBeTruthy();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
  return (await u.accounts())[0]!.id;
}

async function neverSyncedAccount(
  browser: Browser,
  u: Linker,
): Promise<string> {
  const id = await linkedAccount(browser, u);
  await setAccount(u, id, { last_synced_at: null });
  return id;
}

const markSynced = (u: Linker, id: string) => () =>
  setAccount(u, id, { last_synced_at: new Date().toISOString() });

async function openById(page: Page, id: string) {
  await page.goto(`${PATH}/account/${id}`);
  await expect(h1(page)).toContainText("Google di ");
  await waitHydrated(h1(page));
  return page.getByRole("main");
}

/** A mark that a reload of the document would lose. */
async function markDocument(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { sameDocument?: boolean }).sameDocument = true;
  });
}

const sameDocument = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { sameDocument?: boolean }).sameDocument,
  );

/** The names of the calendar rows, in the order of the page. */
async function rowOrder(page: Page): Promise<string[]> {
  const names = await page
    .getByRole("main")
    .getByRole("switch")
    .evaluateAll((switches) =>
      switches.map((s) => s.getAttribute("aria-label") ?? ""),
    );
  return names.map((name) => name.replace(/^Porta /, ""));
}

test.describe("primo aggiornamento dell'account", () => {
  test("CA-1: un account mai sincronizzato chiede una sola sincronizzazione e intanto è «in attesa»", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      await u.signIn(page);
      const syncs = watchSyncs(page);
      const sync = await holdSync(page, 204, markSynced(u, id));
      try {
        const asked = page.waitForRequest(isSync);
        const main = await openById(page, id);
        await asked;
        await expect(main.getByText(WAITING)).toBeVisible();
        expect(syncs).toEqual([{ accountId: id }]);
      } finally {
        sync.release();
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  });

  test("CA-2: alla risposta dice «aggiornato adesso» senza ricaricare e non chiede altro", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      await u.signIn(page);
      const syncs = watchSyncs(page);
      const sync = await holdSync(page, 204, markSynced(u, id));
      try {
        const asked = page.waitForRequest(isSync);
        const main = await openById(page, id);
        await asked;
        await expect(main.getByText(WAITING)).toBeVisible();
        await markDocument(page);

        const quiet = expectNoMoreSyncs(page);
        sync.release();
        await expect(main.getByText(UPDATED)).toBeVisible();
        await expect(main.getByText(WAITING)).toHaveCount(0);
        await quiet;
        expect(syncs).toHaveLength(1);
        expect(await sameDocument(page)).toBe(true);
      } finally {
        sync.release();
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  });

  test("CA-2: con la rotta vera la pagina si aggiorna da sola", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      await u.signIn(page);
      const syncs = watchSyncs(page);
      const answered = page.waitForResponse((response) =>
        isSync(response.request()),
      );
      const main = await openById(page, id);
      expect((await answered).status()).toBe(204);
      await expect(main.getByText(UPDATED)).toBeVisible();
      expect(syncs).toEqual([{ accountId: id }]);
      expect((await u.accounts())[0]!.last_synced_at).toBeTruthy();
    });
  });

  test("CA-3: con «Personale» scelto, dopo l'aggiornamento restano la scelta e l'ordine delle righe", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      const rows = await u.calendars(id);
      const change = async (
        name: string,
        values: { is_primary?: boolean; is_enabled?: boolean },
      ) => {
        const { error } = await u.user.admin
          .from("external_calendars")
          .update(values)
          .eq("id", rows.find((row) => row.name === name)!.id);
        expect(error).toBeNull();
      };
      // «Tennis» first, so «Personale» is not the calendar chosen by itself.
      await change("Personale", { is_primary: false, is_enabled: true });
      await change("Tennis", { is_primary: true, is_enabled: true });
      await change("Festività in Italia", { is_enabled: false });
      const order = ["Tennis", "Personale", "Festività in Italia"];

      await u.signIn(page);
      // A new read would put «Festività», now switched on, before «Personale».
      const sync = await holdSync(page, 204, async () => {
        await change("Festività in Italia", { is_enabled: true });
        await markSynced(u, id)();
      });
      try {
        const main = await openById(page, id);
        expect(await rowOrder(page)).toEqual(order);
        await expect(
          page.getByRole("group", { name: "Come si vede «Tennis»" }),
        ).toBeVisible();
        await rowChoice(calendarRow(main, "Personale")).click();
        await expect(
          page.getByRole("group", { name: "Come si vede «Personale»" }),
        ).toBeVisible();
        await markDocument(page);

        sync.release();
        await expect(main.getByText(UPDATED)).toBeVisible();
        await expectSwitch(
          calendarRow(main, "Festività in Italia"),
          "Festività in Italia",
          true,
        );
        await expect(
          page.getByRole("group", { name: "Come si vede «Personale»" }),
        ).toBeVisible();
        expect(await rowOrder(page)).toEqual(order);
        expect(await sameDocument(page)).toBe(true);
      } finally {
        sync.release();
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  });

  test("CA-4: se la sincronizzazione risponde 500 la pagina resta usabile, senza errore e senza altri tentativi", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      await u.signIn(page);
      const syncs = watchSyncs(page);
      const sync = await holdSync(page, 500);
      try {
        const asked = page.waitForRequest(isSync);
        const main = await openById(page, id);
        await asked;

        const quiet = expectNoMoreSyncs(page);
        sync.release();
        await quiet;
        expect(syncs).toHaveLength(1);
        await expect(main.getByText(WAITING)).toBeVisible();
        await expect(alerts(page)).toHaveCount(0);

        const row = calendarRow(main, "Personale");
        const toggle = rowSwitch(row, "Personale");
        await expect(toggle).toBeEnabled();
        await expect(toggle).not.toHaveAttribute("aria-disabled", "true");
        await expectSwitch(row, "Personale", true);
        await toggle.click();
        await expectSwitch(row, "Personale", false);
        await expect(rowSummary(row)).toHaveText("Non portato in FamilyNest");
        await expect
          .poll(
            async () =>
              (await u.calendars(id)).find((c) => c.name === "Personale")
                ?.is_enabled,
          )
          .toBe(false);
      } finally {
        sync.release();
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  });

  test("CA-5: senza calendari salvati, la riga salvata durante la sincronizzazione compare senza ricaricare", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      const admin = u.user.admin;
      const saved = await admin
        .from("external_calendars")
        .select("*")
        .eq("account_id", id)
        .eq("name", "Personale")
        .single();
      expect(saved.error).toBeNull();
      const removed = await admin
        .from("external_calendars")
        .delete()
        .eq("account_id", id);
      expect(removed.error).toBeNull();

      await u.signIn(page);
      const sync = await holdSync(page, 204, async () => {
        const { error } = await admin
          .from("external_calendars")
          .insert(saved.data!);
        expect(error).toBeNull();
        await markSynced(u, id)();
      });
      try {
        const main = await openById(page, id);
        const empty = main.getByText("Nessun calendario in questo account", {
          exact: true,
        });
        await expect(empty).toBeVisible();
        await expect(main.getByRole("switch")).toHaveCount(0);
        await markDocument(page);

        sync.release();
        await expect(rowSwitch(main, "Personale")).toBeVisible();
        await expect(empty).toHaveCount(0);
        expect(await sameDocument(page)).toBe(true);
      } finally {
        sync.release();
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  });

  test("CA-6: un account sincronizzato 10 minuti fa non chiede nessuna sincronizzazione", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await linkedAccount(browser, u);
      await setAccount(u, id, {
        last_synced_at: new Date(Date.now() - 600_000).toISOString(),
      });
      await u.signIn(page);
      const syncs = watchSyncs(page);
      const main = await openById(page, id);
      await expect(main.getByText(/aggiornato 1\d minuti fa/)).toBeVisible();
      await expectNoMoreSyncs(page);
      expect(syncs).toEqual([]);
    });
  });

  test("CA-6: un account da ricollegare, anche mai sincronizzato, non chiede nessuna sincronizzazione", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      await setAccount(u, id, {
        status: "reconnect",
        failing_since: new Date(Date.now() - 3_600_000).toISOString(),
      });
      await u.signIn(page);
      const syncs = watchSyncs(page);
      const main = await openById(page, id);
      await expect(
        main.getByRole("button", { name: "Collega di nuovo", exact: true }),
      ).toBeVisible();
      await expect(main.getByText(WAITING)).toBeVisible();
      await expectNoMoreSyncs(page);
      expect(syncs).toEqual([]);
    });
  });

  test("regola «c'è rete»: se il telefono è senza rete all'apertura non parte nessuna sincronizzazione", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      await u.signIn(page);
      await page.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, "onLine", {
          get: () => false,
        });
      });
      const syncs = watchSyncs(page);
      const main = await openById(page, id);
      await expect(rowSwitch(main, "Personale")).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await expectNoMoreSyncs(page);
      expect(syncs).toEqual([]);
    });
  });

  test("CA-7: l'account mai sincronizzato di un altro adulto non si apre e non si sincronizza", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    await withLinkerRita(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      await u.asRita.signIn(page);
      const syncs = watchSyncs(page);
      await page.goto(`${PATH}/account/${id}`);
      await expect(page.getByText("Pagina non trovata")).toBeVisible();
      await expectNoMoreSyncs(page);
      expect(syncs).toEqual([]);
      await expect(page.getByText(GOOGLE.email)).toHaveCount(0);
      expect((await u.accounts())[0]!.last_synced_at).toBeNull();
    });
  });

  test("CA-7: l'account mai sincronizzato di un altro Nest non si apre e non si sincronizza", async ({
    page,
    browser,
    baseURL,
  }) => {
    needsFake();
    test.skip(!usersConfigured("A"), skipReason("A"));
    await withLinker(baseURL, async (u) => {
      const id = await neverSyncedAccount(browser, u);
      await signInAs(page.context(), baseURL as string, "A");
      const syncs = watchSyncs(page);
      await page.goto(`${PATH}/account/${id}`);
      await expect(page.getByText("Pagina non trovata")).toBeVisible();
      await expectNoMoreSyncs(page);
      expect(syncs).toEqual([]);
      await expect(page.getByText(GOOGLE.email)).toHaveCount(0);
      expect((await u.accounts())[0]!.last_synced_at).toBeNull();
    });
  });
});
