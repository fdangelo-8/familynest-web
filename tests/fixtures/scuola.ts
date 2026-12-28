import type { Page } from "@playwright/test";
import type { CasaNest, Day, MemberSpec } from "./casa";
import { dayArea, dayPath, expect, openComputer } from "./calendario-computer";

// Data of the «Scuola» band in the Day on the computer (#1104). Every test builds
// its own throwaway Nest: the school rows are written with the administrative
// key (the app has no page that writes them yet), region and closures with the
// session of Marco (RLS applies). Days are in June 2021, same weekdays as 2027.

/** Thursday 10 June 2021, a day of school without events. */
export const THURSDAY = "2021-06-10";
/** Wednesday 9 June 2021, «today» for the clock of the computer tests. */
export const WEDNESDAY = "2021-06-09";
export const SATURDAY = "2021-06-12";

export const SCHOOL_MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine" },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
  { name: "Biscotto", kind: "pet", color: "zafferano" },
  { name: "Miele", kind: "pet", color: "cannella" },
];

export type SchoolSpec = {
  startsAt?: string;
  endsAt?: string;
  /** ISO days, Monday to Friday by default */
  days?: number[];
  schoolName?: string;
  schoolClass?: string;
  note?: string;
};

function must(error: { code?: string } | null, what: string) {
  if (error) throw new Error(`${what} (${error.code ?? "?"})`);
}

function marco(nest: CasaNest) {
  const user = nest.users.Marco ?? Object.values(nest.users)[0];
  if (!user) throw new Error("Serve un membro con account");
  return user;
}

const idOf = (nest: CasaNest, name: string) => {
  const id = nest.members[name];
  if (!id) throw new Error(`Membro di prova sconosciuto: ${name}`);
  return id;
};

/** School timetable of the profile of a child: 08:30–16:30, Monday to Friday. */
export async function addSchool(
  nest: CasaNest,
  child: string,
  spec: SchoolSpec = {},
) {
  const { error } = await marco(nest)
    .admin.from("child_profiles")
    .insert({
      household_id: nest.householdId,
      member_id: idOf(nest, child),
      school_starts_at: spec.startsAt ?? "08:30",
      school_ends_at: spec.endsAt ?? "16:30",
      school_days: spec.days ?? [1, 2, 3, 4, 5],
      school_name: spec.schoolName ?? null,
      school_class: spec.schoolClass ?? null,
      school_note: spec.note ?? null,
    });
  must(error, `Scuola di ${child} non salvata`);
}

/** Hours of one day of the week, different from the profile. */
export async function addDayTime(
  nest: CasaNest,
  child: string,
  weekday: number,
  startsAt: string,
  endsAt: string,
) {
  const { error } = await marco(nest)
    .admin.from("child_school_day_times")
    .insert({
      household_id: nest.householdId,
      member_id: idOf(nest, child),
      weekday,
      starts_at: startsAt,
      ends_at: endsAt,
    });
  must(error, "Orario del giorno non salvato");
}

export type ClosureSpec = {
  kind: "all_day" | "leaves_early" | "enters_late";
  from: string;
  to?: string;
  children: string[];
  at?: string;
  reason?: string;
};

export async function addClosure(
  nest: CasaNest,
  spec: ClosureSpec,
): Promise<string> {
  const { data, error } = await marco(nest).client.rpc("save_school_closure", {
    p_member_ids: spec.children.map((child) => idOf(nest, child)),
    p_starts_on: spec.from,
    p_ends_on: spec.to ?? spec.from,
    p_kind: spec.kind,
    ...(spec.at ? { p_at_time: spec.at } : {}),
    ...(spec.reason ? { p_reason: spec.reason } : {}),
  });
  must(error, "Chiusura di prova non salvata");
  return data as string;
}

export async function removeClosure(nest: CasaNest, id: string) {
  const { error } = await marco(nest)
    .client.from("school_closures")
    .delete()
    .eq("id", id);
  must(error, "Chiusura di prova non tolta");
}

