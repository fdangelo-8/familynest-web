import type { Locator, Page, Route } from "@playwright/test";
import {
  EVENT_TITLE,
  NOW,
  OCTOBER_18_1420,
  YESTERDAY_1820,
  expect,
  lauraGoogle,
  linkAccount,
  marcoOutlook,
  test,
} from "../fixtures/calendari-fermi";
import { CORS, type CasaNest } from "../fixtures/casa";
import { waitHydrated } from "../fixtures/esplora";
import { watchNetwork } from "../fixtures/calendario";
import {
  axeProblems,
  failReads,
  open,
  region,
  reopen,
} from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · riga «in ritardo» dei calendari collegati (#1113): Settimana and
// Giorno, on the phone (project mobile, 390 px) and on the computer (project
// desktop, 1280 x 800, «Tutti» = lens «Nest» unless a test says «Io»).
// «Adesso» is Wednesday 9 December 2026, 16:00 in Rome.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(() => {
  test.setTimeout(90_000);
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

const WEEK = "/calendario";
const DAY = "/calendario/giorno";
const LIST_NAME = "Calendari collegati in ritardo";
const RPC = "**/rest/v1/rpc/household_stale_calendar_accounts*";
const RPC_URL = /\/rest\/v1\/rpc\/household_stale_calendar_accounts/;

const LAURA_LATE =
  "Google di Laura è in ritardo: impegni aggiornati alle 14:20.";
const MARCO_RECONNECT =
  "Outlook di Marco non si aggiorna più: impegni aggiornati ieri alle 18:20.";
const MARCO_LATE =
  "Outlook di Marco è in ritardo: impegni aggiornati alle 14:20.";
const ICLOUD_LATE =
  "iCloud di Laura è in ritardo: impegni aggiornati alle 14:20.";
const ICLOUD_NEVER =
  "iCloud di Laura non si aggiorna più: gli impegni non sono ancora arrivati.";

const ACCOUNT_PATH = (id: string) =>
  new RegExp(`/calendari-collegati/account/${id}$`);

const isMobile = () => test.info().project.name === "mobile";

// ------------------------------------------------------------------ helpers

const list = (page: Page) =>
  page.getByRole("list", { name: LIST_NAME, exact: true });
const rows = (page: Page) => list(page).getByRole("listitem");
const rowLink = (page: Page, name: string) =>
  list(page).getByRole("link", { name, exact: true });
const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });
const person = (page: Page, name: string) =>
  filter(page).getByRole("button", { name, exact: true });
const viewBar = (page: Page) => page.locator(".barra-vista");
const alert = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });

/** On the computer: ticks or unticks a person in the menu «Chi vedo». */
async function tick(page: Page, name: string) {
  await page.getByTestId("chi-vedo").click();
  const item = page.getByRole("menuitemcheckbox", { name });
  const before = await item.getAttribute("aria-checked");
  await item.click();
  await expect(item).not.toHaveAttribute("aria-checked", before ?? "");
  await page.keyboard.press("Escape");
  await expect(item).toHaveCount(0);
}

