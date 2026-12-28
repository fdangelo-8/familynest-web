import {
  expect,
  test as base,
  type Locator,
  type Page,
} from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import {
  createEvent,
  watchNetwork,
  type EventSpec,
} from "../fixtures/calendario";
import { labelSources } from "../fixtures/calendari-effetti-visuale";
import { waitHydrated } from "../fixtures/esplora";
import { open, reopen } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Settimana 2.0 (#537, A4): filter of the people, list, lanes and
// «Manda la settimana». The data are those of §8 of the specification, moved
// to the week 7–13 June 2021 (same days of the week as 2027, but in the past:
// the sign-in of the test lives in real time and a clock in the future would
// make every token look expired). «Adesso» is Wednesday 9 June 15:52, Rome.
//
// The pure rules (texts, orders, counts) are in
// calendario-settimana-regole.spec.ts; here the page, in a browser.

const WEEK = "2021-06-07";
const NEXT_WEEK = "2021-06-14";
/** Wednesday 9 June 2021, 15:52 in Rome (CEST, UTC+2) */
const NOW = new Date("2021-06-09T13:52:00Z");
const PATH = `/calendario?settimana=${WEEK}`;

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
  { name: "Miele", kind: "pet", color: "cannella" },
];

const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;

/** The events of §8 (the title of 14 is private: it never reaches Marco). */
const EVENTS: { who: string; spec: EventSpec }[] = [
  {
    who: "Marco",
    spec: {
      title: "Spesa grande",
      day: day(7),
      from: "10:00",
      to: "11:00",
      participants: ["Marco"],
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Corso di inglese",
      day: day(7),
      from: "18:00",
      to: "19:00",
      participants: ["Laura"],
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Scuola",
      day: day(9),
      from: "8:10",
      to: "12:30",
      participants: ["Sofia", "Tommaso"],
      escort: "Laura",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Riunione di progetto",
      day: day(9),
      from: "9:30",
      to: "11:00",
      participants: ["Marco"],
      location: "Milano",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Pranzo con Chiara",
      day: day(9),
      from: "12:30",
      to: "14:00",
      participants: ["Laura"],
    },
  },
  {
    who: "Laura",
    spec: {
      title: "Appuntamento in banca",
      day: day(9),
      from: "15:00",
      to: "16:00",
      participants: ["Laura"],
      visibility: "busy",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Nuoto Sofia",
      day: day(9),
      from: "17:00",
      to: "18:30",
      participants: ["Sofia"],
      escort: "Laura",
      pickup: "Marco",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Danza Sofia",
      day: day(10),
      from: "17:00",
      to: "18:00",
      participants: ["Sofia"],
      escortUndecided: true,
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Commercialista",
      day: day(10),
      from: "17:00",
      to: "18:30",
      participants: ["Marco"],
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Calcio Tommaso",
      day: day(10),
      from: "18:00",
      to: "19:00",
      participants: ["Tommaso"],
      escort: "Marco",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Colloquio di lavoro",
      day: day(11),
      from: "9:00",
      to: "10:00",
      participants: ["Marco"],
      visibility: "busy",
    },
  },
  {
    who: "Laura",
    spec: {
      title: "Impegno di Laura",
      day: day(11),
      from: "15:00",
      to: "16:00",
      participants: ["Laura"],
      visibility: "busy",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Toelettatura Biscotto",
      day: day(12),
      from: "10:00",
      to: "11:00",
      participants: ["Biscotto"],
    },
  },
  {
    who: "Laura",
    spec: {
      title: "Regalo per Marco",
      day: day(12),
      from: "10:00",
      to: "11:00",
      participants: ["Laura"],
      visibility: "private",
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Giornata al mare",
      day: day(13),
      endDay: day(14),
      from: "0:00",
      to: "0:00",
      participants: ["Marco"],
      allDay: true,
    },
  },
];

/** The Nest of §8, built once for every worker and shared (the tests only read). */
const test = base.extend<object, { week: CasaNest }>({
  week: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as CasaNest);
        return;
      }
      const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
      try {
        for (const { who, spec } of EVENTS) await createEvent(nest, who, spec);
        await provide(nest);
      } finally {
        await cleanup();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],
});

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(() => {
  test.setTimeout(90_000);
  test.skip(!throwawayConfigured(), throwawaySkipReason);
});

// A4 is the page of the phone shape: on the desktop project the window is too
// low for the computer, which has its own views since A4c (#671, CA-3).
test.beforeEach(async ({ page }, info) => {
  if (info.project.name === "desktop") {
    await page.setViewportSize({ width: 1280, height: 599 });
  }
});

// ------------------------------------------------------------------ helpers

const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });
const person = (page: Page, name: string) =>
  filter(page).getByRole("button", { name, exact: true });
const description = (page: Page) => page.getByTestId("descrizione-filtro");
const dayBox = (page: Page, key: string) => page.getByTestId(`giorno-${key}`);
const rows = (scope: Page | Locator) => scope.locator(".riga-impegno__titolo");
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

async function openWeek(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  options: {
    path?: string;
    who?: string;
    settle?: boolean;
    pause?: boolean;
  } = {},
) {
  await open(page, baseURL, nest, {
    who: options.who ?? "Marco",
    path: options.path ?? PATH,
    now: NOW,
    settle: options.settle,
    pause: options.pause,
  });
  if (options.settle !== false) await waitHydrated(filter(page));
}

