import { test as base, type Page } from "@playwright/test";
import { buildNest, type CasaNest, type MemberSpec } from "../fixtures/casa";
import { createEvent } from "../fixtures/calendario";
import { open } from "../fixtures/giorno";
import { throwawayConfigured } from "../fixtures/throwaway-user";

// Shared by the visual and accessibility specs of the rows «in ritardo» of the
// linked calendars (#1113). Week of 7-13 June 2021, clock stopped on Wednesday
// 9 at 15:52 in Rome. The accounts are written with the administrative key in a
// throwaway Nest: no provider is called, the mail is never on screen.

export const WEEK = "2021-06-07";
export const DAY = "2021-06-09";
export const NOW = new Date("2021-06-09T13:52:00Z");
export const WEEK_PATH = `/calendario?settimana=${WEEK}`;
export const DAY_PATH = `/calendario/giorno?giorno=${DAY}`;
/** 14:20 in Rome, the same day */
const TODAY_SYNC = "2021-06-09T12:20:00Z";
/** 18:20 in Rome, the day before */
const YESTERDAY_SYNC = "2021-06-08T16:20:00Z";

export const LATE_GOOGLE =
  "Google di Laura è in ritardo: impegni aggiornati alle 14:20.";
export const LATE_ICLOUD =
  "iCloud di Laura è in ritardo: impegni aggiornati alle 14:20.";
export const STUCK_OUTLOOK =
  "Outlook di Marco non si aggiorna più: impegni aggiornati ieri alle 18:20.";
export const LIST = "Calendari collegati in ritardo";

const MEMBERS: MemberSpec[] = [
  { name: "Marco", kind: "adult", color: "pomodoro", account: true },
  { name: "Laura", kind: "adult", color: "glicine", account: true },
  { name: "Sofia", kind: "child", color: "salvia" },
];

export type DelayNest = {
  nest: CasaNest;
  /**
   * «one»: only the Google of Laura is late; «two»: Marco's Outlook too;
   * «icloud»: only the iCloud of Laura is late
   */
  state: (which: "none" | "one" | "two" | "icloud") => Promise<void>;
};

async function addAccount(
  nest: CasaNest,
  who: "Marco" | "Laura",
  provider: "google" | "outlook" | "icloud",
): Promise<string> {
  const admin = nest.users[who]!.admin;
  const owner = {
    household_id: nest.householdId,
    member_id: nest.members[who]!,
  };
  const { error } = await admin.from("calendar_accounts").insert({
    ...owner,
    provider,
    provider_account_id: `${who}-${provider}`,
    email: `${who.toLowerCase()}.${provider}@example.test`,
    is_fake: true,
    // Only the shape the constraint asks for: nothing is behind it.
    credentials_ciphertext: `v1:${"0".repeat(40)}`,
  });
  if (error) throw new Error("Account di prova non creato");
  const { data, error: readError } = await admin
    .from("calendar_accounts")
    .select("id")
    .eq("member_id", owner.member_id)
    .eq("provider", provider)
    .single();
  if (readError || !data) throw new Error("Account di prova non trovato");
  const { error: calendarError } = await admin
    .from("external_calendars")
    .insert({
      ...owner,
      account_id: data.id as string,
      provider_calendar_id: "lavoro",
      name: "Lavoro",
      is_enabled: true,
      visibility: "busy",
    });
  if (calendarError) throw new Error("Calendario di prova non creato");
  return data.id as string;
}

async function buildDelayNest() {
  const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
  try {
    await createEvent(nest, "Marco", {
      title: "Nuoto Sofia",
      day: DAY,
      from: "17:00",
      to: "18:30",
      participants: ["Sofia"],
      escort: "Laura",
      pickup: "Marco",
    });
    await createEvent(nest, "Laura", {
      title: "Pranzo con Chiara",
      day: DAY,
      from: "12:30",
      to: "14:00",
      participants: ["Laura"],
    });
    await createEvent(nest, "Marco", {
      title: "Commercialista",
      day: "2021-06-10",
      from: "17:00",
      to: "18:30",
      participants: ["Marco"],
    });
    const google = await addAccount(nest, "Laura", "google");
    const outlook = await addAccount(nest, "Marco", "outlook");
    const icloud = await addAccount(nest, "Laura", "icloud");
    const admin = nest.users.Marco!.admin;
    const put = async (
      id: string,
      status: "active" | "temporary_error" | "reconnect",
      lastSyncedAt: string,
    ) => {
      const { error } = await admin
        .from("calendar_accounts")
        .update({
          status,
          failing_since: status === "active" ? null : lastSyncedAt,
          last_synced_at: lastSyncedAt,
        })
        .eq("id", id);
      if (error) throw new Error("Stato dell'account di prova non scritto");
    };
    const state: DelayNest["state"] = async (which) => {
      await put(
        google,
        which === "one" || which === "two" ? "temporary_error" : "active",
        TODAY_SYNC,
      );
      await put(
        icloud,
        which === "icloud" ? "temporary_error" : "active",
        TODAY_SYNC,
      );
      await put(
        outlook,
        which === "two" ? "reconnect" : "active",
        YESTERDAY_SYNC,
      );
    };
    return { delays: { nest, state }, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

export const test = base.extend<object, { delays: DelayNest }>({
  delays: [
    async ({}, provide) => {
      if (!throwawayConfigured()) {
        await provide(null as unknown as DelayNest);
        return;
      }
      const { delays, cleanup } = await buildDelayNest();
      try {
        await provide(delays);
      } finally {
        await cleanup();
      }
    },
    { scope: "worker", timeout: 240_000 },
  ],
});

export async function openAt(
  page: Page,
  baseURL: string | undefined,
  nest: CasaNest,
  options: {
    who: "Marco" | "Laura";
    path: string;
    scheme?: "light" | "dark";
    lens?: "io" | "nest";
    pause?: boolean;
  },
) {
  await page.emulateMedia({
    colorScheme: options.scheme ?? "light",
    reducedMotion: "reduce",
  });
  await open(page, baseURL, nest, {
    who: options.who,
    path: options.path,
    now: NOW,
    lens: options.lens,
    pause: options.pause,
  });
}
