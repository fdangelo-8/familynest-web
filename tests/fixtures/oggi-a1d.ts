import type { Page } from "@playwright/test";
import type { TodaySnapshotV1 } from "../../src/lib/today-snapshot";
import {
  addDays,
  buildNest,
  lastTuesday,
  romeInstant,
  weekdayName,
  dayNumber,
  capitalise,
  type CasaNest,
  type Day,
} from "./casa";
import { readDeposit } from "./device-data";
import { createEvent, type Visibility } from "./impegni";
import { closeStarterList, expect, test as oggiTest } from "./oggi";
import { asInstalledApp } from "./oggi-a1c";
import { splash } from "./splash";

// Helpers of the tests of Oggi A1d (#1008): the data of 534 §11 on the most
// recent Wednesday that is not in the future, the installed app, and the copy
// of the day read with raw `indexedDB` (the tests never call the app's
// functions to read it).

/** The most recent Wednesday whose 15:52 (Rome) is not in the future. */
function lastWednesday(): Day {
  const tuesday = lastTuesday(new Date(Date.now() - 24 * 60 * 60 * 1000));
  return addDays(tuesday, 1);
}

export const W = lastWednesday();
export const day = (days: number): Day => addDays(W, days);

/** The instant of «H:MM» of a day in Rome (default: that Wednesday). */
export function at(time: string, on: Day = W): Date {
  const [hour, minute] = time.split(":").map(Number);
  return romeInstant(on, hour ?? 0, minute ?? 0);
}

/** «Adesso» of the criteria. */
export const NOW = at("15:52");

export const TOMORROW_HEADING = `${capitalise(weekdayName(day(1)))} ${dayNumber(day(1))}`;

/** What Marco must never have on his phone. */
export const HIDDEN = ["Colloquio di lavoro", "Appuntamento in banca"];
/** Titles of the day that the copy does hold. */
export const TITLES = [
  "Palestra",
  "Nuoto Sofia",
  "Laura ha un impegno",
  "Scuola",
  "Calcio Tommaso",
  "Chiamare l'idraulico",
];

async function addEvent(
  nest: CasaNest,
  who: string,
  spec: {
    title: string;
    on: Day;
    from: string;
    to: string;
    members: string[];
    visibility?: Visibility;
    escort?: string;
  },
) {
  const { on, ...rest } = spec;
  await createEvent(nest, who, {
    visibility: "household",
    ...rest,
    day: on,
  });
}

/** «Nuoto Sofia»: Laura takes her, Marco picks her up. */
async function addSwim(nest: CasaNest) {
  const { error } = await nest.users.Marco!.client.rpc("create_event", {
    p_title: "Nuoto Sofia",
    p_starts_at: at("17:00").toISOString(),
    p_ends_at: at("18:30").toISOString(),
    p_visibility: "household",
    p_member_ids: [nest.members.Sofia!],
    p_location: "Piscina comunale",
    p_escort_member_id: nest.members.Laura!,
    p_pickup_member_id: nest.members.Marco!,
    p_recurrence: "none",
    p_recurrence_weekdays: null,
    p_recurrence_until: null,
    p_notes: null,
  });
  if (error) throw new Error("Nuoto di prova non creato");
}

