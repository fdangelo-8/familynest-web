import { createClient } from "@supabase/supabase-js";
import { expect, test as base, type Page } from "@playwright/test";
import { hasAppRoute } from "../../src/lib/app-routes";
import {
  buildNest,
  CORS,
  type CasaNest,
  type MemberSpec,
} from "../fixtures/casa";
import { failRequests, waitHydrated } from "../fixtures/esplora";
import { NEST_MEMBERS, SOLO_MEMBERS, userOf } from "../fixtures/notifiche";
import {
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "../fixtures/throwaway-user";

// B5 Novità (#564): the page /impostazioni/novita, the row «Novità» in
// Impostazioni and the sign (label and dot on «Spazi»). The sheet of the first
// opening (CA-20…CA-30) is not here: see the comment at the end of the file.
//
// The releases are global (no household). Per question 7 of #564 this spec
// runs in the `novita` Playwright project, one test after the other: each test
// creates its releases with the administrative key and deletes them in the
// `finally`. To leave every other account untouched the releases have OLD
// dates (2020) and the account under test gets an old last opening: they are
// new for that account only, so no other test sees a dot. The releases are
// «small»: a «major» one cannot be created through the API (the check of its
// 1 to 3 rows is deferred to the end of the transaction), and the sheet is the
// only thing that changes with the kind. U2 is therefore small.

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

// ----------------------------------------------------------------- the data

/** Marco and Laura, two adults with an account: Nest A of the criteria. */
const COUPLE: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
];

type Nests = { coppia: CasaNest; vicini: CasaNest; solo: CasaNest };

async function provideNest(
  name: string,
  specs: MemberSpec[],
  provide: (nest: CasaNest) => Promise<void>,
): Promise<void> {
  base.skip(!throwawayConfigured(), throwawaySkipReason);
  const { nest, cleanup } = await buildNest(name, specs);
  try {
    await provide(nest);
  } finally {
    await cleanup();
  }
}

const test = base.extend<Nests>({
  // Nest A: Marco and Laura
  coppia: async ({}, provide) => {
    await provideNest("Casa D'Angelo", COUPLE, provide);
  },
  // Nest B: Giulia (who proposed) and Paolo (the adult who only reads)
  vicini: async ({}, provide) => {
    await provideNest("Casa Bianchi", NEST_MEMBERS, provide);
  },
  // An account created after every release: nothing is new for her
  solo: async ({}, provide) => {
    await provideNest("Casa Rossi", SOLO_MEMBERS, provide);
  },
});

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const OLD_OPENING = "2020-01-01T00:00:00.000Z";
const BETWEEN_U1_AND_U2 = "2020-05-15T00:00:00.000Z";
const U1_AT = "2020-05-01T10:00:00.000Z";
const U2_AT = "2020-06-01T10:00:00.000Z";

const U1 = {
  title: "Scadenze: l'avviso arriva due volte",
  body: "Ti avvisiamo due volte prima di una scadenza.",
  headline: "L'avviso delle scadenze",
};
const U2 = {
  title: "Gli animali di casa",
  body: "Biscotto e gli altri hanno il loro posto.",
  headline: "Sono arrivati gli animali di casa",
};

