import type { Page } from "@playwright/test";
import { expect, setClock, test, type CasaNest } from "../fixtures/casa";
import { eventDialogOf, NOW, toastOf } from "../fixtures/aggiungi";
import { save, title } from "../fixtures/aggiungi-impegno";
import {
  CREATE_EVENT,
  injectDeviceLib,
  installApp,
  openDeviceLib,
  queuedEvent,
  readDeposit,
  recordCreates,
  refuse,
  seedDeposit,
  TITLE,
} from "../fixtures/device-data";
import {
  continueButton,
  colorPageReady,
  linkOf,
  withNestAndVisitor,
} from "../fixtures/invito-ingresso";
import { withUser } from "../fixtures/primo-avvio";
import {
  deleteButton,
  deleteDialog,
  openProfile,
  signOutButton,
  signOutDialog,
} from "../fixtures/profilo";

// F7b (#691): the data kept on the phone. The copy of Oggi and the queue live
// in one IndexedDB database, only in the installed app, and are removed on
// every way out. «Installed» is `display-mode: standalone` faked before the
// page loads; the database is read with raw `indexedDB`. The clock of the
// browser is fixed at Tuesday 20 October 2026, 15:52 in Rome. Every test that
// needs an account builds its own throwaway Nests.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const SAVED = "Salvato sul telefono: parte appena torna la rete.";
const OFFLINE = "Sei senza rete: non è salvato.";
const DAY = "2026-10-22";
const HOME = "11111111-1111-4111-8111-111111111111";
const ME = "a1000000-0000-4000-8000-000000000001";

const emptyLens = {
  counts: { events: 0, todos: 0, shopping: 0 },
  dayTitle: "",
  day: [],
  tomorrow: [],
  tiles: [],
};

function snapshotOf(householdId: string, meId: string, savedAt: Date = NOW) {
  return {
    version: 1,
    savedAt: savedAt.toISOString(),
    expiresAt: new Date(savedAt.getTime() + 3 * 3600_000).toISOString(),
    dayKey: "2026-10-20",
    householdId,
    meId,
    people: [{ id: meId, name: "Marco", color: "pomodoro", initials: "M" }],
    lenses: { io: emptyLens, nest: emptyLens },
  };
}

const EMPTY = { snapshot: [], queue: [] };

/**
 * Answers a page of the same origin with an empty one: what the real page would
 * clear is not cleared, and the database can still be read.
 */
async function stopAt(page: Page, pathname: string) {
  await page.route(
    (url) => url.pathname === pathname,
    (route) =>
      route.request().resourceType() === "document"
        ? route.fulfill({
            contentType: "text/html",
            body: "<!doctype html><h1>fermo</h1>",
          })
        : route.continue(),
  );
}

// ----------------------------------------------- permission, copy and queue