/** The end of a reading: the rows arrive together with the events. */
async function settled(page: Page, reading: Promise<unknown>) {
  await reading;
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

const nextReading = (page: Page) =>
  page.waitForResponse(
    (response) =>
      RPC_URL.test(response.url()) && response.request().method() === "POST",
  );

type Visit = {
  who?: string;
  path?: string;
  lens?: "io" | "nest";
};

/** Opens Settimana or Giorno and waits for the reading of the rows. */
async function visit(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  { who = "Laura", path = WEEK, lens = "nest" }: Visit = {},
) {
  const reading = nextReading(page);
  await open(page, baseURL, nest, { who, path, lens, now: NOW });
  await settled(page, reading);
  await waitHydrated(
    page.getByRole("heading", { level: 1 }).and(page.locator(":visible")),
  );
}

/** The event of today is on screen: an absence checked now means something. */
async function eventShown(page: Page) {
  await expect(
    page.getByRole("main").getByText(EVENT_TITLE).first(),
  ).toBeVisible();
}

/** `first` comes before `second`, in the document and on the screen. */
async function expectBefore(first: Locator, second: Locator) {
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  const handle = await second.elementHandle();
  const inDocument = await first.evaluate(
    (a, b) =>
      !!(
        a.compareDocumentPosition(b as Node) & Node.DOCUMENT_POSITION_FOLLOWING
      ),
    handle,
  );
  expect(inDocument, "ordine nel documento").toBe(true);
  const a = (await first.boundingBox())!;
  const b = (await second.boundingBox())!;
  expect(a.y + a.height, "ordine sullo schermo").toBeLessThanOrEqual(b.y + 1);
}

/** A row that is only text: no link, no arrow, nothing that takes the focus. */
async function expectTextOnly(page: Page, row: Locator) {
  await expect(row).toBeVisible();
  await expect(row.getByRole("link")).toHaveCount(0);
  await expect(
    row.locator("a, button, input, select, textarea, [tabindex]"),
  ).toHaveCount(0);
  await expect(row.locator('use[href="#i-chevron-right"]')).toHaveCount(0);
  const before = page.url();
  await row.click();
  expect(page.url()).toBe(before);
}

// ---------------------------------------------------------------- Settimana

test.describe("la riga in Settimana e Giorno", () => {
  test("CA-1: la riga di Google in ritardo, una sola, sopra la settimana", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    await expect(
      rows(page).first().locator('use[href="#i-chevron-right"]'),
    ).toHaveCount(1);
    await expectBefore(
      list(page),
      isMobile() ? page.locator(".settimana__giorni") : viewBar(page),
    );
  });

  test("CA-1: con le corsie (telefono) e con le ore di «Io» (computer) la riga resta in cima", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    if (isMobile()) {
      await visit(page, baseURL, nestA);
      await page
        .getByRole("button", { name: "Vedi a corsie", exact: true })
        .click();
      await expect(rows(page)).toHaveText([LAURA_LATE]);
      await expectBefore(list(page), page.getByRole("table").first());
    } else {
      await visit(page, baseURL, nestA, { lens: "io" });
      await expect(rows(page)).toHaveText([LAURA_LATE]);
      await expectBefore(list(page), viewBar(page));
    }
  });

  test("CA-2: in Giorno sta dopo «chi vedi» e prima di «Tutto il giorno» e delle ore", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA, { path: DAY });
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    if (isMobile()) {
      await expectBefore(page.getByTestId("descrizione-filtro"), list(page));
      await expectBefore(list(page), page.locator(".giorno__tutto-il-giorno"));
      await expectBefore(list(page), region(page));
    } else {
      await expectBefore(list(page), viewBar(page));
    }
  });

  test("CA-3: la mia riga porta alla pagina dell'account e al ritorno si rilegge", async ({
    page,
    baseURL,
    nestA,
  }) => {
    const google = await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    // The page of the account is streamed in: it needs the timers running.
    await page.clock.resume();
    await rowLink(page, LAURA_LATE).click();
    await expect(page).toHaveURL(ACCOUNT_PATH(google.id));
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Google di Laura",
    );
    await google.set({ status: "reconnect" });
    const reading = nextReading(page);
    await page.goBack();
    await settled(page, reading);
    await expect(rows(page)).toHaveText([
      "Google di Laura non si aggiorna più: impegni aggiornati alle 14:20.",
    ]);
  });

  test("CA-3: da tastiera Invio apre la pagina dell'account", async ({
    page,
    baseURL,
    nestA,
  }) => {
    const google = await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA, { path: DAY });
    await rowLink(page, LAURA_LATE).focus();
    await expect(rowLink(page, LAURA_LATE)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(ACCOUNT_PATH(google.id));
  });

  test("CA-4: la riga di un altro adulto è solo testo, in Settimana e in Giorno", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA, { who: "Marco" });
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    await expectTextOnly(page, rows(page).first());
    await reopen(page, DAY);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    await expectTextOnly(page, rows(page).first());
  });

  test("CA-5: «Outlook di Marco non si aggiorna più», aggiornato ieri", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await marcoOutlook(nestA, {
      status: "reconnect",
      lastSyncedAt: YESTERDAY_1820,
    });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([MARCO_RECONNECT]);
    await reopen(page, DAY);
    await expect(rows(page)).toHaveText([MARCO_RECONNECT]);
  });

  test("CA-6: mai aggiornato, «gli impegni non sono ancora arrivati» (anche da ricollegare)", async ({
    page,
    baseURL,
    nestA,
  }) => {
    const google = await lauraGoogle(nestA, {
      status: "temporary_error",
      lastSyncedAt: null,
    });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([
      "Google di Laura è in ritardo: gli impegni non sono ancora arrivati.",
    ]);
    await google.set({ status: "reconnect" });
    await reopen(page, WEEK);
    await expect(rows(page)).toHaveText([
      "Google di Laura non si aggiorna più: gli impegni non sono ancora arrivati.",
    ]);
  });

  test("CA-7: un aggiornamento del 18 ottobre si scrive per intero", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, {
      status: "temporary_error",
      lastSyncedAt: OCTOBER_18_1420,
    });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([
      "Google di Laura è in ritardo: impegni aggiornati il 18 ottobre alle 14:20.",
    ]);
  });

  test("CA-8: con tutti gli account attivi non c'è nessuna riga né il contenitore", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA);
    await marcoOutlook(nestA, { lastSyncedAt: OCTOBER_18_1420 });
    await visit(page, baseURL, nestA);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
    await expect(page.locator(`[aria-label="${LIST_NAME}"]`)).toHaveCount(0);
    await reopen(page, DAY);
    await eventShown(page);
    await expect(page.locator(`[aria-label="${LIST_NAME}"]`)).toHaveCount(0);
  });

  test("CA-9: in una settimana vuota la riga sta prima di «Una settimana tutta libera»", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA, {
      path: `${WEEK}?settimana=2026-12-14`,
    });
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    await expectBefore(
      list(page),
      page.getByRole("heading", { name: "Una settimana tutta libera" }),
    );
  });

  test("CA-10: tornato attivo, alla ricarica la riga sparisce", async ({
    page,
    baseURL,
    nestA,
  }) => {
    const google = await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    await google.set({ status: "active" });
    const reading = nextReading(page);
    await reopen(page, WEEK);
    await settled(page, reading);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
  });

  test("CA-11: con tutti i calendari spenti non c'è nessuna riga, né per Laura né per Marco", async ({
    page,
    browser,
    baseURL,
    nestA,
  }) => {
    await linkAccount(
      nestA,
      "Laura",
      "google",
      [
        { name: "Lavoro", on: false },
        { name: "Casa", on: false },
      ],
      { status: "temporary_error" },
    );
    await visit(page, baseURL, nestA);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
    const context = await browser.newContext(test.info().project.use);
    try {
      const other = await context.newPage();
      await visit(other, baseURL, nestA, { who: "Marco" });
      await eventShown(other);
      await expect(list(other)).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("CA-12: il calendario «Solo io» di Marco non produce righe per Laura, per lui sì", async ({
    page,
    browser,
    baseURL,
    nestA,
  }) => {
    await marcoOutlook(
      nestA,
      { status: "temporary_error" },
      { calendar: false },
    );
    await visit(page, baseURL, nestA);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
    await reopen(page, DAY);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
    const context = await browser.newContext(test.info().project.use);
    try {
      const marco = await context.newPage();
      await visit(marco, baseURL, nestA, { who: "Marco" });
      await expect(rows(marco)).toHaveText([MARCO_LATE]);
    } finally {
      await context.close();
    }
  });

  for (const [name, path] of [
    ["Settimana", WEEK],
    ["Giorno", DAY],
  ] as const) {
    test(`CA-13: il filtro delle persone vale anche per le righe (${name})`, async ({
      page,
      baseURL,
      nestA,
    }) => {
      await lauraGoogle(nestA, { status: "temporary_error" });
      await visit(page, baseURL, nestA, { who: "Marco", path });
      await expect(rows(page)).toHaveText([LAURA_LATE]);
      // Only Marco.
      if (isMobile()) await person(page, "Marco").click();
      else await tick(page, "Laura");
      await expect(list(page)).toHaveCount(0);
      // Tutti.
      if (isMobile()) await person(page, "Tutti").click();
      else await tick(page, "Laura");
      await expect(rows(page)).toHaveText([LAURA_LATE]);
      // Only Laura.
      if (isMobile()) await person(page, "Laura").click();
      else await tick(page, "Marco");
      await expect(rows(page)).toHaveText([LAURA_LATE]);
    });
  }

  test("CA-14: nessuna riga nella settimana finita, c'è in quella dopo", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    const previous = page.getByRole("button", {
      name: "Settimana precedente",
      exact: true,
    });
    const next = page.getByRole("button", {
      name: "Settimana successiva",
      exact: true,
    });
    let reading = nextReading(page);
    await previous.click();
    await settled(page, reading);
    await expect(page).toHaveURL(/settimana=2026-11-30/);
    await expect(list(page)).toHaveCount(0);
    reading = nextReading(page);
    await next.click();
    await settled(page, reading);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    reading = nextReading(page);
    await next.click();
    await settled(page, reading);
    await expect(page).toHaveURL(/settimana=2026-12-14/);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
  });

  test("CA-14: in Giorno nessuna riga ieri, c'è domani", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA, { path: `${DAY}?giorno=2026-12-08` });
    await expect(
      page.getByRole("heading", { level: 1 }).filter({ visible: true }),
    ).toContainText("Martedì 8");
    await expect(list(page)).toHaveCount(0);
    const reading = nextReading(page);
    await reopen(page, `${DAY}?giorno=2026-12-10`);
    await settled(page, reading);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
  });

  test("CA-15: prima gli account di chi guarda, poi quelli degli altri", async ({
    page,
    browser,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await marcoOutlook(nestA, {
      status: "reconnect",
      lastSyncedAt: YESTERDAY_1820,
    });
    await visit(page, baseURL, nestA, { who: "Marco" });
    await expect(rows(page)).toHaveText([MARCO_RECONNECT, LAURA_LATE]);
    await expect(list(page).getByRole("link")).toHaveCount(1);
    await expect(rowLink(page, MARCO_RECONNECT)).toBeVisible();
    const context = await browser.newContext(test.info().project.use);
    try {
      const laura = await context.newPage();
      await visit(laura, baseURL, nestA);
      await expect(rows(laura)).toHaveText([LAURA_LATE, MARCO_RECONNECT]);
      await expect(list(laura).getByRole("link")).toHaveCount(1);
      await expect(rowLink(laura, LAURA_LATE)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test("CA-16: se la lettura delle righe fallisce, gli impegni si vedono senza errori", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    let refused = 0;
    await page.route(RPC, async (route: Route) => {
      if (route.request().method() === "OPTIONS") {
        return route.fulfill({ status: 204, headers: CORS });
      }
      refused += 1;
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({ code: "XX000", message: "fake failure" }),
      });
    });
    for (const path of [WEEK, DAY]) {
      const before = refused;
      if (path === WEEK) await visit(page, baseURL, nestA);
      else {
        const reading = nextReading(page);
        await reopen(page, path);
        await settled(page, reading);
      }
      expect(refused, "lettura intercettata").toBeGreaterThan(before);
      await eventShown(page);
      await expect(list(page)).toHaveCount(0);
      await expect(alert(page)).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Riprova" })).toHaveCount(
        0,
      );
    }
  });

  for (const path of [WEEK, DAY]) {
    test(`CA-18: con l'aggiornamento degli impegni fallito la riga resta, poi «Riprova» la rilegge (${path})`, async ({
      page,
      baseURL,
      nestA,
    }) => {
      const google = await lauraGoogle(nestA, { status: "temporary_error" });
      await visit(page, baseURL, nestA, { path });
      await expect(rows(page)).toHaveText([LAURA_LATE]);
      // What the database says now must not show until a reading succeeds.
      await google.set({ status: "reconnect" });
      const reads = await failReads(page);
      await page.evaluate(() =>
        window.dispatchEvent(new Event("familynest:events-changed")),
      );
      await page.clock.runFor(10_000);
      await expect(alert(page)).toContainText(
        "Non riusciamo ad aggiornare il calendario",
      );
      await expect(rows(page)).toHaveText([LAURA_LATE]);
      await expectBefore(alert(page), list(page));
      if (!isMobile()) await expectBefore(list(page), viewBar(page));
      reads.recover();
      await page.getByRole("button", { name: "Riprova" }).click();
      await page.clock.runFor(10_000);
      await expect(alert(page)).toHaveCount(0);
      await expect(rows(page)).toHaveText([
        "Google di Laura non si aggiorna più: impegni aggiornati alle 14:20.",
      ]);
    });
  }

  test("R5: senza rete restano le righe dell'ultima lettura", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    await page.context().setOffline(true);
    await page.clock.runFor(10_000);
    await expect(
      page.getByRole("main").getByText(EVENT_TITLE).first(),
    ).toBeVisible();
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    await page.context().setOffline(false);
  });

  for (const [name, path, lens] of [
    ["Settimana con le ore", WEEK, "io"],
    ["Settimana a corsie", WEEK, "nest"],
    ["Giorno a colonne", DAY, "nest"],
  ] as const) {
    test(`CA-18: sul computer la riga è sopra la barra e larga quanto il contenuto (${name})`, async ({
      page,
      baseURL,
      nestA,
    }) => {
      test.skip(isMobile(), "Il criterio è per il computer (1280 x 800)");
      await lauraGoogle(nestA, { status: "temporary_error" });
      await visit(page, baseURL, nestA, { path, lens });
      await expect(rows(page)).toHaveText([LAURA_LATE]);
      await expectBefore(list(page), viewBar(page));
      const sameWidth = async () => {
        await expect
          .poll(async () => {
            const row = (await rows(page).first().boundingBox())!;
            const bar = (await viewBar(page).boundingBox())!;
            return Math.max(
              Math.abs(row.x - bar.x),
              Math.abs(row.width - bar.width),
            );
          })
          .toBeLessThanOrEqual(1);
      };
      await sameWidth();
      // With the panel of an event open.
      await page
        .getByRole("main")
        .getByRole("link", { name: new RegExp(EVENT_TITLE) })
        .first()
        .click();
      await expect(page).toHaveURL(/impegno=/);
      await expect(rows(page)).toHaveText([LAURA_LATE]);
      await sameWidth();
    });
  }

  test("CA-19: Mese e Oggi non mostrano la riga", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    for (const path of ["/calendario/mese", "/oggi"]) {
      await reopen(page, path);
      // Both pages are loaded once the event of today can be read (in Mese
      // it is in the box of the selected day, or in its cell).
      await eventShown(page);
      await expect(list(page)).toHaveCount(0);
      await expect(page.getByRole("main")).not.toContainText("in ritardo");
    }
  });

  test("CA-20: agli altri non arrivano la mail né l'id dell'account", async ({
    page,
    baseURL,
    nestA,
  }) => {
    const google = await lauraGoogle(nestA, { status: "temporary_error" });
    const network = watchNetwork(page);
    const reading = nextReading(page);
    await open(page, baseURL, nestA, {
      who: "Marco",
      path: WEEK,
      lens: "nest",
      now: NOW,
    });
    const answer = await (await reading).text();
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    const data = JSON.parse(answer) as Record<string, unknown>[];
    expect(data).toHaveLength(1);
    expect(data[0]!.account_id).toBeNull();
    expect(Object.keys(data[0]!).sort()).toEqual([
      "account_id",
      "last_synced_at",
      "member_id",
      "provider",
      "status",
    ]);
    for (const text of [google.email, google.id, "Lavoro"]) {
      expect(answer).not.toContain(text);
    }
    for (const text of [google.email, google.id]) {
      expect(await page.content()).not.toContain(text);
      expect(await network.bodies()).not.toContain(text);
    }
  });

  test("CA-21: axe senza violazioni gravi, contenitore con nome, nessun annuncio", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await marcoOutlook(nestA, { status: "reconnect" });
    await visit(page, baseURL, nestA);
    for (const path of [WEEK, DAY]) {
      if (path === DAY) await reopen(page, path);
      await expect(rows(page)).toHaveCount(2);
      await expect(list(page)).toHaveAccessibleName(LIST_NAME);
      const announced = await list(page).evaluate((element) =>
        [element, ...element.querySelectorAll("*")].some(
          (node) =>
            node.closest('[aria-live], [role="alert"], [role="status"]') !==
            null,
        ),
      );
      expect(announced, "nessun role=alert né aria-live").toBe(false);
      // The clock is stopped: axe needs it to run.
      await page.clock.resume();
      expect(await axeProblems(page)).toEqual([]);
      await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    }
  });

  test("CA-21: al 200% il testo della riga va a capo, mai tagliato", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, {
      status: "temporary_error",
      lastSyncedAt: OCTOBER_18_1420,
    });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveCount(1);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const text = rows(page).locator(".ritardi-calendari__testo");
    await expect(text).toBeVisible();
    const cut = await rows(page)
      .first()
      .evaluate((row) =>
        [row, ...row.querySelectorAll("*:not(svg, use)")].some(
          (node) =>
            node.scrollWidth > node.clientWidth + 1 && node.clientWidth > 0,
        ),
      );
    expect(cut, "testo tagliato").toBe(false);
  });

  test("CA-22: con Tab la riga viene dopo «Manda la settimana» e prima degli impegni", async ({
    page,
    baseURL,
    nestA,
  }) => {
    test.skip(!isMobile(), "Il criterio è per il telefono (390 px)");
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    await page
      .getByRole("link", { name: "Manda la settimana", exact: true })
      .focus();
    await page.keyboard.press("Tab");
    await expect(rowLink(page, LAURA_LATE)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      page.locator(".settimana__giorni *:focus"),
      "dopo la riga si entra nei giorni",
    ).toHaveCount(1);
  });

  test("CA-22: con l'avviso, il fuoco passa da «Riprova» alla riga", async ({
    page,
    baseURL,
    nestA,
  }) => {
    test.skip(!isMobile(), "Il criterio è per il telefono (390 px)");
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    await failReads(page);
    await page.evaluate(() =>
      window.dispatchEvent(new Event("familynest:events-changed")),
    );
    await page.clock.runFor(10_000);
    const retry = page.getByRole("button", { name: "Riprova" });
    await expect(retry).toBeVisible();
    await page
      .getByRole("link", { name: "Manda la settimana", exact: true })
      .focus();
    await page.keyboard.press("Tab");
    await expect(retry).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(rowLink(page, LAURA_LATE)).toBeFocused();
  });
});