async function titles(scope: Page | Locator): Promise<string[]> {
  return (await rows(scope).allTextContents()).map((text) =>
    text.replace(/\s+/g, " ").trim(),
  );
}

// ------------------------------------------------------------------- filtro

test.describe("filtro e legenda", () => {
  test("CA-1: «Chi vedi» ha Tutti e le sei persone, nell'ordine del Nest", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    const names = await filter(page)
      .getByRole("button")
      .evaluateAll((buttons) =>
        buttons.map(
          (button) =>
            button.getAttribute("aria-label") ??
            button.textContent?.trim() ??
            "",
        ),
      );
    expect(names).toEqual([
      "Tutti",
      "Marco",
      "Laura",
      "Sofia",
      "Tommaso",
      "Biscotto",
      "Miele",
    ]);
    await expect(person(page, "Tutti")).toHaveAttribute("aria-pressed", "true");
    await expect(description(page)).toHaveText("Tutti e sei, in elenco");
    await expect(description(page)).toHaveAttribute("aria-live", "polite");
  });

  test("CA-2, CA-3: i tocchi scelgono, aggiungono e tornano a «Tutti»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await person(page, "Laura").click();
    await expect(person(page, "Laura")).toHaveAttribute("aria-pressed", "true");
    await expect(person(page, "Marco")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(person(page, "Tutti")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(description(page)).toHaveText("Solo Laura, in elenco");
    await person(page, "Marco").click();
    await expect(description(page)).toHaveText("Tu e Laura, in elenco");
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await expect(person(page, "Tutti")).toHaveAttribute("aria-pressed", "true");
    await expect(description(page)).toHaveText("Tutti e sei, in elenco");
    // Tutti toccando «Tutti»
    await person(page, "Sofia").click();
    await person(page, "Tutti").click();
    await expect(description(page)).toHaveText("Tutti e sei, in elenco");
    // Everybody, one by one
    for (const name of [
      "Marco",
      "Laura",
      "Sofia",
      "Tommaso",
      "Biscotto",
      "Miele",
    ]) {
      await person(page, name).click();
    }
    await expect(person(page, "Tutti")).toHaveAttribute("aria-pressed", "true");
  });

  test("CA-4, CA-5, CA-6: le righe in cui le persone scelte c'entrano", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    // Monday is a past day, closed: open it to see its rows.
    await page.getByRole("button", { name: /Lunedì 7/ }).click();
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    const shown = await titles(page.getByRole("main"));
    for (const title of [
      "Spesa grande",
      "Corso di inglese",
      "Scuola",
      "Riunione di progetto",
      "Pranzo con Chiara",
      "Nuoto Sofia",
      "Commercialista",
      "Calcio Tommaso",
      "Colloquio di lavoro",
      "Giornata al mare",
    ]) {
      expect(shown, title).toContain(title);
    }
    expect(shown).not.toContain("Danza Sofia");
    expect(shown).not.toContain("Toelettatura Biscotto");
    // The dots of «Scuola»: Laura first (she is chosen), then the children.
    const dots = (title: string) =>
      page
        .getByRole("link", { name: new RegExp(title) })
        .locator(".pila-avatar .avatar")
        .allTextContents();
    expect(await dots("Scuola")).toEqual(["L", "S", "T"]);
    await person(page, "Tutti").click();
    expect(await dots("Scuola")).toEqual(["S", "T", "L"]);
    // Only Biscotto
    await person(page, "Biscotto").click();
    await expect(description(page)).toHaveText("Solo Biscotto, in elenco");
    expect(await titles(page.getByRole("main"))).toEqual([
      "Toelettatura Biscotto",
    ]);
  });

  test("CA-7, CA-8: il filtro resta tra le pagine e non esce dalla memoria", async ({
    page,
    baseURL,
    week,
  }) => {
    // The clock keeps running: the router changes page on timers.
    await openWeek(page, baseURL, week, { pause: false });
    await person(page, "Laura").click();
    await page.getByRole("button", { name: "Vedi a corsie" }).click();
    await expect(description(page)).toHaveText("Solo Laura, a corsie");
    await page.getByRole("button", { name: "Settimana successiva" }).click();
    await expect(page).toHaveURL(new RegExp(`settimana=${NEXT_WEEK}`));
    await expect(description(page)).toHaveText("Solo Laura, a corsie");
    await page
      .getByRole("group", { name: "Vista del calendario" })
      .getByRole("link", { name: "Mese" })
      .click();
    await expect(page).toHaveURL(/\/calendario\/mese/);
    await page
      .getByRole("group", { name: "Vista del calendario" })
      .getByRole("link", { name: "Settimana" })
      .click();
    // The «Settimana» link of Mese leads to the week of the month shown.
    await expect(page).toHaveURL(/\/calendario(\?settimana=[\d-]+)?$/);
    await expect(description(page)).toHaveText("Solo Laura, a corsie");
    // Neither the address nor the storages carry an id of the Nest.
    const ids = Object.values(week.members);
    const kept = await page.evaluate(() =>
      JSON.stringify([
        window.location.href,
        { ...window.localStorage },
        { ...window.sessionStorage },
      ]),
    );
    for (const id of ids) expect(kept).not.toContain(id);
    // Loading the page again: «Tutti» and the list.
    await reopen(page, page.url());
    await waitHydrated(filter(page));
    await expect(description(page)).toHaveText("Tutti e sei, in elenco");
  });
});