test.describe("permesso e deposito", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW);
  });

  for (const shared of [false, true]) {
    test(`CA-1: ${shared ? "telefono condiviso" : "scheda del browser"}: niente copia e niente coda`, async ({
      page,
    }) => {
      if (shared) await installApp(page);
      await openDeviceLib(page);
      await seedDeposit(page, { snapshot: snapshotOf(HOME, ME) });
      const result = await page.evaluate(
        async ({ copy, mark }) => {
          const device = window.__device;
          if (mark) device.markSharedDevice(true);
          const saved = await device.saveTodaySnapshot(copy as never);
          const read = await device.readTodaySnapshot();
          const queued = await device.enqueue({
            type: "create_event",
            params: { p_title: "x" } as never,
            householdId: copy.householdId,
            meId: copy.meId,
          });
          return { saved, read, queued };
        },
        { copy: snapshotOf(HOME, ME), mark: shared },
      );
      expect(result).toEqual({
        saved: false,
        read: null,
        queued: { ok: false, reason: "not-allowed" },
      });
      expect(await readDeposit(page)).toEqual(EMPTY);
    });
  }

  test("CA-2, CA-4: la copia salvata si rilegge; di un altro Nest o di un'altra persona si cancella", async ({
    page,
  }) => {
    await installApp(page);
    await openDeviceLib(page);
    const copy = snapshotOf(HOME, ME);
    const read = await page.evaluate(async (value) => {
      const device = window.__device;
      await device.saveTodaySnapshot(value as never);
      await device.saveTodaySnapshot(value as never);
      return device.readTodaySnapshot({
        householdId: value.householdId,
        meId: value.meId,
      });
    }, copy);
    expect(read).toEqual(copy);
    expect((await readDeposit(page)).snapshot).toHaveLength(1);

    for (const other of [
      { householdId: "altro-nest", meId: ME },
      { householdId: HOME, meId: "altra-persona" },
    ]) {
      const result = await page.evaluate(
        async ({ value, session }) => {
          await window.__device.saveTodaySnapshot(value as never);
          return window.__device.readTodaySnapshot(session);
        },
        // Read after the clearing of the turn before.
        { value: { ...copy, savedAt: NOW.toISOString() }, session: other },
      );
      expect(result).toBeNull();
      expect((await readDeposit(page)).snapshot).toEqual([]);
    }
  });

  test("CA-3: copia di ieri, vecchia di 12 ore, di altra versione o incompleta: cancellata", async ({
    page,
  }) => {
    await installApp(page);
    await openDeviceLib(page);
    const copy = snapshotOf(HOME, ME);
    const threeInTheMorning = new Date("2026-10-20T03:00:00+02:00");
    const bad = [
      { ...copy, dayKey: "2026-10-19" },
      {
        ...copy,
        savedAt: threeInTheMorning.toISOString(),
        expiresAt: "2026-10-20T22:00:00.000Z",
      },
      { ...copy, version: 2 },
      { ...copy, lenses: undefined },
    ];
    for (const value of bad) {
      await seedDeposit(page, { snapshot: value });
      expect(
        await page.evaluate(() => window.__device.readTodaySnapshot()),
      ).toBeNull();
      expect((await readDeposit(page)).snapshot).toEqual([]);
    }
  });

  test("CA-18, CA-20: la coda si toglie con cancel e si ferma a 50 voci", async ({
    page,
  }) => {
    await installApp(page);
    await openDeviceLib(page);
    const result = await page.evaluate(async () => {
      const device = window.__device;
      const add = () =>
        device.enqueue({
          type: "create_event",
          params: { p_title: "x" } as never,
          householdId: "h",
          meId: "m",
        });
      const first = await add();
      for (let i = 1; i < 50; i += 1) await add();
      const extra = await add();
      const mine = { householdId: "h", meId: "m" };
      const count = async (who?: typeof mine) =>
        (await device.listPending(undefined, who)).length;
      const full = await count(mine);
      // Nobody known, or somebody else: nothing is listed.
      const unknown = await count();
      const otherNest = await count({ ...mine, householdId: "altro" });
      const otherPerson = await count({ ...mine, meId: "altra" });
      if (first.ok) await device.cancel(first.id);
      const after = await count(mine);
      return { extra, full, unknown, otherNest, otherPerson, after };
    });
    expect(result).toEqual({
      extra: { ok: false, reason: "full" },
      full: 50,
      unknown: 0,
      otherNest: 0,
      otherPerson: 0,
      after: 49,
    });
  });

  test("CA-7, CA-11: solo una lettura rifiutata cancella il deposito", async ({
    page,
  }) => {
    await installApp(page);
    await openDeviceLib(page);
    await page.route("**/rest/v1/**", (route) => refuse(route, 403, "42501"));
    await seedDeposit(page, {
      snapshot: snapshotOf(HOME, ME),
      queue: [queuedEvent({ householdId: HOME, meId: ME, createdAt: NOW })],
    });
    const before = await readDeposit(page);
    const call = (method: string, path = "/rest/v1/events") =>
      page.evaluate(
        async ({ verb, url }) => {
          await window.__device.guardedFetch(url, { method: verb });
        },
        { verb: method, url: path },
      );
    // Writes, also through a function: nothing changes.
    await call("PATCH");
    await call("DELETE");
    await call("POST", "/rest/v1/rpc/update_event");
    expect(await readDeposit(page)).toEqual(before);
    await call("GET");
    expect(await readDeposit(page)).toEqual(EMPTY);
  });

  for (const [status, code] of [
    [401, "PGRST303"],
    [400, "PGRST301"],
  ] as const) {
    test(`CA-7: una lettura con ${status} ${code} cancella il deposito`, async ({
      page,
    }) => {
      await installApp(page);
      await openDeviceLib(page);
      await page.route("**/rest/v1/events*", (route) =>
        refuse(route, status, code),
      );
      await seedDeposit(page, { snapshot: snapshotOf(HOME, ME) });
      await page.evaluate(async () => {
        await window.__device.guardedFetch("/rest/v1/events");
      });
      expect((await readDeposit(page)).snapshot).toEqual([]);
    });
  }
});

