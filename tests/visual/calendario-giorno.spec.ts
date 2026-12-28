import { expect, test as base, type Page } from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import { createEvent, type EventSpec } from "../fixtures/calendario";
import { open } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Giorno 2.0 (#538, A5), visual references: one screenshot per
// state of the specification (docs/specifiche/538-calendario-giorno-grafica.md),
// light and dark, at 390 and 1280 px (projects). Week of 7-13 June 2021, clock
// at Wednesday 9 June, 15:52 in Rome, the time of the mockup. Animations off,
// pointer parked, fonts loaded. Throwaway Nest, deleted at the end.

const NOW = new Date("2021-06-09T13:52:00Z");
const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;
const pathOf = (n: number) => `/calendario/giorno?giorno=${day(n)}`;

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
];

const EVENTS: { who: string; spec: EventSpec }[] = [
  {
    who: "Laura",
    spec: {
      title: "Pranzo con Chiara",
      day: day(9),
      from: "12:30",
      to: "14:00",
      participants: ["Laura"],
    },
  },
  {
    who: "Marco",
    spec: {
      title: "Palestra",
      day: day(9),
      from: "13:00",
      to: "14:00",
      participants: ["Marco"],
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
      title: "Scuola",
      day: day(9),
      from: "7:00",
      to: "16:00",
      participants: ["Sofia", "Tommaso"],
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
      location: "Piscina comunale",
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

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

test.beforeEach(() => {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
  test.setTimeout(150_000);
});

// These are the references of the phone shape (A5). From 900 px the page is the
// one of the computer (A4c #671): the desktop project stays one pixel under.
test.beforeEach(async ({ page }, info) => {
  if (info.project.name === "desktop") {
    await page.setViewportSize({ width: 899, height: 800 });
  }
});

const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });
const person = (page: Page, name: string) =>
  filter(page).getByRole("button", { name, exact: true });

async function openDay(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  scheme: "light" | "dark",
  path = pathOf(9),
) {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await open(page, baseURL, nest, { who: "Marco", path, now: NOW });
  await expect(person(page, "Marco")).toBeVisible();
}

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot(`${name}.png`);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(scheme, () => {
    test("insieme, Tutti", async ({ page, baseURL, week }) => {
      await openDay(page, baseURL, week, scheme);
      await shot(page, `insieme-${scheme}`);
    });

    test("insieme, Tu e Laura", async ({ page, baseURL, week }) => {
      await openDay(page, baseURL, week, scheme);
      await person(page, "Marco").click();
      await person(page, "Laura").click();
      await page.getByRole("button", { name: "Vedi insieme" }).click();
      await expect(page.getByText("Tu e Laura, insieme")).toBeVisible();
      await shot(page, `insieme-tu-e-laura-${scheme}`);
    });

    test("due colonne", async ({ page, baseURL, week }) => {
      await openDay(page, baseURL, week, scheme);
      await person(page, "Marco").click();
      await person(page, "Laura").click();
      await expect(page.getByTestId("testa-colonna")).toHaveCount(2);
      await shot(page, `due-colonne-${scheme}`);
    });

    test("quattro colonne", async ({ page, baseURL, week }) => {
      await openDay(page, baseURL, week, scheme);
      await person(page, "Marco").click();
      await person(page, "Laura").click();
      await person(page, "Sofia").click();
      await person(page, "Tommaso").click();
      await page.getByRole("button", { name: "Vedi a colonne" }).click();
      await expect(page.getByTestId("testa-colonna")).toHaveCount(4);
      await shot(page, `quattro-colonne-${scheme}`);
    });

    test("sovrapposti", async ({ page, baseURL, week }) => {
      await openDay(page, baseURL, week, scheme, pathOf(10));
      await expect(
        page.getByRole("group", { name: /Alla stessa ora/ }),
      ).toHaveCount(1);
      await shot(page, `sovrapposti-${scheme}`);
    });

    test("tutto il giorno", async ({ page, baseURL, week }) => {
      await openDay(page, baseURL, week, scheme, pathOf(13));
      await expect(page.locator(".giorno__tutto-il-giorno")).toBeVisible();
      await shot(page, `tutto-il-giorno-${scheme}`);
    });

    test("vuoto, Tutti", async ({ page, baseURL, week }) => {
      await openDay(page, baseURL, week, scheme, pathOf(8));
      await expect(
        page.getByRole("heading", { name: "Una giornata tutta libera" }),
      ).toBeVisible();
      await shot(page, `vuoto-tutti-${scheme}`);
    });

    test("vuoto, con un filtro", async ({ page, baseURL, week }) => {
      await openDay(page, baseURL, week, scheme, pathOf(8));
      await person(page, "Marco").click();
      await person(page, "Laura").click();
      await expect(
        page.getByRole("link", { name: "Aggiungi un impegno" }),
      ).toBeVisible();
      await shot(page, `vuoto-filtro-${scheme}`);
    });
  });
}
