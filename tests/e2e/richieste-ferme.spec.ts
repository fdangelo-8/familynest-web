import type { Page, Request } from "@playwright/test";
import {
  addDays,
  at1552,
  CORS,
  isMobileProject,
  romeDay,
  setClock,
  weekdayIndex,
} from "../fixtures/casa";
import {
  createEvent,
  createNuoto,
  expect,
  test,
  type CasaNest,
} from "../fixtures/impegni";
import { closeStarterList } from "../fixtures/oggi";
import { waitHydrated } from "../fixtures/profilo";
import { palette } from "../fixtures/ricerca";

// #330: a page left alone must stay quiet. In production /oggi sent endless
// RSC requests to `calendario?settimana=…`. Each test opens a page, lets it
// settle, then listens for a window of time and checks that nothing repeats:
// no request to an app route (prefetch or refresh), and no read of the
// database more than twice (the declared readings are one at load plus, at
// most, one more after the network or the clock moves). Every test builds its
// own throwaway Nest (Marco is its administrator).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });
test.describe.configure({ timeout: 90_000 });

// The loop starts from links to `/calendario?settimana=…` that are visible
// only on desktop. The real loop makes about 270 requests a second, so a
// window of 10 s is plenty. Desktop project only.
test.beforeEach(() => {
  test.skip(
    isMobileProject(),
    "il ciclo parte da link visibili solo su desktop",
  );
});

const SETTLE_MS = 5000;
const WINDOW_MS = 10_000;
/** Most times the same database read may repeat while the page stays still. */
const MAX_SAME_READ = 2;

type Seen = { url: string; kind: string };

// If the headers are missing a page request is classified by its resource
// type (`fetch`) and escapes the first check; the cap on the same request
// (MAX_SAME_READ) still catches it.
function describeRequest(request: Request): Seen {
  const url = new URL(request.url());
  const headers = request.headers();
  const kind = headers["next-router-prefetch"]
    ? "prefetch"
    : headers["rsc"]
      ? "rsc"
      : request.resourceType();
  const params = new URLSearchParams(url.search);
  params.delete("_rsc");
  const query = params.toString();
  return {
    url: `${request.method()} ${url.host}${url.pathname}${query ? `?${query}` : ""}`,
    kind,
  };
}

/** No navigation request of the app: prefetch, RSC or document. */
const pageRequests = (seen: Seen[]) =>
  seen.filter(
    ({ kind, url }) =>
      (kind === "prefetch" || kind === "rsc" || kind === "document") &&
      !url.includes("supabase"),
  );

/** Collects every request from now until `stop` is called. */
function listen(page: Page): { seen: Seen[]; stop: () => void } {
  const seen: Seen[] = [];
  const onRequest = (request: Request) => {
    if (request.url().startsWith("data:")) return;
    seen.push(describeRequest(request));
  };
  page.on("request", onRequest);
  return { seen, stop: () => page.off("request", onRequest) };
}

/**
 * Listens for `WINDOW_MS` and checks nothing is in a loop. With `reads: false`
 * only the page requests are checked (the retries of a failing read are not a
 * loop of the pages).
 */
