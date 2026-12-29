import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page, Route } from "@playwright/test";
import { eventDialogOf, toastOf } from "../fixtures/aggiungi";
import {
  from,
  person as sheetPerson,
  save,
  title,
  typeTime,
} from "../fixtures/aggiungi-impegno";
import { createEvent } from "../fixtures/calendario";
import { CORS, expect, test, type CasaNest } from "../fixtures/casa";
import {
  CREATE_EVENT,
  installApp,
  queuedEvent,
  readDeposit,
  refuse,
  seedDeposit,
  TITLE,
} from "../fixtures/device-data";
import { columnsOf } from "../fixtures/giorno";
import { cell, daySection, grid as monthGrid } from "../fixtures/mese";
import { expectNoteStyle } from "./second-line";

// #1199, part (a) (PR #1203): the rows «In attesa di connessione» and the
// notice «Senza rete» in Settimana, Giorno and Mese. Oggi is in #1204
// (CA-5, CA-12, CA-13 are not here).
//
// The criteria use Wednesday 17 November 2027, 15:52 in Rome. The tests use
// Wednesday 17 November 2021: same days of the month and of the week, in the
// past so that the sign-in does not look expired (as in fixtures of #671).
// Every test builds its own throwaway Nests (fixtures/casa.ts).
//
// «Without network» is: page read with the network, then `setOffline(true)`;
// the entry of the queue is written after that, so that it is never sent.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const NOW = new Date("2021-11-17T14:52:00Z");
const WED = "2021-11-17";
const THU = "2021-11-18";
const WEEK = `/calendario?settimana=2021-11-15`;
const DAY = `/calendario/giorno?giorno=${THU}`;
const MONTH = `/calendario/mese?mese=2021-11`;

const WAITING = "In attesa di connessione";
const WITH_QUEUE =
  "Senza rete. Quello che aggiungi resta sul telefono e parte appena torna.";
const NO_QUEUE = "Senza rete. Per aggiungere aspetta che torni.";
const RED = /Non riusciamo ad aggiornare il calendario|Il mese non si aggiorna/;
const RED_AT_1552 =
  "Non riusciamo ad aggiornare il calendario. Vedi gli impegni salvati alle 15:52.";
const ROW_NAME = `16:00, ${TITLE}, ${WAITING}`;
const SENT = `Salvato: «${TITLE}».`;
const READ_EVENTS = "**/rest/v1/rpc/list_calendar_events*";

function phoneOnly() {
  test.beforeEach(({}, info) => {
    test.skip(
      info.project.name !== "mobile",
      "Forma del telefono (390 x 844): l'avviso «Senza rete» c'è solo lì",
    );
  });
}

function computerOnly() {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "Computer (1280 x 800)");
  });
}

// ------------------------------------------------------------------ helpers

const ready = async (page: Page) => {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, {
    timeout: 20_000,
  });
};

/**
 * Opens a page of the calendar as Marco, installed unless said otherwise, and
 * waits until the frame of the app knows who the queue belongs to (it then
 * says `offline-queue-changed`). The clock is stopped at 15:52.
 */
async function openCalendar(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  path: string,
  options: { installed?: boolean; shared?: boolean } = {},
) {
  const { installed = true, shared = false } = options;
  await page.clock.install({ time: new Date(NOW.getTime() - 120_000) });
  await page.addInitScript(() => {
    window.addEventListener("offline-queue-changed", () => {
      (window as unknown as { __known: boolean }).__known = true;
    });
  });
  if (installed) await installApp(page);
  await nest.signIn(page, baseURL, "Marco");
  if (shared) {
    await page.context().addCookies([
      {
        name: "fn-telefono-condiviso",
        value: "1",
        url: baseURL as string,
      },
    ]);
  }
  await page.goto(path);
  await ready(page);
  if (installed && !shared) {
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __known?: boolean }).__known === true,
        ),
      )
      .toBe(true);
  }
  await page.clock.pauseAt(NOW);
}

const offline = (page: Page) => page.context().setOffline(true);
const online = (page: Page) => page.context().setOffline(false);

type Waiting = {
  title?: string;
  day?: string;
  /** "HH:MM" in Rome (CET, UTC+1 in November) */
  from?: string;
  to?: string;
  /** Names of the people; Tommaso by default */
  who?: string[];
  meId?: string;
  householdId?: string;
  extra?: Record<string, unknown>;
};

const instant = (day: string, time: string) =>
  new Date(`${day}T${time}:00+01:00`).toISOString();