// ------------------------------------------------------------------- elenco

test.describe("elenco", () => {
  test("CA-10, CA-11: i giorni, quelli passati chiusi che si aprono", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    const heads = (
      await page.locator(".giorno-settimana__testa").allTextContents()
    ).map((text) => text.replace(/\s+/g, " ").trim());
    expect(heads).toEqual([
      "Lunedì 7 2 impegni, finiti",
      "Martedì 8 niente in programma",
      "Mercoledì 9 oggi, resta 1 impegno",
      "Giovedì 10 3 impegni",
      "Venerdì 11 2 impegni",
      "Sabato 12 1 impegno",
      "Domenica 13 1 impegno",
    ]);
    const monday = page.getByRole("button", { name: /Lunedì 7/ });
    await expect(monday).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByText("Spesa grande")).toHaveCount(0);
    await monday.click();
    await expect(monday).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("Spesa grande")).toBeVisible();
    await expect(page.getByText("Corso di inglese")).toBeVisible();
    await monday.click();
    await expect(page.getByText("Spesa grande")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Martedì 8/ })).toHaveCount(
      0,
    );
  });

  test("CA-12, CA-13, CA-14, CA-15, CA-16, CA-17: le righe, il privato, adesso, insieme, sovrapposti", async ({
    page,
    baseURL,
    week,
  }) => {
    const network = watchNetwork(page);
    await openWeek(page, baseURL, week);
    const link = (title: string) =>
      page.getByRole("link", { name: new RegExp(title) });
    await expect(link("Riunione di progetto")).toContainText(
      "Tu, fino alle 11:00",
    );
    await expect(link("Pranzo con Chiara")).toContainText(
      "Laura, fino alle 14:00",
    );
    await expect(link("Scuola")).toContainText("Li ha portati Laura");
    await expect(link("Nuoto Sofia")).toContainText(
      "La porta Laura, la riprendi tu",
    );
    await expect(link("Danza Sofia")).toContainText(
      "Chi la porta è da decidere",
    );
    await expect(link("Calcio Tommaso")).toContainText("La porti tu");
    await expect(page.getByText("Milano")).toHaveCount(0);

    // The private row of Laura: the lock, no link, and no title in the network.
    const busy = dayBox(page, day(9)).getByRole("group", {
      name: "Laura ha un impegno, dalle 15:00 alle 16:00",
    });
    await expect(busy).toContainText("Laura ha un impegno");
    await expect(busy).toContainText("Fino alle 16:00");
    await expect(busy.locator("a")).toHaveCount(0);
    const bodies = await network.bodies();
    for (const secret of [
      "Appuntamento in banca",
      "Impegno di Laura",
      "Regalo per Marco",
    ]) {
      expect(bodies, secret).not.toContain(secret);
    }

    // «Adesso» between 15:00 and 17:00, and «Liberi insieme» from 18:30.
    const wednesday = dayBox(page, day(9));
    const now = wednesday.getByRole("separator", { name: "Adesso, 15:52" });
    await expect(now).toBeVisible();
    const around = await now.evaluate((node) => ({
      before: node.previousElementSibling?.getAttribute("aria-label") ?? "",
      after: node.nextElementSibling?.textContent ?? "",
    }));
    expect(around.before).toContain("Laura ha un impegno");
    expect(around.after).toContain("Nuoto Sofia");
    await expect(wednesday.locator(".riga-impegno--insieme")).toContainText(
      "18:30",
    );
    await expect(wednesday.locator(".riga-impegno--insieme")).toContainText(
      "Liberi insieme",
    );

    // «Tutto il giorno» on Sunday.
    await expect(link("Giornata al mare")).toContainText("Tutto il giorno");

    // Thursday: the two rows of Marco in one red outline, «Danza» outside.
    const thursday = dayBox(page, day(10));
    const outline = thursday.getByTestId("sovrapposti");
    await expect(outline).toHaveCount(1);
    await expect(outline).toContainText("Alla stessa ora");
    await expect(outline).toContainText("Commercialista");
    await expect(outline).toContainText("Calcio Tommaso");
    await expect(outline).not.toContainText("Danza Sofia");
    // Wednesday has no «Alla stessa ora» (the school ends at 12:30, when the
    // lunch starts).
    await expect(wednesday.getByTestId("sovrapposti")).toHaveCount(0);
    // Only Laura: no outline in the whole week.
    await person(page, "Laura").click();
    await expect(page.getByTestId("sovrapposti")).toHaveCount(0);
    await expect(page.getByText("Alla stessa ora")).toHaveCount(0);

    // Nuoto Sofia opens its detail, for its day.
    await person(page, "Tutti").click();
    await link("Nuoto Sofia").click();
    await expect(page).toHaveURL(/\/impegni\/[^?]+\?giorno=2021-06-09$/);
  });

  test("decisione del 10/12 (#537): le righe degli impegni importati hanno l'etichetta «Outlook» o «Google»", async ({
    page,
    baseURL,
    week,
  }) => {
    // The database says the provider only to the author of a real imported
    // event: the label is put on the answer of the list by the browser.
    await labelSources(page, {
      "Riunione di progetto": "outlook",
      "Pranzo con Chiara": "google",
      "Danza Sofia": "outlook",
    });
    await openWeek(page, baseURL, week);
    const link = (title: string) =>
      page.getByRole("link", { name: new RegExp(title) });
    // The label comes first in the second line, before the sentence.
    await expect(link("Riunione di progetto")).toContainText("Outlook");
    await expect(link("Riunione di progetto")).toContainText(
      "Tu, fino alle 11:00",
    );
    await expect(link("Pranzo con Chiara")).toContainText("Google");
    await expect(link("Pranzo con Chiara")).toContainText(
      "Laura, fino alle 14:00",
    );
    // With a sentence of the trip the label stays too.
    await expect(link("Danza Sofia")).toContainText("Outlook");
    await expect(link("Danza Sofia")).toContainText(
      "Chi la porta è da decidere",
    );
    // Rows without a source have none; the masked row of someone else neither.
    await expect(link("Nuoto Sofia")).not.toContainText(/Outlook|Google/);
    await expect(link("Scuola")).not.toContainText(/Outlook|Google/);
    const wednesday = dayBox(page, day(9));
    await expect(
      wednesday.getByRole("group", { name: /Laura ha un impegno/ }),
    ).not.toContainText(/Outlook|Google/);
    // Exactly the rows labelled above, nothing more.
    await expect(
      page.locator(".riga-impegno__seconda").getByText("Outlook", {
        exact: true,
      }),
    ).toHaveCount(2);
    await expect(
      page.locator(".riga-impegno__seconda").getByText("Google", {
        exact: true,
      }),
    ).toHaveCount(1);
    // The message for the grandparents never carries the source.
    await reopen(page, `/calendario/messaggio?settimana=${WEEK}`);
    await expect(page.getByTestId("messaggio-testo")).not.toContainText(
      /Outlook|Google/,
    );
  });

  test("CA-15: con solo Sofia scelta non c'è «Liberi insieme»", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await expect(
      dayBox(page, day(9)).locator(".riga-impegno--insieme"),
    ).toHaveCount(1);
    await person(page, "Sofia").click();
    await expect(page.locator(".riga-impegno--insieme")).toHaveCount(0);
  });
});

