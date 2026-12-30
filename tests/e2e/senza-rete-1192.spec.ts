import type { BrowserContext, Page } from "@playwright/test";
import { buildNest, D_ANGELO, expect, test } from "../fixtures/casa";
import { eventDialogOf, NOW, toastOf } from "../fixtures/aggiungi";
import {
  admin,
  cookieNames,
  createPasswordUser,
  keysConfigured,
  keysSkipReason,
  openRecoveryLink,
  submitMailForm,
} from "../fixtures/accesso-password";
import { confirmButton, CONFIRMED, linkFor } from "../fixtures/conferma-link";
import {
  CREATE_EVENT,
  fakeSession,
  injectDeviceLib,
  installApp,
  openDeviceLib,
  queuedEvent,
  readDeposit,
  recordCreates,
  refuse,
  seedDeposit,
  snapshotOf,
  storedCopy,
  TITLE,
} from "../fixtures/device-data";
import {
  cutNetwork,
  DAY,
  eventTitles,
  openDay,
  saveOffline,
  underWorker,
  workerNetwork,
} from "../fixtures/device-data-app";

// F7b, what was left (#1192): the owner of the copy of Oggi, the pages that
// open a session, what the sender keeps in memory and the reload without
// network. The clock of the browser is the one of `fixtures/aggiungi`: Tuesday
// 20 October 2026, 15:52 in Rome (not the one of specification 534 §11).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const EMPTY = { snapshot: [], queue: [] };
const SAVED = "Salvato sul telefono: parte appena torna la rete.";
const UNDO_FAILED =
  "Non siamo riusciti ad annullare. L'impegno è rimasto in calendario.";
const OFFLINE_TITLE = "Non riusciamo a caricare la giornata";
const HOME = "11111111-1111-4111-8111-111111111111";
const HOME_B = "22222222-2222-4222-8222-222222222222";
const ME = "a1000000-0000-4000-8000-000000000001";
const USER = "b1000000-0000-4000-8000-000000000001";
const SEARCH_KEY = "familynest:recent-searches:x";
const COPY_TITLE = "Riunione della copia";
const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });

/** A copy with one row, so that its titles can be looked for. */
function copyOf(householdId: string, meId: string) {
  const copy = snapshotOf(householdId, meId, NOW);
  const row = {
    kind: "event",
    eventId: "c1000000-0000-4000-8000-000000000001",
    startsAt: NOW.toISOString(),
    endsAt: NOW.toISOString(),
    allDay: false,
    title: COPY_TITLE,
    line: null,
    peopleIds: [meId],
  };
  return {
    ...copy,
    lenses: {
      io: { ...copy.lenses.io, day: [row] },
      nest: copy.lenses.nest,
    },
  };
}

const save = (page: Page, copy: unknown) =>
  page.evaluate(
    (value) => window.__device.saveTodaySnapshot(value as never),
    copy,
  );

const read = (page: Page) =>
  page.evaluate(() => window.__device.readTodaySnapshot());

/** Every request to Supabase from now on. */
function recordSupabase(page: Page) {
  const calls: { call: string; body: string }[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(SUPABASE)) return;
    calls.push({
      call: `${request.method()} ${new URL(request.url()).pathname}`,
      body: request.postData() ?? "",
    });
  });
  return calls;
}

/** What the browser keeps outside the database of the phone. */
function elsewhere(page: Page) {
  return page.evaluate(async () => {
    const cached: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = await cache.match(request, { ignoreVary: true });
        cached.push(request.url, (await response?.text()) ?? "");
      }
    }
    return [
      ...cached,
      document.cookie,
      JSON.stringify(localStorage),
      JSON.stringify(sessionStorage),
    ].join("\n");
  });
}

const tokens = /access_token|refresh_token|eyJ/;

// --------------------------------------------- the session of a real sign-in

