import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import { createEvent, type EventSpec } from "../fixtures/calendario";
import { waitHydrated } from "../fixtures/esplora";
import { open } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Settimana 2.0 (#537, CA-35, CA-36): axe on the list, the lanes,
// the message and the two sheets, at 390 and 1280 px (the two projects), no
// duplicated id, one h1, and the live zone of the filter. The week is the one
// of 7–13 June 2021 (the same days of the week as the data of the
// specification, in the past so that the sign-in of the test stays valid),
// with the clock at Wednesday 9 June, 15:52 in Rome.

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
  test.setTimeout(180_000);
});

// These checks are of the page of the phone shape: on the desktop project the
// window is too low for the computer views of A4c (#671, CA-3).
test.beforeEach(async ({ page }, info) => {
  if (info.project.name === "desktop") {
    await page.setViewportSize({ width: 1280, height: 599 });
  }
});

async function violations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target.join(" ")),
    }));
}

async function duplicatedIds(page: Page) {
  return page.evaluate(() => {
    const seen = new Map<string, number>();
    for (const el of document.querySelectorAll("[id]")) {
      seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
    }
    return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
  });
}

async function expectClean(page: Page) {
  await waitForAnimationsToEnd(page);
  expect(await violations(page)).toEqual([]);
  expect(await duplicatedIds(page)).toEqual([]);
}

const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });

async function openWeek(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
) {
  await open(page, baseURL, nest, {
    who: "Marco",
    path: `/calendario?settimana=${WEEK}`,
    now: NOW,
    // axe waits on timers of the page: the clock keeps running
    pause: false,
  });
  await waitHydrated(filter(page));
}

test.describe("axe", () => {
  test("A4c CA-33: da computer corsie, ore, pannello e messaggio", async ({
    page,
    baseURL,
    week,
  }, info) => {
    test.skip(info.project.name !== "desktop", "Solo computer");
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, baseURL, week, {
      who: "Marco",
      path: `/calendario?settimana=${WEEK}`,
      now: NOW,
      pause: false,
      lens: "nest",
    });
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expectClean(page);
    await page
      .getByTestId("barra-laterale")
      .getByRole("button", { name: /Io$/ })
      .click();
    const grid = page.getByTestId("settimana-ore");
    await expect(grid).toBeVisible();
    await expectClean(page);
    await grid.getByRole("link", { name: /Spesa grande/ }).click();
    await expect(page).toHaveURL(/impegno=/);
    await expectClean(page);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Manda la settimana" }).click();
    await expect(page.getByTestId("messaggio-testo")).toContainText(
      "danza Sofia",
    );
    await expectClean(page);
  });

  test("CA-35: elenco, con un giorno passato aperto", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /Nuoto Sofia/ })).toBeVisible();
    await expectClean(page);
    await page.getByRole("button", { name: /Lunedì 7/ }).click();
    await expect(page.getByText("Spesa grande")).toBeVisible();
    await expectClean(page);
  });

  test("CA-35: elenco con il filtro acceso e le corsie", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await filter(page)
      .getByRole("button", { name: "Laura", exact: true })
      .click();
    await expectClean(page);
    await page.getByRole("button", { name: "Vedi a corsie" }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await expectClean(page);
    // The live zone of the filter (CA-36)
    await expect(page.getByTestId("descrizione-filtro")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  test("CA-35: settimana libera per una persona", async ({
    page,
    baseURL,
    week,
  }) => {
    await openWeek(page, baseURL, week);
    await filter(page)
      .getByRole("button", { name: "Biscotto", exact: true })
      .click();
    await expect(
      page.getByText("Settimana libera, per Biscotto"),
    ).toBeVisible();
    await expectClean(page);
  });

  test("CA-35: il messaggio e i due fogli", async ({ page, baseURL, week }) => {
    await open(page, baseURL, week, {
      who: "Marco",
      path: `/calendario/messaggio?settimana=${WEEK}`,
      now: NOW,
      pause: false,
    });
    await expect(page.getByTestId("messaggio-testo")).toContainText(
      "La settimana di Casa Bianchi",
    );
    await waitHydrated(page.getByRole("button", { name: "Copia" }));
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expectClean(page);

    await page.getByRole("button", { name: /Che cosa mettere/ }).click();
    await expect(
      page.getByRole("dialog", { name: "Che cosa mettere" }),
    ).toBeVisible();
    await expectClean(page);
    await page
      .getByRole("dialog", { name: "Che cosa mettere" })
      .getByRole("button", { name: "Chiudi" })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.getByRole("button", { name: /Quale settimana/ }).click();
    await expect(
      page.getByRole("dialog", { name: "Quale settimana" }),
    ).toBeVisible();
    await expectClean(page);
  });
});
