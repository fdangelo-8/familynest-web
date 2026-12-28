import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test as base,
  type Locator,
  type Page,
} from "@playwright/test";
import {
  buildNest,
  CORS,
  type CasaNest,
  type MemberSpec,
} from "../fixtures/casa";
import { createEvent, type EventSpec } from "../fixtures/calendario";
import { waitForAnimationsToEnd } from "../fixtures/animations";
import { waitHydrated } from "../fixtures/esplora";
import { open } from "../fixtures/giorno";
import {
  throwawayConfigured,
  throwawaySkipReason,
} from "../fixtures/throwaway-user";

// Calendario · Giorno 2.0 (#538, A5), accessibility (CA-33): axe in every
// state at 390 and 1280 px (projects), light and dark, one h1, no duplicated
// id, the blocks named by their visible text, «Occupato» and «Liberi insieme»
// out of the Tab order, the touch areas of 44 px of the controls. Week of
// 7–13 June 2021, clock at Wednesday 9 June, 15:52 in Rome.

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
      title: "Dentista",
      day: day(9),
      from: "13:15",
      to: "13:45",
      participants: ["Marco"],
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
  test.setTimeout(120_000);
});

// These checks are of the page of the phone shape: on the desktop project the
// window is too low for the computer day of A4c (#671, CA-3).
test.beforeEach(async ({ page }, info) => {
  if (info.project.name === "desktop") {
    await page.setViewportSize({ width: 1280, height: 599 });
  }
});

const filter = (page: Page) => page.getByRole("group", { name: "Chi vedi" });
const person = (page: Page, name: string) =>
  filter(page).getByRole("button", { name, exact: true });
const region = (page: Page) =>
  page.getByRole("region", { name: "Chi è dove, dalle 8:00 alle 23:00" });

async function openDay(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  path = pathOf(9),
) {
  // The clock keeps running: axe waits on timers.
  await open(page, baseURL, nest, {
    who: "Marco",
    path,
    now: NOW,
    pause: false,
  });
  await waitHydrated(filter(page));
}

/**
 * How many of the four corners of a 44 px box around the centre of the target
 * answer to something else than the target (elementFromPoint, as the entry
 * screens check does). 0 means the area is 44 px.
 */
async function touchAreaMisses(target: Locator): Promise<number> {
  await target.scrollIntoViewIfNeeded();
  return target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let miss = 0;
    for (const [dx, dy] of [
      [-21, -21],
      [21, -21],
      [-21, 21],
      [21, 21],
    ] as const) {
      const hit = document.elementFromPoint(cx + dx, cy + dy);
      if (!hit || !(el === hit || el.contains(hit))) miss += 1;
    }
    return miss;
  });
}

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
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
}

test.describe("axe", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`insieme, due colonne, quattro colonne (${scheme})`, async ({
      page,
      baseURL,
      week,
    }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await openDay(page, baseURL, week);
      await expect(region(page)).toBeVisible();
      await expectClean(page);

      await person(page, "Marco").click();
      await person(page, "Laura").click();
      await expect(page.getByTestId("testa-colonna")).toHaveCount(2);
      await expectClean(page);

      await person(page, "Sofia").click();
      await person(page, "Tommaso").click();
      await page.getByRole("button", { name: "Vedi a colonne" }).click();
      await expect(page.getByTestId("testa-colonna")).toHaveCount(4);
      await expectClean(page);
    });
  }

  test("sovrapposti, insieme e a colonne", async ({ page, baseURL, week }) => {
    await openDay(page, baseURL, week, pathOf(10));
    await expect(
      page.getByRole("group", { name: /Alla stessa ora/ }),
    ).toHaveCount(1);
    await expectClean(page);
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await expectClean(page);
  });

  test("vuoto, con «Tutti» e con un filtro", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week, pathOf(8));
    await expect(
      page.getByRole("heading", { name: "Una giornata tutta libera" }),
    ).toBeVisible();
    await expectClean(page);
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await expect(
      page.getByRole("link", { name: "Aggiungi un impegno" }),
    ).toBeVisible();
    await expectClean(page);
  });

  test("tutto il giorno", async ({ page, baseURL, week }) => {
    await openDay(page, baseURL, week, pathOf(13));
    await expect(page.locator(".giorno__tutto-il-giorno")).toBeVisible();
    await expectClean(page);
  });

  test("errore alla prima lettura e di un altro giorno", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    await page.route("**/rest/v1/rpc/list_calendar_events*", async (route) => {
      if (route.request().method() === "OPTIONS") {
        return route.fulfill({ status: 204, headers: CORS });
      }
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify({ code: "XX000", message: "fake failure" }),
      });
    });
    await page.getByRole("button", { name: "Giorno successivo" }).click();
    await expect(
      page.getByText(
        "Non riusciamo a caricare questo giorno. Controlla la connessione e riprova.",
      ),
    ).toBeVisible();
    await expectClean(page);
  });
});