/** An entry of the queue written by Marco («Dentista Tommaso», Thu 16–17). */
function entry(nest: CasaNest, spec: Waiting = {}) {
  const base = queuedEvent({
    householdId: spec.householdId ?? nest.householdId,
    meId: spec.meId ?? nest.members.Marco!,
    createdAt: NOW,
    title: spec.title,
  });
  const day = spec.day ?? THU;
  return {
    ...base,
    params: {
      ...base.params,
      p_starts_at: instant(day, spec.from ?? "16:00"),
      p_ends_at: instant(day, spec.to ?? "17:00"),
      p_member_ids: (spec.who ?? ["Tommaso"]).map(
        (name) => nest.members[name]!,
      ),
      ...spec.extra,
    },
  };
}

/** Writes the entries with raw `indexedDB` and says the queue changed. */
async function queue(page: Page, ...entries: unknown[]) {
  await seedDeposit(page, { queue: entries });
  await page.evaluate(() =>
    window.dispatchEvent(new Event("offline-queue-changed")),
  );
}

const saved = (
  nest: CasaNest,
  eventTitle: string,
  day: string,
  start: string,
  end: string,
  who = "Marco",
) =>
  createEvent(nest, "Marco", {
    title: eventTitle,
    day,
    from: start,
    to: end,
    participants: [who],
  });

const notice = (page: Page, text: string) =>
  page.getByRole("status").filter({ hasText: text });
const waitingRow = (page: Page, name = ROW_NAME) =>
  page.getByRole("group", { name, exact: true });
const thursday = (page: Page) => page.getByTestId(`giorno-${THU}`);
const dayBlocks = (page: Page, text = TITLE) =>
  page.locator(".blocco-orario").filter({ hasText: text });
const chi = (page: Page, name: string) =>
  page
    .getByRole("group", { name: "Chi vedi" })
    .getByRole("button", { name, exact: true });

async function top(target: Locator) {
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  return box!.y;
}

/** «Nuovo impegno» of Thursday: «Dentista Tommaso», 16:00, for Tommaso. */
async function addOffline(page: Page) {
  await expect(async () => {
    await page.evaluate(
      (href) =>
        (
          window as unknown as {
            next: { router: { push: (to: string) => void } };
          }
        ).next.router.push(href),
      `/aggiungi?giorno=${THU}`,
    );
    await expect(eventDialogOf(page)).toBeVisible({ timeout: 3_000 });
  }).toPass();
  await expect(sheetPerson(page, "Marco")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await title(page).fill(TITLE);
  await typeTime(from(page), "16:00");
  await sheetPerson(page, "Tommaso").click();
  await sheetPerson(page, "Marco").click();
  await expect(sheetPerson(page, "Tommaso")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(sheetPerson(page, "Marco")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await offline(page);
  await save(page).click();
  await expect(toastOf(page)).toContainText("Salvato sul telefono");
  // The clock is stopped and the sheet leaves on a timer.
  await page.clock.runFor(1_000);
  await expect(eventDialogOf(page)).toBeHidden();
}

async function eventTitles(nest: CasaNest) {
  const { data, error } = await nest.users
    .Marco!.admin.from("events")
    .select("title")
    .eq("household_id", nest.householdId);
  if (error) throw new Error("Lettura degli impegni di prova fallita");
  return (data ?? []).map((row) => row.title as string);
}

/** Holds every `list_calendar_events` until `release()`. */
async function holdEventReads(page: Page) {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = 0;
  await page.route(READ_EVENTS, async (route: Route) => {
    if (route.request().method() !== "OPTIONS") {
      held += 1;
      await gate;
    }
    await route.continue();
  });
  return { release, held: () => held };
}

/**
 * From now on, at every change of the DOM, notes how many blocks carry the
 * title and how many times the announcement was written.
 */
async function watchBlocks(page: Page) {
  await page.evaluate(
    ({ text, message }) => {
      const seen = { counts: [] as number[], announcements: 0 };
      (window as unknown as { __seen: typeof seen }).__seen = seen;
      const count = () =>
        [...document.querySelectorAll(".blocco-orario")].filter((block) =>
          block.textContent?.includes(text),
        ).length;
      seen.counts.push(count());
      new MutationObserver((records) => {
        seen.counts.push(count());
        for (const record of records) {
          for (const node of record.addedNodes) {
            const parent = (record.target as Element).closest?.(
              '[aria-live="polite"]',
            );
            if (parent && node.textContent === message) {
              seen.announcements += 1;
            }
          }
        }
      }).observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    },
    { text: TITLE, message: SENT },
  );
}

const seenBy = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          __seen: { counts: number[]; announcements: number };
        }
      ).__seen,
  );

