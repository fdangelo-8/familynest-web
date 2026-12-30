import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { BrowserContext, Page, Response } from "@playwright/test";
import { it as inviteTexts } from "../../src/components/install/messages/it";
import { it as offlineTexts } from "../../src/app/(pubblico)/senza-rete/messages/it";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { eventDialogOf } from "../fixtures/aggiungi";
import {
  addDays,
  at1552,
  expect,
  romeDay,
  test,
  type CasaNest,
} from "../fixtures/casa";
import { activeLink, publicPath, seedList } from "../fixtures/desideri";
import { withFigli } from "../fixtures/figlio";
import { createEvent } from "../fixtures/impegni";
import { closeStarterList } from "../fixtures/oggi";
import { installApp, splash } from "../fixtures/splash";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// F7a (#148): the installable app. Manifest, icons and metas, the service
// worker, the page «Senza rete» and the invite «Tieni FamilyNest sulla Home».
//
// The configuration blocks service workers (#1226): only the groups that need
// the worker turn it on. «Telefono» is 390x844 with touch; those tests run in
// the «mobile» project only, because the criteria are about the phone and the
// same setup would only run twice. «Installed» is `display-mode: standalone`
// faked before the page loads. `beforeinstallprompt` is a stub: the real
// window of the browser is a manual check.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
};
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const ANDROID_UA =
  "Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0";

const DIALOG_NAME = "Tieni FamilyNest sulla Home";
const BROWSER_TEXT =
  "Dal browser FamilyNest si apre solo con la rete. Con l'icona sulla Home vedi anche senza rete l'ultima giornata salvata.";
const GREETING = /^(Buongiorno|Buon pomeriggio|Buona sera|Buona notte|Eccoti)/;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const STORAGE_KEY = "install-invite";

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const inviteDialog = (page: Page) =>
  page.getByRole("dialog", { name: DIALOG_NAME });
const alerts = (page: Page) =>
  page.getByRole("alert").filter({ hasText: /\S/ });

const onlyPhone = () =>
  test.skip(
    test.info().project.name !== "mobile",
    "Criterio del telefono: gira nel progetto mobile",
  );
const needsThrowaway = () =>
  test.skip(!throwawayConfigured(), throwawaySkipReason);

/** Signs `who` in and opens Oggi, waiting for its content. */
async function openOggi(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who = "Marco",
) {
  await nest.signIn(page, baseURL, who);
  await page.goto("/oggi");
  await oggiReady(page);
}

async function oggiReady(page: Page) {
  await expect(h1(page)).toHaveText(GREETING, { timeout: 20_000 });
  await expect
    .poll(() =>
      h1(page).evaluate((node) =>
        Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
      ),
    )
    .toBe(true);
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
}

/** Waits for the worker to be active, then loads again so that it controls. */
async function underWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
  await page.reload();
  await expect
    .poll(() =>
      page.evaluate(() => navigator.serviceWorker.controller !== null),
    )
    .toBe(true);
}

type CacheEntry = { cache: string; url: string; path: string; text: string };

function cacheEntries(page: Page): Promise<CacheEntry[]> {
  return page.evaluate(async () => {
    const out: CacheEntry[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = await cache.match(request, { ignoreVary: true });
        out.push({
          cache: name,
          url: request.url,
          path: new URL(request.url).pathname,
          text: response ? await response.text() : "",
        });
      }
    }
    return out;
  });
}

/** Only static files, the icon and the offline page, all of this origin. */
function expectOnlyStaticFiles(entries: CacheEntry[], origin: string) {
  expect(entries.map((e) => e.path)).toContain("/senza-rete");
  for (const entry of entries) {
    expect(new URL(entry.url).origin, entry.url).toBe(origin);
    expect(entry.path, entry.url).toMatch(
      /^(\/_next\/static\/.+|\/favicon\.ico|\/icons\/.+|\/senza-rete)$/,
    );
  }
}

function expectNoText(entries: CacheEntry[], forbidden: string[]) {
  const found = entries.flatMap((entry) =>
    forbidden
      .filter((text) => entry.text.includes(text))
      .map((text) => `${entry.path}: ${text}`),
  );
  expect(found).toEqual([]);
}

/** Width and height written in the header of a PNG. */
function pngSize(body: Buffer) {
  expect(body.subarray(1, 4).toString("latin1")).toBe("PNG");
  return `${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`;
}

// ------------------------------------------------------ manifest, icons, meta

