import type { Page, Request, Route } from "@playwright/test";
import {
  at,
  busy,
  ev,
  expect,
  h1,
  open,
  READ_EVENTS,
  T,
  test,
} from "../fixtures/oggi";
import { box, comeBack } from "../fixtures/oggi-a1c";
import { CORS } from "../fixtures/casa";

// Oggi, back online (#1167): a round of at most 3 readings (at once, 2 s and
// 5 s after each failure) before «Non riusciamo ad aggiornare». A «reading» is
// one call of `list_calendar_events`; a failure is an immediate 500. The clock
// is stopped and only `runFor` moves it. Both projects (390 and 1280 px).

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const FAILED =
  "Non riusciamo ad aggiornare. Vedi le cose com'erano alle 15:52.";
const SLOW = "Aggiorno… Intanto vedi le cose com'erano alle 15:52.";
const ERROR_TITLE = "Non riusciamo a caricare la giornata";

const offline = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Senza rete." });
const slow = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Aggiorno…" });
const failed = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "Non riusciamo ad aggiornare" });
const counts = (page: Page) =>
  page.getByRole("list", { name: "Conti di oggi" });
const day = (page: Page, title: string) =>
  page.getByRole("main").getByText(title).first();

type Outcome = "fail" | "pass" | "hold";

/**
 * Takes over the readings of the events: `plan` says what happens to the n-th
 * (from 1). `settled` counts the answers already given to the page.
 */
async function countReads(page: Page, plan: (n: number) => Outcome) {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  // The calls to the database still on the way: a reading of Oggi is many of
  // them, and the page has its outcome only when the last one is over.
  const pending = new Set<Request>();
  page.on("request", (request) => {
    if (!request.url().includes("/rest/v1/")) return;
    if (request.method() !== "OPTIONS") pending.add(request);
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  const reads = {
    count: 0,
    settled: 0,
    pending: () => pending.size,
    release: () => release(),
  };
  await page.route(READ_EVENTS, async (route: Route) => {
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS });
    }
    const outcome = plan(++reads.count);
    if (outcome === "hold") await gate;
    if (outcome === "fail") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({ code: "XX000", message: "fake failure" }),
      });
    } else {
      await route.continue();
    }
    reads.settled += 1;
  });
  return reads;
}

type Reads = Awaited<ReturnType<typeof countReads>>;

/**
 * Waits for the n-th reading to be over (every call of it answered, but the
 * `held` ones) and for the page to take the answers in (a few turns of its
 * event loop, which the stopped clock does not freeze), so that the next wait
 * is already planned before time moves.
 */
async function answered(page: Page, reads: Reads, n: number, held = 0) {
  await expect.poll(() => reads.settled).toBe(n - held);
  await expect.poll(() => reads.pending()).toBe(held);
  await page.evaluate(async () => {
    for (let turn = 0; turn < 20; turn++) {
      await new Promise<void>((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        channel.port2.postMessage(null);
      });
    }
  });
  expect(reads.count).toBe(n);
}

/**
 * Notes every notice that is ever on screen from now on, also one that lasts
 * a single paint between two steps of the clock.
 */
async function watchNotices(page: Page) {
  await page.evaluate((errorTitle) => {
    const seen = { failed: false, together: false, errorPage: false };
    Object.assign(window, { noticesSeen: seen });
    const has = (role: string, text: string) =>
      [...document.querySelectorAll(`[role="${role}"]`)].some((node) =>
        node.textContent?.includes(text),
      );
    const look = () => {
      const notice = has("alert", "Non riusciamo ad aggiornare");
      seen.failed ||= notice;
      seen.together ||=
        notice && (has("status", "Aggiorno…") || has("status", "Senza rete."));
      seen.errorPage ||= has("alert", errorTitle);
    };
    new MutationObserver(look).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
    look();
  }, ERROR_TITLE);
  return () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            noticesSeen: {
              failed: boolean;
              together: boolean;
              errorPage: boolean;
            };
          }
        ).noticesSeen,
    );
}

