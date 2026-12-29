import { expect, type Page } from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import { createEvent, type EventSpec } from "../fixtures/calendario";
import { waitHydrated } from "../fixtures/esplora";
import { open } from "../fixtures/giorno";

// Data of the drawing ap1-24 (#1187, #1188), shared by the visual and the
// accessibility tests of the contour «Alla stessa ora»: November 2026, «adesso»
// Wednesday 18 at 15:52 (Rome), Thursday 19 with the five rows of the drawing.
// Thursday 26 repeats them with two crossing events of Sofia (CA-d).

export const DRAWN_NOW = new Date("2026-11-18T14:52:00Z");
export const MONTH_PATH = "/calendario/mese?mese=2026-11";
export const WEEK_PATH = "/calendario?settimana=2026-11-16";

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
  { name: "Miele", kind: "pet", color: "cannella" },
];

const day = (n: number) => `2026-11-${n}`;

const drawn = (n: number): EventSpec[] => [
  {
    title: "Scuola",
    day: day(n),
    from: "8:10",
    to: "12:30",
    participants: ["Sofia", "Tommaso"],
    escort: "Marco",
  },
  {
    title: "Commercialista",
    day: day(n),
    from: "17:00",
    to: "18:30",
    participants: ["Marco"],
  },
  {
    title: "Toelettatura di Biscotto",
    day: day(n),
    from: "17:30",
    to: "18:30",
    participants: ["Biscotto"],
    escort: "Laura",
  },
  {
    title: "Porti Tommaso a calcio",
    day: day(n),
    from: "17:40",
    to: "19:00",
    participants: ["Tommaso"],
    escort: "Marco",
  },
];

const SOFIA: EventSpec[] = [
  {
    title: "Danza Sofia",
    day: day(26),
    from: "17:15",
    to: "17:50",
    participants: ["Sofia"],
  },
  {
    title: "Musica Sofia",
    day: day(26),
    from: "17:20",
    to: "17:45",
    participants: ["Sofia"],
  },
];

export async function buildDrawnNest() {
  const built = await buildNest("Casa Tavola", MEMBERS);
  try {
    for (const spec of [...drawn(19), ...drawn(26), ...SOFIA]) {
      await createEvent(built.nest, "Marco", spec);
    }
  } catch (error) {
    await built.cleanup();
    throw error;
  }
  return built;
}

export async function openDrawn(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  path: string,
  options: { pause?: boolean } = {},
) {
  await open(page, baseURL, nest, {
    who: "Marco",
    path,
    lens: "nest",
    now: DRAWN_NOW,
    ...options,
  });
}

/** Chooses a day of the month grid and waits for its rows. */
export async function chooseDay(page: Page, n: number) {
  const grid = page.locator(".griglia-mese");
  await waitHydrated(page.getByRole("group", { name: "Chi vedi" }));
  // The grid also shows 26 October: the name of the cell says the month.
  const cell = grid.getByRole("button", {
    name: new RegExp(`^${n}, \\S+ ${n} novembre`),
  });
  await cell.click();
  await expect(cell).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByTestId("giorno-scelto").getByTestId("sovrapposti").first(),
  ).toBeVisible();
}