// ------------------------------------------------------------------- corsie

test.describe("corsie", () => {
  test("CA-18, CA-19, CA-21: la tabella, le celle a parole e il giorno scelto", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await page.getByRole("button", { name: "Vedi a corsie" }).click();
    await expect(description(page)).toHaveText("Tutti e sei, a corsie");
    await expect(
      page.getByRole("button", { name: "Vedi l'elenco" }),
    ).toBeVisible();
    const table = page.getByRole("table");
    await expect(table.locator("tbody tr")).toHaveCount(7);
    await expect(table.locator("thead th")).toHaveCount(8);
    const cell = (row: number, column: number) =>
      table
        .locator("tbody tr")
        .nth(row)
        .locator("td")
        .nth(column)
        .textContent()
        .then((text) => text?.trim());
    expect(await cell(0, 2)).toBe("mattina, pomeriggio"); // Marco, mercoledì
    expect(await cell(1, 4)).toBe("pomeriggio"); // Laura, venerdì
    expect(await cell(1, 5)).toBe("libero"); // Laura, sabato
    expect(await cell(0, 6)).toBe("libero"); // Marco, domenica
    expect(await cell(4, 5)).toBe("mattina"); // Biscotto, sabato
    expect(await cell(6, 2)).toBe("la sera"); // Liberi insieme, mercoledì
    await expect(table.locator("caption")).toHaveText(
      "Chi è preso, settimana dal 7 al 13 giugno",
    );

    const wed = table.getByRole("button", { name: /mercoledì 9 giugno/ });
    const thu = table.getByRole("button", { name: /giovedì 10 giugno/ });
    await expect(wed).toHaveAttribute("aria-pressed", "true");
    await expect(dayBox(page, day(9))).toBeVisible();
    await expect(dayBox(page, day(10))).toHaveCount(0);
    await thu.click();
    await expect(thu).toHaveAttribute("aria-pressed", "true");
    await expect(dayBox(page, day(10))).toBeVisible();
    await expect(dayBox(page, day(9))).toHaveCount(0);
  });

  test("CA-20: le righe seguono il filtro", async ({ page, baseURL, week }) => {
    await openWeek(page, baseURL, week);
    await page.getByRole("button", { name: "Vedi a corsie" }).click();
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    const names = (page: Page) =>
      page
        .locator("tbody th .visivamente-nascosto")
        .evaluateAll((cells) =>
          cells.map((cell) => cell.textContent?.trim() ?? ""),
        );
    expect(await names(page)).toEqual(["Marco", "Laura", "Liberi insieme"]);
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await person(page, "Sofia").click();
    expect(await names(page)).toEqual(["Sofia"]);
  });

  // CA-21, second part («in una settimana senza oggi è scelto il lunedì»): a
  // week without events shows the empty state and no lanes, so the rule is
  // proved on the pure function `defaultLaneDay`
  // (calendario-settimana-regole.spec.ts).
});

// ---------------------------------------------------------------- messaggio