/** Oggi read at 15:52 with the clock stopped there, then the network drops. */
async function lostAt1552(
  page: Page,
  baseURL: string | undefined,
  nest: Parameters<typeof ev>[0],
  who = "Marco",
  lens: "io" | null = "io",
) {
  await open(page, baseURL, nest, who, {
    lens: lens ?? undefined,
    pause: false,
  });
  await expect(counts(page)).toBeVisible();
  await page.clock.pauseAt(at(T, "15:52"));
  const read = page.waitForResponse((response) =>
    response.url().includes("/rpc/list_calendar_events"),
  );
  await comeBack(page);
  await read;
  await page.waitForLoadState("networkidle");
  await page.context().setOffline(true);
  await expect(offline(page)).toBeVisible();
}

const back = (page: Page) => page.context().setOffline(false);

const yoga = (nest: Parameters<typeof ev>[0]) =>
  ev(nest, "Marco", { title: "Yoga", from: "18:00", to: "19:00" });

/** The whole round fails: the page is left 7,3 s after the return. */
async function failedRound(page: Page, reads: Reads) {
  await back(page);
  await answered(page, reads, 1);
  await page.clock.runFor(2100);
  await answered(page, reads, 2);
  await page.clock.runFor(5200);
  await answered(page, reads, 3);
  await expect(failed(page)).toBeVisible();
}

test("#1167 CA-1…CA-5 e CA-8: tre letture, «Aggiorno…» dopo 2 s, l'avviso solo dopo la terza", async ({
  page,
  baseURL,
  casa,
}, info) => {
  await yoga(casa);
  await lostAt1552(page, baseURL, casa);
  const reads = await countReads(page, () => "fail");

  /** Never the failed update together with another notice. */
  const never = async () => {
    const [notice, waiting, none] = await Promise.all([
      failed(page).count(),
      slow(page).count(),
      offline(page).count(),
    ]);
    expect(notice > 0 && (waiting > 0 || none > 0)).toBe(false);
  };
  const notices = await watchNotices(page);

  await back(page);
  await answered(page, reads, 1);
  await expect(offline(page)).toHaveCount(0);
  await never();
  // CA-1
  await page.clock.runFor(1900);
  expect(reads.count).toBe(1);
  await expect(failed(page)).toHaveCount(0);
  await expect(slow(page)).toHaveCount(0);
  await never();
  // CA-2
  await page.clock.runFor(200);
  await answered(page, reads, 2);
  await expect(slow(page)).toHaveText(SLOW);
  await expect(failed(page)).toHaveCount(0);
  const list = await box(counts(page));
  expect((await box(slow(page))).y).toBeGreaterThanOrEqual(
    list.y + list.height,
  );
  await never();
  // CA-3
  await page.clock.runFor(4800);
  expect(reads.count).toBe(2);
  await expect(slow(page)).toBeVisible();
  await expect(failed(page)).toHaveCount(0);
  await never();
  // CA-4
  await page.clock.runFor(400);
  await answered(page, reads, 3);
  await expect(failed(page)).toContainText(FAILED);
  await expect(
    failed(page).getByRole("button", { name: "Riprova" }),
  ).toBeVisible();
  await expect(slow(page)).toHaveCount(0);
  if (info.project.name === "mobile") {
    expect((await box(failed(page))).y).toBeGreaterThanOrEqual(
      list.y + list.height,
    );
  } else {
    await expect(
      page.locator(".oggi-pagina__colonna-giornata > :first-child"),
    ).toContainText(FAILED);
  }
  await never();
  // CA-8: also between one step and the other.
  expect(await notices()).toMatchObject({ failed: true, together: false });
  // CA-5
  await page.clock.runFor(60_000);
  expect(reads.count).toBe(3);
});

test("#1167 CA-6: se riesce la seconda lettura i dati nuovi compaiono senza avvisi", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  await lostAt1552(page, baseURL, casa);
  await ev(casa, "Marco", { title: "Riunione", from: "18:00", to: "19:00" });
  const reads = await countReads(page, (n) => (n === 1 ? "fail" : "pass"));
  const notices = await watchNotices(page);

  await back(page);
  await answered(page, reads, 1);
  await expect(failed(page)).toHaveCount(0);
  await page.clock.runFor(2100);
  await answered(page, reads, 2);
  await expect(day(page, "Riunione")).toBeVisible();
  await expect(failed(page)).toHaveCount(0);
  await page.clock.runFor(400);
  await expect(slow(page)).toHaveCount(0);
  await expect(failed(page)).toHaveCount(0);
  await page.clock.runFor(10_000);
  expect(reads.count).toBe(2);
  // «L'avviso non c'è mai stato», not only at the steps above.
  expect(await notices()).toMatchObject({ failed: false });
});