/** «Giugno 2020»: month and year in Europe/Rome, with the capital letter. */
function monthYear(iso: string): string {
  const text = new Intl.DateTimeFormat("it-IT", {
    month: "long",
    year: "numeric",
    timeZone: "Europe/Rome",
  }).format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const U1_MONTH = monthYear(U1_AT);
const U2_MONTH = monthYear(U2_AT);

async function setOpened(user: ThrowawayUser, at: string): Promise<void> {
  const { error } = await user.admin
    .from("user_news_states")
    .upsert(
      { user_id: user.id, last_opened_at: at },
      { onConflict: "user_id" },
    );
  if (error) throw new Error("Stato delle novità di prova non scritto");
}

async function lastOpened(user: ThrowawayUser): Promise<number | null> {
  const { data, error } = await user.admin
    .from("user_news_states")
    .select("last_opened_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new Error("Stato delle novità di prova non letto");
  const value = data?.last_opened_at as string | null | undefined;
  return value ? Date.parse(value) : null;
}

/** A proposal that arrived (status released); `thankByName` = the author agreed. */
async function createProposal(
  admin: ThrowawayUser["admin"],
  authorId: string,
  thankByName: boolean,
): Promise<string> {
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("feature_proposals")
    .insert({
      author_user_id: authorId,
      title: "Proposta di prova",
      status: "released",
      released_at: now,
      published_at: now,
      thank_by_name: thankByName,
      thank_by_name_changed_at: thankByName ? now : null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("Proposta di prova non creata");
  return data.id as string;
}

type ReleaseSpec = {
  publishedAt: string;
  title: string;
  body: string;
  headline: string;
  tryPath?: string;
  proposalId?: string;
};

async function createRelease(
  admin: ThrowawayUser["admin"],
  spec: ReleaseSpec,
): Promise<string> {
  const { data, error } = await admin
    .from("app_releases")
    .insert({
      published_at: spec.publishedAt,
      kind: "small",
      title: spec.title,
      body: spec.body,
      headline: spec.headline,
      try_path: spec.tryPath ?? null,
      proposal_id: spec.proposalId ?? null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("Uscita di prova non creata");
  return data.id as string;
}

type News = {
  admin: ThrowawayUser["admin"];
  u1: string;
  u2: string;
  proposalOfU1: string;
  /** Deletes what the test created (call it in the `finally`) */
  undo: () => Promise<void>;
};

/**
 * U1 (small, «Scadenze…», proposal of Giulia with the name on, «Prova adesso»
 * to /calendario) and U2 (small, «Gli animali di casa», proposal of Paolo
 * without the name, «Prova adesso» to /ricette, a route that does not exist).
 * Marco and Laura get the last opening `opened`: both releases are new for
 * them and for nobody else.
 */
async function seedNews(
  coppia: CasaNest,
  vicini: CasaNest,
  opened: string = OLD_OPENING,
): Promise<News> {
  const giulia = userOf(vicini, "Giulia");
  const paolo = userOf(vicini, "Paolo");
  const admin = giulia.admin;
  const releases: string[] = [];
  const proposals: string[] = [];
  const undo = async () => {
    if (releases.length > 0) {
      await admin.from("app_releases").delete().in("id", releases);
    }
    if (proposals.length > 0) {
      await admin.from("feature_proposals").delete().in("id", proposals);
    }
  };
  try {
    await setOpened(userOf(coppia, "Marco"), opened);
    await setOpened(userOf(coppia, "Laura"), opened);
    const proposalOfU1 = await createProposal(admin, giulia.id, true);
    proposals.push(proposalOfU1);
    const proposalOfU2 = await createProposal(admin, paolo.id, false);
    proposals.push(proposalOfU2);
    const u1 = await createRelease(admin, {
      ...U1,
      publishedAt: U1_AT,
      tryPath: "/calendario",
      proposalId: proposalOfU1,
    });
    releases.push(u1);
    const u2 = await createRelease(admin, {
      ...U2,
      publishedAt: U2_AT,
      tryPath: "/ricette",
      proposalId: proposalOfU2,
    });
    releases.push(u2);
    return { admin, u1, u2, proposalOfU1, undo };
  } catch (error) {
    await undo();
    throw error;
  }
}

// ---------------------------------------------------------------- the page

const main = (page: Page) => page.locator("main#contenuto");
const h1 = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Novità", exact: true });
const releasesList = (page: Page) => main(page).locator(".novita-uscite");
const cardOf = (page: Page, title: string) =>
  releasesList(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3, name: title }) });
const offlineNotice = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Non riusciamo a leggere" });
const serverError = (page: Page) =>
  page.getByRole("heading", {
    level: 2,
    name: "Questa pagina non si è caricata",
  });
const retry = (page: Page) =>
  page.getByRole("button", { name: "Riprova", exact: true });
const spacesDot = (page: Page) =>
  page.getByRole("link", { name: "Spazi, ci sono novità", exact: true });
const spacesPlain = (page: Page) =>
  page.getByRole("link", { name: "Spazi", exact: true });
const SUGGEST = /Suggerisci una funzione/;
const EMPTY_TEXT =
  "Qui trovi che cosa cambia nell'app, una volta al mese circa: una riga e il modo di provarlo. Niente pubblicità.";

/** Opens a page of the app and waits for React to take over. */
async function open(page: Page, path: string) {
  await page.goto(path);
  // Two `main#contenuto` exist while the page streams. Wait for something that
  // lives only inside the real page's main: the phone header's h1 (e.g.
  // «Spazi») sits in the frame, outside the loading boundary, so it is visible
  // together with the fallback main and proves nothing.
  const narrow = (page.viewportSize()?.width ?? 0) < 1024;
  if (path === "/spazi" && narrow) {
    // The page's own h1 is display:none below 1024 px: use «Il tuo Nest».
    await expect(
      main(page).getByRole("navigation", { name: "Il tuo Nest" }),
    ).toBeVisible();
  } else {
    await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
  }
  // The heading can be there before the streamed copy is gone (#1314).
  await expect(main(page)).toHaveCount(1);
  await waitHydrated(main(page));
}

/** The settings row «Novità» (phone: in the page; computer: in the list). */
function settingsRow(page: Page) {
  const wide = (page.viewportSize()?.width ?? 0) >= 900;
  const scope = wide
    ? page.getByRole("navigation", { name: "Voci delle impostazioni" })
    : main(page);
  return scope.getByRole("link", { name: /^Novità/ });
}

const NEWS_READ = /\/rest\/v1\/rpc\/get_news(\?|$)/;
const NEWS_STATUS = /\/rest\/v1\/rpc\/get_news_status(\?|$)/;

function markedOpened(page: Page) {
  return page.waitForResponse(
    (response) =>
      response.url().includes("/rpc/mark_news_opened") &&
      response.request().method() === "POST",
  );
}

type Reading = {
  mode: "pass" | "network" | "server";
  /** How many times the page asked for the releases */
  calls: number;
};

/** Lets the test decide how the reading of the releases (not the status) answers. */
async function controlReading(page: Page): Promise<Reading> {
  const reading: Reading = { mode: "pass", calls: 0 };
  await page.route(NEWS_READ, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.continue();
      return;
    }
    reading.calls += 1;
    if (reading.mode === "network") {
      await route.abort("failed");
      return;
    }
    if (reading.mode === "server") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({ code: "XX000", message: "boom" }),
      });
      return;
    }
    await route.continue();
  });
  return reading;
}

