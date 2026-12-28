import { expect, test, type Page } from "@playwright/test";
import { createLocalAdminClient } from "./admin-locale";
import { STANDARD_FAKE_ACCOUNT, fakeCalendar } from "./calendar-fake";
import {
  createThrowawayUser,
  throwawayConfigured,
  throwawaySkipReason,
  type ThrowawayUser,
} from "./throwaway-user";

// Throwaway creators of a Nest for the first start (A21 #554). Every test gets
// its own user, deleted at the end.

export type Type = "single" | "couple" | "family_with_children" | "roommates";

export type MemberRow = {
  name: string;
  kind: "adult" | "child" | "pet";
  color: string;
  birth_date?: string;
};

export type Creator = {
  user: ThrowawayUser;
  householdId: string;
  /** Member id by name */
  members: Record<string, string>;
};

export const isMobile = () => test.info().project.name === "mobile";

export const visible = { visible: true } as const;

export function needsUsers() {
  test.skip(!throwawayConfigured(), throwawaySkipReason);
}

export const admin = () => createLocalAdminClient();

/** A user with a name and no Nest. */
export async function withUser(
  displayName: string,
  body: (user: ThrowawayUser) => Promise<void>,
) {
  needsUsers();
  const user = await createThrowawayUser(displayName);
  try {
    await body(user);
  } finally {
    await user.remove();
  }
}

/** A user who created a Nest the way step 1 does, plus other members. */
export async function withCreator(
  type: Type,
  members: MemberRow[],
  body: (creator: Creator) => Promise<void>,
  displayName = "Marco Bianchi",
) {
  await withUser(displayName, async (user) => {
    const created = await user.client.rpc("create_household", {
      name: "Casa Bianchi",
      household_type: type,
      member_name: "Marco",
      color: "pomodoro",
    });
    if (created.error) throw new Error("Creazione del Nest di prova fallita");
    const household = await user.client.rpc("current_household_id");
    if (household.error || !household.data) throw new Error("Nest assente");
    const householdId = household.data as string;
    for (const member of members) {
      const added = await user.client.rpc("add_household_member", {
        p_name: member.name,
        p_kind: member.kind,
        p_color: member.color,
        ...(member.birth_date ? { p_birth_date: member.birth_date } : {}),
        ...(member.kind === "pet" ? { p_species: "dog" } : {}),
      });
      if (added.error) throw new Error(`Membro di prova: ${member.name}`);
    }
    const rows = await admin()
      .from("household_members")
      .select("id, name")
      .eq("household_id", householdId);
    if (rows.error) throw new Error("Membri di prova non letti");
    await body({
      user,
      householdId,
      members: Object.fromEntries(rows.data.map((r) => [r.name, r.id])),
    });
  });
}

export async function invitations(memberId: string) {
  const { data, error } = await admin()
    .from("invitations")
    .select("token, status, message, expires_at")
    .eq("member_id", memberId);
  if (error) throw new Error("Inviti di prova non letti");
  return data;
}

export async function signIn(
  page: Page,
  user: ThrowawayUser,
  baseURL: string | undefined,
) {
  await user.signInContext(page.context(), baseURL as string);
}

/**
 * Links a fake Outlook account with `count` events in the next days, through
 * step 3 of the first start. The events are not synchronised yet. The caller
 * calls `reset(userId)` on the returned fake in a `finally`.
 */
export async function linkOutlook(
  page: Page,
  baseURL: string,
  creator: Creator,
  count: number,
) {
  const day = 24 * 60 * 60 * 1000;
  const fake = fakeCalendar(baseURL);
  const userId = creator.user.id;
  await fake.setup({
    userId,
    ...STANDARD_FAKE_ACCOUNT,
    provider: "outlook",
    nextConsent: true,
  });
  await fake.setEvents({
    userId,
    email: STANDARD_FAKE_ACCOUNT.email,
    provider: "outlook",
    calendarId: "personale",
    events: Array.from({ length: count }, (_, i) => {
      const start = new Date(Date.now() + (i + 1) * day);
      return {
        id: `evento-${i}`,
        title: `Impegno ${i}`,
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 3_600_000).toISOString(),
      };
    }),
  });
  await signIn(page, creator.user, baseURL);
  await page.goto("/onboarding/calendario");
  await button(page, "Collega Outlook").click();
  await page.getByRole("link", { name: "Consenti", exact: true }).click();
  await expect(
    page.getByText("Collegato", { exact: true }).filter(visible),
  ).toBeVisible();
  return fake;
}

/** Opens a page of the first start and waits for its only heading. */
export async function openStep(page: Page, path: string, title: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
}

export const LAURA: MemberRow = {
  name: "Laura",
  kind: "adult",
  color: "glicine",
};

/** Buttons and links of the visible layout. */
export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter(visible);
export const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).filter(visible);
export const text = (page: Page, value: string) =>
  page.getByText(value, { exact: true }).filter(visible);
export const steps = (page: Page, current: number, total: number) =>
  page
    .getByRole("progressbar", { name: `Passo ${current} di ${total}` })
    .filter(visible);