test("#1167 CA-7: se riesce la terza lettura non compare l'avviso", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  await lostAt1552(page, baseURL, casa);
  const reads = await countReads(page, (n) => (n < 3 ? "fail" : "pass"));
  const notices = await watchNotices(page);

  await back(page);
  await answered(page, reads, 1);
  await page.clock.runFor(2100);
  await answered(page, reads, 2);
  await expect(slow(page)).toBeVisible();
  await page.clock.runFor(5000);
  await answered(page, reads, 3);
  await expect(slow(page)).toHaveClass(/riga-aggiorno--esce/);
  await page.clock.runFor(200);
  await expect(slow(page)).toHaveCount(0);
  await expect(failed(page)).toHaveCount(0);
  await expect(counts(page)).toBeVisible();
  await expect(day(page, "Yoga")).toBeVisible();
  expect(await notices()).toMatchObject({ failed: false });
});

test("#1167 CA-9 e CA-10: se la rete ricade il giro si ferma, e al ritorno ne parte uno nuovo", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  await lostAt1552(page, baseURL, casa);
  const reads = await countReads(page, () => "fail");

  await back(page);
  await answered(page, reads, 1);
  await page.clock.runFor(1000);
  await page.context().setOffline(true);
  await expect(offline(page)).toBeVisible();
  await page.clock.runFor(9000);
  expect(reads.count).toBe(1);
  await expect(offline(page)).toBeVisible();
  await expect(failed(page)).toHaveCount(0);

  await back(page);
  await answered(page, reads, 2);
  await page.clock.runFor(2100);
  await answered(page, reads, 3);
  await page.clock.runFor(4800);
  await expect(failed(page)).toHaveCount(0);
  await page.clock.runFor(400);
  await answered(page, reads, 4);
  await expect(failed(page)).toContainText(FAILED);
});

test("#1167 CA-11: tornando sulla pagina quella lettura prende il posto del giro", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  await lostAt1552(page, baseURL, casa);
  const reads = await countReads(page, () => "fail");

  await back(page);
  await answered(page, reads, 1);
  await page.clock.runFor(1000);
  await comeBack(page);
  await answered(page, reads, 2);
  await expect(failed(page)).toContainText(FAILED);
  await page.clock.runFor(19_000);
  expect(reads.count).toBe(2);
});

test("#1167 CA-12: lasciata la pagina non parte più nessuna lettura", async ({
  page,
  baseURL,
  casa,
}, info) => {
  await yoga(casa);
  await lostAt1552(page, baseURL, casa);
  const reads = await countReads(page, () => "fail");

  await back(page);
  await answered(page, reads, 1);
  await page.clock.runFor(1000);
  // Gone with a reload, which would stop the timers by itself and prove nothing.
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  // Internal links only, no reload. On the phone Oggi has no link to the Nest:
  // it goes through «Spazi».
  const path = ["/nest", "/profilo"];
  if (info.project.name === "mobile") path.unshift("/spazi");
  for (const href of path) {
    await page
      .locator(`a[href="${href}"]`)
      .filter({ visible: true })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    // Oggi is left: now the clock runs, the next pages need it to fill in.
    await page.clock.resume();
  }
  expect(await page.evaluate(() => "sameDocument" in window)).toBe(true);
  await page.clock.runFor(20_000);
  expect(reads.count).toBe(1);
});