/** The bodies of every document, fetch and xhr answer of the page. */
function recordResponses(page: Page): string[] {
  const bodies: string[] = [];
  page.on("response", async (response) => {
    const type = response.request().resourceType();
    if (type !== "fetch" && type !== "xhr" && type !== "document") return;
    bodies.push(await response.text().catch(() => ""));
  });
  return bodies;
}

// ------------------------------------------------------------- il segno

test.describe("novità · il segno", () => {
  for (const [label, viewport] of [
    ["390", MOBILE],
    ["1280", DESKTOP],
  ] as const) {
    test(`CA-1: con due uscite nuove la riga «Novità» ha la riga breve e «2 nuove», Spazi ha il punto a ${label} px`, async ({
      page,
      baseURL,
      coppia,
      vicini,
    }) => {
      const news = await seedNews(coppia, vicini);
      try {
        await page.setViewportSize(viewport);
        await coppia.signIn(page, baseURL, "Marco");
        await open(page, "/impostazioni");
        const row = settingsRow(page);
        await expect(row).toContainText(U2.headline);
        await expect(row).toContainText("2 nuove");
        // The phone has no bar at the bottom on /impostazioni (profile family
        // of pages, `bottomNav: false`): the dot is checked on /spazi, where
        // the bar (390 px) and the sidebar (1280 px) exist.
        await open(page, "/spazi");
        await expect(spacesDot(page)).toBeVisible();
        await expect(spacesDot(page).locator('[class$="__punto"]')).toHaveCount(
          1,
        );
      } finally {
        await news.undo();
      }
    });
  }

  for (const [label, viewport] of [
    ["390", MOBILE],
    ["1280", DESKTOP],
  ] as const) {
    test(`CA-2: aprendo la pagina e tornando indietro il segno è spento, senza ricaricare, e lo stato è scritto a ${label} px`, async ({
      page,
      baseURL,
      coppia,
      vicini,
    }) => {
      const news = await seedNews(coppia, vicini);
      const wide = label === "1280";
      try {
        await page.setViewportSize(viewport);
        await coppia.signIn(page, baseURL, "Marco");
        await open(page, "/impostazioni");
        await expect(settingsRow(page)).toContainText("2 nuove");
        // The phone has no bar on /impostazioni: there the dot is read on
        // /spazi after the visit (the state is in the database); on the
        // computer the sidebar is on the page itself.
        if (wide) await expect(spacesDot(page)).toBeVisible();
        // A mark that a real reload would erase
        await page.evaluate(() => {
          (window as unknown as { __sameDocument: boolean }).__sameDocument =
            true;
        });
        const opened = markedOpened(page);
        await settingsRow(page).click();
        await expect(page).toHaveURL(/\/impostazioni\/novita$/);
        await expect(h1(page)).toBeVisible();
        await expect(cardOf(page, U2.title)).toBeVisible();
        await opened;
        await page.goBack();
        await expect(page).toHaveURL(/\/impostazioni$/);
        await expect(settingsRow(page)).toBeVisible();
        await expect(settingsRow(page)).not.toContainText(/nuova|nuove/);
        await expect(settingsRow(page)).not.toContainText(U2.headline);
        if (wide) {
          await expect(spacesPlain(page)).toBeVisible();
          await expect(spacesDot(page)).toHaveCount(0);
        }
        expect(
          await page.evaluate(
            () =>
              (window as unknown as { __sameDocument?: boolean })
                .__sameDocument,
          ),
        ).toBe(true);
        // the database remembers it: Marco's last opening moved forward
        await expect
          .poll(() => lastOpened(userOf(coppia, "Marco")))
          .toBeGreaterThan(Date.parse(U2_AT));
        await open(page, "/spazi");
        await expect(spacesPlain(page)).toBeVisible();
        await expect(spacesDot(page)).toHaveCount(0);
      } finally {
        await news.undo();
      }
    });
  }

  test("CA-3: chi ha aperto la pagina tra U1 e U2 vede «1 nuova»", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini, BETWEEN_U1_AND_U2);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni");
      await expect(settingsRow(page)).toContainText("1 nuova");
      await expect(settingsRow(page)).not.toContainText("2 nuove");
      await expect(settingsRow(page)).toContainText(U2.headline);
    } finally {
      await news.undo();
    }
  });

  test("CA-4: un account creato dopo le uscite non ha etichetta, punto né foglio", async ({
    page,
    baseURL,
    coppia,
    vicini,
    solo,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await solo.signIn(page, baseURL, "Rita");
      const status = page.waitForResponse(NEWS_STATUS);
      await open(page, "/impostazioni");
      await status;
      await expect(settingsRow(page)).toBeVisible();
      await expect(settingsRow(page)).not.toContainText(/nuova|nuove/);
      await expect(spacesDot(page)).toHaveCount(0);
      await open(page, "/oggi");
      await expect(spacesDot(page)).toHaveCount(0);
      await expect(
        page.getByRole("dialog", { name: "Che cosa c'è di nuovo" }),
      ).toHaveCount(0);
    } finally {
      await news.undo();
    }
  });

  test("CA-5: un'uscita pubblicata tra un'ora non dà segno, non è nella pagina né nelle risposte di rete", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const admin = userOf(vicini, "Giulia").admin;
    await setOpened(userOf(coppia, "Marco"), OLD_OPENING);
    const future = await createRelease(admin, {
      publishedAt: new Date(Date.now() + 3_600_000).toISOString(),
      title: "Una novità non ancora uscita",
      body: "Domani lo saprete.",
      headline: "Una novità del futuro",
    });
    const bodies = recordResponses(page);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      const status = page.waitForResponse(NEWS_STATUS);
      await open(page, "/impostazioni");
      await status;
      await expect(settingsRow(page)).not.toContainText(/nuova|nuove/);
      await expect(spacesDot(page)).toHaveCount(0);
      await open(page, "/impostazioni/novita");
      await expect(
        page.getByRole("heading", { level: 2, name: "Ancora nessuna novità" }),
      ).toBeVisible();
      await expect(page.getByText("Una novità non ancora uscita")).toHaveCount(
        0,
      );
      await expect(page.getByText("Una novità del futuro")).toHaveCount(0);
      await expect.poll(() => bodies.length).toBeGreaterThan(0);
      const everything = bodies.join("\n");
      expect(everything).not.toContain("Una novità non ancora uscita");
      expect(everything).not.toContain("Una novità del futuro");
    } finally {
      await admin.from("app_releases").delete().eq("id", future);
    }
  });

  test("CA-6: se la lettura dello stato risponde 500 la pagina si vede senza etichetta, punto né avvisi", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await failRequests(page, NEWS_STATUS);
      await coppia.signIn(page, baseURL, "Marco");
      const answered = page.waitForResponse(NEWS_STATUS);
      await open(page, "/impostazioni");
      await answered;
      await expect(settingsRow(page)).toBeVisible();
      await expect(settingsRow(page)).not.toContainText(/nuova|nuove/);
      await expect(main(page).getByRole("alert")).toHaveCount(0);
      await expect(page.locator(".avviso")).toHaveCount(0);
      // The phone has no bar on /impostazioni: Spazi is checked on its page
      const again = page.waitForResponse(NEWS_STATUS);
      await open(page, "/spazi");
      await again;
      await expect(spacesPlain(page)).toBeVisible();
      await expect(spacesDot(page)).toHaveCount(0);
      await expect(main(page).getByRole("alert")).toHaveCount(0);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await news.undo();
    }
  });

  test("la riga «Novità» c'è anche senza uscite nuove, senza riga breve né etichetta, e porta alla pagina", async ({
    page,
    baseURL,
    solo,
  }) => {
    for (const [viewport, path] of [
      [MOBILE, "/impostazioni"],
      [DESKTOP, "/impostazioni/aspetto"],
    ] as const) {
      await page.setViewportSize(viewport);
      await solo.signIn(page, baseURL, "Rita");
      const status = page.waitForResponse(NEWS_STATUS);
      await open(page, path);
      await status;
      const row = settingsRow(page);
      await expect(row).toBeVisible();
      await expect(row).not.toContainText(/nuova|nuove/);
      await expect(row).toHaveAttribute("href", "/impostazioni/novita");
    }
    await page.setViewportSize(MOBILE);
    await open(page, "/impostazioni");
    await settingsRow(page).click();
    await expect(page).toHaveURL(/\/impostazioni\/novita$/);
    await expect(h1(page)).toBeVisible();
  });
});

