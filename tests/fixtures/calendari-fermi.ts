import { randomBytes, randomUUID } from "node:crypto";
import { test as base, expect } from "@playwright/test";
import { createEvent } from "./calendario";
import { buildNest, type CasaNest, type MemberSpec } from "./casa";

// Linked accounts that are not being updated, for the rows «in ritardo» of
// Settimana and Giorno (#1113). The accounts are written with the
// administrative key straight into the tables (no provider is ever called): the
// test chooses state, instants and which calendars are on. Every test builds its
// own Nests and removes them.

/** Wednesday 9 December 2026, 16:00 in Rome (CET). In the past of the sign-in. */
export const NOW = new Date("2026-12-09T15:00:00Z");
export const TODAY_KEY = "2026-12-09";
export const WEEK_KEY = "2026-12-07";

export const TODAY_1420 = "2026-12-09T13:20:00Z";
export const YESTERDAY_1820 = "2026-12-08T17:20:00Z";
export const OCTOBER_18_1420 = "2026-10-18T12:20:00Z";

export type Provider = "google" | "outlook" | "icloud";

export type CalendarSpec = {
  name: string;
  visibility?: "household" | "busy" | "private";
  /** Switched on; true by default */
  on?: boolean;
};

export type AccountState = {
  status?: "active" | "temporary_error" | "reconnect";
  lastSyncedAt?: string | null;
};

export type LinkedAccount = {
  id: string;
  email: string;
  /** Changes state and last update, as the synchronisation service would. */
  set: (state: AccountState) => Promise<void>;
};

/**
 * Links a fake account to an adult of the Nest. `active` by default, last
 * updated today at 14:20.
 */
export async function linkAccount(
  nest: CasaNest,
  who: string,
  provider: Provider,
  calendars: CalendarSpec[],
  state: AccountState = {},
): Promise<LinkedAccount> {
  const user = nest.users[who];
  const memberId = nest.members[who];
  if (!user || !memberId) throw new Error(`${who} non ha un account di prova`);
  const unique = randomUUID().slice(0, 8);
  const email = `privata.${who.toLowerCase()}.${unique}@example.test`;
  const id = randomUUID();
  const status = state.status ?? "active";
  const { error } = await user.admin.from("calendar_accounts").insert({
    id,
    household_id: nest.householdId,
    member_id: memberId,
    provider,
    provider_account_id: `prova-${unique}`,
    email,
    status,
    failing_since: status === "active" ? null : "2026-12-09T12:00:00Z",
    last_synced_at:
      state.lastSyncedAt === undefined ? TODAY_1420 : state.lastSyncedAt,
    is_fake: true,
    credentials_ciphertext: `v1:${randomBytes(30).toString("hex")}`,
  });
  if (error) throw new Error("Account collegato di prova non creato");
  if (calendars.length > 0) {
    const { error: calendarsError } = await user.admin
      .from("external_calendars")
      .insert(
        calendars.map((calendar, index) => ({
          household_id: nest.householdId,
          member_id: memberId,
          account_id: id,
          provider_calendar_id: `${unique}-${index}`,
          name: calendar.name,
          is_enabled: calendar.on ?? true,
          direction: "incoming",
          visibility: calendar.visibility ?? "busy",
        })),
      );
    if (calendarsError) throw new Error("Calendari di prova non creati");
  }
  return {
    id,
    email,
    async set(next) {
      const patch: Record<string, unknown> = {};
      if (next.status) {
        patch.status = next.status;
        patch.failing_since =
          next.status === "active" ? null : "2026-12-09T12:00:00Z";
      }
      if (next.lastSyncedAt !== undefined) {
        patch.last_synced_at = next.lastSyncedAt;
      }
      const { error: updateError, count } = await user.admin
        .from("calendar_accounts")
        .update(patch, { count: "exact" })
        .eq("id", id);
      if (updateError || count !== 1) {
        throw new Error("Stato dell'account di prova non cambiato");
      }
    },
  };
}

/** Laura's Google account of the criteria: «Lavoro» on, `busy`. */
export const lauraGoogle = (nest: CasaNest, state: AccountState = {}) =>
  linkAccount(nest, "Laura", "google", [{ name: "Lavoro" }], state);

/** Marco's Outlook account of the criteria: «Calendario» and «Privato». */
export const marcoOutlook = (
  nest: CasaNest,
  state: AccountState = {},
  on: { calendar?: boolean; private?: boolean } = {},
) =>
  linkAccount(
    nest,
    "Marco",
    "outlook",
    [
      { name: "Calendario", on: on.calendar ?? true },
      { name: "Privato", visibility: "private", on: on.private ?? true },
    ],
    state,
  );

/** Marco created the Nest before Laura joined: two adults with an account. */
const NEST_A: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
];
const NEST_B: MemberSpec[] = [
  { name: "Paolo", kind: "adult", color: "cobalto", account: true },
];

export const EVENT_TITLE = "Riunione di prova";
export const ALL_DAY_TITLE = "Festa di prova";

/**
 * `nestA`: Marco and Laura, with an event today and one «Tutto il giorno».
 * `nestB`: Paolo alone.
 */
export const test = base.extend<{ nestA: CasaNest; nestB: CasaNest }>({
  nestA: async ({}, provide) => {
    const { nest, cleanup } = await buildNest("Nest A dei ritardi", NEST_A);
    try {
      await createEvent(nest, "Laura", {
        title: EVENT_TITLE,
        day: TODAY_KEY,
        from: "17:00",
        to: "18:00",
        participants: ["Laura", "Marco"],
      });
      await createEvent(nest, "Laura", {
        title: ALL_DAY_TITLE,
        day: TODAY_KEY,
        from: "0:00",
        to: "0:00",
        endDay: "2026-12-10",
        allDay: true,
        participants: ["Laura", "Marco"],
      });
      await provide(nest);
    } finally {
      await cleanup();
    }
  },
  nestB: async ({}, provide) => {
    const { nest, cleanup } = await buildNest("Nest B dei ritardi", NEST_B);
    try {
      await provide(nest);
    } finally {
      await cleanup();
    }
  },
});

export { expect };