// `savedSessionUserId` reads the cookie of `@supabase/ssr` by itself (two
// internal helpers of the library): after an update of the library this is
// what fails first. No cookie here is written by the test.
test.describe("lettura della sessione di un accesso vero", () => {
  test.skip(!keysConfigured(), keysSkipReason);

  // A long profile makes the library split the session in more cookies.
  for (const [form, padding] of [
    ["in un cookie o più", 0],
    ["spezzata in più cookie", 2500],
  ] as const) {
    test(`#1192: nell'app installata, dopo l'accesso da /accesso, l'utente si legge dalla sessione ${form}`, async ({
      page,
      context,
    }) => {
      const user = await createPasswordUser({ nest: true });
      try {
        if (padding) {
          const { error } = await admin().auth.admin.updateUserById(user.id, {
            user_metadata: { note: "a".repeat(padding) },
          });
          expect(error).toBeNull();
        }
        await installApp(page);
        await page.goto("/accesso");
        await submitMailForm(
          page,
          { mode: "Entra", email: user.email, password: user.password },
          () => expect(page).toHaveURL(/\/oggi$/, { timeout: 8000 }),
        );
        if (padding) {
          expect(await cookieNames(context)).toEqual(
            expect.arrayContaining([
              expect.stringMatching(/^sb-.+-auth-token\.0$/),
              expect.stringMatching(/^sb-.+-auth-token\.1$/),
            ]),
          );
        }
        await openDeviceLib(page);
        expect(
          await page.evaluate(() => window.__device.savedSessionUserId()),
        ).toBe(user.id);
        expect(await save(page, copyOf(HOME, ME))).toBe(true);
        expect((await readDeposit(page)).snapshot).toEqual([
          storedCopy(user.id, copyOf(HOME, ME)),
        ]);
      } finally {
        await user.remove();
      }
    });
  }
});

// ------------------------------------------------------------ owner of the copy

test.describe("padrone della copia", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await installApp(page);
  });

  test("CA-1, CA-16: la voce porta l'utente fuori dalla copia, che si rilegge identica", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.signIn(page, baseURL, "Marco");
    await openDeviceLib(page);
    const copy = copyOf(casa.householdId, casa.members.Marco!);
    expect(await save(page, copy)).toBe(true);
    const deposit = await readDeposit(page);
    expect(deposit.snapshot).toEqual([storedCopy(casa.users.Marco!.id, copy)]);
    expect(JSON.stringify(deposit)).not.toMatch(tokens);
    expect(await read(page)).toEqual(copy);
    expect(
      await page.evaluate(
        (session) => window.__device.readTodaySnapshot(session),
        { householdId: casa.householdId, meId: casa.members.Marco! },
      ),
    ).toEqual(copy);
    expect(await elsewhere(page)).not.toContain(COPY_TITLE);
  });

  test("CA-2: senza sessione salvata non si scrive", async ({ page }) => {
    await openDeviceLib(page);
    expect(await save(page, copyOf(HOME, ME))).toBe(false);
    expect((await readDeposit(page)).snapshot).toEqual([]);
  });

  test("CA-6: una voce senza utente si cancella", async ({ page }) => {
    await openDeviceLib(page);
    await fakeSession(page, USER);
    await seedDeposit(page, { snapshot: copyOf(HOME, ME) });
    expect(await read(page)).toBeNull();
    expect((await readDeposit(page)).snapshot).toEqual([]);
    // The same copy with its owner is read: only the owner was missing.
    await seedDeposit(page, {
      snapshot: storedCopy(USER, copyOf(HOME, ME)),
    });
    expect(await read(page)).toEqual(copyOf(HOME, ME));
  });

  test("CA-12: listPending dà solo le voci di chi è entrato, e niente prima di saperlo", async ({
    page,
  }) => {
    await openDeviceLib(page);
    await seedDeposit(page, {
      queue: [
        queuedEvent({ householdId: HOME, meId: ME, createdAt: NOW }),
        queuedEvent({
          householdId: HOME_B,
          meId: ME,
          createdAt: NOW,
          title: "Di un altro Nest",
        }),
      ],
    });
    const result = await page.evaluate(
      async ({ household, me }) => {
        const device = window.__device;
        const before = await device.listPending();
        // The client of the signed-in person, as far as the identity asks.
        await device.readQueueIdentity({
          auth: {
            getSession: async () => ({
              data: { session: { user: { id: "u" } } },
              error: null,
            }),
          },
          rpc: async () => ({ data: household, error: null }),
          from: () => ({
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: me }, error: null }),
              }),
            }),
          }),
        } as never);
        const after = await device.listPending();
        return {
          before: before.length,
          after: after.map((op) => op.householdId),
        };
      },
      { household: HOME, me: ME },
    );
    expect(result).toEqual({ before: 0, after: [HOME] });
  });

  test("CA-10: la cancellazione dei dati svuota anche ciò che l'invio ricorda", async ({
    page,
  }) => {
    await openDeviceLib(page);
    const result = await page.evaluate(async () => {
      const device = window.__device;
      device.rememberSent("voce", "impegno", { householdId: "h", meId: "m" });
      await device.cancel("voce");
      const before = [device.sentEventOf("voce"), device.wasCancelled("voce")];
      await device.clearDeviceData();
      return {
        before,
        after: [
          device.sentEventOf("voce") ?? null,
          device.wasCancelled("voce"),
        ],
      };
    });
    expect(result).toEqual({
      before: ["impegno", true],
      after: [null, false],
    });
  });
});