export async function setRegion(nest: CasaNest, child: string) {
  const { error } = await marco(nest).client.rpc("set_child_school_region", {
    p_member_ids: [idOf(nest, child)],
    p_region: "lombardia",
  });
  must(error, "Regione non salvata");
}

/**
 * A calendar of the Nest for the school year 2020/21 (region of `setRegion`):
 * first and last day of lessons, and optionally the periods without lessons.
 * Returns the id of the year.
 */
export async function addCalendar(
  nest: CasaNest,
  options: {
    startsOn?: Day;
    endsOn?: Day;
    periods?: { name: string; from: Day; to: Day }[];
  } = {},
): Promise<string> {
  const admin = marco(nest).admin;
  const { data, error } = await admin
    .from("school_calendar_years")
    .insert({
      household_id: nest.householdId,
      region: "lombardia",
      school_year: 2020,
      starts_on: options.startsOn ?? "2020-09-14",
      ends_on: options.endsOn ?? "2021-06-30",
    })
    .select("id")
    .single();
  must(error, "Calendario scolastico non salvato");
  const yearId = data!.id as string;
  for (const period of options.periods ?? []) {
    const { error: periodError } = await admin
      .from("school_calendar_periods")
      .insert({
        year_id: yearId,
        name: period.name,
        starts_on: period.from,
        ends_on: period.to,
      });
    must(periodError, "Periodo senza lezioni non salvato");
  }
  return yearId;
}

export async function removeCalendar(nest: CasaNest, yearId: string) {
  const { error } = await marco(nest)
    .admin.from("school_calendar_years")
    .delete()
    .eq("id", yearId);
  must(error, "Calendario scolastico non tolto");
}

// ------------------------------------------------------------------ the page

export const column = (page: Page, name: string) =>
  page.getByTestId(`colonna-${name}`);
export const band = (page: Page, name: string) =>
  column(page, name).locator(".fascia-scuola");
export const bands = (page: Page) => page.locator(".fascia-scuola");

const SCHOOL_READS = [
  "/rest/v1/child_profiles",
  "/rest/v1/child_school_day_times",
  "/rest/v1/rpc/list_school_days_off",
];

/** The three readings of the band have answered. Call before navigating. */
export function schoolAnswers(page: Page) {
  return Promise.all(
    SCHOOL_READS.map((path) =>
      page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname === path &&
          r.request().method() !== "OPTIONS",
        { timeout: 60_000 },
      ),
    ),
  );
}

/** Opens the Day of the computer on `day` and waits for the school data. */
export async function openSchoolDay(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  day: Day,
  options: { who?: string } = {},
) {
  const answers = schoolAnswers(page);
  await openComputer(page, baseURL, nest, {
    ...options,
    path: dayPath(Number(day.slice(8))).replace("2021-06", day.slice(0, 7)),
  });
  await answers;
  await expect(dayArea(page)).toBeVisible();
}

/** Height of one hour: the column is the 24 hours from 0:00. */
export async function hourHeight(page: Page, name = "Sofia") {
  return column(page, name).evaluate(
    (el) => (el as HTMLElement).offsetHeight / 24,
  );
}

/** The band of `name` starts at `from` and ends at `to` (hours), ±2 px. */
export async function expectBandHours(
  page: Page,
  name: string,
  from: number,
  to: number,
) {
  const h = await hourHeight(page, name);
  const col = (await column(page, name).boundingBox())!;
  const box = (await band(page, name).boundingBox())!;
  const top = box.y - col.y;
  const bottom = top + box.height;
  // 2.05: the tolerance of the criterion plus the rounding of the boxes.
  expect(Math.abs(top - from * h), `cima di ${name}`).toBeLessThanOrEqual(2.05);
  expect(Math.abs(bottom - to * h), `fondo di ${name}`).toBeLessThanOrEqual(
    2.05,
  );
}

/** The band of `name` shows exactly these hours and «Scuola». */
export async function expectBandText(page: Page, name: string, range: string) {
  await expect(band(page, name)).toHaveCount(1);
  await expect(
    band(page, name).locator('[aria-hidden="true"] > span'),
  ).toHaveText([range, "Scuola"]);
}
