import {
  expect,
  test as base,
  type Locator,
  type Page,
} from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "./casa";
import { createEvent, type EventSpec } from "./calendario";
import { waitHydrated } from "./esplora";
import { LENS_KEY, open } from "./giorno";
import { throwawayConfigured, throwawaySkipReason } from "./throwaway-user";

// Calendar on the computer (A4c, #671): the Nest and the week of §8 of the
// specification of #537, moved to 7–13 June 2021 (same weekdays as 2027, in the
// past so that the sign-in does not look expired). «Adesso» is Wednesday 9 June
// 15:52, Rome. Every test sets its own window: run once, in the desktop project.

export { expect, createEvent };
export type { CasaNest, EventSpec, MemberSpec };

export const WEEK = "2021-06-07";
export const NEXT_WEEK = "2021-06-14";
export const NOW = new Date("2021-06-09T13:52:00Z");
export const day = (n: number) => `2021-06-${String(n).padStart(2, "0")}`;
export const WEEK_PATH = `/calendario?settimana=${WEEK}`;
export const dayPath = (n: number) => `/calendario/giorno?giorno=${day(n)}`;

export const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
  { name: "Miele", kind: "pet", color: "cannella" },
];

type Seed = { who: string; spec: EventSpec };

const event = (
  title: string,
  n: number,
  from: string,
  to: string,
  people: string[],
  extra: Partial<EventSpec> = {},
  who = "Marco",
): Seed => ({
  who,
  spec: { title, day: day(n), from, to, participants: people, ...extra },
});

export const EVENTS: Seed[] = [
  event("Spesa grande", 7, "10:00", "11:00", ["Marco"]),
  event("Corso di inglese", 7, "18:00", "19:00", ["Laura"]),
  event("Scuola", 9, "8:10", "12:30", ["Sofia", "Tommaso"], {
    escort: "Laura",
  }),
  event("Riunione di progetto", 9, "9:30", "11:00", ["Marco"], {
    location: "Milano",
  }),
  event("Pranzo con Chiara", 9, "12:30", "14:00", ["Laura"]),
  event(
    "Appuntamento in banca",
    9,
    "15:00",
    "16:00",
    ["Laura"],
    { visibility: "busy" },
    "Laura",
  ),
  event("Nuoto Sofia", 9, "17:00", "18:30", ["Sofia"], {
    escort: "Laura",
    pickup: "Marco",
  }),
  event("Danza Sofia", 10, "17:00", "18:00", ["Sofia"], {
    escortUndecided: true,
  }),
  event("Commercialista", 10, "17:00", "18:30", ["Marco"]),
  event("Calcio Tommaso", 10, "18:00", "19:00", ["Tommaso"], {
    escort: "Marco",
  }),
  event("Colloquio di lavoro", 11, "9:00", "10:00", ["Marco"], {
    visibility: "busy",
  }),
  event(
    "Impegno di Laura",
    11,
    "15:00",
    "16:00",
    ["Laura"],
    { visibility: "busy" },
    "Laura",
  ),
  event("Toelettatura Biscotto", 12, "10:00", "11:00", ["Biscotto"]),
  event(
    "Regalo per Marco",
    12,
    "10:00",
    "11:00",
    ["Laura"],
    { visibility: "private" },
    "Laura",
  ),
  event("Giornata al mare", 13, "0:00", "0:00", ["Marco"], {
    endDay: day(14),
    allDay: true,
  }),
];

export type Week = { nest: CasaNest; ids: Record<string, string> };

export async function buildWeekNest() {
  const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
  const ids: Record<string, string> = {};
  try {
    for (const { who, spec } of EVENTS) {
      ids[spec.title] = await createEvent(nest, who, spec);
    }
  } catch (error) {
    await cleanup();
    throw error;
  }
  return { nest, ids, cleanup };
}

/** `week` is shared by the tests of a worker: they only read it. */
export const test = base.extend<object, { week: Week }>({
  week: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as Week);
        return;
      }
      const { nest, ids, cleanup } = await buildWeekNest();
      try {
        await provide({ nest, ids });
      } finally {
        await cleanup();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],
});

export function desktopOnly() {
  test.use({
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    // A click that cannot land fails early, not after the whole test time.
    actionTimeout: 15_000,
  });
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "le finestre sono nei test");
    test.skip(!throwawayConfigured(), throwawaySkipReason);
    test.setTimeout(90_000);
  });
}

/** A Nest of the test alone, for criteria that need other events. */
export async function withNest(
  members: MemberSpec[],
  run: (nest: CasaNest) => Promise<void>,
  name = "Casa Bianchi",
) {
  const { nest, cleanup } = await buildNest(name, members);
  try {
    await run(nest);
  } finally {
    await cleanup();
  }
}

export type OpenComputer = {
  path?: string;
  who?: string;
  lens?: "io" | "nest";
  width?: number;
  height?: number;
  /** true: the clock stays at 15:52 (nothing that needs timers) */
  pause?: boolean;
  settle?: boolean;
};

export async function openComputer(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  options: OpenComputer = {},
) {
  const {
    path = WEEK_PATH,
    who = "Marco",
    lens = "nest",
    width = 1280,
    height = 800,
    pause = false,
    settle = true,
  } = options;
  await page.setViewportSize({ width, height });
  // A page opened before keeps its lens for the session: say the new one.
  if (page.url().startsWith("http")) {
    await page.evaluate(
      ([key, value]) => window.sessionStorage.setItem(key!, value!),
      [LENS_KEY, lens] as const,
    );
  }
  await open(page, baseURL, nest, {
    who,
    path,
    lens,
    now: NOW,
    pause,
    settle,
  });
  if (settle) await waitHydrated(page.getByTestId("intervallo"));
}

export const main = (page: Page) => page.locator("#contenuto");
export const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
export const grid = (page: Page) => page.getByTestId("settimana-ore");
export const lanes = (page: Page) => main(page).getByRole("table");
export const laneRow = (page: Page, name: string) =>
  lanes(page)
    .locator("tbody tr")
    .filter({
      has: page.locator(".corsie__persona-nome", {
        hasText: new RegExp(`^${name}$`),
      }),
    });
/** 0 = Monday */
export const laneCards = (page: Page, name: string, weekday: number) =>
  laneRow(page, name).locator("td").nth(weekday).locator(".corsie__scheda");
export const dayArea = (page: Page) =>
  page.getByRole("region", { name: "Le ore del giorno" });
export const panel = (page: Page) => page.getByTestId("impegno-pannello");
export const panelTitle = (page: Page) =>
  panel(page).getByRole("heading", { level: 2 });
export const sidebar = (page: Page) => page.getByTestId("barra-laterale");

export const pathOfPage = (page: Page) => {
  const url = new URL(page.url());
  return url.pathname + url.search;
};

export async function widthOf(target: Locator): Promise<number> {
  return (await target.first().boundingBox())?.width ?? 0;
}