// ------------------------------------------------------------- lente «Io»

test.describe("lente «Io» sul computer", () => {
  test.beforeEach(() => {
    test.skip(isMobile(), "La lente esiste solo sul computer");
  });

  for (const path of [WEEK, DAY]) {
    test(`CA-13: con «Io» si vedono solo le righe di chi guarda (${path})`, async ({
      page,
      baseURL,
      nestA,
    }) => {
      await lauraGoogle(nestA, { status: "temporary_error" });
      await marcoOutlook(nestA, {
        status: "reconnect",
        lastSyncedAt: YESTERDAY_1820,
      });
      await visit(page, baseURL, nestA, { who: "Marco", path, lens: "io" });
      await eventShown(page);
      await expect(rows(page)).toHaveText([MARCO_RECONNECT]);
      await expect(page.getByRole("main")).not.toContainText("Google di Laura");
    });
  }

  test("CA-13: con «Io» e solo l'account di un altro fermo non c'è nessuna riga", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA, { who: "Marco", lens: "io" });
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
  });
});

// -------------------------------------------------- isolamento e sospensione

test.describe("chi non deve comparire", () => {
  test("CA-17: l'account fermo del Nest B non arriva al Nest A", async ({
    page,
    browser,
    baseURL,
    nestA,
    nestB,
  }) => {
    await linkAccount(nestB, "Paolo", "google", [{ name: "Lavoro" }], {
      status: "temporary_error",
    });
    // Positive control: Paolo sees his own row.
    const context = await browser.newContext(test.info().project.use);
    try {
      const paolo = await context.newPage();
      await visit(paolo, baseURL, nestB, { who: "Paolo" });
      await expect(rows(paolo)).toHaveText([
        "Google di Paolo è in ritardo: impegni aggiornati alle 14:20.",
      ]);
    } finally {
      await context.close();
    }
    await visit(page, baseURL, nestA);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
    await reopen(page, DAY);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
    const { data, error } = await nestA.users.Laura!.client.rpc(
      "household_stale_calendar_accounts",
    );
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  test("R1: l'account di un adulto con l'eliminazione in corso resta nascosto", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA, { who: "Marco" });
    await expect(rows(page)).toHaveText([LAURA_LATE]);
    const laura = nestA.users.Laura!.client;
    const request = await laura.rpc("request_account_deletion", {
      p_expect_household_deletion: false,
    });
    expect(request.error).toBeNull();
    let reading = nextReading(page);
    await reopen(page, WEEK);
    await settled(page, reading);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
    reading = nextReading(page);
    await reopen(page, DAY);
    await settled(page, reading);
    await eventShown(page);
    await expect(list(page)).toHaveCount(0);
    const cancel = await laura.rpc("cancel_account_deletion");
    expect(cancel.error).toBeNull();
    reading = nextReading(page);
    await reopen(page, WEEK);
    await settled(page, reading);
    await expect(rows(page)).toHaveText([LAURA_LATE]);
  });
});