// -------------------------------------------------------------- la pagina

test.describe("novità · la pagina", () => {
  test("CA-7 e CA-8: titolo, riquadri dal più recente con «mese anno · nuova» e i ringraziamenti", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni/novita");
      await expect(h1(page)).toBeVisible();
      await expect(
        releasesList(page).getByRole("heading", { level: 2 }),
      ).toHaveText([`${U2_MONTH} · nuova`, `${U1_MONTH} · nuova`]);
      await expect(
        releasesList(page).getByRole("heading", { level: 3 }),
      ).toHaveText([U2.title, U1.title]);
      await expect(cardOf(page, U1.title)).toContainText(U1.body);
      await expect(cardOf(page, U1.title)).toContainText(
        "Proposta da Giulia. Grazie.",
      );
      await expect(cardOf(page, U2.title)).toContainText(
        "Proposta da una famiglia. Grazie.",
      );
    } finally {
      await news.undo();
    }
  });

  test("CA-8: un'uscita senza proposta non ha nessuna riga di ringraziamento", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const admin = userOf(vicini, "Giulia").admin;
    await setOpened(userOf(coppia, "Marco"), OLD_OPENING);
    const release = await createRelease(admin, {
      publishedAt: U1_AT,
      title: "Un'uscita senza proposta",
      body: "Nessuno l'aveva chiesta.",
      headline: "Senza proposta",
    });
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni/novita");
      const card = cardOf(page, "Un'uscita senza proposta");
      await expect(card).toBeVisible();
      await expect(card).not.toContainText("Grazie");
      await expect(card.locator(".novita-uscita__grazie")).toHaveCount(0);
    } finally {
      await admin.from("app_releases").delete().eq("id", release);
    }
  });

  test("CA-9: «Prova adesso» di U1 porta su /calendario; U2 (rotta inesistente) non ha il pulsante", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U2.title)).toBeVisible();
      await expect(
        cardOf(page, U2.title).getByRole("link", { name: "Prova adesso" }),
      ).toHaveCount(0);
      const try1 = cardOf(page, U1.title).getByRole("link", {
        name: "Prova adesso",
      });
      await expect(try1).toBeVisible();
      await try1.click();
      await expect(page).toHaveURL(/\/calendario/);
    } finally {
      await news.undo();
    }
  });

  test("CA-10: « · nuova» resta per tutta la visita; alla visita dopo non c'è più", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      const opened = markedOpened(page);
      await open(page, "/impostazioni/novita");
      await expect(
        releasesList(page).getByRole("heading", { level: 2 }),
      ).toHaveText([`${U2_MONTH} · nuova`, `${U1_MONTH} · nuova`]);
      await opened;
      // still the same visit: the marks stay
      await expect(
        releasesList(page).getByRole("heading", { level: 2 }),
      ).toHaveText([`${U2_MONTH} · nuova`, `${U1_MONTH} · nuova`]);
      // the next visit: none
      await open(page, "/impostazioni/novita");
      await expect(
        releasesList(page).getByRole("heading", { level: 2 }),
      ).toHaveText([U2_MONTH, U1_MONTH]);
    } finally {
      await news.undo();
    }
  });

  test("CA-11: se Giulia spegne il nome U1 dice «una famiglia» e «Giulia» non è nella pagina né nella rete", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    const bodies = recordResponses(page);
    try {
      const { error } = await news.admin
        .from("feature_proposals")
        .update({ thank_by_name: false })
        .eq("id", news.proposalOfU1);
      if (error) throw new Error("Nome di prova non spento");
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U1.title)).toContainText(
        "Proposta da una famiglia. Grazie.",
      );
      await expect(page.getByText("Giulia")).toHaveCount(0);
      await expect.poll(() => bodies.length).toBeGreaterThan(0);
      expect(bodies.join("\n")).not.toContain("Giulia");
    } finally {
      await news.undo();
    }
  });

  test("CA-11: se Giulia cancella l'account U1 dice «una famiglia» e «Giulia» non c'è", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    const bodies = recordResponses(page);
    try {
      await userOf(vicini, "Giulia").remove();
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U1.title)).toContainText(
        "Proposta da una famiglia. Grazie.",
      );
      await expect(page.getByText("Giulia")).toHaveCount(0);
      await expect.poll(() => bodies.length).toBeGreaterThan(0);
      expect(bodies.join("\n")).not.toContain("Giulia");
    } finally {
      await news.undo();
    }
  });

  test("CA-12: senza uscite pubblicate si vede «Ancora nessuna novità» con il testo e nessun avviso", async ({
    page,
    baseURL,
    coppia,
  }) => {
    const marco = userOf(coppia, "Marco");
    // The test relies on a database with no release: nothing else makes one
    const { count } = await marco.admin
      .from("app_releases")
      .select("id", { count: "exact", head: true });
    expect(count).toBe(0);
    await page.setViewportSize(MOBILE);
    await coppia.signIn(page, baseURL, "Marco");
    await open(page, "/impostazioni/novita");
    await expect(
      page.getByRole("heading", { level: 2, name: "Ancora nessuna novità" }),
    ).toBeVisible();
    await expect(page.getByText(EMPTY_TEXT, { exact: true })).toBeVisible();
    await expect(releasesList(page)).toHaveCount(0);
    await expect(offlineNotice(page)).toHaveCount(0);
    await expect(serverError(page)).toHaveCount(0);
    await expect(main(page).getByRole("alert")).toHaveCount(0);
  });

  test("CA-13 e CA-15: senza rete si vede l'avviso con «Riprova» sopra i riquadri salvati; il segno resta; con «Riprova» e la rete si leggono le uscite nuove", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    const marco = userOf(coppia, "Marco");
    try {
      await page.setViewportSize(DESKTOP);
      await coppia.signIn(page, baseURL, "Marco");
      const reading = await controlReading(page);
      // 1. A reading that works leaves the copy on this device
      const opened = markedOpened(page);
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U2.title)).toBeVisible();
      await opened;
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.localStorage.getItem("familynest:news-cache"),
          ),
        )
        .not.toBeNull();
      // 2. The sign comes back (the test puts the old opening back), the
      //    network goes away, and the page is opened again
      await setOpened(marco, OLD_OPENING);
      reading.mode = "network";
      await open(page, "/impostazioni/novita");
      await expect(offlineNotice(page)).toContainText(
        "Non riusciamo a leggere le novità. Vedi quelle già scaricate; l'app funziona come sempre.",
      );
      await expect(
        offlineNotice(page).getByRole("button", { name: "Riprova" }),
      ).toBeVisible();
      await expect(
        releasesList(page).getByRole("heading", { level: 3 }),
      ).toHaveText([U2.title, U1.title]);
      await expect(
        page.getByRole("heading", { level: 2, name: "Ancora nessuna novità" }),
      ).toHaveCount(0);
      // The sign is as it was and the visit does not count
      await expect(spacesDot(page)).toBeVisible();
      expect(await lastOpened(marco)).toBe(Date.parse(OLD_OPENING));

      // 3. The network is back; the texts changed meanwhile: «Riprova» reads
      //    what is there now
      const { error } = await news.admin
        .from("app_releases")
        .update({ body: "Testo riletto dopo il ritorno della rete." })
        .eq("id", news.u2);
      if (error) throw new Error("Testo di prova non cambiato");
      reading.mode = "pass";
      await retry(page).click();
      await expect(offlineNotice(page)).toHaveCount(0);
      await expect(cardOf(page, U2.title)).toContainText(
        "Testo riletto dopo il ritorno della rete.",
      );
      await expect(
        releasesList(page).getByRole("heading", { level: 2 }),
      ).toHaveText([`${U2_MONTH} · nuova`, `${U1_MONTH} · nuova`]);
      // The reading worked: now the visit counts and the sign goes off
      await expect
        .poll(() => lastOpened(marco))
        .toBeGreaterThan(Date.parse(U2_AT));
      await expect(spacesDot(page)).toHaveCount(0);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await news.undo();
    }
  });

  test("CA-14: senza copia e senza rete si vede solo l'avviso, nessun riquadro e nessun «Ancora nessuna novità»", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      const reading = await controlReading(page);
      reading.mode = "network";
      await open(page, "/impostazioni/novita");
      await expect(offlineNotice(page)).toBeVisible();
      await expect(
        offlineNotice(page).getByRole("button", { name: "Riprova" }),
      ).toBeVisible();
      await expect(releasesList(page)).toHaveCount(0);
      await expect(
        page.getByRole("heading", { level: 2, name: "Ancora nessuna novità" }),
      ).toHaveCount(0);
      await expect(page.getByText(EMPTY_TEXT, { exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: SUGGEST })).toHaveCount(
        hasAppRoute("/impostazioni/proposte") ? 1 : 0,
      );
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await news.undo();
    }
  });

  test("CA-16: se la lettura delle uscite risponde 500 si vede l'errore di pagina con «Riprova» e nessun riquadro; il segno non si spegne", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    const marco = userOf(coppia, "Marco");
    try {
      await page.setViewportSize(DESKTOP);
      await coppia.signIn(page, baseURL, "Marco");
      const reading = await controlReading(page);
      reading.mode = "server";
      await open(page, "/impostazioni/novita");
      await expect(serverError(page)).toBeVisible({ timeout: 15_000 });
      await expect(retry(page)).toBeVisible();
      await expect(releasesList(page)).toHaveCount(0);
      await expect(offlineNotice(page)).toHaveCount(0);
      await expect(
        page.getByRole("heading", { level: 2, name: "Ancora nessuna novità" }),
      ).toHaveCount(0);
      await expect(spacesDot(page)).toBeVisible();
      expect(await lastOpened(marco)).toBe(Date.parse(OLD_OPENING));
      // «Riprova» with the server back reads the releases
      reading.mode = "pass";
      await retry(page).click();
      await expect(serverError(page)).toHaveCount(0);
      await expect(cardOf(page, U2.title)).toBeVisible();
      await expect(cardOf(page, U1.title)).toBeVisible();
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await news.undo();
    }
  });

  test("«Riprova» ancora senza rete: resta tutto com'è e il fuoco resta su «Riprova»", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      const reading = await controlReading(page);
      reading.mode = "network";
      await open(page, "/impostazioni/novita");
      const button = offlineNotice(page).getByRole("button", {
        name: "Riprova",
      });
      await expect(button).toBeVisible();
      await expect.poll(() => reading.calls).toBe(1);
      await button.click();
      await expect.poll(() => reading.calls).toBe(2);
      await expect(button).not.toHaveAttribute("aria-busy", "true");
      await expect(offlineNotice(page)).toBeVisible();
      await expect(button).toBeFocused();
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await news.undo();
    }
  });

  test("«Riprova» dall'avviso senza rete che finisce in errore del server: il fuoco non si perde sul body", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      const reading = await controlReading(page);
      reading.mode = "network";
      await open(page, "/impostazioni/novita");
      await expect(offlineNotice(page)).toBeVisible();
      await expect.poll(() => reading.calls).toBe(1);
      reading.mode = "server";
      await offlineNotice(page)
        .getByRole("button", { name: "Riprova" })
        .click();
      await expect(serverError(page)).toBeVisible({ timeout: 15_000 });
      // The focus must stay inside the page: not on the body (specification
      // 564-novita-grafica §4: «il fuoco resta su Riprova»)
      await expect
        .poll(() =>
          page.evaluate(() => document.activeElement?.closest("main") !== null),
        )
        .toBe(true);
    } finally {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await news.undo();
    }
  });

  test("CA-17: «Esci» toglie dal browser la copia delle novità di Marco", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U2.title)).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.localStorage.getItem("familynest:news-cache"),
          ),
        )
        .toContain(U2.title);
      await page.goto("/profilo");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await waitHydrated(page.getByRole("main"));
      const dialog = page.getByRole("alertdialog", {
        name: "Uscire da FamilyNest?",
      });
      await expect(async () => {
        await page
          .getByRole("main")
          .getByRole("button", { name: "Esci", exact: true })
          .click({ timeout: 2000, noWaitAfter: true });
        await expect(dialog).toBeVisible({ timeout: 3000 });
      }).toPass({ timeout: 15_000 });
      await dialog.getByRole("button", { name: "Esci", exact: true }).click();
      await expect(page).toHaveURL(/\/accesso$/);
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.localStorage.getItem("familynest:news-cache"),
          ),
        )
        .toBeNull();
    } finally {
      await news.undo();
    }
  });

  test("CA-18: a 1280 px la lista è a sinistra con «Novità» corrente e la colonna è di 600 px", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(DESKTOP);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U2.title)).toBeVisible();
      const nav = page.getByRole("navigation", {
        name: "Voci delle impostazioni",
      });
      await expect(nav.getByRole("link", { name: /^Novità/ })).toHaveAttribute(
        "aria-current",
        "page",
      );
      const column = main(page).locator(".impostazioni__colonna");
      const box = await column.boundingBox();
      expect(Math.abs((box?.width ?? 0) - 600)).toBeLessThanOrEqual(1);
      const navBox = await nav.boundingBox();
      expect(navBox?.x ?? Infinity).toBeLessThan(box?.x ?? 0);
    } finally {
      await news.undo();
    }
  });

  test("CA-18: a 390 px «Indietro» senza cronologia porta su /impostazioni", async ({
    page,
    baseURL,
    solo,
  }) => {
    await page.setViewportSize(MOBILE);
    await solo.signIn(page, baseURL, "Rita");
    await open(page, "/impostazioni/novita");
    await expect(h1(page)).toBeVisible();
    await page.getByRole("link", { name: "Indietro", exact: true }).click();
    await expect(page).toHaveURL(/\/impostazioni$/);
  });

  test("CA-19: «Suggerisci una funzione» c'è solo se esiste la rotta delle Proposte, in fondo", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U1.title)).toBeVisible();
      const suggest = page.getByRole("link", { name: SUGGEST });
      if (!hasAppRoute("/impostazioni/proposte")) {
        // B6 #565 is not there yet: the row stays hidden
        await expect(suggest).toHaveCount(0);
        await expect(page.getByText("Le novità nascono anche")).toHaveCount(0);
        return;
      }
      await expect(suggest).toHaveCount(1);
      await expect(suggest).toHaveAttribute("href", "/impostazioni/proposte");
      const last = await cardOf(page, U1.title).boundingBox();
      const row = await suggest.boundingBox();
      expect(row?.y ?? 0).toBeGreaterThan(
        (last?.y ?? 0) + (last?.height ?? 0) - 1,
      );
    } finally {
      await news.undo();
    }
  });

  test("CA-19: anche con il vuoto «Suggerisci una funzione» segue la rotta delle Proposte", async ({
    page,
    baseURL,
    coppia,
  }) => {
    await page.setViewportSize(MOBILE);
    await coppia.signIn(page, baseURL, "Marco");
    await open(page, "/impostazioni/novita");
    await expect(
      page.getByRole("heading", { level: 2, name: "Ancora nessuna novità" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: SUGGEST })).toHaveCount(
      hasAppRoute("/impostazioni/proposte") ? 1 : 0,
    );
  });
});

