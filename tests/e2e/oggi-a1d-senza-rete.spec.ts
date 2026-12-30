import type { BrowserContext, Page } from "@playwright/test";
import { it as oggiTexts } from "../../src/components/oggi/messages/it";
import { pageTitle } from "../../src/lib/brand";
import { it as texts } from "../../src/lib/i18n/messages/it";
import { isMobileProject, type CasaNest } from "../fixtures/casa";
import { readDeposit } from "../fixtures/device-data";
import { cutNetwork, underWorker } from "../fixtures/device-data-app";
import { createEvent } from "../fixtures/impegni";
import { axeProblems, holdReads, READ_EVENTS } from "../fixtures/oggi";
import { tickTodo, tile } from "../fixtures/oggi-a1b";
import { comeBack } from "../fixtures/oggi-a1c";
import {
  at,
  busy,
  copySaved,
  countLink,
  counts,
  day,
  dayRegion,
  expect,
  h1,
  HIDDEN,
  loaded,
  NOW,
  offlineNotice,
  openInstalled,
  slowNotice,
  splash,
  stored,
  test,
  TITLES,
  TOMORROW_HEADING,
  W,
} from "../fixtures/oggi-a1d";
import { openProfile, signOutButton, signOutDialog } from "../fixtures/profilo";
import { statusMessages } from "../fixtures/status";

// Oggi A1d (#1008), the page «Senza rete» drawn from the copy of the phone:
// the network is cut with the service worker of #148 active. The copy is
// always written by Oggi, never by the test.

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  serviceWorkers: "allow",
});

const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const EARLY = at("08:10");
const GREETING = "Buon pomeriggio, Marco";
const NO_DAY = "Non riusciamo a caricare la giornata";
const NO_DAY_TEXT =
  "Sembra che manchi la rete. Appena torna, la giornata compare da sola.";
// The app writes the hour without a leading zero (`formatTime`).
const NOTICE =
  "Vedi le cose com'erano alle 8:10; quello che aggiungi parte appena torna.";
const DESKTOP_NOTICE =
  "Vedi Oggi com'era alle 8:10; quello che aggiungi parte appena torna.";
const NEEDS_NETWORK = "Serve la rete: riprova appena torna.";

const phoneOnly = () => test.skip(!isMobileProject(), "solo a 390 px");
const computerOnly = () => test.skip(isMobileProject(), "solo a 1280 px");

/** Oggi read at `time` under the service worker: the copy is on the phone. */
async function keepCopyAt(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  time: Date = EARLY,
) {
  await openInstalled(page, baseURL, nest, time);
  await underWorker(page);
  await loaded(page);
  return copySaved(page);
}

/**
 * While a page is left, the offline emulation may give the old one a false
 * `online` with the network still down: «Senza rete» would reload over the
 * navigation that is leaving it. For the tests where the network never comes
 * back, or must not reload the page by itself; call it before the page that
 * has to ignore the event is loaded.
 */
async function ignoreOnlineEvents(page: Page) {
  await page.addInitScript(() =>
    window.addEventListener("online", (event) => {
      if (event.isTrusted) event.stopImmediatePropagation();
    }),
  );
}

/** Network down, then «now», then `/oggi` again. */
async function openOffline(
  page: Page,
  context: BrowserContext,
  now: Date = NOW,
) {
  // Leave the page first: still open, it would see the network go and read on
  // its own over the navigation below.
  await page.goto("about:blank");
  await cutNetwork(context);
  await page.clock.setSystemTime(now);
  await page.goto("/oggi");
  await expect(splash(page)).toHaveCount(0);
}

/** Every request to Supabase from now on, sockets included. */
function recordSupabase(page: Page): string[] {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(SUPABASE)) calls.push(request.url());
  });
  page.on("websocket", (socket) => calls.push(socket.url()));
  return calls;
}