test.describe("tastiera e nomi", () => {
  test("i blocchi si chiamano come si leggono, «Occupato» e «Liberi insieme» fuori dal Tab", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    const swim = region(page).getByRole("link", { name: /Nuoto Sofia/ });
    await expect(swim).toBeVisible();
    // The accessible name starts with the visible title (WCAG 2.5.3).
    await expect(
      region(page).getByRole("link", { name: /^Nuoto Sofia 17:00/ }),
    ).toHaveCount(1);
    // Not in the Tab order.
    const busy = page.locator(".blocco-orario--occupato");
    await expect(busy).toHaveCount(1);
    expect(await busy.locator("a, button, [tabindex]").count()).toBe(0);
    const together = page.locator(".blocco-orario--insieme");
    await expect(together).toHaveCount(1);
    expect(await together.locator("a, button, [tabindex]").count()).toBe(0);
    // The decorative head of the columns is hidden from the readers.
    await person(page, "Marco").click();
    await person(page, "Laura").click();
    await expect(page.locator(".giorno-persone__testa")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  test("aree di tocco da 44 px e fuoco visibile", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    const targets = {
      "Giorno precedente": page.getByRole("button", {
        name: "Giorno precedente",
      }),
      "Giorno successivo": page.getByRole("button", {
        name: "Giorno successivo",
      }),
    };
    // The people of the filter are a shared control (the entry screens check
    // covers it): its circles sit side by side, so the corners test does not fit.
    for (const [label, target] of Object.entries(targets)) {
      expect(await touchAreaMisses(target), label).toBe(0);
    }
    const next = page.getByRole("button", { name: "Giorno successivo" });
    await next.focus();
    await page.keyboard.press("Tab");
    const outline = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement as Element);
      return { width: style.outlineWidth, style: style.outlineStyle };
    });
    expect(outline.style).not.toBe("none");
    expect(parseFloat(outline.width)).toBeGreaterThan(0);
  });

  // The wider touch area of the isolated low blocks and of the trip pills is
  // the shared `blocco-orario--tocco` (spec #538 section 7, #748).
  test("aree di tocco da 44 px dei blocchi bassi isolati e dei blocchetti di viaggio", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    const low = region(page).getByRole("link", { name: /^Dentista/ });
    expect(await touchAreaMisses(low), "half-hour block").toBe(0);
    for (const name of ["Marco", "Laura", "Sofia", "Tommaso"]) {
      await person(page, name).click();
    }
    await page.getByRole("button", { name: "Vedi a colonne" }).click();
    const pill = region(page).getByRole("link", { name: /^Porta, Scuola/ });
    expect(await touchAreaMisses(pill), "trip pill").toBe(0);
  });

  test("l'area che scorre si raggiunge da tastiera", async ({
    page,
    baseURL,
    week,
  }) => {
    await openDay(page, baseURL, week);
    await expect(region(page)).toHaveAttribute("tabindex", "0");
  });
});