// ------------------------------------------------------------------- iCloud

test.describe("iCloud", () => {
  const icloud = (nest: CasaNest, state: Parameters<typeof lauraGoogle>[1]) =>
    linkAccount(nest, "Laura", "icloud", [{ name: "Casa" }], state);

  test("CA-23:la riga di iCloud, con l'icona, è un collegamento all'account", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA);
    const account = await icloud(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([ICLOUD_LATE]);
    await expect(rows(page).locator('use[href="#i-icloud"]')).toHaveCount(1);
    await page.clock.resume();
    await rowLink(page, ICLOUD_LATE).click();
    await expect(page).toHaveURL(ACCOUNT_PATH(account.id));
  });

  test("CA-24:per Marco la riga di iCloud è solo testo e `account_id` è nullo", async ({
    page,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA);
    await icloud(nestA, { status: "temporary_error" });
    await visit(page, baseURL, nestA, { who: "Marco" });
    await expect(rows(page)).toHaveText([ICLOUD_LATE]);
    await expectTextOnly(page, rows(page).first());
    const { data } = await nestA.users.Marco!.client.rpc(
      "household_stale_calendar_accounts",
    );
    expect(data).toEqual([
      expect.objectContaining({ account_id: null, provider: "icloud" }),
    ]);
  });

  test("CA-25:iCloud da ricollegare e mai aggiornato, per Laura e per Marco", async ({
    page,
    browser,
    baseURL,
    nestA,
  }) => {
    await lauraGoogle(nestA);
    const account = await icloud(nestA, {
      status: "reconnect",
      lastSyncedAt: null,
    });
    await visit(page, baseURL, nestA);
    await expect(rows(page)).toHaveText([ICLOUD_NEVER]);
    await expect(rowLink(page, ICLOUD_NEVER)).toHaveAttribute(
      "href",
      `/calendari-collegati/account/${account.id}`,
    );
    const context = await browser.newContext(test.info().project.use);
    try {
      const marco = await context.newPage();
      await visit(marco, baseURL, nestA, { who: "Marco" });
      await expect(rows(marco)).toHaveText([ICLOUD_NEVER]);
      await expectTextOnly(marco, rows(marco).first());
    } finally {
      await context.close();
    }
  });
});