test.describe("pagina «Senza rete» con la copia", () => {
  test("CA-7: aprendo senza rete c'è Oggi delle 08:10, senza richieste a Supabase", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    phoneOnly();
    await keepCopyAt(page, baseURL, nido);
    // Leave Oggi first: offline it keeps reading the shopping list on its own
    // (realtime catch-up, fallback poll), and those reads are not of the page
    // opened below.
    await page.goto("about:blank");
    await cutNetwork(context);
    await page.clock.setSystemTime(NOW);
    const calls = recordSupabase(page);
    await page.goto("/oggi");
    await expect(h1(page)).toHaveText(GREETING);
    await expect(h1(page)).toHaveCount(1);
    expect(new URL(page.url()).pathname).toBe("/oggi");
    await expect(page).toHaveTitle(pageTitle("Oggi"));
    for (const name of ["2 impegni", "2 da fare", "6 in spesa"]) {
      await expect(countLink(page, name)).toBeVisible();
    }
    await expect(dayRegion(page)).toContainText("Nuoto Sofia");
    await expect(dayRegion(page)).toContainText("Palestra");
    await expect(tile(page, "Spesa")).toContainText("Latte intero");
    await expect(offlineNotice(page)).toContainText(NOTICE);
    await expect(busy(page)).toHaveCount(0);
    await expect(page.getByText("Qui serve la connessione")).toHaveCount(0);
    // Past every timer of a page that would read again.
    await page.clock.fastForward("02:00");
    await expect(h1(page)).toBeVisible();
    expect(calls).toEqual([]);
    for (const title of HIDDEN) {
      await expect(page.getByText(title)).toHaveCount(0);
    }
  });

  test("CA-9: la lente «Nest» mostra l'altra lente della copia", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    phoneOnly();
    await keepCopyAt(page, baseURL, nido);
    await openOffline(page, context);
    await expect(countLink(page, "2 impegni")).toBeVisible();
    await page.getByRole("button", { name: /Nest$/ }).click();
    for (const name of ["3 impegni", "2 da fare", "6 in spesa"]) {
      await expect(countLink(page, name)).toBeVisible();
    }
    await expect(dayRegion(page)).toContainText("Laura ha un impegno");
    await expect(
      page.getByRole("link", { name: /Laura ha un impegno/ }),
    ).toHaveCount(0);
  });

  test("CA-9: «Domani» con tre righe nella copia non scrive il conto, con due sì", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    phoneOnly();
    await createEvent(nido, "Marco", {
      title: "Dentista di Marco",
      day: day(1),
      from: "12:00",
      to: "13:00",
      members: ["Marco"],
      visibility: "household",
    });
    await keepCopyAt(page, baseURL, nido);
    await openOffline(page, context);
    const tomorrow = page.getByRole("region", { name: "Domani", exact: true });
    await expect(tomorrow).toContainText("Dentista di Marco");
    await expect(tomorrow).not.toContainText("3 impegni");
  });

  for (const [label, time] of [
    ["di ieri", at("15:52", day(-1))],
    ["di oggi alle 03:00, più di 12 ore fa", at("03:00")],
  ] as const) {
    test(`CA-11: con una copia ${label} non si vede niente della giornata`, async ({
      page,
      context,
      baseURL,
      nido,
    }) => {
      await keepCopyAt(page, baseURL, nido, time);
      await openOffline(page, context);
      await expect(h1(page)).toHaveText(NO_DAY);
      await expect(page.getByText(NO_DAY_TEXT)).toBeVisible();
      await expect(counts(page)).toHaveCount(0);
      for (const title of TITLES) {
        await expect(page.getByText(title)).toHaveCount(0);
      }
      await expect.poll(() => stored(page)).toBeNull();
    });
  }

  test("CA-13: sul computer «Riprova» e solo «Domani» nei prossimi giorni", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    computerOnly();
    // The return of the network must not reload by itself: «Riprova» does.
    await ignoreOnlineEvents(page);
    await keepCopyAt(page, baseURL, nido);
    await openOffline(page, context);
    await expect(h1(page)).toHaveText(GREETING);
    await expect(dayRegion(page)).toContainText("Nuoto Sofia");
    await expect(tile(page, "Scadenze")).toContainText("Bollo auto");
    await expect(offlineNotice(page)).toContainText(DESKTOP_NOTICE);

    const upcoming = page.getByRole("region", { name: /I prossimi giorni/ });
    await expect(upcoming.getByRole("heading", { level: 3 })).toHaveCount(1);
    await expect(upcoming.getByRole("heading", { level: 3 })).toHaveText(
      `${TOMORROW_HEADING} domani`,
    );
    await expect(upcoming).toContainText("Scuola");
    await expect(upcoming).toContainText("Calcio Tommaso");
    await expect(upcoming).not.toContainText("Toelettatura");
    await expect(
      upcoming.getByRole("link", { name: "Apri il calendario" }),
    ).toBeVisible();

    const retry = page.getByRole("button", { name: "Riprova", exact: true });
    await retry.click();
    await expect(
      page.getByRole("status").filter({ hasText: "Ancora senza rete" }),
    ).toHaveCount(1);
    await expect(h1(page)).toHaveText(GREETING);

    await context.setOffline(false);
    // Under the worker the request of «Riprova» may find it still offline.
    await expect(async () => {
      if (await offlineNotice(page).isVisible()) await retry.click();
      await expect(offlineNotice(page)).toHaveCount(0, { timeout: 3000 });
    }).toPass();
    await loaded(page);
  });

  test("CA-20: una riga porta a rt1-24 con la barra, e «Oggi» torna alla copia", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    phoneOnly();
    const copy = await keepCopyAt(page, baseURL, nido);
    const swim = copy.lenses.io.day.find((row) => row.title === "Nuoto Sofia")!;
    // The network never comes back in this test.
    await ignoreOnlineEvents(page);
    await openOffline(page, context);
    await dayRegion(page)
      .getByRole("link", { name: /Nuoto Sofia/ })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/impegni/${swim.eventId}\\?giorno=${W}$`),
    );
    await expect(h1(page)).toHaveText(NO_DAY);
    const nav = page.getByTestId("barra-basso");
    await expect(nav).toBeVisible();
    for (const title of TITLES) {
      await expect(page.getByText(title)).toHaveCount(0);
    }
    await nav.getByRole("link", { name: "Oggi", exact: true }).click();
    await expect(page).toHaveURL(/\/oggi$/);
    await expect(h1(page)).toHaveText(GREETING);
    await expect(dayRegion(page)).toContainText("Nuoto Sofia");
  });

  test("CA-21: la casella resta vuota, compare il messaggio e non parte niente", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    await keepCopyAt(page, baseURL, nido);
    await openOffline(page, context);
    await expect(tickTodo(page)).toBeVisible();
    const requests: string[] = [];
    page.on("request", (request) => {
      // The links on screen are fetched ahead by Next on its own, tap or not:
      // those reads of pages are not of the tap.
      const prefetch =
        request.method() === "GET" &&
        !request.url().startsWith(SUPABASE) &&
        new URL(request.url()).searchParams.has("_rsc");
      if (!prefetch) requests.push(`${request.method()} ${request.url()}`);
    });
    await tickTodo(page).click();
    await expect(
      statusMessages(page).filter({ hasText: NEEDS_NETWORK }),
    ).toBeVisible();
    await expect(tickTodo(page)).not.toBeChecked();
    await expect(countLink(page, "2 da fare")).toBeVisible();
    expect(requests).toEqual([]);
    expect((await readDeposit(page)).queue).toEqual([]);
  });

  test("CA-17: axe sulla copia senza rete", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    await keepCopyAt(page, baseURL, nido);
    await openOffline(page, context);
    await expect(h1(page)).toHaveText(GREETING);
    await expect(tickTodo(page)).toBeVisible();
    expect(await axeProblems(page)).toEqual([]);
  });

  test("CA-18: i testi della vista sono quelli dei messaggi", () => {
    expect(texts.offline.needsNetwork).toBe(NEEDS_NETWORK);
    expect(oggiTexts.offlineText.replace("{time}", "8:10")).toBe(NOTICE);
    expect(oggiTexts.offlineTextCopyDesktop.replace("{time}", "8:10")).toBe(
      DESKTOP_NOTICE,
    );
  });

  test("CA-7: le scorciatoie senza rete aprono «Senza rete» e «O» torna alla copia", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    computerOnly();
    await keepCopyAt(page, baseURL, nido);
    // Ten pages are left without network and it never comes back: a false
    // `online` reloads the old page over the navigation of the key.
    await ignoreOnlineEvents(page);
    await openOffline(page, context);
    await expect(h1(page)).toHaveText(GREETING);
    for (const [key, path] of [
      ["c", "/calendario"],
      ["a", "/casa/spesa"],
      ["s", "/spazi"],
      ["/", "/ricerca"],
      ["n", "/aggiungi"],
    ] as const) {
      await expect(async () => {
        await page.keyboard.press(key);
        await expect(h1(page)).toHaveText(NO_DAY, { timeout: 3000 });
      }, `tasto ${key}`).toPass();
      expect(new URL(page.url()).pathname, `tasto ${key}`).toBe(path);
      await expect(page.getByTestId("barra-laterale")).toBeVisible();
      await expect(page.getByText("Nuoto Sofia")).toHaveCount(0);
      await expect(async () => {
        await page.keyboard.press("o");
        await expect(h1(page)).toHaveText(GREETING, { timeout: 3000 });
      }, "tasto o").toPass();
      expect(new URL(page.url()).pathname).toBe("/oggi");
    }
  });
});

test.describe("privacy e isolamento", () => {
  test("CA-15: la copia sta solo nel database: non in altri depositi, rete o console", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    phoneOnly();
    const sent: string[] = [];
    const logged: string[] = [];
    context.on("request", (request) =>
      sent.push(`${request.url()} ${request.postData() ?? ""}`),
    );
    page.on("console", (message) => logged.push(message.text()));
    page.on("pageerror", (error) => logged.push(error.message));

    await keepCopyAt(page, baseURL, nido);
    await openOffline(page, context);
    await expect(h1(page)).toHaveText(GREETING);
    await context.setOffline(false);
    await loaded(page);
    await holdReads(page, READ_EVENTS);
    await page.reload();
    await expect(dayRegion(page)).toContainText("Nuoto Sofia");
    await expect(slowNotice(page)).toBeVisible();

    const elsewhere = await page.evaluate(async () => {
      const found: string[] = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          const response = await cache.match(request, { ignoreVary: true });
          found.push(request.url, (await response?.text()) ?? "");
        }
      }
      return [
        ...found,
        document.cookie,
        JSON.stringify(localStorage),
        JSON.stringify(sessionStorage),
      ].join("\n");
    });
    for (const title of ["Nuoto Sofia", "Laura ha un impegno"]) {
      expect(elsewhere).not.toContain(title);
    }
    expect(JSON.stringify(await readDeposit(page))).not.toMatch(
      /access_token|refresh_token|eyJ/,
    );
    const network = decodeURIComponent(sent.join("\n"));
    for (const piece of ["Nuoto Sofia", "Laura ha un impegno", '"lenses"']) {
      expect(network).not.toContain(piece);
    }
    for (const piece of [...TITLES, "Marco", "Laura", "Sofia", "Tommaso"]) {
      expect(logged.join("\n")).not.toContain(piece);
    }
  });

  for (const way of ["senza rete", "con la rete"] as const) {
    test(`CA-16: entra Paolo senza che Marco sia uscito e apre Oggi ${way}`, async ({
      page,
      context,
      baseURL,
      nido,
      bianchi,
    }) => {
      await keepCopyAt(page, baseURL, nido, NOW);
      // The view from the copy of Marco was on screen.
      await openOffline(page, context);
      await expect(h1(page)).toHaveText(GREETING);
      await context.setOffline(false);
      await loaded(page);
      await page.goto("/privacy");
      await context.clearCookies();
      await bianchi.signIn(page, baseURL, "Paolo");
      if (way === "senza rete") {
        await openOffline(page, context);
        await expect(h1(page)).toHaveText(NO_DAY);
        await expect
          .poll(() => readDeposit(page))
          .toEqual({ snapshot: [], queue: [] });
      } else {
        await page.goto("/oggi");
        await loaded(page);
        // The first reading may have started before Marco's copy was cleared:
        // the next one writes Paolo's.
        await expect(async () => {
          await comeBack(page);
          expect((await stored(page))?.userId).toBe(bianchi.users.Paolo!.id);
        }).toPass({ timeout: 20_000 });
      }
      const content = await page.content();
      const kept = JSON.stringify(await readDeposit(page));
      for (const text of [
        ...TITLES,
        "Marco",
        nido.householdId,
        nido.members.Marco!,
      ]) {
        expect(content, text).not.toContain(text);
        expect(kept, text).not.toContain(text);
      }
    });
  }

  test("CA-16: dopo «Esci» la copia sparisce e senza rete non si vede", async ({
    page,
    context,
    baseURL,
    nido,
  }) => {
    await keepCopyAt(page, baseURL, nido, NOW);
    await openProfile(page);
    await signOutButton(page).click();
    await signOutDialog(page)
      .getByRole("button", { name: "Esci", exact: true })
      .click();
    await expect(page).toHaveURL(/\/accesso/);
    await expect.poll(() => stored(page)).toBeNull();
    await openOffline(page, context);
    await expect(h1(page)).toHaveText(NO_DAY);
    for (const title of TITLES) {
      await expect(page.getByText(title)).toHaveCount(0);
    }
  });

  test("CA-15: gli script di «Senza rete» non portano il client del database", async ({
    request,
  }) => {
    const scriptsOf = async (path: string) => {
      const html = await (await request.get(path)).text();
      const sources = [...html.matchAll(/src="([^"]+\.js[^"]*)"/g)].map(
        (match) => match[1]!,
      );
      expect(sources.length, path).toBeGreaterThan(0);
      const bodies = await Promise.all(
        [...new Set(sources)].map(async (source) =>
          (await request.get(source)).text(),
        ),
      );
      return bodies.join("\n");
    };
    const marks = ["PostgrestError", "rest/v1", "realtime/v1"];
    const offline = await scriptsOf("/senza-rete");
    for (const mark of marks) expect(offline, mark).not.toContain(mark);
    // The control: a page that signs in does carry them.
    const access = await scriptsOf("/accesso/password-dimenticata");
    const login = await scriptsOf("/accesso");
    expect(marks.some((mark) => `${access}${login}`.includes(mark))).toBe(true);
  });
});
