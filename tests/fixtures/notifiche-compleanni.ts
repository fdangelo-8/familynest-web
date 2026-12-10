import { test as base, type Locator, type Page } from "@playwright/test";
import {
  addDays,
  buildNest,
  capitalise,
  CORS,
  dateText,
  romeDay,
  weekdayName,
  type CasaNest,
  type Day,
  type MemberSpec,
} from "./casa";
import { instant } from "./impegni";
import {
  expect,
  memberId,
  open,
  textOf,
  userOf,
  withPageAt,
} from "./notifiche";
import { throwawayConfigured, throwawaySkipReason } from "./throwaway-user";

// Helpers of the tests of the alerts of birthdays and occasions on the page
// Notifiche (#715, PR #728). Every test builds its own throwaway Nests (users
// created with the administrative key, removed at the end). The alerts are
// born the way the database makes them: the test function
// `run_notification_job('birthdays', ...)` with the administrative key, at an
// instant of the criterion. Dates are always relative to D, today in Rome
// (LEZIONI): «Dopo» is judged by the database with its own clock, so D cannot
// be a day in the past. The clock of the browser is moved to D + n.

export { expect, memberId, userOf, withPageAt };
export type { CasaNest, Day };

/** D of the criteria: today in Rome. */
export const D: Day = romeDay();
/** The day `n` days after D (negative = before). */
export const d = (n: number): Day => addDays(D, n);
/** A wall-clock time (Rome) on the day `n` days after D. */
export const dAt = (n: number, time: string): Date => instant(d(n), time);

/** The age Sofia turns in the scenes. */
export const AGE = 7;

/** Casa D'Angelo of the criteria: Marco and Laura (accounts), Sofia and Tommaso. */
export const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
  { name: "Tommaso", kind: "child", color: "cobalto" },
];

/** Nest B: Giulia, an adult with an account. */
export const OTHER_MEMBERS: MemberSpec[] = [
  { name: "Giulia", kind: "adult", color: "pomodoro", account: true },
];

type Fixtures = {
  /** Nest A */
  casa: CasaNest;
  /** Nest B */
  altra: CasaNest;
};

async function provide(
  name: string,
  specs: MemberSpec[],
  provideNest: (nest: CasaNest) => Promise<void>,
): Promise<void> {
  base.skip(!throwawayConfigured(), throwawaySkipReason);
  const { nest, cleanup } = await buildNest(name, specs);
  try {
    await provideNest(nest);
  } finally {
    await cleanup();
  }
}

/** `test` with the throwaway Nests; skipped when the keys are not set. */
export const test = base.extend<Fixtures>({
  casa: async ({}, provideNest) => {
    await provide("Casa D'Angelo", MEMBERS, provideNest);
  },
  altra: async ({}, provideNest) => {
    await provide("Casa Verdi", OTHER_MEMBERS, provideNest);
  },
});

// ------------------------------------------------------------------- texts

/** `martedì 9 febbraio`: the day in a sentence, seen on `today` (year only if different). */
export const sentenceDay = (today: Day, target: Day): string =>
  `${weekdayName(target)} ${dateText(today, target)}`;

/** `Martedì 9 febbraio.` of the alert of 30 days. */
export const capitalDay = (today: Day, target: Day): string =>
  capitalise(sentenceDay(today, target));

/** The birth date of someone who turns `age` on `occurs`. */
export const birthFor = (occurs: Day, age: number = AGE): Day =>
  `${Number(occurs.slice(0, 4)) - age}${occurs.slice(4)}`;

// ------------------------------------------------------------ preparation

/** Sets (or clears) the birth date of a member with the administrative key. */
export async function setBirth(
  nest: CasaNest,
  name: string,
  date: Day | null,
): Promise<void> {
  const { error } = await userOf(nest, firstAccount(nest))
    .admin.from("household_members")
    .update({ birth_date: date })
    .eq("id", memberId(nest, name));
  if (error) throw new Error("Data di nascita di prova non scritta");
}