test.describe("«Manda la settimana» e il messaggio", () => {
  const EXPECTED = [
    "*La settimana di Casa Bianchi*",
    "7 – 13 giugno",
    "",
    "*Mer 9* · 08:10 scuola. Porta Laura · 17:00 nuoto Sofia. Porta Laura, riprende Marco",
    "*Gio 10* · 17:00 danza Sofia · 18:00 calcio Tommaso. Porta Marco",
    "",
    "*Da decidere*",
    "Chi porta Sofia giovedì (17:00 danza Sofia)",
  ].join("\n");

  const message = (page: Page) => page.getByTestId("messaggio-testo");

  async function openMessage(
    page: Page,
    baseURL: string | undefined,
    nest: CasaNest,
    path = `/calendario/messaggio?settimana=${WEEK}`,
  ) {
    // The clock keeps running: a sheet closed with its X or Esc leaves with an
    // animation that ends on a timer.
    await open(page, baseURL, nest, {
      who: "Marco",
      path,
      now: NOW,
      pause: false,
    });
    await expect(message(page)).toContainText("La settimana di Casa Bianchi");
    await waitHydrated(page.getByRole("button", { name: "Copia" }));
  }

  test("CA-22: dalla settimana al messaggio", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await page.getByRole("link", { name: "Manda la settimana" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/calendario/messaggio\\?settimana=${WEEK}$`),
    );
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Il messaggio della settimana",
      }),
    ).toBeVisible();
    await expect(
      page.getByText("Questa settimana, 7 – 13 giugno"),
    ).toBeVisible();
    // The bottom bar is not there: the foot has its own buttons.
    await expect(page.locator(".barra-basso")).toHaveCount(0);
  });

  test("CA-23, CA-24: Copia e Manda su WhatsApp", async ({
    page,
    context,
    baseURL,
    week,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: baseURL,
    });
    await context.route("https://wa.me/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "ok" }),
    );
    await openMessage(page, baseURL, week);
    expect(await message(page).innerText()).toContain(
      "La settimana di Casa Bianchi",
    );
    await page.getByRole("button", { name: "Copia" }).click();
    await expect(page.getByText("Copiato. Incollalo dove vuoi.")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Apri WhatsApp" }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      EXPECTED,
    );
    const opened = context.waitForEvent("page");
    await page.getByRole("link", { name: "Manda su WhatsApp" }).click();
    const tab = await opened;
    await tab.waitForURL(`https://wa.me/?text=${encodeURIComponent(EXPECTED)}`);
  });

  test("CA-25, CA-26: «Che cosa mettere», con Fatto e con la X", async ({
    page,
    baseURL,
    week,
  }) => {
    await openMessage(page, baseURL, week);
    await page.getByRole("button", { name: /Che cosa mettere/ }).click();
    const sheet = page.getByRole("dialog", { name: "Che cosa mettere" });
    await sheet
      .getByRole("switch", { name: "Chi porta e chi riprende" })
      .click();
    await sheet.getByRole("button", { name: "Chiudi" }).click();
    // The sheet leaves with an animation: wait for it before opening it again.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(message(page)).toContainText("Porta Laura");
    await page.getByRole("button", { name: /Che cosa mettere/ }).click();
    await sheet
      .getByRole("switch", { name: "Chi porta e chi riprende" })
      .click();
    await sheet.getByRole("button", { name: "Fatto" }).click();
    const text = await message(page).innerText();
    expect(text).not.toContain("Porta");
    expect(text).not.toContain("riprende");
    // The whole house on: the events of the adults and the animals too.
    await page.getByRole("button", { name: /Che cosa mettere/ }).click();
    await sheet
      .getByRole("switch", { name: "Gli impegni di tutta la casa" })
      .click();
    await sheet.getByRole("button", { name: "Fatto" }).click();
    const all = (await message(page).innerText()).toLowerCase();
    for (const word of [
      "spesa grande",
      "riunione di progetto",
      "toelettatura biscotto",
      "giornata al mare",
    ]) {
      expect(all, word).toContain(word);
    }
    for (const word of [
      "colloquio di lavoro",
      "ha un impegno",
      "appuntamento in banca",
      "impegno di laura",
      "regalo per marco",
      "milano",
    ]) {
      expect(all, word).not.toContain(word);
    }
  });

  test("CA-27: la settimana dopo", async ({ page, baseURL, week }) => {
    await openMessage(page, baseURL, week);
    await page.getByRole("button", { name: /Quale settimana/ }).click();
    await page
      .getByRole("dialog", { name: "Quale settimana" })
      .getByRole("radio", { name: /La prossima, 14 – 20 giugno/ })
      .click();
    await expect(page).toHaveURL(new RegExp(`settimana=${NEXT_WEEK}$`));
    await expect(message(page)).toContainText("14 – 20 giugno");
    await expect(message(page)).toContainText("Niente in programma.");
  });

  test("CA-28: gli appunti rifiutano", async ({ page, baseURL, week }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("no")) },
      });
    });
    await openMessage(page, baseURL, week);
    await page.getByRole("button", { name: "Copia" }).click();
    await expect(
      page.getByText(
        "Non riusciamo a copiare. Tieni premuto sul testo per copiarlo a mano.",
      ),
    ).toBeVisible();
    await expect(page.getByText("Copiato.")).toHaveCount(0);
  });

  test("CA-33: errore nella lettura del messaggio", async ({
    page,
    baseURL,
    week,
  }) => {
    await page.route("**/rest/v1/households*", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: "{}",
      }),
    );
    await open(page, baseURL, week, {
      who: "Marco",
      path: `/calendario/messaggio?settimana=${WEEK}`,
      now: NOW,
      settle: false,
    });
    await expect(
      page.getByText(
        "Non riusciamo a preparare il messaggio. Controlla la connessione e riprova.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Manda su WhatsApp" }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("button", { name: "Copia" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });
});