async function expectQuiet(
  page: Page,
  label: string,
  { reads = true }: { reads?: boolean } = {},
): Promise<void> {
  await page.waitForTimeout(SETTLE_MS);
  const { seen, stop } = listen(page);
  await page.waitForTimeout(WINDOW_MS);
  stop();

  const counts = new Map<string, number>();
  for (const { url, kind } of seen) {
    const key = `${kind} ${url}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const report = [...counts].map(([key, n]) => `${n} x ${key}`).join("\n");
  console.log(
    `[${label}] ${seen.length} richieste in ${WINDOW_MS} ms\n${report}`,
  );

  // No navigation request of the app at all while nobody navigates.
  expect(
    pageRequests(seen),
    `${label}: richieste di pagina ferme\n${report}`,
  ).toEqual([]);
  if (!reads) return;
  const calendar = seen.filter(({ url }) => /\/calendario(\?|$)/.test(url));
  expect(calendar, `${label}: richieste a /calendario\n${report}`).toEqual([]);
  for (const [key, n] of counts) {
    expect(n, `${label}: ${key} ripetuta\n${report}`).toBeLessThanOrEqual(
      MAX_SAME_READ,
    );
  }
}

async function ready(page: Page, path: string): Promise<void> {
  await page.goto(path);
  // Not scoped to `main`: on the phone the title of Casa is in the app bar.
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toBeVisible({ timeout: 20_000 });
  await waitHydrated(h1);
}

/** The next Tuesday: the Nuoto repeats on Tuesdays and Thursdays. */
function nextTuesday(): string {
  let day = romeDay();
  while (weekdayIndex(day) !== 2) day = addDays(day, 1);
  return day;
}

async function openAndCloseAdd(page: Page): Promise<void> {
  // Since A2 (#535) /aggiungi opens the «Nuovo impegno» sheet.
  const dialog = page.getByRole("dialog", { name: "Nuovo impegno" });
  const opener = page.locator('a[href^="/aggiungi"]:visible').first();
  await expect(async () => {
    if (!(await dialog.isVisible())) await opener.first().click();
    await expect(dialog).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
}

test("Oggi fermo: nessuna richiesta ripetuta", async ({
  page,
  baseURL,
  casa,
}) => {
  await createNuoto(casa);
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, "/oggi");
  await expectQuiet(page, "oggi");
});

test("Oggi dopo aver aperto e chiuso Aggiungi: nessuna richiesta ripetuta", async ({
  page,
  baseURL,
  casa,
}) => {
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, "/oggi");
  await openAndCloseAdd(page);
  await expectQuiet(page, "oggi dopo Aggiungi");
});

test("Calendario settimana fermo: nessuna richiesta ripetuta", async ({
  page,
  baseURL,
  casa,
}) => {
  await createNuoto(casa);
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, "/calendario");
  await expectQuiet(page, "calendario");
});

test("Calendario settimana dopo aver aperto e chiuso Aggiungi: nessuna richiesta ripetuta", async ({
  page,
  baseURL,
  casa,
}) => {
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, "/calendario");
  await openAndCloseAdd(page);
  await expectQuiet(page, "calendario dopo Aggiungi");
});

test("Calendario mese fermo: nessuna richiesta ripetuta", async ({
  page,
  baseURL,
  casa,
}) => {
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, `/calendario/mese?mese=${romeDay().slice(0, 7)}`);
  // Only meaningful if the links that could loop are visible.
  await expect(
    page.locator('a[href^="/calendario/giorno?"]').first(),
  ).toBeVisible();
  await expectQuiet(page, "calendario mese");
});

test("Calendario giorno fermo: nessuna richiesta ripetuta", async ({
  page,
  baseURL,
  casa,
}) => {
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, `/calendario/giorno?giorno=${romeDay()}`);
  // Only meaningful if the link to the week (DayGrid) is visible.
  await expect(
    page.locator('a[href^="/calendario?settimana="]').first(),
  ).toBeVisible();
  await expectQuiet(page, "calendario giorno");
});

test("Casa ferma: nessuna richiesta ripetuta", async ({
  page,
  baseURL,
  casa,
}) => {
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, "/casa");
  await expectQuiet(page, "casa");
});

test("Dettaglio impegno fermo: nessuna richiesta ripetuta", async ({
  page,
  baseURL,
  casa,
}) => {
  const id = await createNuoto(casa);
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, `/impegni/${id}?giorno=${nextTuesday()}`);
  await expectQuiet(page, "dettaglio impegno");
});

// #1136: `/ricerca` opened by address draws Today under the palette, and its
// links to today and tomorrow were prefetched without end.

/** Most requests of one day address from the load: Next asks more parts. */
const MAX_DAY_REQUESTS = 10;

/**
 * An event today and one tomorrow, with the browser clock at 15:52 of today:
 * the evening is still ahead, so Today has the row «Liberi insieme», the link
 * that looped, whatever the hour of the run. Call before the first navigation.
 */
async function seedTodayAndTomorrow(page: Page, nest: CasaNest): Promise<void> {
  await setClock(page, at1552(romeDay()));
  for (const day of [romeDay(), addDays(romeDay(), 1)]) {
    await createEvent(nest, "Marco", {
      title: "Riunione di classe",
      day,
      from: "17:00",
      to: "18:00",
      members: ["Marco"],
    });
  }
}

/** «Liberi insieme» is on the page: without it the test could not fail. */
async function expectTogetherRow(page: Page): Promise<void> {
  await expect(page.locator("a.riga-impegno--insieme")).toBeAttached({
    timeout: 20_000,
  });
}

/** `/ricerca` by address: the palette over Today, with its data on screen. */
async function openSearchByAddress(page: Page): Promise<void> {
  await page.goto("/ricerca");
  await expect(palette(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("ul.conti a").first()).toBeAttached({
    timeout: 20_000,
  });
}

for (const withEvents of [false, true]) {
  const nestName = withEvents
    ? "con un impegno oggi e uno domani"
    : "senza impegni";
  const ids = withEvents ? "CA-3" : "CA-1, CA-2";

  test(`#1136 ${ids}: /ricerca ferma, Nest ${nestName}: nessuna richiesta ripetuta`, async ({
    page,
    baseURL,
    casa,
  }) => {
    // With the starter list open the empty day has no button to tomorrow.
    await closeStarterList(casa, "Marco");
    if (withEvents) await seedTodayAndTomorrow(page, casa);
    await casa.signIn(page, baseURL, "Marco");
    const fromLoad = listen(page);
    await openSearchByAddress(page);
    if (withEvents) {
      await expectTogetherRow(page);
    } else {
      // The button of the empty day, the other link to a day (tomorrow).
      await expect(page.locator("a.giornata-vuota__azione")).toHaveAttribute(
        "href",
        `/calendario/giorno?giorno=${addDays(romeDay(), 1)}`,
        { timeout: 20_000 },
      );
    }
    await expectQuiet(page, `ricerca ${nestName}`);
    fromLoad.stop();

    const perDay = new Map<string, number>();
    for (const { url } of fromLoad.seen) {
      if (!url.includes("/calendario/giorno?giorno=")) continue;
      perDay.set(url, (perDay.get(url) ?? 0) + 1);
    }
    for (const [url, n] of perDay) {
      expect(n, `${url} dal caricamento`).toBeLessThanOrEqual(MAX_DAY_REQUESTS);
    }
  });
}