// ------------------------------------------------------------------ the app

/** Marco, installed app, on the Giorno of Thursday 22 October. */
async function openDay(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
  options: { installed?: boolean } = {},
) {
  await setClock(page, NOW);
  if (options.installed !== false) await installApp(page);
  await casa.signIn(page, baseURL, "Marco");
  await page.goto(`/calendario/giorno?giorno=${DAY}`);
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
}

/** «Nuovo impegno» of the day, ready to be written. */
async function openSheet(page: Page) {
  // The «+» of the day differs by width: the app router, as its link does.
  await expect(async () => {
    await page.evaluate(
      (href) =>
        (
          window as unknown as {
            next: { router: { push: (to: string) => void } };
          }
        ).next.router.push(href),
      `/aggiungi?giorno=${DAY}`,
    );
    await expect(eventDialogOf(page)).toBeVisible({ timeout: 3_000 });
  }).toPass();
  await expect(
    eventDialogOf(page).getByRole("button", { name: "Marco", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
}

/** Opens «Nuovo impegno», writes the title, then loses the network and saves. */
async function saveOffline(page: Page, beforeSave: () => void = () => {}) {
  await openSheet(page);
  await title(page).fill(TITLE);
  await page.context().setOffline(true);
  beforeSave();
  await save(page).click();
}

const eventTitles = async (casa: CasaNest) => {
  const { data, error } = await casa.users
    .Marco!.admin.from("events")
    .select("title")
    .eq("household_id", casa.householdId);
  if (error) throw new Error("Lettura degli impegni di prova fallita");
  return (data ?? []).map((row) => row.title as string);
};

const mine = (casa: CasaNest, createdAt: Date = NOW) =>
  queuedEvent({
    householdId: casa.householdId,
    meId: casa.members.Marco!,
    createdAt,
  });

test.describe("senza rete", () => {
  test("CA-12, CA-13, CA-22: salvato sul telefono, parte una volta sola quando la rete torna", async ({
    page,
    baseURL,
    casa,
  }) => {
    const creates = recordCreates(page);
    await openDay(page, baseURL, casa);
    // Every request to Supabase from «Salva» on, while there is no network.
    const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const offline: { call: string; body: string }[] = [];
    let counting = false;
    page.on("request", (request) => {
      if (counting && request.url().startsWith(supabase)) {
        offline.push({
          call: `${request.method()} ${new URL(request.url()).pathname}`,
          body: request.postData() ?? "",
        });
      }
    });
    await saveOffline(page, () => {
      counting = true;
    });
    await expect(toastOf(page)).toContainText(SAVED);
    await expect(
      toastOf(page).getByRole("button", { name: "Annulla" }),
    ).toBeVisible();
    await expect(eventDialogOf(page)).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`giorno\\?giorno=${DAY}$`));
    const { queue } = await readDeposit(page);
    expect(queue).toHaveLength(1);
    // Closing the sheet, the day underneath reads itself again (it fails, with
    // no network): its `list_*` reads are the only calls allowed. Nothing else
    // leaves, and none of them carries the event.
    expect(
      offline.filter(({ call }) => !/^POST \/rest\/v1\/rpc\/list_/.test(call)),
    ).toEqual([]);
    expect(offline.map(({ body }) => body).join("\n")).not.toContain(TITLE);
    counting = false;

    await page.context().setOffline(false);
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    expect(creates).toHaveLength(1);
    expect(creates[0]!.p_client_request_id).toBe(queue[0]!.clientRequestId);
    expect(await eventTitles(casa)).toEqual([TITLE]);
  });

  test("CA-5: copia e voce restano sul telefono, il titolo parte solo in create_event", async ({
    page,
    baseURL,
    casa,
  }) => {
    const MASKED = "Laura ha un impegno";
    const requests: { url: string; body: string }[] = [];
    page.on("request", (request) => {
      requests.push({
        url: decodeURIComponent(request.url()),
        body: request.postData() ?? "",
      });
    });
    await openDay(page, baseURL, casa);
    await injectDeviceLib(page);
    const copy = snapshotOf(casa.householdId, casa.members.Marco!);
    const masked = {
      kind: "masked",
      eventId: null,
      startsAt: NOW.toISOString(),
      endsAt: NOW.toISOString(),
      allDay: false,
      title: MASKED,
      line: null,
      peopleIds: [],
    };
    const saved = await page.evaluate(
      (value) => window.__device.saveTodaySnapshot(value as never),
      {
        ...copy,
        lenses: { io: { ...emptyLens, day: [masked] }, nest: emptyLens },
      },
    );
    expect(saved).toBe(true);
    await saveOffline(page);
    await expect(toastOf(page)).toContainText(SAVED);

    const deposit = await readDeposit(page);
    expect(JSON.stringify(deposit.snapshot)).toContain(MASKED);
    expect(JSON.stringify(deposit.queue)).toContain(TITLE);
    expect(JSON.stringify(deposit)).not.toMatch(
      /access_token|refresh_token|eyJ/,
    );
    const elsewhere = await page.evaluate(async () => {
      const cached: string[] = [];
      if ("caches" in window) {
        for (const name of await caches.keys()) {
          const cache = await caches.open(name);
          for (const request of await cache.keys()) {
            const response = await cache.match(request);
            cached.push(request.url, (await response?.text()) ?? "");
          }
        }
      }
      return [
        ...cached,
        document.cookie,
        JSON.stringify(localStorage),
        JSON.stringify(sessionStorage),
      ].join("\n");
    });
    for (const secret of [TITLE, MASKED, '"lenses"']) {
      expect(elsewhere).not.toContain(secret);
    }

    await page.context().setOffline(false);
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    await expect.poll(() => eventTitles(casa)).toEqual([TITLE]);
    const sentTo = requests
      .filter(({ url, body }) => `${url}\n${body}`.includes(TITLE))
      .map(({ url }) => new URL(url).pathname);
    expect(sentTo).toEqual(["/rest/v1/rpc/create_event"]);
    const all = requests.map(({ url, body }) => `${url}\n${body}`).join("\n");
    expect(all).not.toContain(MASKED);
    expect(all).not.toContain('"lenses"');
  });

  test("CA-23: «Annulla» dopo che la voce è partita toglie l'impegno", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openDay(page, baseURL, casa);
    await saveOffline(page);
    await page.context().setOffline(false);
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    expect(await eventTitles(casa)).toEqual([TITLE]);
    await toastOf(page).getByRole("button", { name: "Annulla" }).click();
    await expect.poll(() => eventTitles(casa)).toEqual([]);
  });

  test("CA-23: se la cancellazione fallisce lo dice e riprova", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openDay(page, baseURL, casa);
    await saveOffline(page);
    await page.context().setOffline(false);
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    let broken = true;
    await page.route("**/rest/v1/events*", (route) =>
      broken && route.request().method() === "DELETE"
        ? route.abort()
        : route.continue(),
    );
    await toastOf(page).getByRole("button", { name: "Annulla" }).click();
    await expect(toastOf(page)).toContainText(
      "Non siamo riusciti ad annullare. L'impegno è rimasto in calendario.",
    );
    expect(await eventTitles(casa)).toEqual([TITLE]);
    broken = false;
    await expect.poll(() => eventTitles(casa), { timeout: 20_000 }).toEqual([]);
  });

  test("CA-18, CA-23: «Annulla» toglie la voce e non parte niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    const creates = recordCreates(page);
    await openDay(page, baseURL, casa);
    await saveOffline(page);
    await toastOf(page).getByRole("button", { name: "Annulla" }).click();
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    // The app has seen the network again when it asks who is signed in. No
    // reload: the router may be loading the page on its own at that moment.
    const back = page.waitForResponse(/\/rest\/v1\/rpc\/current_household_id/);
    await page.context().setOffline(false);
    await back;
    expect((await readDeposit(page)).queue).toEqual([]);
    expect(creates).toHaveLength(0);
    expect(await eventTitles(casa)).toEqual([]);
  });

  test("#691 (DB-24): «Annulla» mentre la voce sta partendo non lascia l'impegno", async ({
    page,
    baseURL,
    casa,
  }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let arrived = false;
    await page.route(CREATE_EVENT, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const response = await route.fetch();
      arrived = true;
      await held;
      await route.fulfill({ response });
    });
    await openDay(page, baseURL, casa);
    await saveOffline(page);
    await expect(toastOf(page)).toContainText(SAVED);
    await page.context().setOffline(false);
    await expect.poll(() => arrived).toBe(true);
    await toastOf(page).getByRole("button", { name: "Annulla" }).click();
    release();
    await expect.poll(() => eventTitles(casa)).toEqual([]);
    expect((await readDeposit(page)).queue).toEqual([]);
  });

  test("CA-22: invio fallito con la rete data per presente: l'impegno va in coda", async ({
    page,
    baseURL,
    casa,
  }) => {
    const creates = recordCreates(page);
    let broken = true;
    await page.route(CREATE_EVENT, (route) =>
      broken && route.request().method() === "POST"
        ? route.abort()
        : route.continue(),
    );
    await openDay(page, baseURL, casa);
    await openSheet(page);
    await title(page).fill(TITLE);
    await save(page).click();
    await expect(toastOf(page)).toContainText(SAVED);
    await expect(eventDialogOf(page)).toBeHidden();
    const { queue } = await readDeposit(page);
    expect(queue).toHaveLength(1);
    expect(await eventTitles(casa)).toEqual([]);

    broken = false;
    await expect
      .poll(async () => (await readDeposit(page)).queue, { timeout: 30_000 })
      .toEqual([]);
    // The sheet and the queue send the same request id: one event only.
    expect(new Set(creates.map((body) => body.p_client_request_id))).toEqual(
      new Set([queue[0]!.clientRequestId]),
    );
    expect(await eventTitles(casa)).toEqual([TITLE]);
  });

  test("CA-20: con 50 voci in attesa il foglio resta aperto e lo dice", async ({
    page,
    baseURL,
    casa,
  }) => {
    // The sender also starts by itself when the app opens, and may still be at
    // it once the page is drawn: it would find these entries and send some,
    // making room for one more. The server answers 500, so none can leave.
    await page.route(CREATE_EVENT, (route) => refuse(route, 500, "XX000"));
    await openDay(page, baseURL, casa);
    await seedDeposit(page, {
      queue: Array.from({ length: 50 }, () => mine(casa)),
    });
    await saveOffline(page);
    await expect(
      eventDialogOf(page).getByText(
        "Troppe cose in attesa: aspetta che torni la rete.",
      ),
    ).toBeVisible();
    await expect(title(page)).toHaveValue(TITLE);
    expect((await readDeposit(page)).queue).toHaveLength(50);
  });

  test("CA-24: nella scheda del browser il foglio resta aperto e non si salva niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openDay(page, baseURL, casa, { installed: false });
    await saveOffline(page);
    await expect(eventDialogOf(page).getByText(OFFLINE)).toBeVisible();
    await expect(title(page)).toHaveValue(TITLE);
    expect((await readDeposit(page)).queue).toEqual([]);
    await page.context().setOffline(false);
  });
});

