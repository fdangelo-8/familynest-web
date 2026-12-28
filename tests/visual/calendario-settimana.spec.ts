import { expect, test as base, type Page } from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import { createEvent, type EventSpec } from "../fixtures/calendario";
import { waitHydrated } from "../fixtures/esplora";
import { open } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";
import { shoot } from "./calendario-settimana-helpers";

// Calendario · Settimana 2.0 (#537): one screenshot per state, at 390 and
// 1280 px (projects), in light and dark. The week is 7–13 June 2021 (same days
// of the week as the data of the specification, in the past so that the sign-in
// of the test stays valid); clock stopped at Wednesday 9 June, 15:52 in Rome.
// The references are generated in the CI container (workflow visual-baseline).

const WEEK = "2021-06-07";
const NOW = new Date("2021-06-09T13:52:00Z");
const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
];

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
      title: "Scuola",
      day: day(9),
      from: "8:10",
      to: "12:30",
      participants: ["Sofia", "Tommaso"],
      escort: "Laura",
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

test.use({
  locale: "it-IT",
  timezoneId: "Europe/Rome",
  reducedMotion: "reduce",
});

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(180_000);
});

// These are the references of the phone shape (A4). From 900 px the page is the
// one of the computer (A4c #671): the desktop project stays one pixel under, in
// width, because the full-page shots make the window taller than 600.
test.beforeEach(async ({ page }, info) => {
  if (info.project.name === "desktop") {
    await page.setViewportSize({ width: 899, height: 800 });
  }
});

const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });

async function openWeek(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  options: { path?: string; scheme?: "light" | "dark"; now?: Date } = {},
) {
  await page.emulateMedia({
    colorScheme: options.scheme ?? "light",
    reducedMotion: "reduce",
  });
  await open(page, baseURL, nest, {
    who: "Marco",
    path: options.path ?? `/calendario?settimana=${WEEK}`,
    now: options.now ?? NOW,
  });
  await waitHydrated(filter(page));
}

for (const scheme of ["light", "dark"] as const) {
  const suffix = scheme === "dark" ? "-scuro" : "";

  test.describe(`tema ${scheme}`, () => {
    test(`elenco, tutti${suffix}`, async ({ page, baseURL, week }) => {
      await openWeek(page, baseURL, week, { scheme });
      await expect(page.getByText("Liberi insieme").first()).toBeVisible();
      await shoot(page, `elenco-tutti${suffix}.png`);
    });

    test(`elenco, due persone${suffix}`, async ({ page, baseURL, week }) => {
      await openWeek(page, baseURL, week, { scheme });
      await filter(page)
        .getByRole("button", { name: "Laura", exact: true })
        .click();
      await filter(page)
        .getByRole("button", { name: "Sofia", exact: true })
        .click();
      await shoot(page, `elenco-laura-e-sofia${suffix}.png`);
    });

    test(`corsie${suffix}`, async ({ page, baseURL, week }) => {
      await openWeek(page, baseURL, week, { scheme });
      await page.getByRole("button", { name: "Vedi a corsie" }).click();
      await expect(page.getByRole("table")).toBeVisible();
      await shoot(page, `corsie${suffix}.png`);
    });

    test(`messaggio${suffix}`, async ({ page, baseURL, week }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await open(page, baseURL, week, {
        who: "Marco",
        path: `/calendario/messaggio?settimana=${WEEK}`,
        now: NOW,
      });
      await expect(page.getByTestId("messaggio-testo")).toContainText(
        "La settimana di Casa Bianchi",
      );
      await waitHydrated(page.getByRole("button", { name: "Copia" }));
      await shoot(page, `messaggio${suffix}.png`);
    });
  });
}

test("elenco, giorno passato aperto", async ({ page, baseURL, week }) => {
  await openWeek(page, baseURL, week);
  await page.getByRole("button", { name: /Lunedì 7/ }).click();
  await expect(page.getByText("Spesa grande")).toBeVisible();
  await shoot(page, "elenco-giorno-passato-aperto.png");
});

test("elenco, settimana libera per una persona", async ({
  page,
  baseURL,
  week,
}) => {
  await openWeek(page, baseURL, week);
  await filter(page)
    .getByRole("button", { name: "Biscotto", exact: true })
    .click();
  await expect(page.getByText("Settimana libera, per Biscotto")).toBeVisible();
  await shoot(page, "elenco-settimana-libera.png");
});

test("vuoto", async ({ page, baseURL, week }) => {
  await openWeek(page, baseURL, week, {
    path: "/calendario?settimana=2021-06-21",
  });
  await expect(page.getByText("Una settimana tutta libera")).toBeVisible();
  await shoot(page, "vuoto.png");
});

test("caricamento", async ({ page, baseURL, week }) => {
  await page.route("**/rest/v1/rpc/list_calendar_events*", () => {});
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, baseURL, week, {
    who: "Marco",
    path: `/calendario?settimana=${WEEK}`,
    now: NOW,
    settle: false,
  });
  await expect(
    page
      .locator('[aria-busy="true"]')
      .filter({ hasText: "Caricamento in corso" })
      .first(),
  ).toBeAttached();
  await shoot(page, "caricamento.png");
});

test("errore, la pagina non si carica", async ({ page, baseURL, week }) => {
  await page.route("**/rest/v1/rpc/list_calendar_events*", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: "{}" }),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, baseURL, week, {
    who: "Marco",
    path: `/calendario?settimana=${WEEK}`,
    now: NOW,
    settle: false,
  });
  await expect(page.getByText("Questa pagina non si è caricata")).toBeVisible({
    timeout: 30_000,
  });
  await shoot(page, "errore.png");
});

test("errore di aggiornamento, la settimana resta", async ({
  page,
  baseURL,
  week,
}) => {
  // The clock starts at 15:52:00 and stops two minutes later: the last good
  // reading says «salvati alle 15:52» whatever the speed of the load.
  await openWeek(page, baseURL, week, {
    now: new Date(NOW.getTime() + 120_000),
  });
  await page.route("**/rest/v1/rpc/list_event_overlaps*", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: "{}" }),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(
    page.getByText(/Vedi gli impegni salvati alle 15:52/),
  ).toBeVisible({ timeout: 30_000 });
  await shoot(page, "errore-aggiornamento.png");
});

test("messaggio, foglio «Che cosa mettere»", async ({
  page,
  baseURL,
  week,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, baseURL, week, {
    who: "Marco",
    path: `/calendario/messaggio?settimana=${WEEK}`,
    now: NOW,
  });
  await waitHydrated(page.getByRole("button", { name: "Copia" }));
  await page.getByRole("button", { name: /Che cosa mettere/ }).click();
  await expect(
    page.getByRole("dialog", { name: "Che cosa mettere" }),
  ).toBeVisible();
  await shoot(page, "messaggio-che-cosa-mettere.png");
});