test("#1136 CA-4: Oggi dopo aver aperto con «/» e chiuso la ricerca: nessuna richiesta di pagina", async ({
  page,
  baseURL,
  casa,
}) => {
  await seedTodayAndTomorrow(page, casa);
  await casa.signIn(page, baseURL, "Marco");
  await ready(page, "/oggi");
  await expectTogetherRow(page);
  await expect(async () => {
    if (!(await palette(page).isVisible())) await page.keyboard.press("/");
    await expect(palette(page)).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(palette(page)).toHaveCount(0);
  await expectQuiet(page, "oggi dopo la ricerca");
});

test("#1136 CA-5: /aggiungi aperta dall'indirizzo: nessuna richiesta di pagina", async ({
  page,
  baseURL,
  casa,
}) => {
  await seedTodayAndTomorrow(page, casa);
  await casa.signIn(page, baseURL, "Marco");
  await page.goto("/aggiungi");
  await expect(page.getByRole("dialog", { name: "Nuovo impegno" })).toBeVisible(
    { timeout: 20_000 },
  );
  await expectTogetherRow(page);
  await expectQuiet(page, "aggiungi");
});

test("#1136 CA-6: /ricerca con gli impegni in errore: nessuna richiesta di pagina", async ({
  page,
  baseURL,
  casa,
}) => {
  await casa.signIn(page, baseURL, "Marco");
  let failed = 0;
  await page.route("**/rest/v1/rpc/list_calendar_events**", (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    failed += 1;
    return route.fulfill({ status: 500, headers: CORS, body: "{}" });
  });
  try {
    await page.goto("/ricerca");
    await expect(palette(page)).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => failed, { timeout: 20_000 }).toBeGreaterThan(0);
    await expectQuiet(page, "ricerca in errore", { reads: false });
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});

test("#1136 CA-7: chiusa la ricerca, il conto degli impegni apre il giorno", async ({
  page,
  baseURL,
  casa,
}) => {
  const today = romeDay();
  await createEvent(casa, "Marco", {
    title: "Riunione di classe",
    day: today,
    from: "17:00",
    to: "18:00",
    members: ["Marco"],
  });
  await casa.signIn(page, baseURL, "Marco");
  await openSearchByAddress(page);
  await expect(async () => {
    if (await palette(page).isVisible()) await page.keyboard.press("Escape");
    await expect(palette(page)).toHaveCount(0, { timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/oggi$/);

  await page.locator("ul.conti a:visible").first().click();
  await expect(page).toHaveURL(
    new RegExp(`/calendario/giorno\\?giorno=${today}$`),
  );
  await expect(
    page.getByText("Riunione di classe").filter({ visible: true }).first(),
  ).toBeVisible({ timeout: 20_000 });
});