test.describe("invio della coda", () => {
  /** Leaves an entry on a page that sends nothing, then opens the app. */
  async function openWith(
    page: Page,
    baseURL: string | undefined,
    casa: CasaNest,
    entry: unknown,
  ) {
    await setClock(page, NOW);
    await installApp(page);
    await casa.signIn(page, baseURL, "Marco");
    await openDeviceLib(page);
    await seedDeposit(page, { queue: [entry] });
    await page.goto(`/calendario/giorno?giorno=${DAY}`);
  }

  test("CA-14: risposta persa, il secondo invio non crea un altro impegno", async ({
    page,
    baseURL,
    casa,
  }) => {
    let posts = 0;
    await page.route(CREATE_EVENT, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      posts += 1;
      if (posts > 1) return route.continue();
      await route.fetch();
      await route.abort();
    });
    await openWith(page, baseURL, casa, mine(casa));
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    expect(posts).toBe(2);
    expect(await eventTitles(casa)).toEqual([TITLE]);
  });

  test("CA-15: con un 500 la voce resta e parte al tentativo dopo", async ({
    page,
    baseURL,
    casa,
  }) => {
    let broken = true;
    let failed = 0;
    await page.route(CREATE_EVENT, async (route) => {
      if (!broken) return route.continue();
      if (route.request().method() === "POST") failed += 1;
      await refuse(route, 500, "XX000");
    });
    await openWith(page, baseURL, casa, mine(casa));
    await expect.poll(() => failed).toBeGreaterThan(0);
    expect((await readDeposit(page)).queue).toHaveLength(1);
    broken = false;
    await expect
      .poll(async () => (await readDeposit(page)).queue, { timeout: 30_000 })
      .toEqual([]);
    expect(await eventTitles(casa)).toEqual([TITLE]);
  });

  test("CA-16: rifiutata dal server, la voce si toglie con il messaggio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await page.route(CREATE_EVENT, (route) => refuse(route, 400, "22023"));
    await openWith(page, baseURL, casa, mine(casa));
    await expect(toastOf(page)).toContainText(
      `Non riusciamo a salvare «${TITLE}». Riscrivilo da Aggiungi.`,
    );
    expect((await readDeposit(page)).queue).toEqual([]);
  });

  // `/accesso` is replaced by an empty page: the real one clears the device by
  // itself, so it would hide a sender that does not.
  for (const [status, code] of [
    [401, "PGRST301"],
    [403, "42501"],
  ] as const) {
    const name = status === 401 ? "CA-17: sessione persa" : "#691: 42501";
    test(`${name}, il deposito si svuota prima di andare all'accesso`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await page.route(CREATE_EVENT, async (route) => {
        if (status === 401 && route.request().method() === "POST") {
          await page.context().clearCookies();
        }
        await refuse(route, status, code);
      });
      await stopAt(page, "/accesso");
      await openWith(page, baseURL, casa, mine(casa));
      await expect(page.getByRole("heading", { name: "fermo" })).toBeVisible({
        timeout: 20_000,
      });
      expect(await readDeposit(page)).toEqual(EMPTY);

      await page.unroute(CREATE_EVENT);
      const creates = recordCreates(page);
      await casa.signIn(page, baseURL, "Marco");
      await page.goto(`/calendario/giorno?giorno=${DAY}`);
      await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
      expect(creates).toHaveLength(0);
      expect(await eventTitles(casa)).toEqual([]);
    });
  }

  test("#691: le voci partono una alla volta, la più vecchia per prima", async ({
    page,
    baseURL,
    casa,
  }) => {
    const creates = recordCreates(page);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(CREATE_EVENT, async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });
    const entry = (title: string, minutesAgo: number) =>
      queuedEvent({
        householdId: casa.householdId,
        meId: casa.members.Marco!,
        createdAt: new Date(NOW.getTime() - minutesAgo * 60_000),
        title,
      });
    await setClock(page, NOW);
    await installApp(page);
    await casa.signIn(page, baseURL, "Marco");
    await openDeviceLib(page);
    await seedDeposit(page, {
      queue: [entry("Seconda", 1), entry("Prima", 2)],
    });
    await page.goto(`/calendario/giorno?giorno=${DAY}`);
    await expect.poll(() => creates.length).toBe(1);
    expect(creates[0]!.p_title).toBe("Prima");
    release();
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    expect(creates.map((body) => body.p_title)).toEqual(["Prima", "Seconda"]);
  });

  test("#691: nella scheda del browser la coda dell'app resta e non parte", async ({
    page,
    baseURL,
    casa,
  }) => {
    const creates = recordCreates(page);
    await setClock(page, NOW);
    await casa.signIn(page, baseURL, "Marco");
    await openDeviceLib(page);
    await seedDeposit(page, { queue: [mine(casa)] });
    await page.goto(`/calendario/giorno?giorno=${DAY}`);
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    expect(creates).toHaveLength(0);
    expect((await readDeposit(page)).queue).toHaveLength(1);

    // The same entry leaves as soon as the app is the installed one.
    await installApp(page);
    await page.reload();
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    expect(creates).toHaveLength(1);
    expect(await eventTitles(casa)).toEqual([TITLE]);
  });

  test("#691: con il telefono vuoto l'app si apre senza invii né messaggi", async ({
    page,
    baseURL,
    casa,
  }) => {
    const creates = recordCreates(page);
    await setClock(page, NOW);
    await installApp(page);
    await casa.signIn(page, baseURL, "Marco");
    // The frame asks who is signed in once it has looked at the device.
    const identified = page.waitForResponse(
      /\/rest\/v1\/rpc\/current_household_id/,
    );
    await page.goto(`/calendario/giorno?giorno=${DAY}`);
    await identified;
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    await expect(toastOf(page)).toBeHidden();
    expect(creates).toHaveLength(0);
    expect(await readDeposit(page)).toEqual(EMPTY);
  });

  test("CA-4: la copia di un altro Nest si cancella quando l'app si apre", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    await setClock(page, NOW);
    await installApp(page);
    await bianchi.signIn(page, baseURL, "Giulia");
    await openDeviceLib(page);
    await seedDeposit(page, {
      snapshot: snapshotOf(casa.householdId, casa.members.Marco!),
    });
    await page.goto(`/calendario/giorno?giorno=${DAY}`);
    await expect.poll(() => readDeposit(page)).toEqual(EMPTY);
  });

  test("CA-19: una voce di 7 giorni e 1 minuto si toglie senza partire", async ({
    page,
    baseURL,
    casa,
  }) => {
    const creates = recordCreates(page);
    const old = new Date(NOW.getTime() - 7 * 86_400_000 - 60_000);
    await openWith(page, baseURL, casa, mine(casa, old));
    await expect(toastOf(page)).toContainText(
      "Un impegno salvato senza rete non è partito: riscrivilo.",
    );
    expect((await readDeposit(page)).queue).toEqual([]);
    expect(creates).toHaveLength(0);
  });

  test("CA-21: la voce di un altro Nest si cancella senza partire", async ({
    page,
    baseURL,
    casa,
    bianchi,
  }) => {
    const creates = recordCreates(page);
    await setClock(page, NOW);
    await installApp(page);
    await bianchi.signIn(page, baseURL, "Giulia");
    await openDeviceLib(page);
    await seedDeposit(page, { queue: [mine(casa)] });
    const bodies: Promise<string>[] = [];
    page.on("response", (response) => {
      bodies.push(response.text().catch(() => ""));
    });
    await page.goto(`/calendario/giorno?giorno=${DAY}`);
    await expect.poll(async () => (await readDeposit(page)).queue).toEqual([]);
    expect(creates).toHaveLength(0);
    const seen = (await Promise.all(bodies)).join("\n");
    expect(seen).not.toContain(TITLE);
    expect(seen).not.toContain(casa.householdId);
  });

  test("#691: due invii insieme della stessa voce creano un impegno solo", async ({
    casa,
  }) => {
    const client = casa.users.Marco!.client;
    const entry = mine(casa);
    const call = () =>
      client.rpc("create_event", {
        ...entry.params,
        p_client_request_id: entry.clientRequestId,
      });
    const [a, b] = await Promise.all([call(), call()]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    expect(a.data).toBe(b.data);
    expect(await eventTitles(casa)).toEqual([TITLE]);
  });
});