// ---------------------------------------------------- notice «Senza rete»

test.describe("avviso «Senza rete» (telefono)", () => {
  phoneOnly();

  for (const [page_, path, below] of [
    [
      "Settimana",
      WEEK,
      (page: Page) => page.getByTestId(`giorno-${THU}`),
    ] as const,
    [
      "Giorno",
      DAY,
      (page: Page) => page.locator("a.blocco-orario").first(),
    ] as const,
    ["Mese", MONTH, (page: Page) => monthGrid(page)] as const,
  ]) {
    test(`CA-1: ${page_} letto in rete, la rete cade: avviso calmo sopra le righe, niente rosso né «Riprova»`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await saved(casa, "Spesa grande", THU, "10:00", "11:00");
      await openCalendar(page, baseURL, casa, path);
      // The page reads again when the network goes: wait for that reading to
      // be over, failed or (Chromium may let it through) answered.
      const reread = page.waitForEvent("request", (request) =>
        request.url().includes("list_calendar_events"),
      );
      await offline(page);
      const calm = notice(page, WITH_QUEUE);
      await expect(calm).toBeVisible({ timeout: 2_000 });
      await expect(calm).toHaveText(WITH_QUEUE);
      await (await reread).response();
      expect(await top(calm)).toBeLessThan(await top(below(page)));
      await expect(calm.getByRole("button")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Riprova" })).toHaveCount(
        0,
      );
      await expect(page.getByText(RED)).toHaveCount(0);
      await expect(
        page.getByRole("alert").filter({ hasText: /\S/ }),
      ).toHaveCount(0);
    });
  }

  test("CA-2: Giorno, la rete torna e la lettura riesce: l'avviso va via e non ne compaiono d'errore", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, DAY);
    await offline(page);
    await expect(notice(page, "Senza rete.")).toBeVisible();
    const read = page.waitForResponse(
      (response) =>
        response.url().includes("list_calendar_events") &&
        response.request().method() === "POST" &&
        response.ok(),
    );
    await online(page);
    await read;
    await expect(page.getByText(/Senza rete/)).toHaveCount(0);
    await expect(page.getByText(RED)).toHaveCount(0);
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(
      0,
    );
  });

  test("CA-3: con la rete, un 500 alla rilettura del Giorno resta l'avviso rosso con «Riprova»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, DAY);
    // A reading at 15:52, seen on screen by what it brings.
    await saved(casa, "Spesa grande", THU, "10:00", "11:00");
    await page.evaluate(() =>
      window.dispatchEvent(new Event("familynest:events-changed")),
    );
    await expect(dayBlocks(page, "Spesa grande")).toHaveCount(1);
    await page.route(READ_EVENTS, async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: CORS });
        return;
      }
      await refuse(route, 500, "XX000");
    });
    await page.evaluate(() =>
      window.dispatchEvent(new Event("familynest:events-changed")),
    );
    await expect(page.getByText(RED_AT_1552)).toBeVisible();
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    await expect(page.getByText(/Senza rete/)).toHaveCount(0);
    // What waits is shown under the red notice too.
    await queue(page, entry(casa));
    await expect(dayBlocks(page)).toContainText(WAITING);
    await expect(page.getByText(RED_AT_1552)).toBeVisible();
  });

  for (const shared of [false, true]) {
    const where = shared ? "telefono condiviso" : "scheda del browser";
    test(`CA-4: ${where}: «per aggiungere aspetta che torni», senza promettere la coda`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await openCalendar(page, baseURL, casa, WEEK, {
        installed: shared,
        shared,
      });
      await offline(page);
      await expect(notice(page, NO_QUEUE)).toHaveText(NO_QUEUE);
      await expect(page.getByText("Quello che aggiungi")).toHaveCount(0);
    });
  }
});

test.describe("avviso sul computer", () => {
  computerOnly();

  test("CA-6: Settimana a 1280 x 800 senza rete: l'avviso di 671 §9 con «Riprova», non quello del telefono", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, WEEK);
    await offline(page);
    await expect(page.getByText(RED)).toBeVisible();
    await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
    // For Marco: on the computer the lens opens on «Io».
    await queue(page, entry(casa, { who: ["Marco"] }));
    await expect(dayBlocks(page)).toHaveCount(1);
    await expect(page.getByText(/Quello che aggiungi/)).toHaveCount(0);
  });
});