// ------------------------------------------------- isolamento e privacy

test.describe("novità · isolamento e privacy", () => {
  test("CA-32: Marco apre la pagina, per Laura l'etichetta dice ancora «2 nuove»", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      const opened = markedOpened(page);
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U2.title)).toBeVisible();
      await opened;
      expect(await lastOpened(userOf(coppia, "Laura"))).toBe(
        Date.parse(OLD_OPENING),
      );
      const laura = await page.context().browser()!.newContext({
        locale: "it-IT",
        timezoneId: "Europe/Rome",
        viewport: MOBILE,
      });
      try {
        const lauraPage = await laura.newPage();
        await coppia.signInContext(laura, baseURL, "Laura");
        await open(lauraPage, "/impostazioni");
        await expect(settingsRow(lauraPage)).toContainText("2 nuove");
        await open(lauraPage, "/spazi");
        await expect(spacesDot(lauraPage)).toBeVisible();
      } finally {
        await laura.close();
      }
    } finally {
      await news.undo();
    }
  });

  test("CA-33: l'adulto del Nest B vede le stesse uscite e nelle risposte non ci sono dati del Nest A", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    const marco = userOf(coppia, "Marco");
    const bodies = recordResponses(page);
    try {
      await setOpened(marco, new Date().toISOString());
      await page.setViewportSize(MOBILE);
      await vicini.signIn(page, baseURL, "Paolo");
      await open(page, "/impostazioni/novita");
      await expect(
        releasesList(page).getByRole("heading", { level: 3 }),
      ).toHaveText([U2.title, U1.title]);
      await expect.poll(() => bodies.length).toBeGreaterThan(0);
      const everything = bodies.join("\n");
      for (const foreign of [
        coppia.householdId,
        marco.id,
        userOf(coppia, "Laura").id,
        "Marco",
        "Laura",
        "Casa D'Angelo",
        "last_opened_at",
        "last_sheet_release_id",
      ]) {
        expect(everything).not.toContain(foreign);
      }
    } finally {
      await news.undo();
    }
  });

  test("CA-34: senza accesso nessuna riga; con un utente normale nessuna scrittura sulle uscite", async ({
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    const marco = userOf(coppia, "Marco");
    try {
      const anon = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
      const table = await anon.from("app_releases").select("id");
      expect(table.data ?? []).toEqual([]);
      const list = await anon.rpc("get_news");
      expect(list.error).not.toBeNull();
      expect(list.data ?? []).toEqual([]);
      const status = await anon.rpc("get_news_status");
      expect(status.error).not.toBeNull();

      const inserted = await marco.client.from("app_releases").insert({
        published_at: U1_AT,
        kind: "small",
        title: "Scritta non permessa",
        body: "Non deve esistere.",
        headline: "Non permessa",
      });
      expect(inserted.error).not.toBeNull();
      await marco.client
        .from("app_releases")
        .update({ title: "Cambiata da Marco" })
        .eq("id", news.u1);
      await marco.client.from("app_releases").delete().eq("id", news.u1);
      const { data } = await news.admin
        .from("app_releases")
        .select("id, title")
        .in("id", [news.u1, news.u2]);
      expect((data ?? []).map((row) => row.title).sort()).toEqual(
        [U1.title, U2.title].sort(),
      );
      const stray = await news.admin
        .from("app_releases")
        .select("id", { count: "exact", head: true })
        .eq("title", "Scritta non permessa");
      expect(stray.count).toBe(0);
    } finally {
      await news.admin
        .from("app_releases")
        .delete()
        .eq("title", "Scritta non permessa");
      await news.undo();
    }
  });

  test("CA-35: aprire la pagina non crea nessuna notifica", async ({
    page,
    baseURL,
    coppia,
    vicini,
  }) => {
    const news = await seedNews(coppia, vicini);
    try {
      const countNotifications = async () => {
        const { count, error } = await news.admin
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("household_id", coppia.householdId);
        if (error) throw new Error("Lettura delle notifiche fallita");
        return count;
      };
      const before = await countNotifications();
      await page.setViewportSize(MOBILE);
      await coppia.signIn(page, baseURL, "Marco");
      const opened = markedOpened(page);
      await open(page, "/impostazioni/novita");
      await expect(cardOf(page, U2.title)).toBeVisible();
      await opened;
      expect(await countNotifications()).toBe(before);
    } finally {
      await news.undo();
    }
  });
});

// Not covered here (reported in the outcome of the pull request):
// - CA-20…CA-30 (the sheet of the first opening on /oggi): they need a
//   «major» release, which the API cannot create (see the top of the file), and
//   the sheet is not part of the diff of PR #815 (it comes from #781).
// - CA-31 (axe): `tests/a11y/impostazioni.spec.ts` already covers the page;
//   the tester visivo owns the other states.