test("#1167 CA-13 e CA-14: «Riprova» fa una sola lettura, senza «Aggiorno…»", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  await lostAt1552(page, baseURL, casa);
  const reads = await countReads(page, (n) =>
    n === 5 ? "hold" : n > 5 ? "pass" : "fail",
  );
  await failedRound(page, reads);
  const retry = failed(page).getByRole("button", { name: "Riprova" });

  // CA-13
  await retry.click();
  await answered(page, reads, 4);
  await expect(failed(page)).toContainText(FAILED);
  await page.clock.runFor(20_000);
  expect(reads.count).toBe(4);

  // CA-14
  await retry.click();
  await expect.poll(() => reads.count).toBe(5);
  await page.clock.runFor(3000);
  await expect(retry).toHaveAttribute("aria-busy", "true");
  await expect(failed(page)).toBeVisible();
  await expect(slow(page)).toHaveCount(0);
  reads.release();
  await expect(failed(page)).toHaveCount(0);
  await expect(slow(page)).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: /Fatto|Aggiorn/ }),
  ).toHaveCount(0);
});

/** Oggi opened with the network dropping during the very first reading. */
async function neverRead(
  page: Page,
  baseURL: string | undefined,
  nest: Parameters<typeof ev>[0],
) {
  let drop: () => void = () => {};
  const dropped = new Promise<void>((resolve) => {
    drop = resolve;
  });
  let seen: () => void = () => {};
  const requested = new Promise<void>((resolve) => {
    seen = resolve;
  });
  await page.route(READ_EVENTS, async (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    seen();
    await dropped;
    await route.abort("internetdisconnected");
  });
  await open(page, baseURL, nest, "Marco", {
    lens: "io",
    pause: false,
    settle: false,
  });
  await requested;
  await page.context().setOffline(true);
  drop();
  await expect(page.getByText(ERROR_TITLE).first()).toBeVisible();
  await page.clock.pauseAt(at(T, "15:52"));
  await page.unroute(READ_EVENTS);
}

test("#1167 CA-15: senza dati, la giornata compare da sola alla seconda lettura", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  await neverRead(page, baseURL, casa);
  const reads = await countReads(page, (n) => (n === 1 ? "fail" : "pass"));

  await back(page);
  await answered(page, reads, 1);
  await page.clock.runFor(1900);
  await expect(page.getByText(ERROR_TITLE).first()).toBeVisible();
  await page.clock.runFor(600);
  await answered(page, reads, 2);
  await expect(counts(page)).toBeVisible();
  await expect(day(page, "Yoga")).toBeVisible();
  await expect(page.getByText(ERROR_TITLE)).toHaveCount(0);
});

test("#1167 CA-16: senza dati, dopo tre letture resta la pagina d'errore", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  await neverRead(page, baseURL, casa);
  const reads = await countReads(page, () => "fail");
  const error = page.getByRole("alert").filter({ hasText: ERROR_TITLE });
  // The text of the page with the network there (`error.generic`).
  const generic =
    "Riprova tra qualche istante. Se non passa, controlla la connessione.";

  await back(page);
  await answered(page, reads, 1);
  await expect(error).toContainText(generic);
  await page.clock.runFor(2100);
  await answered(page, reads, 2);
  await page.clock.runFor(5200);
  await answered(page, reads, 3);
  await expect(error).toContainText(generic);
  await expect(error.getByRole("button", { name: "Riprova" })).toBeVisible();
  await page.clock.runFor(60_000);
  expect(reads.count).toBe(3);
});

test("#1167 CA-18: un altro Nest non vede niente del Nest A", async ({
  page,
  baseURL,
  casa,
  bianchi,
}) => {
  const secret = await ev(casa, "Marco", {
    title: "Segreto del Nest A",
    from: "18:00",
    to: "19:00",
  });
  const bodies: string[] = [];
  page.on("response", (response) => {
    void response
      .text()
      .then((text) => bodies.push(text))
      .catch(() => {});
  });
  await lostAt1552(page, baseURL, bianchi, "Paolo");
  const reads = await countReads(page, (n) => (n === 1 ? "fail" : "pass"));
  await back(page);
  await answered(page, reads, 1);
  await page.clock.runFor(2100);
  await answered(page, reads, 2);
  await page.waitForLoadState("networkidle");
  const seen = `${await page.content()}\n${bodies.join("\n")}`;
  for (const text of [
    "Segreto del Nest A",
    secret,
    casa.householdId,
    casa.name,
    ...Object.values(casa.members),
  ]) {
    expect(seen).not.toContain(text);
  }
});