test.describe("nella scheda del browser", () => {
  test("CA-12: listPending è vuota anche sapendo chi è entrato", async ({
    page,
  }) => {
    await openDeviceLib(page);
    await seedDeposit(page, {
      queue: [queuedEvent({ householdId: HOME, meId: ME, createdAt: NOW })],
    });
    const count = await page.evaluate(
      async (who) => (await window.__device.listPending(undefined, who)).length,
      { householdId: HOME, meId: ME },
    );
    expect(count).toBe(0);
  });
});

// ------------------------------------------------------- the page «Senza rete»

test.describe("pagina «Senza rete» con la copia", () => {
  test.use({ serviceWorkers: "allow" });

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await installApp(page);
  });

  /** Marco keeps a copy, saved on a public page under the service worker. */
  async function keepCopy(
    page: Page,
    householdId: string,
    meId: string,
    queue: unknown[] = [],
  ) {
    await openDeviceLib(page);
    await underWorker(page);
    await injectDeviceLib(page);
    expect(await save(page, copyOf(householdId, meId))).toBe(true);
    await seedDeposit(page, { queue });
  }

  async function openOffline(page: Page, context: BrowserContext) {
    await cutNetwork(context);
    await page.goto("/oggi");
    await expect(h1(page)).toHaveText(OFFLINE_TITLE);
  }

  /** The saved session with its token expired: the cookie is still there. */
  async function expireToken(context: BrowserContext) {
    const cookies = (await context.cookies())
      .filter((cookie) => /^sb-.+-auth-token(\.\d+)?$/.test(cookie.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    const value = cookies.map((cookie) => cookie.value).join("");
    const session = JSON.parse(
      Buffer.from(value.slice("base64-".length), "base64url").toString(),
    ) as { expires_at: number };
    session.expires_at = 1;
    const next = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
    const size = 3000;
    const base = cookies[0]!;
    const name = base.name.replace(/\.\d+$/, "");
    await context.clearCookies({ name: /^sb-.+-auth-token/ });
    await context.addCookies(
      Array.from({ length: Math.ceil(next.length / size) }, (_, index) => ({
        ...base,
        name: next.length > size ? `${name}.${index}` : name,
        value: next.slice(index * size, (index + 1) * size),
      })),
    );
  }

  test("CA-3, CA-16: con il token scaduto la copia resta, senza richieste a Supabase", async ({
    page,
    context,
    baseURL,
    casa,
  }) => {
    await casa.signIn(page, baseURL, "Marco");
    await keepCopy(page, casa.householdId, casa.members.Marco!);
    await expireToken(context);
    // Two hours later, still before the copy expires (three hours).
    await page.clock.setFixedTime(new Date(NOW.getTime() + 2 * 3600_000));
    const calls = recordSupabase(page);
    // With a valid copy the page is Oggi drawn from it (#1008).
    await cutNetwork(context);
    await page.goto("/oggi");
    await expect(h1(page)).toContainText("Marco");
    await expect(page.locator("main")).toContainText(COPY_TITLE);
    await injectDeviceLib(page);
    expect(await read(page)).toEqual(
      copyOf(casa.householdId, casa.members.Marco!),
    );
    expect((await readDeposit(page)).snapshot).toHaveLength(1);
    expect(calls).toEqual([]);
    expect(JSON.stringify(await readDeposit(page))).not.toMatch(tokens);
    expect(await elsewhere(page)).not.toContain(COPY_TITLE);
    // What the worker answers with, at any address, is this cached page.
    const html = await page.evaluate(async () => {
      const answer = await caches.match("/senza-rete", { ignoreVary: true });
      return (await answer?.text()) ?? "";
    });
    expect(html).toContain("<main");
    for (const text of ["Marco", casa.householdId, COPY_TITLE]) {
      expect(html).not.toContain(text);
    }
  });

  test("CA-4: con la sessione di un'altra persona non resta né copia né coda", async ({
    page,
    context,
    baseURL,
    casa,
    bianchi,
  }) => {
    await casa.signIn(page, baseURL, "Marco");
    await keepCopy(page, casa.householdId, casa.members.Marco!, [
      queuedEvent({
        householdId: casa.householdId,
        meId: casa.members.Marco!,
        createdAt: NOW,
      }),
    ]);
    await context.clearCookies();
    await bianchi.signIn(page, baseURL, "Paolo");
    await openOffline(page, context);
    await expect.poll(() => readDeposit(page)).toEqual(EMPTY);
    const content = await page.content();
    for (const text of ["Marco", TITLE, COPY_TITLE, casa.householdId]) {
      expect(content).not.toContain(text);
    }
  });

  for (const way of ["tolti", "illeggibili"] as const) {
    test(`CA-5: con i cookie di sessione ${way} il deposito si svuota`, async ({
      page,
      context,
      baseURL,
      casa,
    }) => {
      await casa.signIn(page, baseURL, "Marco");
      await keepCopy(page, casa.householdId, casa.members.Marco!);
      const session = (await context.cookies()).filter((cookie) =>
        cookie.name.startsWith("sb-"),
      );
      await context.clearCookies();
      if (way === "illeggibili") {
        await context.addCookies(
          session.map((cookie) => ({ ...cookie, value: "base64-%%%" })),
        );
      }
      await openOffline(page, context);
      await expect.poll(() => readDeposit(page)).toEqual(EMPTY);
    });
  }

  test("CA-7: con il deposito vuoto c'è la forma di rt1-24 e resta vuoto", async ({
    page,
    context,
    baseURL,
    casa,
  }) => {
    await casa.signIn(page, baseURL, "Marco");
    await openDeviceLib(page);
    await underWorker(page);
    await openOffline(page, context);
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    expect(await readDeposit(page)).toEqual(EMPTY);
  });

  test("CA-8: senza IndexedDB c'è la forma di rt1-24 e nessun errore", async ({
    page,
    context,
    baseURL,
    casa,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await casa.signIn(page, baseURL, "Marco");
    await openDeviceLib(page);
    await underWorker(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", { value: undefined });
    });
    await openOffline(page, context);
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("pagina «Senza rete» nella scheda del browser", () => {
  // On Android the tab shares the database with the installed app: opening the
  // page there must not remove its copy.
  test("#1192: nella scheda del browser la copia non si legge e non si tocca", async ({
    page,
  }) => {
    await openDeviceLib(page);
    const entry = storedCopy(USER, copyOf(HOME, ME));
    await seedDeposit(page, { snapshot: entry });
    await page.goto("/senza-rete");
    await expect(h1(page)).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect((await readDeposit(page)).snapshot).toEqual([entry]);
  });
});

// ------------------------------------------------- pages that open a session

test.describe("apertura di una sessione", () => {
  test.skip(!keysConfigured(), keysSkipReason);

  async function seedAll(page: Page) {
    await openDeviceLib(page);
    await seedDeposit(page, {
      snapshot: storedCopy(USER, copyOf(HOME, ME)),
      queue: [queuedEvent({ householdId: HOME, meId: ME, createdAt: NOW })],
    });
    await page.evaluate(
      (key) => localStorage.setItem(key, '["x"]'),
      SEARCH_KEY,
    );
  }

  async function expectCleared(page: Page) {
    await expect(h1(page)).toBeVisible();
    await expect.poll(() => readDeposit(page)).toEqual(EMPTY);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), SEARCH_KEY),
    ).toBeNull();
  }

  test("CA-9: /accesso/nuova-password dal link di recupero cancella tutto", async ({
    page,
  }) => {
    const user = await createPasswordUser({ nest: true });
    try {
      await seedAll(page);
      await openRecoveryLink(page, user.email);
      await expectCleared(page);
    } finally {
      await user.remove();
    }
  });

  test("CA-9: /accesso/mail-confermata dal link di conferma cancella tutto", async ({
    page,
  }) => {
    const user = await createPasswordUser({ nest: true });
    try {
      await seedAll(page);
      await page.goto((await linkFor(user.email)).path);
      await confirmButton(page).click();
      await expect(page).toHaveURL(CONFIRMED);
      await expectCleared(page);
    } finally {
      await user.remove();
    }
  });
});

// ------------------------------------------------- what the sender remembers

/**
 * Marco takes back an event already sent while the deletion fails: it waits to
 * be tried again. Returns the switch that lets the deletions through.
 */
async function waitingDeletion(page: Page) {
  await saveOffline(page);
  await page.context().setOffline(false);
  await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
  const state = { broken: true, deletes: 0 };
  await page.route("**/rest/v1/events*", (route) => {
    if (route.request().method() !== "DELETE") return route.continue();
    state.deletes += 1;
    return state.broken ? route.abort() : route.continue();
  });
  await toastOf(page).getByRole("button", { name: "Annulla" }).click();
  await expect(toastOf(page)).toContainText(UNDO_FAILED);
  return state;
}

/** The network drops and comes back: the app looks again at what waits. */
async function comeBack(page: Page, whileOffline: () => Promise<void>) {
  await page.context().setOffline(true);
  await whileOffline();
  const identified = page.waitForResponse(
    /\/rest\/v1\/rpc\/current_household_id/,
  );
  await page.context().setOffline(false);
  await identified;
  // Every retry that could be waiting.
  await page.clock.fastForward(70_000);
}

test.describe("memoria dell'invio", () => {
  test("CA-10: dopo la cancellazione dei dati non parte nessuna DELETE", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openDay(page, baseURL, casa);
    const state = await waitingDeletion(page);
    // A read refused with 42501 clears the device and stays on the page.
    await page.route("**/rest/v1/rpc/list_calendar_events", (route) =>
      refuse(route, 403, "42501"),
    );
    await seedDeposit(page, { snapshot: storedCopy(USER, copyOf(HOME, ME)) });
    await page.evaluate(() =>
      window.dispatchEvent(new Event("familynest:events-changed")),
    );
    await expect
      .poll(async () => (await readDeposit(page)).snapshot)
      .toEqual([]);
    state.broken = false;
    const before = state.deletes;
    await comeBack(page, async () => {});
    expect(state.deletes).toBe(before);
    expect(await eventTitles(casa)).toEqual([TITLE]);
  });

  test("CA-11: con la sessione di un altro adulto non parte nessuna DELETE", async ({
    page,
    context,
    baseURL,
  }) => {
    const { nest, cleanup } = await buildNest(
      "Casa D'Angelo",
      D_ANGELO.map((member) =>
        member.name === "Laura" ? { ...member, account: true } : member,
      ),
    );
    try {
      await openDay(page, baseURL, nest);
      const state = await waitingDeletion(page);
      let before = 0;
      await comeBack(page, async () => {
        await context.clearCookies();
        await nest.signIn(page, baseURL, "Laura");
        state.broken = false;
        before = state.deletes;
      });
      expect(state.deletes).toBe(before);
      expect(await eventTitles(nest)).toEqual([TITLE]);
    } finally {
      await cleanup();
    }
  });

  test("#1192: 42501 su create_event con la sessione valida svuota il deposito e riporta a Oggi", async ({
    page,
    baseURL,
    casa,
  }) => {
    const creates = recordCreates(page);
    await page.route(CREATE_EVENT, (route) => refuse(route, 403, "42501"));
    await page.clock.install({ time: NOW });
    await installApp(page);
    await casa.signIn(page, baseURL, "Marco");
    await openDeviceLib(page);
    await seedDeposit(page, {
      queue: [
        queuedEvent({
          householdId: casa.householdId,
          meId: casa.members.Marco!,
          createdAt: NOW,
        }),
      ],
    });
    await page.goto(`/calendario/giorno?giorno=${DAY}`);
    // `/accesso` sends who still has a session to Oggi: no loop.
    await expect(page).toHaveURL(/\/oggi$/, { timeout: 20_000 });
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
      timeout: 20_000,
    });
    // Emptied, and then Oggi keeps the copy of what it has just read (#1008):
    // the only thing on the phone, without the refused event.
    await expect
      .poll(async () => (await readDeposit(page)).snapshot)
      .toEqual([
        expect.objectContaining({
          userId: casa.users.Marco!.id,
          snapshot: expect.objectContaining({
            householdId: casa.householdId,
            meId: casa.members.Marco!,
          }),
        }),
      ]);
    const deposit = await readDeposit(page);
    expect(deposit.queue).toEqual([]);
    expect(JSON.stringify(deposit)).not.toContain(TITLE);
    expect(creates).toHaveLength(1);
    expect(await eventTitles(casa)).toEqual([]);
  });
});