async function seedDay(nest: CasaNest) {
  await addEvent(nest, "Laura", {
    title: "Colloquio di lavoro",
    on: W,
    from: "10:00",
    to: "11:00",
    members: ["Laura"],
    visibility: "private",
  });
  await addEvent(nest, "Marco", {
    title: "Palestra",
    on: W,
    from: "13:00",
    to: "14:00",
    members: ["Marco"],
  });
  await addEvent(nest, "Laura", {
    title: "Appuntamento in banca",
    on: W,
    from: "15:00",
    to: "16:00",
    members: ["Laura"],
    visibility: "busy",
  });
  await addSwim(nest);
  await addEvent(nest, "Laura", {
    title: "Cena di lavoro",
    on: W,
    from: "19:30",
    to: "21:30",
    members: ["Laura"],
  });
  await addEvent(nest, "Marco", {
    title: "Scuola",
    on: day(1),
    from: "08:10",
    to: "08:30",
    members: ["Sofia", "Tommaso"],
    escort: "Marco",
  });
  // By Laura: the author of an event sees it in «Io», and the criteria want
  // this one out of Marco's lens.
  await addEvent(nest, "Laura", {
    title: "Toelettatura di Biscotto",
    on: day(1),
    from: "17:30",
    to: "18:30",
    members: ["Biscotto"],
    escort: "Laura",
  });
  await addEvent(nest, "Marco", {
    title: "Calcio Tommaso",
    on: day(1),
    from: "18:00",
    to: "19:00",
    members: ["Tommaso"],
    escort: "Marco",
  });

  const due = day(2);
  await nest.todo("Marco", {
    title: "Chiamare l'idraulico",
    assignee: "Marco",
    due,
  });
  await nest.todo("Marco", {
    title: "Pagare la mensa",
    assignee: "Laura",
    due,
  });
  await nest.todo("Marco", {
    title: "Comprare il regalo per la maestra",
    assignee: "Marco",
    priv: true,
  });

  const { client, admin } = nest.users.Marco!;
  const items: [string, string | null][] = [
    ["Latte intero", "2 bottiglie"],
    ["Pane integrale", null],
    ["Uova", "Una confezione da 6"],
    ["Mele", null],
    ["Detersivo", null],
    ["Caffè", null],
  ];
  for (const [name, quantity] of items) {
    const { error } = await client
      .from("shopping_items")
      .insert({ name, quantity });
    if (error) throw new Error("Spesa di prova non creata");
  }
  const burro = await admin
    .from("shopping_items")
    .insert({ household_id: nest.householdId, name: "Burro" });
  const taken = await admin
    .from("shopping_items")
    .update({ checked_at: new Date(Date.now() + 2000).toISOString() })
    .eq("household_id", nest.householdId)
    .eq("name", "Burro");
  if (burro.error || taken.error) throw new Error("Burro di prova non preso");

  for (const [title, on, forMember, recurrence] of [
    ["Antiparassitario di Biscotto", day(6), "Biscotto", "monthly"],
    ["Bollo auto", day(12), undefined, "yearly"],
    ["Assicurazione casa", day(59), undefined, undefined],
  ] as const) {
    const id = await nest.deadline("Marco", { title, due: on, forMember });
    if (!recurrence) continue;
    const { error } = await admin
      .from("deadlines")
      .update({ recurrence })
      .eq("id", id);
    if (error) throw new Error("Ripetizione di prova non scritta");
  }
}

/** `test` with «Casa D'Angelo» of 534 §11: Marco and Laura both sign in. */
export const test = oggiTest.extend<{ nido: CasaNest }>({
  nido: async ({}, provide) => {
    const { nest, cleanup } = await buildNest("Casa D'Angelo", [
      { name: "Marco", kind: "adult", color: "pomodoro", account: true },
      { name: "Laura", kind: "adult", color: "glicine", account: true },
      { name: "Sofia", kind: "child", color: "salvia" },
      { name: "Tommaso", kind: "child", color: "cobalto" },
      { name: "Biscotto", kind: "pet", color: "zafferano" },
      { name: "Miele", kind: "pet", color: "cannella" },
    ]);
    try {
      await closeStarterList(nest, "Marco");
      await seedDay(nest);
      await provide(nest);
    } finally {
      await cleanup();
    }
  },
});

export { expect };

export const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
export const counts = (page: Page) =>
  page.getByRole("list", { name: "Conti di oggi" });
export const countLink = (page: Page, name: string) =>
  counts(page).getByRole("link", { name, exact: true });
export const dayRegion = (page: Page) =>
  page.getByRole("region", { name: "La giornata", exact: true });
export const offlineNotice = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Senza rete." });
export const slowNotice = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Aggiorno…" });
export const busy = (page: Page) => page.locator('main [aria-busy="true"]');

export type Stored = { userId: string; snapshot: TodaySnapshotV1 };

/** The entry `today`, or null. */
export async function stored(page: Page): Promise<Stored | null> {
  const { snapshot } = await readDeposit(page);
  return (snapshot[0] as Stored | undefined) ?? null;
}

export async function copyOf(page: Page): Promise<TodaySnapshotV1> {
  const entry = await stored(page);
  if (!entry) throw new Error("Nessuna copia sul telefono");
  return entry.snapshot;
}

/** Waits for a copy saved at or after `since` and gives it. */
export async function copySaved(
  page: Page,
  since: Date = new Date(0),
): Promise<TodaySnapshotV1> {
  await expect
    .poll(
      async () =>
        Date.parse((await stored(page))?.snapshot.savedAt ?? "") >=
        since.getTime(),
      { timeout: 20_000 },
    )
    .toBe(true);
  return copyOf(page);
}

/** The page has read and drawn the day. */
export async function loaded(page: Page) {
  await expect(splash(page)).toHaveCount(0);
  await expect(counts(page)).toBeVisible({ timeout: 20_000 });
  await expect(busy(page)).toHaveCount(0);
}

/** Marco, installed app, Oggi read at `time`; the clock keeps running. */
export async function openInstalled(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  time: Date = NOW,
) {
  await asInstalledApp(page, time);
  await page.clock.install({ time });
  await nest.signIn(page, baseURL, "Marco");
  await page.goto("/oggi");
  await loaded(page);
}

export { splash };