// ------------------------------------------------------------------- stati

test.describe("stati ed errori", () => {
  test("CA-29: la lettura trattenuta mostra il caricamento", async ({
    page,
    baseURL,
    week,
  }) => {
    await page.route("**/rest/v1/rpc/list_calendar_events*", () => {});
    await openWeek(page, baseURL, week, { settle: false });
    const busy = page.locator('[aria-busy="true"]');
    await expect(busy.first()).toBeVisible();
    await expect(
      busy.filter({ hasText: "Caricamento in corso" }).first(),
    ).toBeAttached();
    await expect(page.locator(".riga-impegno")).toHaveCount(0);
  });

  test("CA-30: errore alla prima lettura, poi Riprova", async ({
    page,
    baseURL,
    week,
  }) => {
    await page.route("**/rest/v1/rpc/list_calendar_events*", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: "{}",
      }),
    );
    await open(page, baseURL, week, {
      who: "Marco",
      path: PATH,
      now: NOW,
      settle: false,
    });
    await expect(page.getByText("Questa pagina non si è caricata")).toBeVisible(
      {
        timeout: 30_000,
      },
    );
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "7 – 13 giugno" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Lunedì 7/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Nuoto Sofia/ })).toBeVisible();
  });

  test("CA-31: la lettura dopo fallisce, il calendario resta", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await page.route("**/rest/v1/rpc/list_event_overlaps*", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: "{}",
      }),
    );
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    // The time is the one of the last good reading: the clock of the test
    // runs for a minute or two before it stops at 15:52.
    await expect(
      page.getByText(
        /Non riusciamo ad aggiornare il calendario\. Vedi gli impegni salvati alle 15:5\d\./,
      ),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Nuoto Sofia/ })).toBeVisible();
    // The header of today says the rows are the saved ones (decision of 30/11).
    await expect(dayBox(page, day(9))).toContainText(
      /oggi, salvato alle 15:5\d/,
    );
  });

  test("CA-32: settimana vuota e settimana libera per Miele", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week, {
      path: "/calendario?settimana=2021-06-21",
    });
    await expect(page.getByText("Una settimana tutta libera")).toBeVisible();
    await expect(
      page.getByText(
        "In calendario non c'è niente dal 21 al 27 giugno. Se parti o hai qualcosa in programma, aggiungilo con il + qui sopra.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Aggiungi un impegno" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Manda la settimana" }),
    ).toHaveCount(0);

    await reopen(page, PATH);
    await waitHydrated(filter(page));
    await person(page, "Miele").click();
    await expect(page.getByText("Settimana libera, per Miele")).toBeVisible();
    await expect(
      page.getByText("Nessun impegno per Miele. Gli altri hanno 14 impegni."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Aggiungi un impegno" }),
    ).toBeVisible();
  });
});

// ------------------------------------------------------- telefono e computer