// ------------------------------------------------------------ waiting rows

test.describe("righe in attesa (telefono)", () => {
  phoneOnly();

  test("CA-7, CA-22: scritto senza rete, è un blocco del Giorno nella colonna di Tommaso, con l'avviso calmo; il titolo resta sul telefono", async ({
    page,
    baseURL,
    casa,
  }) => {
    const logs: string[] = [];
    page.on("console", (message) => logs.push(message.text()));
    const sentOffline: string[] = [];
    let counting = false;
    page.on("request", (request) => {
      if (counting && request.url().includes("/rest/v1/")) {
        sentOffline.push(
          `${decodeURIComponent(request.url())}\n${request.postData() ?? ""}`,
        );
      }
    });
    await openCalendar(page, baseURL, casa, DAY);
    page.on("request", (request) => {
      if (request.url().includes("find_event_conflicts")) counting = true;
    });
    await addOffline(page);
    counting = true;

    const block = dayBlocks(page);
    await expect(block).toHaveCount(1);
    await expect(block).toContainText(TITLE);
    await expect(block).toContainText(WAITING);
    await expect(notice(page, WITH_QUEUE)).toBeVisible();
    // Two people chosen: the day in columns, and the block is in Tommaso's.
    await chi(page, "Marco").click();
    await chi(page, "Tommaso").click();
    await expect(page.getByTestId("testa-colonna")).toHaveCount(2);
    await expect(block).toContainText(WAITING);
    await expect.poll(() => columnsOf(page, block)).toEqual(["Tommaso"]);
    await expect(page.getByText(RED)).toHaveCount(0);

    // CA-22, after CA-7: address, storages, cookies, console and requests.
    const elsewhere = await page.evaluate(() =>
      [
        decodeURIComponent(location.href),
        JSON.stringify(localStorage),
        JSON.stringify(sessionStorage),
        decodeURIComponent(document.cookie),
      ].join("\n"),
    );
    expect(elsewhere).not.toContain(TITLE);
    expect(logs.join("\n")).not.toContain(TITLE);
    expect(sentOffline.join("\n")).not.toContain(TITLE);
  });

  test("CA-8: Giorno vuoto: senza voce «tutta libera», con la voce il blocco in attesa", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, DAY);
    await offline(page);
    const free = page.getByRole("heading", {
      name: "Una giornata tutta libera",
    });
    await expect(free).toBeVisible();
    await queue(page, entry(casa));
    await expect(dayBlocks(page)).toContainText(WAITING);
    await expect(free).toHaveCount(0);
  });

  test("CA-8: Settimana vuota: senza voce «tutta libera», con la voce la riga in attesa", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, WEEK);
    await offline(page);
    const free = page.getByRole("heading", {
      name: "Una settimana tutta libera",
    });
    await expect(free).toBeVisible();
    await queue(page, entry(casa));
    await expect(waitingRow(page)).toContainText(WAITING);
    await expect(free).toHaveCount(0);
  });

  test("CA-9, CA-22: la riga sta nel giovedì, in ordine d'ora (dopo le salvate alla stessa ora), e non si tocca", async ({
    page,
    baseURL,
    casa,
  }) => {
    const logs: string[] = [];
    page.on("console", (message) => logs.push(message.text()));
    await saved(casa, "Spesa grande", THU, "10:00", "11:00");
    await saved(casa, "Ritiro pacco", THU, "16:00", "16:30");
    await saved(casa, "Corso di inglese", THU, "18:00", "19:00", "Laura");
    await openCalendar(page, baseURL, casa, WEEK);
    await offline(page);
    const sentOffline: string[] = [];
    page.on("request", (request) =>
      sentOffline.push(
        `${decodeURIComponent(request.url())}\n${request.postData() ?? ""}`,
      ),
    );
    await queue(page, entry(casa));

    const row = thursday(page).getByRole("group", {
      name: ROW_NAME,
      exact: true,
    });
    await expect(row).toContainText("16:00");
    await expect(row).toContainText(TITLE);
    await expect(row).toContainText(WAITING);
    // The rows of the events: «Liberi insieme» closes the day on its own.
    const events = thursday(page)
      .locator(".riga-impegno")
      .filter({ hasNotText: "Liberi insieme" });
    await expect(events.locator(".riga-impegno__titolo")).toHaveText([
      "Spesa grande",
      "Ritiro pacco",
      TITLE,
      "Corso di inglese",
    ]);
    await expect(events.locator(".riga-impegno__ora")).toHaveText([
      "10:00",
      "16:00",
      "16:00",
      "18:00",
    ]);
    await expect(row.locator("a, button, [tabindex]")).toHaveCount(0);
    expect(
      await row.evaluate((element) => ({
        tag: element.tagName,
        tab: element.getAttribute("tabindex"),
        inLink: element.closest("a, button") !== null,
      })),
    ).toEqual({ tag: "DIV", tab: null, inLink: false });

    const elsewhere = await page.evaluate(() =>
      [
        decodeURIComponent(location.href),
        JSON.stringify(localStorage),
        JSON.stringify(sessionStorage),
        decodeURIComponent(document.cookie),
      ].join("\n"),
    );
    expect(elsewhere).not.toContain(TITLE);
    expect(logs.join("\n")).not.toContain(TITLE);
    expect(sentOffline.join("\n")).not.toContain(TITLE);
  });

  test("CA-10: il filtro «Chi vedi» vale anche per la riga in attesa", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saved(casa, "Corso di inglese", THU, "18:00", "19:00", "Laura");
    await openCalendar(page, baseURL, casa, WEEK);
    await offline(page);
    await queue(page, entry(casa));
    await expect(waitingRow(page)).toBeVisible();
    await chi(page, "Laura").click();
    await expect(chi(page, "Laura")).toHaveAttribute("aria-pressed", "true");
    await expect(thursday(page).getByText("Corso di inglese")).toBeVisible();
    await expect(waitingRow(page)).toHaveCount(0);
    await chi(page, "Tommaso").click();
    await expect(waitingRow(page)).toBeVisible();
  });

  test("CA-11: Mese: la voce dà il punto alla cella vuota e la riga nel giorno scelto", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, MONTH);
    await offline(page);
    const day = cell(page, THU);
    await expect(day).toHaveAccessibleName(/nessun impegno/);
    await expect(day.locator(".griglia-mese__punto")).toHaveCount(0);
    await queue(page, entry(casa));
    await expect(day.locator(".griglia-mese__punto")).toHaveCount(1);
    await expect(day).not.toHaveAccessibleName(/nessun impegno/);
    await day.click();
    await expect(
      daySection(page).getByRole("group", { name: ROW_NAME, exact: true }),
    ).toContainText(WAITING);
  });

  test("CA-14: una voce che si ripete compare solo il giorno in cui è stata scritta", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, WEEK);
    const next = page.getByRole("button", { name: "Settimana successiva" });
    const previous = page.getByRole("button", { name: "Settimana precedente" });
    const nextThursday = page.getByTestId("giorno-2021-11-25");
    const free = page.getByRole("heading", {
      name: "Una settimana tutta libera",
    });
    // Both weeks read while there is network.
    await next.click();
    await expect(page).toHaveURL(/settimana=2021-11-22/);
    await ready(page);
    await expect(free).toBeVisible();
    await previous.click();
    await expect(page).toHaveURL(/settimana=2021-11-15/);
    await ready(page);
    await offline(page);
    await queue(
      page,
      entry(casa, {
        extra: { p_recurrence: "weekly", p_recurrence_weekdays: [4] },
      }),
    );
    await expect(thursday(page).getByText(WAITING)).toBeVisible();
    await next.click();
    await expect(page).toHaveURL(/settimana=2021-11-22/);
    await expect(free).toBeVisible();
    await expect(nextThursday.getByText(TITLE)).toHaveCount(0);
    await expect(page.getByText(WAITING)).toHaveCount(0);
  });

  test("CA-15: la voce sovrapposta non entra in «Alla stessa ora» né nel punto rosso", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saved(casa, "Logopedista", THU, "16:00", "17:00", "Tommaso");
    // The positive control: two saved ones that overlap, the day after.
    await saved(casa, "Judo", "2021-11-19", "16:00", "17:00", "Tommaso");
    await saved(casa, "Musica", "2021-11-19", "16:00", "17:00", "Tommaso");
    await openCalendar(page, baseURL, casa, MONTH);
    await offline(page);
    await queue(page, entry(casa));
    const day = cell(page, THU);
    await expect(day).toHaveAccessibleName(/2 impegni/);
    await expect(day).not.toHaveAccessibleName(/alla stessa ora/i);
    await expect(day.locator(".griglia-mese__stessa-ora")).toHaveCount(0);
    await expect(
      cell(page, "2021-11-19").locator(".griglia-mese__stessa-ora"),
    ).toHaveCount(1);
    await day.click();
    await expect(daySection(page).getByText(WAITING)).toBeVisible();
    await expect(daySection(page).getByText(/alla stessa ora/i)).toHaveCount(0);
  });

  test("CA-15: Giorno: niente «Alla stessa ora» per la voce", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saved(casa, "Logopedista", THU, "16:00", "17:00", "Tommaso");
    await openCalendar(page, baseURL, casa, DAY);
    await offline(page);
    await queue(page, entry(casa));
    await expect(dayBlocks(page)).toContainText(WAITING);
    await expect(dayBlocks(page, "Logopedista")).toHaveCount(1);
    await expect(
      page.locator("main").getByText(/alla stessa ora/i),
    ).toHaveCount(0);
    await expect(
      page.locator('main [aria-label*="alla stessa ora" i]'),
    ).toHaveCount(0);
  });

  test("CA-16, CA-17: con la rilettura trattenuta c'è sempre una sola riga; poi il link vero e un solo annuncio", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, DAY);
    await addOffline(page);
    await expect(dayBlocks(page)).toHaveCount(1);
    await expect(dayBlocks(page)).toContainText(WAITING);

    const reads = await holdEventReads(page);
    try {
      await watchBlocks(page);
      const created = page.waitForResponse(
        (response) =>
          response.url().includes("/rest/v1/rpc/create_event") &&
          response.request().method() === "POST" &&
          response.ok(),
      );
      await online(page);
      await created;
      await expect
        .poll(async () => (await readDeposit(page)).queue)
        .toEqual([]);
      // The entry has left the queue, the reading of the page has not come.
      await expect.poll(async () => (await seenBy(page)).announcements).toBe(1);
      expect(reads.held()).toBeGreaterThan(0);
      await expect(dayBlocks(page)).toHaveCount(1);
      await expect(dayBlocks(page)).toContainText(WAITING);
      await expect(page.locator("a.blocco-orario")).toHaveCount(0);

      reads.release();
      const link = page.locator("a.blocco-orario").filter({ hasText: TITLE });
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute("href", /^\/impegni\/[0-9a-f-]{36}/);
      await expect(dayBlocks(page)).toHaveCount(1);
      await expect(page.getByText(WAITING)).toHaveCount(0);

      const seen = await seenBy(page);
      expect([...new Set(seen.counts)]).toEqual([1]);
      // CA-17: said once, in a hidden polite region.
      expect(seen.announcements).toBe(1);
      const region = page
        .locator('[aria-live="polite"]')
        .filter({ hasText: SENT });
      await expect(region).toHaveCount(1);
      await expect(region).toHaveClass(/visivamente-nascosto/);
      await expect(page.getByText(SENT, { exact: true })).toHaveCount(1);
      expect(await eventTitles(casa)).toEqual([TITLE]);
    } finally {
      reads.release();
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("CA-18: «Annulla» nel toast toglie il blocco e dice «Tolto.»", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, DAY);
    await addOffline(page);
    await expect(dayBlocks(page)).toContainText(WAITING);
    await toastOf(page).getByRole("button", { name: "Annulla" }).click();
    await expect(dayBlocks(page)).toHaveCount(0);
    expect((await readDeposit(page)).queue).toEqual([]);
    await expect(page.getByText("Tolto.", { exact: true })).toBeVisible();
  });

  test("CA-19: il server rifiuta (400, 22023): il blocco va via e lo si dice", async ({
    page,
    baseURL,
    casa,
  }) => {
    await openCalendar(page, baseURL, casa, DAY);
    await addOffline(page);
    await expect(dayBlocks(page)).toContainText(WAITING);
    await page.route(CREATE_EVENT, (route) => refuse(route, 400, "22023"));
    await online(page);
    await expect(
      page.getByText(
        `Non riusciamo a salvare «${TITLE}». Riscrivilo da Aggiungi.`,
      ),
    ).toBeVisible();
    await expect(dayBlocks(page)).toHaveCount(0);
    await expect(page.getByText(WAITING)).toHaveCount(0);
    expect(await eventTitles(casa)).toEqual([]);
  });
});