test.describe("manifest, icone, meta", () => {
  test("CA-1: il manifest ha nome, avvio, scope, forma e colori della specifica", async ({
    request,
  }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain(
      "application/manifest+json",
    );
    const manifest = await response.json();
    expect(manifest).toMatchObject({
      name: "FamilyNest",
      short_name: "FamilyNest",
      lang: "it",
      id: "/",
      start_url: "/oggi",
      scope: "/",
      display: "standalone",
      theme_color: "#0B2A31",
      background_color: "#0B2A31",
    });
    expect(manifest).not.toHaveProperty("orientation");
  });

  test("CA-2: le icone 192, 512 e maskable rispondono e hanno le misure dette", async ({
    request,
  }) => {
    const manifest = await (await request.get("/manifest.webmanifest")).json();
    const icons = manifest.icons as {
      src: string;
      sizes: string;
      type: string;
      purpose: string;
    }[];
    for (const [sizes, purpose] of [
      ["192x192", ""],
      ["512x512", "any"],
      ["512x512", "maskable"],
    ]) {
      expect(
        icons.filter(
          (icon) =>
            icon.sizes === sizes &&
            icon.type === "image/png" &&
            icon.purpose.includes(purpose!),
        ).length,
        `${sizes} ${purpose}`,
      ).toBeGreaterThan(0);
    }
    for (const icon of icons) {
      const response = await request.get(icon.src);
      expect(response.status(), icon.src).toBe(200);
      expect(response.headers()["content-type"], icon.src).toBe("image/png");
      expect(pngSize(await response.body()), icon.src).toBe(icon.sizes);
    }
  });

  async function expectInstallHead(page: Page) {
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
    await expect(page.locator('head link[rel="manifest"]')).toHaveAttribute(
      "href",
      "/manifest.webmanifest",
    );
    const apple = page.locator('head link[rel="apple-touch-icon"]');
    await expect(apple).toHaveCount(1);
    await expect(apple).toHaveAttribute("sizes", "180x180");
    const icon = await page.request.get((await apple.getAttribute("href"))!);
    expect(icon.status()).toBe(200);
    expect(icon.headers()["content-type"]).toBe("image/png");
    expect(pngSize(await icon.body())).toBe("180x180");

    for (const [name, content] of [
      ["apple-mobile-web-app-title", "FamilyNest"],
      ["mobile-web-app-capable", "yes"],
      ["apple-mobile-web-app-status-bar-style", "default"],
    ]) {
      await expect(page.locator(`head meta[name="${name}"]`)).toHaveAttribute(
        "content",
        content!,
      );
    }
    const theme = page.locator('head meta[name="theme-color"]');
    await expect(theme).toHaveCount(2);
    await expect(
      page.locator(
        'head meta[name="theme-color"][media="(prefers-color-scheme: light)"]',
      ),
    ).toHaveAttribute("content", "#FFFFFF");
    await expect(
      page.locator(
        'head meta[name="theme-color"][media="(prefers-color-scheme: dark)"]',
      ),
    ).toHaveAttribute("content", "#0F1819");
    await expect(page.locator('head meta[name="viewport"]')).toHaveAttribute(
      "content",
      /viewport-fit=cover/,
    );
  }

  test("CA-3: /accesso ha manifest, icona e meta per l'installazione", async ({
    page,
  }) => {
    await page.goto("/accesso");
    await expectInstallHead(page);
  });

  test("CA-3: /oggi ha manifest, icona e meta per l'installazione", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openOggi(page, baseURL, casa);
    await expectInstallHead(page);
  });

  test("CA-4: la lista desideri pubblica non ha manifest né service worker", async ({
    page,
  }) => {
    needsThrowaway();
    await withFigli(async (ctx) => {
      const wish = await seedList(ctx);
      const link = await activeLink(wish);
      await page.goto(publicPath(link.code));
      // The list is really there, not the «not active» page.
      await expect(h1(page)).toContainText("Mia");
      await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
      await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(0);
      await expect(
        page.locator('meta[name="mobile-web-app-capable"]'),
      ).toHaveCount(0);
    });
  });
});

// ------------------------------------------------------------- service worker