// ------------------------------------------------- reload without the network

test.describe("ricarica senza rete", () => {
  test.use({ serviceWorkers: "allow" });

  test("CA-13, CA-14, CA-15, CA-16: la voce resta, non parte niente e poi parte una volta", async ({
    page,
    context,
    baseURL,
    casa,
  }) => {
    // The `online` event of the browser is held: the worker gets the network
    // back a moment after the page, then one event is sent by the test.
    await page.addInitScript(() =>
      window.addEventListener("online", (event) => {
        if (event.isTrusted) event.stopImmediatePropagation();
      }),
    );
    const creates = recordCreates(page);
    await openDay(page, baseURL, casa);
    await underWorker(page);
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
      timeout: 20_000,
    });
    const address = page.url();
    let calls: { call: string; body: string }[] = [];
    await saveOffline(page, () => {
      calls = recordSupabase(page);
    });
    await expect(toastOf(page)).toContainText(SAVED);
    // The sheet closes back to the day: only then the page is loaded again.
    await expect(page).toHaveURL(address);
    await expect(eventDialogOf(page)).toBeHidden();
    const [queued] = (await readDeposit(page)).queue;
    await workerNetwork(context, false);
    // Closing the sheet, the day underneath reads itself again (and fails).
    expect(
      calls.filter(({ call }) => !/^POST \/rest\/v1\/rpc\/list_/.test(call)),
    ).toEqual([]);
    expect(calls.map(({ body }) => body).join("\n")).not.toContain(TITLE);

    await page.reload();
    await expect(h1(page)).toHaveText(OFFLINE_TITLE);
    expect(page.url()).toBe(address);
    const atReload = calls.length;
    await page.clock.fastForward(60_000);
    expect(calls.slice(atReload)).toEqual([]);
    const waiting = (await readDeposit(page)).queue;
    expect(waiting).toHaveLength(1);
    expect(waiting[0]!.params).toMatchObject({ p_title: TITLE });
    // The reload included: without network only the reads of the day, asked
    // before it, and none of them carries the title.
    expect(
      calls.filter(({ call }) => !/^POST \/rest\/v1\/rpc\/list_/.test(call)),
    ).toEqual([]);
    expect(calls.map(({ body }) => body).join("\n")).not.toContain(TITLE);
    expect(waiting[0]!.clientRequestId).toBe(queued!.clientRequestId);
    expect(JSON.stringify(waiting)).not.toMatch(tokens);
    expect(await elsewhere(page)).not.toContain(TITLE);

    await context.setOffline(false);
    await workerNetwork(context, true);
    // Sent after `evaluate` has answered: the page loads again at once.
    await page.evaluate(() => {
      setTimeout(() => window.dispatchEvent(new Event("online")));
    });
    await expect(h1(page)).not.toHaveText(OFFLINE_TITLE, { timeout: 10_000 });
    await expect
      .poll(async () => (await readDeposit(page)).queue, { timeout: 10_000 })
      .toEqual([]);
    expect(page.url()).toBe(address);
    expect(creates).toHaveLength(1);
    expect(creates[0]!.p_client_request_id).toBe(queued!.clientRequestId);
    expect(await eventTitles(casa)).toEqual([TITLE]);
  });
});