test("#1167 CA-19: il giro non salva niente nel browser e non scrive nomi in console", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  const messages: string[] = [];
  page.on("console", (message) => messages.push(message.text()));
  const keys = async () => ({
    ...(await page.evaluate(() => ({
      local: Object.keys(localStorage)
        .filter((key) => !key.startsWith("fn-splash"))
        .sort(),
      session: Object.keys(sessionStorage)
        .filter((key) => !key.startsWith("fn-splash"))
        .sort(),
    }))),
    cookies: (await page.context().cookies()).map((c) => c.name).sort(),
  });
  await casa.signIn(page, baseURL, "Marco");
  await page.goto("/profilo");
  await expect(h1(page)).toBeVisible();
  // Every page of the app counts its own load for the install invite (#148),
  // in an effect that may run after the title is on screen: `before` is taken
  // only once that key is there, so the round is not blamed for it (#1297).
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("install-invite")))
    .not.toBeNull();
  const before = await keys();

  // No lens kept by the test: nothing in the browser comes from here.
  await lostAt1552(page, baseURL, casa, "Marco", null);
  const reads = await countReads(page, (n) =>
    n > 3 && n !== 4 ? "pass" : "fail",
  );
  await failedRound(page, reads);
  expect(await keys()).toEqual(before);

  // CA-6: a second round, where the second reading works.
  await page.context().setOffline(true);
  await expect(offline(page)).toBeVisible();
  await back(page);
  await answered(page, reads, 4);
  await page.clock.runFor(2100);
  await answered(page, reads, 5);
  await expect(failed(page)).toHaveCount(0);
  expect(await keys()).toEqual(before);
  for (const text of ["Yoga", casa.name, ...Object.keys(casa.users)]) {
    expect(messages.join("\n")).not.toContain(text);
  }
});

// Requirement §2 («un fallimento intermedio non si vede»): the network drops
// and returns while the very first reading is still on its way, so the page
// shows its skeleton, not yet the error page of CA-15.
test("#1167 §2: rete tornata durante la prima lettura, l'errore non compare tra un tentativo e l'altro", async ({
  page,
  baseURL,
  casa,
}) => {
  await yoga(casa);
  // The first reading never gets its answer, the first of the round fails.
  const reads = await countReads(page, (n) =>
    n === 1 ? "hold" : n === 2 ? "fail" : "pass",
  );
  await open(page, baseURL, casa, "Marco", {
    lens: "io",
    pause: false,
    settle: false,
  });
  await expect.poll(() => reads.count).toBe(1);
  await page.clock.pauseAt(at(T, "15:52"));
  const notices = await watchNotices(page);

  await page.context().setOffline(true);
  await back(page);
  await answered(page, reads, 2, 1);
  expect(await notices()).toMatchObject({ errorPage: false });
  // The skeleton is still there, not an empty page.
  await expect(busy(page).first()).toBeVisible();
  await page.clock.runFor(2100);
  await answered(page, reads, 3, 1);
  await expect(counts(page)).toBeVisible();
  await expect(day(page, "Yoga")).toBeVisible();
  expect(await notices()).toMatchObject({ errorPage: false });
  reads.release();
});

// Same start, then the network drops again during the wait: the round ends, so
// the skeleton cannot stay there with nothing coming.
test("#1167 §4: rete ricaduta durante la prima lettura, al posto dello scheletro c'è l'errore di rete", async ({
  page,
  baseURL,
  casa,
}) => {
  const reads = await countReads(page, (n) => (n === 1 ? "hold" : "fail"));
  await open(page, baseURL, casa, "Marco", {
    lens: "io",
    pause: false,
    settle: false,
  });
  await expect.poll(() => reads.count).toBe(1);
  await page.clock.pauseAt(at(T, "15:52"));

  await page.context().setOffline(true);
  await back(page);
  await answered(page, reads, 2, 1);
  await page.context().setOffline(true);
  await expect(
    page.getByRole("alert").filter({ hasText: ERROR_TITLE }),
  ).toContainText("Sembra che manchi la rete.");
  await page.clock.runFor(10_000);
  expect(reads.count).toBe(2);
  reads.release();
});