function firstAccount(nest: CasaNest): string {
  const name = Object.keys(nest.users)[0];
  if (!name) throw new Error("Nest di prova senza utenti");
  return name;
}

/** `set_notification_preference` with the session of `who`. */
export async function switchPreference(
  nest: CasaNest,
  who: string,
  preference: "birthdays" | "hide_content",
  enabled: boolean,
): Promise<void> {
  const { error } = await userOf(nest, who).client.rpc(
    "set_notification_preference",
    { p_preference: preference, p_enabled: enabled },
  );
  if (error) throw new Error("Interruttore di prova non scritto");
}

/** The job of the birthdays of the Nest at an instant (administrative key, only to prepare). */
export async function runBirthdays(
  nest: CasaNest,
  when: Date,
): Promise<number> {
  const { data, error } = await userOf(nest, firstAccount(nest)).admin.rpc(
    "run_notification_job",
    {
      p_job: "birthdays",
      p_household_id: nest.householdId,
      p_at: when.toISOString(),
    },
  );
  if (error) {
    throw new Error(
      `Lavoro dei compleanni non eseguito (${error.code ?? "?"}: ${error.message})`,
    );
  }
  return Number(data);
}

export type OccasionSpec = {
  kind: "birthday" | "anniversary" | "name_day" | "other";
  title?: string;
  members?: string[];
  /** The day of the occasion (year of the day is ignored: it repeats every year) */
  on: Day;
  /** Anniversary: the year it began */
  year?: number;
  /** Change this occasion instead of creating one */
  id?: string;
};

/** `save_occasion` with the session of `who` (RLS applies). Returns the id. */
export async function saveOccasion(
  nest: CasaNest,
  who: string,
  spec: OccasionSpec,
): Promise<string> {
  const { data, error } = await userOf(nest, who).client.rpc("save_occasion", {
    p_kind: spec.kind,
    p_title: spec.title,
    p_member_ids: spec.members?.map((name) => memberId(nest, name)),
    p_month: Number(spec.on.slice(5, 7)),
    p_day: Number(spec.on.slice(8, 10)),
    p_year: spec.year,
    p_occasion_id: spec.id,
    p_remind_week_before: true,
    p_remind_same_day: true,
  });
  if (error || !data) {
    throw new Error(`Ricorrenza di prova non salvata (${error?.code ?? "?"})`);
  }
  return data;
}

/** Deletes an occasion (administrative key). */
export async function deleteOccasion(
  nest: CasaNest,
  id: string,
): Promise<void> {
  const { error } = await userOf(nest, firstAccount(nest))
    .admin.from("occasions")
    .delete()
    .eq("id", id);
  if (error) throw new Error("Ricorrenza di prova non eliminata");
}

export type AlertRow = {
  id: string;
  kind: string;
  read_at: string | null;
  snoozed_at: string | null;
  days_before: number | null;
  occasion_date: string | null;
};

/** The alerts of birthdays of one recipient, read with the administrative key. */
export async function alertRows(
  nest: CasaNest,
  recipient: string,
): Promise<AlertRow[]> {
  const { data, error } = await userOf(nest, firstAccount(nest))
    .admin.from("notifications")
    .select("id, kind, read_at, snoozed_at, days_before, occasion_date")
    .eq("household_id", nest.householdId)
    .eq("recipient_member_id", memberId(nest, recipient))
    .in("kind", ["child_birthday_soon", "occasion_reminder"])
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error("Lettura degli avvisi di prova fallita");
  return (data ?? []) as AlertRow[];
}

/** The scene of CA-1: Sofia turns `AGE` on D + 30, the job runs on D at 9:00. */
export async function sofiaAlert(nest: CasaNest): Promise<void> {
  await setBirth(nest, "Sofia", birthFor(d(30)));
  await runBirthdays(nest, dAt(0, "09:00"));
}