test.describe("telefono e computer", () => {
  test("CA-38, CA-39: testata senza lente e + accanto alle frecce (telefono)", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(!isMobile(page), "Solo telefono (390 px)");
    await openWeek(page, baseURL, week);
    for (const path of [PATH, "/calendario/giorno", "/calendario/mese"]) {
      if (path !== PATH) await reopen(page, path);
      const header = page.getByTestId("testata");
      await expect(
        header.getByText("Calendario", { exact: true }),
      ).toBeVisible();
      await expect(header.getByRole("link", { name: "Cerca" })).toBeVisible();
      await expect(
        header.getByRole("link", { name: "Notifiche" }),
      ).toBeVisible();
      await expect(header.getByRole("group")).toHaveCount(0);
    }
    await reopen(page, PATH);
    await waitHydrated(filter(page));
    const plus = page
      .getByRole("main")
      .getByRole("link", { name: "Nuovo impegno" });
    await expect(plus).toHaveClass(/btn-icona--pieno/);
    await plus.click();
    await expect(page).toHaveURL(/\/aggiungi$/);
    await page.goBack();
    await expect(page).toHaveURL(
      new RegExp(`/calendario\\?settimana=${WEEK}$`),
    );
  });

  test("CA-9: con nove persone la riga scorre e la pagina no (telefono)", async ({
    page,
    baseURL,
  }) => {
    test.skip(!isMobile(page), "Solo telefono (390 px)");
    const nine: MemberSpec[] = [
      { name: "Marco", kind: "adult", color: "pomodoro", account: true },
      ...[
        "Laura",
        "Sofia",
        "Tommaso",
        "Anna",
        "Luca",
        "Elena",
        "Paolo",
        "Rita",
      ].map((name, index): MemberSpec => ({
        name,
        kind: index === 0 ? "adult" : "child",
        color: (
          [
            "glicine",
            "salvia",
            "cobalto",
            "zafferano",
            "lampone",
            "ceruleo",
            "peonia",
            "basilico",
          ] as const
        )[index]!,
      })),
    ];
    const { nest, cleanup } = await buildNest("Casa Nove", nine);
    try {
      await createEvent(nest, "Marco", {
        title: "Cena",
        day: day(9),
        from: "20:00",
        to: "21:00",
      });
      await openWeek(page, baseURL, nest);
      const group = filter(page);
      const scrolls = await group.evaluate(
        (node) => node.scrollWidth > node.clientWidth,
      );
      expect(scrolls).toBe(true);
      const page_ = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(page_).toBe(true);
      await person(page, "Tutti").focus();
      for (let i = 0; i < 9; i += 1) await page.keyboard.press("Tab");
      await expect(person(page, "Rita")).toBeFocused();
    } finally {
      await cleanup();
    }
  });

  // A4c (#671) replaced the old CA-34: on the computer the lens chooses the
  // view, lanes for «Nest», the grid with the hours for «Io».
  test("A4c: da computer «Nest» ha le corsie, «Io» le ore, il pannello e il messaggio", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(isMobile(page), "Solo computer (1280 px)");
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, baseURL, week, {
      who: "Marco",
      path: PATH,
      now: NOW,
      lens: "nest",
      // The clock keeps running: the window needs it to close.
      pause: false,
    });
    const main = page.getByRole("main");
    await expect(page.getByTestId("barra-laterale")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Vedi a corsie" }),
    ).toHaveCount(0);
    // «Nest»: the lanes, one row for each person.
    const table = main.getByRole("table");
    await expect(table.getByRole("row", { name: /^Miele/ })).toBeVisible();
    await expect(table.getByRole("row", { name: /^Laura/ })).toContainText(
      "Porta · Scuola",
    );
    await expect(main).not.toContainText("Regalo per Marco");
    await expect(main).toContainText("Mercoledì dalle 18:30, giovedì dalle");

    // «Io»: the hours, only what concerns me.
    await page
      .getByTestId("barra-laterale")
      .getByRole("button", { name: /Io$/ })
      .click();
    const grid = page.getByTestId("settimana-ore");
    await expect(grid).toBeVisible();
    for (const title of [
      "Spesa grande",
      "Riunione di progetto",
      "Commercialista",
      "Riprendi",
      "Porti",
      "Liberi insieme",
      "Giornata al mare",
    ]) {
      await expect(grid).toContainText(title);
    }
    for (const title of ["Corso di inglese", "Pranzo con Chiara", "Danza"]) {
      await expect(grid).not.toContainText(title);
    }

    // The panel opens in place; Esc closes it and the block has the focus.
    const block = grid.getByRole("link", { name: /Riunione di progetto/ });
    await block.click();
    await expect(page).toHaveURL(/impegno=/);
    await expect(block).toHaveAttribute("aria-current", "true");
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/impegno=/);
    await expect(block).toBeFocused();

    // «Manda la settimana» is a window: the address does not change.
    const address = page.url();
    await page.getByRole("button", { name: "Manda la settimana" }).click();
    const window_ = page.getByRole("dialog", {
      name: "Il messaggio della settimana",
    });
    await expect(window_.getByTestId("messaggio-testo")).toContainText(
      "danza Sofia",
    );
    expect(page.url()).toBe(address);
    // Today is Wednesday the 9th: the weeks offered start on Monday, and
    // the open one, which is this one, appears once.
    await window_
      .getByRole("button", { name: "Cambia quale settimana" })
      .click();
    await expect(
      window_
        .getByRole("menu", { name: "Quale settimana" })
        .getByRole("menuitemradio"),
    ).toHaveText([
      "Questa settimana, 7 – 13 giugno",
      "La prossima, 14 – 20 giugno",
    ]);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(window_).toHaveCount(0);

    // → goes to the next week.
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(`settimana=${NEXT_WEEK}`));
  });

  test("A4c: i passaggi si chiedono dal primo all'ultimo giorno mostrato", async ({
    page,
    baseURL,
    week,
  }) => {
    test.skip(isMobile(page), "Solo computer (1280 px)");
    await page.setViewportSize({ width: 1280, height: 800 });
    const asked = page.waitForRequest(/\/rpc\/list_rides/);
    await open(page, baseURL, week, { who: "Marco", path: PATH, now: NOW });
    expect((await asked).postDataJSON()).toEqual({
      p_from: WEEK,
      p_to: "2021-06-13",
    });
  });

  test("CA-36: dalla tastiera si sceglie, si cambia modo, si apre un giorno passato", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await person(page, "Laura").focus();
    await page.keyboard.press("Space");
    await expect(description(page)).toHaveText("Solo Laura, in elenco");
    const lanes = page.getByRole("button", { name: "Vedi a corsie" });
    await lanes.focus();
    await page.keyboard.press("Enter");
    await expect(description(page)).toHaveText("Solo Laura, a corsie");
    await page.getByRole("button", { name: "Vedi l'elenco" }).focus();
    await page.keyboard.press("Enter");
    const monday = page.getByRole("button", { name: /Lunedì 7/ });
    await monday.focus();
    await page.keyboard.press("Enter");
    await expect(monday).toHaveAttribute("aria-expanded", "true");
    const send = page.getByRole("link", { name: "Manda la settimana" });
    await send.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/calendario\/messaggio/);
  });
});

// ------------------------------------------------- CA-40: guscio del messaggio