// ----------------------------------------- #1217: the second line in «nota»

test.describe("stile della riga in attesa (#1217, telefono)", () => {
  phoneOnly();

  const SWIM_SECOND = "La porta Laura, la riprendi tu";

  for (const [page_, path] of [
    ["Settimana", WEEK],
    ["elenco del giorno del Mese", MONTH],
  ] as const) {
    for (const theme of ["chiaro", "scuro"] as const) {
      const code = theme === "chiaro" ? "CA-2" : "CA-2, CA-3";
      test(`${code} (#1217): ${page_}, tema ${theme}: la seconda riga in attesa ha lo stile di quella salvata`, async ({
        page,
        baseURL,
        casa,
      }) => {
        await createEvent(casa, "Marco", {
          title: "Nuoto Sofia",
          day: THU,
          from: "17:00",
          to: "18:30",
          participants: ["Sofia"],
          escort: "Laura",
          pickup: "Marco",
        });
        if (theme === "scuro") {
          await page.emulateMedia({ colorScheme: "dark" });
        }
        await openCalendar(page, baseURL, casa, path);
        await offline(page);
        await queue(page, entry(casa));
        if (path === MONTH) await cell(page, THU).click();
        const day = path === MONTH ? daySection(page) : thursday(page);
        const row = day.getByRole("group", { name: ROW_NAME, exact: true });
        await expect(row).toBeVisible();
        expect(
          await page.evaluate(
            () => window.matchMedia("(prefers-color-scheme: dark)").matches,
          ),
        ).toBe(theme === "scuro");
        await expectNoteStyle(
          page,
          row.getByText(WAITING, { exact: true }),
          day.getByText(SWIM_SECOND, { exact: true }),
        );
      });
    }
  }
});