test.describe("service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("CA-5: registrato su tutto il sito, controlla la pagina, sw.js senza cache", async ({
    page,
    baseURL,
    casa,
    request,
  }) => {
    await openOggi(page, baseURL, casa);
    const registration = await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return { scope: ready.scope, script: ready.active?.scriptURL };
    });
    const origin = new URL(page.url()).origin;
    expect(registration).toEqual({
      scope: `${origin}/`,
      script: `${origin}/sw.js`,
    });
    await underWorker(page);

    const script = await request.get("/sw.js");
    expect(script.status()).toBe(200);
    expect(script.headers()["cache-control"]).toContain("no-cache");
    expect(script.headers()["content-type"]).toContain("javascript");
  });

  test("CA-6: in cache solo file statici e «Senza rete», senza nomi né token", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openOggi(page, baseURL, casa);
    await underWorker(page);
    for (const path of ["/calendario", "/casa/spesa", "/ricerca", "/accesso"]) {
      await page.goto(path);
      await expect(h1(page).first()).toBeVisible({ timeout: 20_000 });
    }
    const entries = await cacheEntries(page);
    expectOnlyStaticFiles(entries, new URL(page.url()).origin);
    expectNoText(entries, [
      "Marco",
      "Laura",
      "Sofia",
      "Casa D'Angelo",
      "access_token",
      "refresh_token",
      "eyJ",
      casa.householdId,
    ]);
  });

  test("CA-7: Supabase, POST, /auth e /api non passano dal service worker", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openOggi(page, baseURL, casa);
    await underWorker(page);
    const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;

    const seen: Response[] = [];
    page.on("response", (response) => seen.push(response));
    const navigation = await page.reload();
    // Positive control: the worker does answer a navigation.
    expect(navigation?.fromServiceWorker()).toBe(true);
    await oggiReady(page);

    await page.evaluate(async (url) => {
      await fetch(`${url}/auth/v1/health`).catch(() => undefined);
      await fetch("/api/calendar-sync").catch(() => undefined);
      await fetch("/api/calendar-sync", { method: "POST" }).catch(
        () => undefined,
      );
      await fetch("/auth/signout", { method: "POST", redirect: "manual" });
    }, supabase);

    const watched = () =>
      seen.filter((response) => {
        const url = new URL(response.url());
        return (
          url.origin === supabase ||
          response.request().method() !== "GET" ||
          /^\/(api|auth)\//.test(url.pathname)
        );
      });
    const has = (test: (url: URL, method: string) => boolean) => () =>
      watched().some((r) => test(new URL(r.url()), r.request().method()));
    await expect.poll(has((url) => url.origin === supabase)).toBe(true);
    await expect
      .poll(has((url) => url.pathname === "/api/calendar-sync"))
      .toBe(true);
    await expect
      .poll(
        has(
          (url, method) =>
            url.pathname === "/auth/signout" && method === "POST",
        ),
      )
      .toBe(true);
    expect(
      watched()
        .filter((response) => response.fromServiceWorker())
        .map((response) => response.url()),
    ).toEqual([]);
  });

  test("CA-8: una cosa aggiunta da fuori compare al ricaricamento", async ({
    page,
    baseURL,
    casa,
  }) => {
    await casa.signIn(page, baseURL, "Marco");
    await page.goto("/casa/spesa");
    await expect(h1(page)).toBeVisible({ timeout: 20_000 });
    await underWorker(page);
    await expect(h1(page)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Farina di prova")).toHaveCount(0);
    await casa.shopping("Marco", ["Farina di prova"]);
    await page.reload();
    await expect(
      page.getByText("Farina di prova", { exact: true }).first(),
    ).toBeVisible({ timeout: 20_000 });
  });

  test("CA-10: all'attivazione restano solo le cache della versione nuova", async ({
    page,
  }) => {
    // A document of the origin that runs no script, so nothing registers yet:
    // here the cache of the version before is left as the old worker would.
    await page.goto("/manifest.webmanifest");
    await page.evaluate(async () => {
      const cache = await caches.open("fn-shell-versione-vecchia");
      await cache.put("/senza-rete", new Response("vecchia"));
    });
    expect(await page.evaluate(() => caches.keys())).toEqual([
      "fn-shell-versione-vecchia",
    ]);
    await page.goto("/accesso");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
    await expect
      .poll(async () => {
        const keys = await page.evaluate(() => caches.keys());
        return (
          keys.length === 1 &&
          keys[0]!.startsWith("fn-shell-") &&
          keys[0] !== "fn-shell-versione-vecchia"
        );
      })
      .toBe(true);
  });
});