/** The scene of CA-6: «Nonna Anna» (a birthday with no members) on D + 7, the job runs on D at 9:00. */
export async function nonnaAnnaAlert(nest: CasaNest): Promise<string> {
  const id = await saveOccasion(nest, "Marco", {
    kind: "birthday",
    title: "Nonna Anna",
    on: d(7),
  });
  await runBirthdays(nest, dAt(0, "09:00"));
  return id;
}

/** An alert of 30 days put directly in the table (administrative key): for a day the job cannot reach. */
export async function insertBirthdaySoon(
  nest: CasaNest,
  recipient: string,
  occasionDate: Day,
  createdAt: Date,
): Promise<void> {
  const { error } = await userOf(nest, firstAccount(nest))
    .admin.from("notifications")
    .insert({
      household_id: nest.householdId,
      recipient_member_id: memberId(nest, recipient),
      kind: "child_birthday_soon",
      birthday_member_id: memberId(nest, "Sofia"),
      occasion_date: occasionDate,
      days_before: 30,
      created_at: createdAt.toISOString(),
    });
  if (error) {
    throw new Error(`Avviso di prova non inserito (${error.code ?? "?"})`);
  }
}

// ------------------------------------------------------------------- page

/** Opens `path` as `who` with the clock of the browser at D + `n`, 12:00. */
export async function openAt(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  who: string,
  n: number,
  options: { path?: string; pause?: boolean } = {},
): Promise<void> {
  await open(page, baseURL, nest, who, { time: dAt(n, "12:00"), ...options });
}

const escapeRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The text of the row is exactly `sentence` (the hidden «Nuova. » of a new row aside). */
export async function expectSentence(
  row: Locator,
  sentence: string,
): Promise<void> {
  await expect(textOf(row)).toHaveText(
    new RegExp(`^(Nuova\\. )?${escapeRegExp(sentence)}$`),
  );
}

export const prepareLink = (row: Locator): Locator =>
  row.getByRole("link", { name: "Prepara la lista", exact: true });
export const laterButton = (row: Locator): Locator =>
  row.getByRole("button", { name: "Dopo", exact: true });
/** The row has no button and no link of its own. */
export async function expectNoActions(row: Locator): Promise<void> {
  await expect(row.getByRole("button")).toHaveCount(0);
  await expect(row.getByRole("link")).toHaveCount(0);
}

export const RPC_SNOOZE = /\/rest\/v1\/rpc\/snooze_child_birthday_alert(\?|$)/;
export const RPC_LIST_OCCASIONS = /\/rest\/v1\/rpc\/list_occasions(\?|$)/;

/** «Dopo» is answered with `55000` (the database refuses). */
export async function refuseSnooze(page: Page): Promise<void> {
  await page.route(RPC_SNOOZE, async (route) => {
    if (route.request().method() !== "POST") {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: CORS,
      body: JSON.stringify({
        code: "55000",
        message: "this alert cannot be put off",
      }),
    });
  });
}

/**
 * Records the body of every document, fetch and xhr answer of the page, from
 * now on. Returns the function that gives all of them as one text.
 */
export function recordResponses(page: Page): () => Promise<string> {
  const pending: Promise<string>[] = [];
  page.on("response", (response) => {
    const type = response.request().resourceType();
    if (type !== "document" && type !== "fetch" && type !== "xhr") return;
    // A stream that never ends (events) has no body to read.
    if ((response.headers()["content-type"] ?? "").includes("event-stream")) {
      return;
    }
    let timer: NodeJS.Timeout | undefined;
    const unread = new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve(""), 5_000);
    });
    pending.push(
      Promise.race([
        response.text().then(
          (body) => `${response.url()}\n${body}`,
          () => "",
        ),
        unread,
      ]).finally(() => clearTimeout(timer)),
    );
  });
  return async () => (await Promise.all(pending)).join("\n");
}