// ------------------------------------------------------- computer, waiting

test.describe("blocchi in attesa sul computer", () => {
  computerOnly();

  test("CA-9, CA-15: ora e titolo sempre; la riga in più solo nei blocchi a tutta colonna di almeno 2 ore", async ({
    page,
    baseURL,
    casa,
  }) => {
    await saved(casa, "Logopedista", WED, "09:00", "11:00", "Marco");
    await openCalendar(page, baseURL, casa, WEEK);
    await offline(page);
    const mine = { who: ["Marco"] };
    await queue(
      page,
      entry(casa, { ...mine, title: "Lungo", from: "09:00", to: "11:00" }),
      entry(casa, { ...mine, title: "Corto", from: "12:00", to: "13:00" }),
      entry(casa, { ...mine, title: "Quasi", from: "14:00", to: "15:45" }),
      entry(casa, {
        ...mine,
        title: "Stretto",
        day: WED,
        from: "09:00",
        to: "11:00",
      }),
      entry(casa, {
        ...mine,
        title: "Ferie",
        day: "2021-11-19",
        from: "00:00",
        to: "23:59",
        extra: { p_all_day: true },
      }),
    );

    // The visible part of a block that waits is `.blocco-orario__fermo`.
    const shown = (name: string) =>
      dayBlocks(page, name).locator(".blocco-orario__fermo");
    for (const [name, start, line] of [
      ["Lungo", "9:00", true],
      ["Corto", "12:00", false],
      ["Quasi", "14:00", false],
      ["Stretto", "9:00", false],
    ] as const) {
      await expect(shown(name)).toContainText(start);
      await expect(shown(name)).toContainText(name);
      await expect(shown(name).getByText(WAITING)).toHaveCount(line ? 1 : 0);
      // Always in the name that is read, and never something to touch.
      await expect(dayBlocks(page, name)).toContainText(WAITING);
      await expect(dayBlocks(page, name).locator("a, button")).toHaveCount(0);
      expect(
        await dayBlocks(page, name).evaluate((el) => el.closest("a, button")),
      ).toBeNull();
    }
    const block = (await dayBlocks(page, "Lungo").boundingBox())!;
    const line = (await shown("Lungo").getByText(WAITING).boundingBox())!;
    expect(line.y + line.height).toBeLessThanOrEqual(
      block.y + block.height + 1,
    );
    // All day: shown, static.
    await expect(
      page.locator(".griglia-settimana__intera-voce", { hasText: "Ferie" }),
    ).toContainText(WAITING);
    await expect(page.getByRole("link", { name: /Ferie/ })).toHaveCount(0);
    // CA-15: overlapping a saved one, it is in no «Alla stessa ora».
    await expect(page.locator("a.blocco-orario")).toContainText("Logopedista");
    await expect(
      page.locator("a.blocco-orario").filter({ hasText: "Logopedista" }),
    ).not.toContainText(/alla stessa ora/i);
    await expect(dayBlocks(page, "Stretto")).not.toContainText(
      /alla stessa ora/i,
    );
  });
});