test.describe("guscio di /calendario/messaggio (CA-40)", () => {
  const MESSAGE = `/calendario/messaggio?settimana=${WEEK}`;
  const back = (page: Page) =>
    page
      .getByRole("link", { name: "Indietro", exact: true })
      .filter({ visible: true });

  test("CA-40: in una scheda nuova «Indietro» porta a /calendario", async ({
    page,
    baseURL,
    week,
  }) => {
    // The clock keeps running: the router goes back with a transition.
    await openWeek(page, baseURL, week, {
      path: MESSAGE,
      settle: false,
      pause: false,
    });
    // A tab opened straight on the message: no page of the app before it.
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Il messaggio della settimana",
      }),
    ).toBeVisible();
    await expect(back(page)).toHaveCount(1);
    await waitHydrated(page.getByRole("button", { name: "Copia" }));
    await back(page).click();
    await expect(page).toHaveURL(/\/calendario$/);
    // The calendar of today (the week of the clock), with its filter.
    await expect(filter(page)).toBeVisible();
  });

  test("CA-40: arrivati da /calendario?settimana=<lunedì>, «Indietro» lo riporta lì", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week, { pause: false });
    await page.getByRole("link", { name: "Manda la settimana" }).click();
    await expect(page).toHaveURL(new RegExp(`messaggio\\?settimana=${WEEK}$`));
    await waitHydrated(page.getByRole("button", { name: "Copia" }));
    await back(page).click();
    await expect(page).toHaveURL(
      new RegExp(`/calendario\\?settimana=${WEEK}$`),
    );
  });

  test("CA-40: a 390 px niente barra in basso; da 900 px freccia, titolo, niente «Nuovo impegno», Calendario attivo", async ({
    page,
    baseURL,
    week,
  }) => {
    // This one looks at the bar of the computer: a full window.
    if (!isMobile(page)) {
      await page.setViewportSize({ width: 1280, height: 800 });
    }
    await openWeek(page, baseURL, week, {
      path: MESSAGE,
      settle: false,
      pause: false,
    });
    await expect(back(page)).toHaveCount(1);
    await expect(page.getByTestId("barra-basso")).toBeHidden();
    if (isMobile(page)) {
      await expect(page.getByTestId("barra-laterale")).toBeHidden();
      return;
    }
    const bar = page.getByTestId("barra-alto");
    await expect(bar.getByRole("link", { name: "Indietro" })).toBeVisible();
    await expect(bar.getByText("Calendario", { exact: true })).toBeVisible();
    await expect(bar.getByRole("link", { name: "Nuovo impegno" })).toHaveCount(
      0,
    );
    await expect(
      page
        .getByTestId("barra-laterale")
        .getByRole("link", { name: "Calendario", exact: true }),
    ).toHaveAttribute("aria-current", "true");
  });
});

// ---------------------------------------------------------------- fuso orario

test.describe("fuso orario", () => {
  test.use({ timezoneId: "America/New_York" });

  test("regola 4: con il browser a New York giorni, «adesso», fasce e «Liberi insieme» restano all'ora di Roma", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await expect(
      page.getByRole("heading", { level: 1, name: "7 – 13 giugno" }),
    ).toBeVisible();
    const heads = (
      await page.locator(".giorno-settimana__testa").allTextContents()
    ).map((text) => text.replace(/\s+/g, " ").trim());
    expect(heads[2]).toBe("Mercoledì 9 oggi, resta 1 impegno");
    const wednesday = dayBox(page, day(9));
    await expect(
      wednesday.getByRole("separator", { name: "Adesso, 15:52" }),
    ).toBeVisible();
    await expect(
      wednesday.getByRole("link", { name: /Nuoto Sofia/ }),
    ).toContainText("17:00");
    await expect(wednesday.locator(".riga-impegno--insieme")).toContainText(
      "18:30",
    );
    // The lanes: the bands are those of Rome.
    await page.getByRole("button", { name: "Vedi a corsie" }).click();
    const cell = (row: number, column: number) =>
      page
        .getByRole("table")
        .locator("tbody tr")
        .nth(row)
        .locator("td")
        .nth(column)
        .textContent()
        .then((text) => text?.trim());
    expect(await cell(0, 2)).toBe("mattina, pomeriggio"); // Marco, mercoledì
    expect(await cell(6, 2)).toBe("la sera"); // Liberi insieme, mercoledì
    expect(await cell(4, 5)).toBe("mattina"); // Biscotto, sabato
  });
});

// ----------------------------------------------------------------- isolamento

test("CA-37: Paolo del Nest B vede solo il suo", async ({ page, baseURL }) => {
  const { nest, cleanup } = await buildNest("Casa Verdi", [
    { name: "Paolo", kind: "adult", color: "pomodoro", account: true },
  ]);
  try {
    await createEvent(nest, "Paolo", {
      title: "Riunione condominio",
      day: day(9),
      from: "20:00",
      to: "21:00",
    });
    const network = watchNetwork(page);
    await open(page, baseURL, nest, { who: "Paolo", path: PATH, now: NOW });
    await waitHydrated(filter(page));
    const names = await filter(page)
      .getByRole("button")
      .evaluateAll((buttons) =>
        buttons.map(
          (button) =>
            button.getAttribute("aria-label") ??
            button.textContent?.trim() ??
            "",
        ),
      );
    expect(names).toEqual(["Tutti", "Paolo"]);
    await expect(page.getByText("Riunione condominio")).toBeVisible();
    await reopen(page, `/calendario/messaggio?settimana=${WEEK}`);
    await expect(page.getByTestId("messaggio-testo")).toContainText(
      "La settimana di Casa Verdi",
    );
    const everything = (await network.bodies()) + (await page.content());
    for (const secret of [
      "Marco",
      "Laura",
      "Sofia",
      "Casa Bianchi",
      "Spesa grande",
    ]) {
      expect(everything, secret).not.toContain(secret);
    }
  } finally {
    await cleanup();
  }
});