test.describe("service worker bloccato", () => {
  test("CA-9: senza service worker Oggi si carica e non compare niente", async ({
    page,
    baseURL,
    casa,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (/service ?worker|sw\.js|install/i.test(message.text())) {
        if (message.type() === "error") errors.push(message.text());
      }
    });
    await openOggi(page, baseURL, casa);
    await expect(h1(page)).toHaveCount(1);
    await expect(alerts(page)).toHaveCount(0);
    await expect(inviteDialog(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

// ----------------------------------------------------------------- senza rete

/**
 * The worker has its own network emulation, applied a moment after the one of
 * the page: a load made in between is still answered by the network (or, on
 * the way back, by the offline page). This waits for what the worker sees.
 */
async function workerNetwork(context: BrowserContext, online: boolean) {
  await expect
    .poll(() =>
      context.serviceWorkers()[0]!.evaluate(() =>
        fetch("/manifest.webmanifest", { cache: "no-store" }).then(
          () => true,
          () => false,
        ),
      ),
    )
    .toBe(online);
}

async function cutNetwork(context: BrowserContext) {
  await context.setOffline(true);
  await workerNetwork(context, false);
}

/**
 * Keeps the `online` event of the browser from the app (see `restoreNetwork`).
 * To call before the page loads: on `window` the listeners run in the order in
 * which they were added.
 */
function holdOnlineEvent(page: Page) {
  return page.addInitScript(() =>
    window.addEventListener("online", (event) => {
      if (event.isTrusted) event.stopImmediatePropagation();
    }),
  );
}

/**
 * The network comes back and the page hears it (`online`) only once the worker
 * has it too: the event of the browser is held, then one is sent. No touch.
 */
async function restoreNetwork(page: Page, context: BrowserContext) {
  await context.setOffline(false);
  await workerNetwork(context, true);
  // Sent after `evaluate` has answered: the page loads again at once, and the
  // context of a synchronous send would be gone before the answer.
  await page.evaluate(() => {
    setTimeout(() => window.dispatchEvent(new Event("online")));
  });
}

async function goOffline(page: Page, context: BrowserContext) {
  await underWorker(page);
  await cutNetwork(context);
  const response = await page.reload();
  return response!;
}

async function expectBrowserForm(page: Page) {
  await expect(h1(page)).toHaveText("Qui serve la connessione");
  await expect(h1(page)).toHaveCount(1);
  await expect(page.getByText("Senza rete", { exact: true })).toBeVisible();
  await expect(page.getByText(BROWSER_TEXT, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
}

test.describe("senza rete", () => {
  test.use({ serviceWorkers: "allow" });

  test.describe("al telefono", () => {
    test.use(PHONE);
    test.beforeEach(onlyPhone);

    test("CA-11: nella scheda del browser Oggi senza rete dice «Qui serve la connessione»", async ({
      page,
      context,
      baseURL,
      casa,
    }) => {
      await openOggi(page, baseURL, casa);
      const response = await goOffline(page, context);
      expect(response.fromServiceWorker()).toBe(true);
      expect(new URL(page.url()).pathname).toBe("/oggi");
      await expectBrowserForm(page);
      for (const text of ["Marco", "Casa D'Angelo"]) {
        expect(await page.content()).not.toContain(text);
        expect(await response.text()).not.toContain(text);
      }
    });

    test("CA-12: «Riprova» senza rete resta lì; quando la rete torna c'è Oggi", async ({
      page,
      context,
      baseURL,
      casa,
    }) => {
      await holdOnlineEvent(page);
      await openOggi(page, baseURL, casa);
      await goOffline(page, context);
      await expectBrowserForm(page);
      const retry = page.getByRole("button", { name: "Riprova" });
      await retry.click();
      await expect(
        page.getByRole("status").filter({ hasText: "Ancora senza rete" }),
      ).toHaveCount(1);
      await expect(retry).not.toHaveAttribute("aria-busy", "true");
      await expect(alerts(page)).toHaveCount(0);
      await expectBrowserForm(page);
      expect(new URL(page.url()).pathname).toBe("/oggi");

      await restoreNetwork(page, context);
      await expect(h1(page)).toContainText("Marco", { timeout: 5_000 });
      await expect(h1(page)).toHaveText(GREETING);
      expect(new URL(page.url()).pathname).toBe("/oggi");
    });

    test("CA-13: nell'app installata senza niente di salvato ci sono la data e i testi di rt1-24", async ({
      page,
      context,
      baseURL,
      casa,
    }) => {
      await installApp(page);
      await openOggi(page, baseURL, casa);
      await underWorker(page);
      await cutNetwork(context);
      const at = new Date("2027-11-17T15:52:00+01:00");
      await page.clock.install({ time: new Date(at.getTime() - MINUTE) });
      await page.clock.pauseAt(at);
      await page.reload();

      await expect(h1(page)).toHaveText("Non riusciamo a caricare la giornata");
      // Past the splash of the installed app, with the clock stopped.
      await expect(async () => {
        await page.clock.runFor(1000);
        await expect(splash(page)).toBeHidden({ timeout: 200 });
      }).toPass();
      await expect(
        page.getByText("Mercoledì 17 novembre", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "Sembra che manchi la rete. Appena torna, la giornata compare da sola.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
      await expect(
        page.getByText("Dal browser FamilyNest si apre solo con la rete."),
      ).toHaveCount(0);
      expect(await page.content()).not.toContain("Marco");
    });
  });

  test("CA-14: anche /accesso senza rete mostra la pagina «Senza rete»", async ({
    page,
    context,
  }) => {
    await page.goto("/accesso");
    await expect(h1(page)).toBeVisible();
    await goOffline(page, context);
    expect(new URL(page.url()).pathname).toBe("/accesso");
    await expectBrowserForm(page);
  });

  test("CA-22: dopo l'uscita di Marco, Paolo senza rete non trova niente del Nest A", async ({
    page,
    context,
    baseURL,
    casa,
    bianchi,
  }) => {
    await closeStarterList(bianchi, "Giulia");
    const title = "Visita riservata del nest A";
    await createEvent(casa, "Marco", {
      day: romeDay(),
      title,
      from: "23:00",
      to: "23:30",
      members: ["Marco"],
      visibility: "household",
    });
    await openOggi(page, baseURL, casa);
    await underWorker(page);
    await oggiReady(page);
    // Signs out from a document of the origin with no script: on Oggi the app
    // notices the end of the session and navigates by itself, which aborts the
    // next `goto` (ERR_ABORTED).
    await page.goto("/manifest.webmanifest");
    const signedOut = await page.evaluate(() =>
      fetch("/auth/signout", { method: "POST", redirect: "manual" }).then(
        (response) => response.type,
      ),
    );
    expect(signedOut).toBe("opaqueredirect");
    await page.goto("/oggi");
    await expect(page).toHaveURL(/\/accesso/);

    await openOggi(page, baseURL, bianchi, "Paolo");
    await expect(h1(page)).toContainText("Paolo");
    await cutNetwork(context);
    const response = await page.reload();
    await expectBrowserForm(page);

    const forbidden = [
      "Marco",
      "Laura",
      "Sofia",
      "Casa D'Angelo",
      title,
      casa.householdId,
      ...Object.values(casa.members),
    ];
    const shown = `${await page.content()}${await response!.text()}`;
    for (const text of forbidden) expect(shown).not.toContain(text);
    const entries = await cacheEntries(page);
    expectOnlyStaticFiles(entries, new URL(page.url()).origin);
    expectNoText(entries, forbidden);
  });
});

// --------------------------------------------------------------------- invito

/** 15:52 of a day two months ago: the clock of the invite only goes forward. */
const BASE = at1552(addDays(romeDay(), -60)).getTime();
const minutes = (count: number) => BASE + count * MINUTE;

type Invite = {
  visits: number;
  lastVisitAt: number;
  shownVisit?: number;
  snoozedAt?: number;
  installedAt?: number;
};

const inviteState = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(window.localStorage.getItem(key) ?? "null"),
    STORAGE_KEY,
  ) as Promise<Invite | null>;

/** The offer of the browser, with `prompt()` and `userChoice` under control. */
function offerInstall(
  page: Page,
  outcome: "accepted" | "dismissed" = "accepted",
) {
  return page.evaluate((choice) => {
    const win = window as unknown as { __prompts: number };
    win.__prompts = 0;
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: () => {
        win.__prompts += 1;
        return Promise.resolve();
      },
      userChoice: Promise.resolve({ outcome: choice }),
    });
    window.dispatchEvent(event);
  }, outcome);
}

const promptCalls = (page: Page) =>
  page.evaluate(() => (window as unknown as { __prompts: number }).__prompts);

/** Lets the wait of the invite after the page is up pass. */
async function settle(page: Page) {
  await page.clock.runFor(3000);
  // A turn of the browser for React, then the clock once more.
  await page.evaluate(() => null);
  await page.clock.runFor(3000);
}

/** `count` visits already counted, the last one an hour before the first load. */
async function countedVisits(page: Page, count: number) {
  await page.addInitScript(
    ([key, value]) => {
      if (window.localStorage.getItem(key!) === null) {
        window.localStorage.setItem(key!, value!);
      }
    },
    [
      STORAGE_KEY,
      JSON.stringify({ visits: count, lastVisitAt: minutes(-60) }),
    ] as const,
  );
}

type VisitOptions = { offer?: "accepted" | "dismissed" | null };

/** A load of Oggi at `time`, with the offer of the browser (or without). */
async function visit(page: Page, time: number, options: VisitOptions = {}) {
  const { offer = "accepted" } = options;
  await page.clock.setSystemTime(time);
  await page.goto("/oggi");
  await oggiReady(page);
  if (offer) await offerInstall(page, offer);
  await settle(page);
}

async function startInvite(
  page: Page,
  baseURL: string | undefined,
  casa: CasaNest,
) {
  await closeStarterList(casa, "Marco");
  await page.clock.install({ time: BASE });
  await casa.signIn(page, baseURL, "Marco");
}

async function expectInvited(page: Page) {
  await expect(async () => {
    await page.clock.runFor(1000);
    await expect(inviteDialog(page)).toBeVisible({ timeout: 500 });
  }).toPass();
}

async function expectNotInvited(page: Page) {
  const state = await inviteState(page);
  expect(
    state?.shownVisit === undefined || state.shownVisit !== state.visits,
    JSON.stringify(state),
  ).toBe(true);
  await expect(inviteDialog(page)).toHaveCount(0);
}

async function expectClosed(page: Page) {
  await expect(async () => {
    await page.clock.runFor(500);
    await expect(inviteDialog(page)).toHaveCount(0, { timeout: 200 });
  }).toPass();
}

test.describe("invito", () => {
  test.use(PHONE);
  test.beforeEach(async ({ page, baseURL, casa }) => {
    onlyPhone();
    await startInvite(page, baseURL, casa);
  });

  // The sentence of the body is the one decided on 29/12 (no word of the
  // notifications until F8), not the one still written in the issue.
  test("CA-15: compare alla terza visita con i testi di mn1-41 (senza gli avvisi), non prima", async ({
    page,
  }) => {
    await visit(page, minutes(0));
    await expectNotInvited(page);
    await visit(page, minutes(31));
    await expectNotInvited(page);
    await visit(page, minutes(62));
    await expectInvited(page);

    const dialog = inviteDialog(page);
    for (const text of [
      "FamilyNest",
      "Si apre come un'app, a tutto schermo",
      "Così la trovi con un tocco, a tutto schermo.",
    ]) {
      await expect(dialog.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(
      dialog.getByRole("button", { name: "Non adesso", exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Aggiungi alla Home", exact: true }),
    ).toBeVisible();
  });

  test("CA-16: una visita nuova solo dopo 30 minuti dall'ultima contata", async ({
    page,
  }) => {
    await visit(page, minutes(0));
    expect((await inviteState(page))?.visits).toBe(1);
    await visit(page, minutes(10));
    expect((await inviteState(page))?.visits).toBe(1);
    await visit(page, minutes(41));
    expect((await inviteState(page))?.visits).toBe(2);
    await expectNotInvited(page);
  });

  test("CA-17: «Aggiungi alla Home» accettato chiede una volta sola e non torna più", async ({
    page,
  }) => {
    await countedVisits(page, 2);
    await visit(page, minutes(0), { offer: "accepted" });
    await expectInvited(page);
    await inviteDialog(page)
      .getByRole("button", { name: "Aggiungi alla Home" })
      .click();
    await expectClosed(page);
    expect(await promptCalls(page)).toBe(1);

    await visit(page, minutes(31));
    await expectNotInvited(page);
    await visit(page, BASE + 40 * DAY);
    await expectNotInvited(page);
  });

  test("CA-17, CA-18: rifiutato nella finestra del browser vale come «Non adesso»", async ({
    page,
  }) => {
    await countedVisits(page, 2);
    await visit(page, minutes(0), { offer: "dismissed" });
    await expectInvited(page);
    await inviteDialog(page)
      .getByRole("button", { name: "Aggiungi alla Home" })
      .click();
    await expectClosed(page);
    expect(await promptCalls(page)).toBe(1);
    const snoozedAt = (await inviteState(page))!.snoozedAt!;
    expect(snoozedAt).toBeGreaterThanOrEqual(minutes(0));

    await visit(page, snoozedAt + 29 * DAY);
    await expectNotInvited(page);
    await visit(page, snoozedAt + 30 * DAY + 60 * MINUTE);
    await expectInvited(page);
  });

  for (const way of ["Non adesso", "la X", "Esc"] as const) {
    test(`CA-18: con ${way} si chiude, ridà il fuoco e torna dopo 30 giorni`, async ({
      page,
    }) => {
      await countedVisits(page, 2);
      await page.clock.setSystemTime(minutes(0));
      await page.goto("/oggi");
      await oggiReady(page);
      const before = page
        .getByRole("navigation", { name: "Navigazione principale" })
        .getByRole("link")
        .first();
      await before.focus();
      await expect(before).toBeFocused();
      await offerInstall(page);
      await expectInvited(page);

      const dialog = inviteDialog(page);
      if (way === "Esc") await page.keyboard.press("Escape");
      else {
        await dialog
          .getByRole("button", {
            name: way === "la X" ? "Chiudi" : "Non adesso",
            exact: true,
          })
          .click();
      }
      await expectClosed(page);
      await expect(before).toBeFocused();
      expect(await promptCalls(page)).toBe(0);
      const snoozedAt = (await inviteState(page))!.snoozedAt!;

      await visit(page, snoozedAt + DAY);
      await expectNotInvited(page);
      await visit(page, snoozedAt + 29 * DAY);
      await expectNotInvited(page);
      await visit(page, snoozedAt + 30 * DAY + 60 * MINUTE);
      await expectInvited(page);
    });
  }

  test("CA-20: non compare su /casa/spesa, poi compare arrivando su Oggi nella stessa visita", async ({
    page,
  }) => {
    await countedVisits(page, 2);
    await page.clock.setSystemTime(minutes(0));
    await page.goto("/casa/spesa");
    await expect(h1(page)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    await offerInstall(page);
    await settle(page);
    expect((await inviteState(page))?.visits).toBe(3);
    await expectNotInvited(page);

    await page
      .getByRole("navigation", { name: "Navigazione principale" })
      .getByRole("link", { name: "Oggi", exact: true })
      .click();
    await oggiReady(page);
    await expectInvited(page);
    expect((await inviteState(page))?.visits).toBe(3);
  });

  test("CA-20: non compare con il foglio «Nuovo impegno» aperto", async ({
    page,
  }) => {
    await countedVisits(page, 2);
    await page.clock.setSystemTime(minutes(0));
    await page.goto("/oggi");
    await oggiReady(page);
    const entry = page
      .getByRole("link", { name: "Nuovo impegno", exact: true })
      .first();
    await expect(async () => {
      await entry.click();
      await page.clock.runFor(100);
      await expect(eventDialogOf(page)).toBeVisible({ timeout: 1000 });
    }).toPass();
    await offerInstall(page);
    await settle(page);
    await expect(eventDialogOf(page)).toBeVisible();
    await expectNotInvited(page);
  });

  test("CA-20: non compare con il fuoco in un campo", async ({ page }) => {
    await countedVisits(page, 2);
    await page.clock.setSystemTime(minutes(0));
    await page.goto("/oggi");
    await oggiReady(page);
    // Oggi on the phone has no field of its own: one is added to the page.
    await page.evaluate(() => {
      const field = document.createElement("input");
      field.setAttribute("aria-label", "Campo di prova");
      document.querySelector("main")!.prepend(field);
      field.focus();
    });
    await offerInstall(page);
    await settle(page);
    await expect(page.getByLabel("Campo di prova")).toBeFocused();
    await expectNotInvited(page);
  });

  test("CA-20: non compare nell'app installata", async ({ page }) => {
    await installApp(page);
    await countedVisits(page, 2);
    await visit(page, minutes(0));
    await expectNotInvited(page);
  });

  test("CA-20: non compare più dopo l'evento appinstalled", async ({
    page,
  }) => {
    await countedVisits(page, 2);
    await visit(page, minutes(0), { offer: null });
    await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
    await offerInstall(page);
    await settle(page);
    await expectNotInvited(page);
    await visit(page, BASE + 40 * DAY);
    await expectNotInvited(page);
  });

  test("CA-21: in localStorage restano solo numeri e date, nessun nome o id", async ({
    page,
    casa,
  }) => {
    await countedVisits(page, 2);
    await visit(page, minutes(0));
    await expectInvited(page);
    await inviteDialog(page)
      .getByRole("button", { name: "Non adesso" })
      .click();
    await expectClosed(page);
    await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));

    const all = await page.evaluate(() => ({ ...window.localStorage }));
    expect(
      Object.keys(all).filter((key) => /invit|install/i.test(key)),
    ).toEqual([STORAGE_KEY]);
    const stored = JSON.parse(all[STORAGE_KEY]!) as Record<string, unknown>;
    expect(Object.keys(stored).sort()).toEqual([
      "installedAt",
      "lastVisitAt",
      "shownVisit",
      "snoozedAt",
      "visits",
    ]);
    for (const value of Object.values(stored)) {
      expect(typeof value).toBe("number");
    }
    for (const text of [
      "Marco",
      "@",
      "11111111-1111-4111-8111-111111111111",
      casa.householdId,
      casa.users["Marco"]!.id,
      casa.users["Marco"]!.email,
      ...Object.values(casa.members),
    ]) {
      expect(all[STORAGE_KEY]).not.toContain(text);
    }
  });

  test("CA-23: il dialogo è accessibile nei due temi e tiene il fuoco", async ({
    page,
  }) => {
    await countedVisits(page, 2);
    await visit(page, minutes(0));
    await expectInvited(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expectAccessible(page);
    }
    await expectFocusKept(page, 5);
  });
});

test.describe("invito su iPhone", () => {
  test.use({ ...PHONE, userAgent: IPHONE_UA });
  test.beforeEach(async ({ page, baseURL, casa }) => {
    onlyPhone();
    await startInvite(page, baseURL, casa);
    await countedVisits(page, 2);
  });

  test("CA-19: due tocchi spiegati, «Ho capito» rimanda di 30 giorni", async ({
    page,
  }) => {
    await visit(page, minutes(0), { offer: null });
    await expectInvited(page);
    const dialog = inviteDialog(page);
    for (const text of [
      "Su iPhone si fa in due tocchi",
      "Tocca «Condividi» nella barra del browser",
      "Scegli «Aggiungi alla schermata Home»",
    ]) {
      await expect(dialog.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await expect(
      dialog.getByRole("button", { name: "Aggiungi alla Home" }),
    ).toHaveCount(0);
    await dialog
      .getByRole("button", { name: "Ho capito", exact: true })
      .click();
    await expectClosed(page);
    const snoozedAt = (await inviteState(page))!.snoozedAt!;

    await visit(page, snoozedAt + 29 * DAY, { offer: null });
    await expectNotInvited(page);
    await visit(page, snoozedAt + 30 * DAY + 60 * MINUTE, { offer: null });
    await expectInvited(page);
  });

  test("CA-23: la forma iPhone è accessibile nei due temi e tiene il fuoco", async ({
    page,
  }) => {
    await visit(page, minutes(0), { offer: null });
    await expectInvited(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expectAccessible(page);
    }
    await expectFocusKept(page, 4);
  });
});

test.describe("invito: altri apparecchi", () => {
  test.describe("Android senza beforeinstallprompt", () => {
    test.use({ ...PHONE, userAgent: ANDROID_UA });

    test("CA-20: un browser senza offerta e non iPhone non mostra niente", async ({
      page,
      baseURL,
      casa,
    }) => {
      onlyPhone();
      await startInvite(page, baseURL, casa);
      await countedVisits(page, 2);
      await visit(page, minutes(0), { offer: null });
      expect((await inviteState(page))?.visits).toBe(3);
      await expectNotInvited(page);
    });
  });

  test.describe("computer", () => {
    test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false });

    test("CA-20: a 1280 × 800 senza tocco non compare", async ({
      page,
      baseURL,
      casa,
    }) => {
      await startInvite(page, baseURL, casa);
      await countedVisits(page, 2);
      await visit(page, minutes(0));
      expect((await inviteState(page))?.visits).toBe(3);
      await expectNotInvited(page);
    });
  });
});

// ------------------------------------------------------- accessibilità, testi

async function expectAccessible(page: Page) {
  await waitForAnimationsToEnd(page);
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
  ).toEqual([]);
}

/** Tab round the dialog, one full turn and more: the focus never leaves. */
async function expectFocusKept(page: Page, presses: number) {
  const inside = () =>
    inviteDialog(page).evaluate((node) =>
      node.contains(document.activeElement),
    );
  expect(await inside()).toBe(true);
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < presses; i++) {
      await page.keyboard.press(key);
      expect(await inside(), `${key} ${i + 1}`).toBe(true);
    }
  }
}

test.describe("accessibilità di «Senza rete»", () => {
  test.use({ serviceWorkers: "allow" });

  for (const form of ["browser", "installata"] as const) {
    test(`CA-23: «Senza rete» ${form === "browser" ? "nel browser" : "installata"} a 390 e 1280, nei due temi`, async ({
      page,
      context,
    }) => {
      onlyPhone();
      if (form === "installata") await installApp(page);
      await page.goto("/accesso");
      await expect(h1(page)).toBeVisible();
      await goOffline(page, context);
      await expect(h1(page)).toHaveText(
        form === "browser"
          ? "Qui serve la connessione"
          : "Non riusciamo a caricare la giornata",
      );
      if (form === "installata") {
        await expect(splash(page)).toBeHidden({ timeout: 20_000 });
      }
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        for (const colorScheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme });
          await expectAccessible(page);
        }
      }
    });
  }
});

test.describe("testi", () => {
  test("CA-i18n: i testi nuovi stanno nei file dei messaggi, col nome da BRAND", () => {
    const texts = [
      inviteTexts.invite.title,
      ...Object.values(inviteTexts.invite.android),
      ...Object.values(inviteTexts.invite.ios),
      offlineTexts.title,
      offlineTexts.text,
      offlineTexts.installedTitle,
      offlineTexts.installedText,
      offlineTexts.stillOffline,
    ];
    for (const file of [
      "src/components/install/InstallInvite.tsx",
      "src/components/ui/InstallSheet/InstallSheet.tsx",
      "src/components/offline/OfflinePage.tsx",
      "src/app/(pubblico)/senza-rete/page.tsx",
    ]) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      // Comments may quote a text of the design: only the code counts.
      const code = source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
      for (const text of texts) {
        expect(code, `${file}: ${text}`).not.toContain(`"${text}"`);
        expect(code, `${file}: ${text}`).not.toContain(`>${text}<`);
      }
    }
    expect(inviteTexts.invite.title).toContain("{app}");
    expect(offlineTexts.text).toContain("{app}");
    expect(JSON.stringify([inviteTexts, offlineTexts])).not.toContain(
      "FamilyNest",
    );
  });
});