// ------------------------------------------------------ isolation, privacy

test.describe("isolamento", () => {
  for (const [page_, path] of [
    ["Settimana", WEEK],
    ["Giorno", DAY],
    ["Mese", MONTH],
  ] as const) {
    test(`CA-20: ${page_}: le voci di un altro Nest o di un'altra persona non compaiono`, async ({
      page,
      baseURL,
      casa,
      bianchi,
    }) => {
      await openCalendar(page, baseURL, casa, path);
      await offline(page);
      await queue(
        page,
        entry(casa, { title: "Controllo mio", who: ["Marco"] }),
        // Another Nest: its own person, and Marco's id too.
        entry(casa, {
          title: "Riunione B",
          who: ["Marco"],
          householdId: bianchi.householdId,
          meId: bianchi.members.Paolo!,
        }),
        entry(casa, {
          title: "Riunione B bis",
          who: ["Marco"],
          householdId: bianchi.householdId,
        }),
        // Same Nest, written by Laura on this phone.
        entry(casa, {
          title: "Visita Laura",
          who: ["Marco"],
          meId: casa.members.Laura!,
        }),
      );
      if (path === MONTH) {
        await expect(cell(page, THU)).toHaveAccessibleName(/1 impegno/);
        await cell(page, THU).click();
      }
      await expect(page.getByText("Controllo mio").first()).toBeAttached();
      await expect(page.getByText(/Riunione B|Visita Laura/)).toHaveCount(0);
      const dom = await page.content();
      expect(dom).not.toContain("Riunione B");
      expect(dom).not.toContain("Visita Laura");
    });
  }

  for (const shared of [false, true]) {
    const where = shared ? "telefono condiviso" : "scheda del browser";
    test(`CA-21: ${where}: nessuna riga in attesa, anche con una voce nel deposito`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await openCalendar(page, baseURL, casa, WEEK, {
        installed: shared,
        shared,
      });
      await offline(page);
      await queue(page, entry(casa, { who: ["Marco"] }));
      // The page has taken in the loss of the network.
      const phone = (page.viewportSize()?.width ?? 0) < 900;
      await expect(
        phone ? notice(page, NO_QUEUE) : page.getByText(RED),
      ).toBeVisible();
      // A full turn of the database: any reading of the queue is over.
      await readDeposit(page);
      await expect(page.getByText(WAITING)).toHaveCount(0);
      await expect(page.getByText(TITLE)).toHaveCount(0);
    });
  }
});