// ------------------------------------------------------------ every way out

test.describe("si cancella in ogni uscita", () => {
  /** On the empty page: cleared already, by whoever left. */
  async function expectClearedBeforeArriving(page: Page) {
    await expect(page.getByRole("heading", { name: "fermo" })).toBeVisible({
      timeout: 20_000,
    });
    expect(await readDeposit(page)).toEqual(EMPTY);
    expect(
      await page.evaluate(() =>
        localStorage.getItem("familynest:recent-searches:x"),
      ),
    ).toBeNull();
  }

  test("CA-6: con «Indietro» dal primo avvio", async ({ page, baseURL }) => {
    await withUser("Marco Bianchi", async (user) => {
      await page.addInitScript(() => {
        if (window.location.pathname === "/onboarding") {
          localStorage.setItem("familynest:recent-searches:x", '["prima"]');
        }
      });
      await user.signInContext(page.context(), baseURL as string);
      await page.goto("/onboarding");
      // Gone: the page has cleared on arrival, what is seeded now stays.
      await expect
        .poll(() =>
          page.evaluate(() =>
            localStorage.getItem("familynest:recent-searches:x"),
          ),
        )
        .toBeNull();
      await stopAt(page, "/auth/signout");
      await seedAll(page, HOME, ME);
      await page
        .getByRole("button", { name: "Indietro" })
        .filter({ visible: true })
        .click();
      await expectClearedBeforeArriving(page);
    });
  });

  /** Copy, queue and a recent search on the device. */
  async function seedAll(page: Page, householdId: string, meId: string) {
    await seedDeposit(page, {
      snapshot: snapshotOf(householdId, meId),
      queue: [queuedEvent({ householdId, meId, createdAt: NOW })],
    });
    await page.evaluate(() => {
      localStorage.setItem("familynest:recent-searches:x", '["dentista"]');
    });
  }

  async function expectCleared(page: Page) {
    await expect.poll(() => readDeposit(page)).toEqual(EMPTY);
    expect(
      await page.evaluate(() =>
        localStorage.getItem("familynest:recent-searches:x"),
      ),
    ).toBeNull();
  }

  test("CA-6: aprendo /accesso", async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await openDeviceLib(page);
    await seedAll(page, HOME, ME);
    await page.goto("/accesso");
    await expectCleared(page);
  });

  for (const way of ["Esci", "Elimina l'account"] as const) {
    test(`CA-6, CA-9: «${way}» dal Profilo`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await setClock(page, NOW);
      await casa.signIn(page, baseURL, "Marco");
      await openProfile(page);
      await seedAll(page, casa.householdId, casa.members.Marco!);
      await stopAt(page, "/accesso");
      if (way === "Esci") {
        await signOutButton(page).click();
        await signOutDialog(page)
          .getByRole("button", { name: "Esci", exact: true })
          .click();
      } else {
        await deleteButton(page).click();
        await deleteDialog(page)
          .getByRole("button", { name: "Esci e cancella la casa", exact: true })
          .click();
      }
      await expectClearedBeforeArriving(page);
    });
  }

  test("CA-7: una lettura con 401 svuota il deposito e porta all'accesso", async ({
    page,
    baseURL,
    casa,
  }) => {
    let expired = false;
    await page.route("**/rest/v1/rpc/list_calendar_events", async (route) => {
      if (!expired) return route.continue();
      if (route.request().method() === "POST") {
        await page.context().clearCookies();
      }
      await refuse(route, 401, "PGRST301");
    });
    await openDay(page, baseURL, casa);
    await seedAll(page, casa.householdId, casa.members.Marco!);
    await stopAt(page, "/accesso");
    expired = true;
    await page.evaluate(() =>
      window.dispatchEvent(new Event("familynest:events-changed")),
    );
    await expectClearedBeforeArriving(page);
  });

  test("CA-8: tolto dal Nest, alla riapertura il deposito è vuoto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openDay(page, baseURL, casa);
    await seedDeposit(page, {
      snapshot: snapshotOf(casa.householdId, casa.members.Marco!),
    });
    const { error } = await casa.users
      .Marco!.admin.from("household_members")
      .delete()
      .eq("id", casa.members.Marco!);
    expect(error).toBeNull();
    await page.reload();
    await expect(page).toHaveURL(/\/onboarding/, { timeout: 20_000 });
    await expect.poll(() => readDeposit(page)).toEqual(EMPTY);
  });

  test("CA-10: accettando un invito in un altro Nest", async ({
    page,
    baseURL,
  }) => {
    await withNestAndVisitor(async (nest, visitor) => {
      const invite = await nest.inviteFor(
        await nest.addMember("Elena", "peonia"),
      );
      await visitor.signInContext(page.context(), baseURL as string);
      await page.goto(linkOf(new URL(baseURL as string).origin, invite.token));
      await colorPageReady(page);
      await seedAll(page, HOME, ME);
      // The next page clears the device by itself (`onboarding/layout`): hold
      // it back, so that only the acceptance can have cleared.
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(
        (url) => url.pathname === "/onboarding/calendario",
        async (route) => {
          await held;
          await route.continue();
        },
      );
      const leaving = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === "/onboarding/calendario",
      );
      await continueButton(page).click();
      await leaving;
      await expect(page).toHaveURL(/\/invito/);
      expect(await readDeposit(page)).toEqual(EMPTY);
      expect(
        await page.evaluate(() =>
          localStorage.getItem("familynest:recent-searches:x"),
        ),
      ).toBeNull();
      release();
      await expect(page).not.toHaveURL(/\/invito/, { timeout: 20_000 });
    });
  });
});