// --------------------------------------------------- accessibility and texts

test.describe("accessibilità", () => {
  for (const [page_, path] of [
    ["Settimana", WEEK],
    ["Giorno", DAY],
    ["Mese", MONTH],
  ] as const) {
    test(`CA-23: ${page_} con avviso e riga in attesa: niente violazioni gravi`, async ({
      page,
      baseURL,
      casa,
    }) => {
      await openCalendar(page, baseURL, casa, path);
      await offline(page);
      const phone = (page.viewportSize()?.width ?? 0) < 900;
      // On the computer the lens opens on «Io»: the entry is Marco's there.
      await queue(page, entry(casa, phone ? {} : { who: ["Marco"] }));
      if (path === MONTH) await cell(page, THU).click();
      await expect(
        phone ? notice(page, WITH_QUEUE) : page.getByText(RED),
      ).toBeVisible();
      await expect(page.getByText(TITLE).first()).toBeAttached();
      await expect(page.getByText(WAITING).first()).toBeAttached();
      if (phone && path !== DAY) {
        await expect(waitingRow(page)).toHaveAccessibleName(ROW_NAME);
      }
      // The dissolve of the notice is over (a finished one with `fill` stays
      // in the list). Axe needs the clock to run.
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document
                .getAnimations()
                .filter((animation) => animation.playState === "running")
                .length,
          ),
        )
        .toBe(0);
      await page.clock.resume();
      const results = await new AxeBuilder({ page }).analyze();
      expect(
        results.violations.filter((v) =>
          ["serious", "critical"].includes(v.impact ?? ""),
        ),
      ).toEqual([]);
    });
  }
});

test("CA-24: la specifica di Aggiungi ha il testo del toast senza rete di #691", () => {
  const spec = readFileSync("docs/specifiche/535-aggiungi-grafica.md", "utf8");
  const row = spec
    .split("\n")
    .find((line) => /^\|\s*Toast, senza rete\s*\|/.test(line));
  expect(row).toContain(
    "«Salvato sul telefono: parte appena torna la rete.» + «Annulla»",
  );
});
