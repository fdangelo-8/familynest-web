import { expect, type Page, type Route } from "@playwright/test";
import { addDaysToDayKey, todayKeyInRome } from "../../src/lib/datetime";
import { addDays, romeDay, romeInstant } from "./casa";
import { waitForStreamReveal } from "./stream-reveal";
import { createThrowawayUser, type ThrowawayUser } from "./throwaway-user";

// Shared by tests/e2e/il-tuo-nest.spec.ts, tests/e2e/membro-nest.spec.ts and
// tests/a11y/il-tuo-nest.spec.ts (A13, #546, «Il tuo Nest», scheda adulto,
// invito). Test data of §8 of docs/specifiche/546-il-tuo-nest.md, with Giorgia
// in place of Giulia.
//
// Every test builds the Nest it needs with throwaway users, marked as test
// users and deleted at the end (LEZIONI). Writes that the user would do go
// through the session of the user; the administrative key only prepares what
// the app cannot do (dates in the past, an adult with an account who is not
// the owner, a member added «in the meantime») and reads the result.

export type InviteState = "valid" | "expired" | "unsent" | "none";

export type NestOptions = {
  /** Laura, an adult with an account who only participates (default yes) */
  laura?: boolean;
  /** Sofia and Tommaso (default yes) */
  children?: boolean;
  /** Biscotto and Miele (default yes) */
  pets?: boolean;
  /**
   * Giorgia, invited yesterday at 12:00: `valid` (6 days left), `expired`
   * (expired yesterday), `unsent` (no invitation row) or `none` (not there).
   * Default `valid`.
   */
  giorgia?: InviteState;
};

export type NestA = {
  marco: ThrowawayUser;
  laura: ThrowawayUser | null;
  householdId: string;
  /** Member ids by name (Marco, Laura, Sofia, Tommaso, Biscotto, Miele, Giorgia) */
  ids: Record<string, string>;
  /** Members of the Nest read with the administrative key */
  members: () => Promise<MemberRow[]>;
  /** Adds a member «in the meantime» with the administrative key */
  addDirect: (spec: {
    name: string;
    kind: "adult" | "child" | "pet";
    color: ColorCode;
  }) => Promise<string>;
};

export type ColorCode =
  | "pomodoro"
  | "glicine"
  | "salvia"
  | "cobalto"
  | "peonia"
  | "ceruleo"
  | "lampone"
  | "basilico"
  | "zafferano"
  | "cannella";

export type MemberRow = {
  id: string;
  name: string;
  kind: string;
  color: string;
  is_admin: boolean;
  user_id: string | null;
};

/** A date of birth that makes the child (or pet) `n` years old today. */
export const bornYearsAgo = (n: number) =>
  addDaysToDayKey(todayKeyInRome(), -(365 * n + Math.ceil(n / 4) + 40));

/** The four sentences and colours of the invited person of the tests. */
export const GIORGIA = { name: "Giorgia", color: "peonia" } as const;

async function householdOf(user: ThrowawayUser): Promise<string> {
  const { data, error } = await user.client.rpc("current_household_id");
  if (error || !data) throw new Error("Nest di prova non letto");
  return data as string;
}

async function memberRows(
  user: ThrowawayUser,
  householdId: string,
): Promise<MemberRow[]> {
  const { data, error } = await user.admin
    .from("household_members")
    .select("id, name, kind, color, is_admin, user_id")
    .eq("household_id", householdId)
    .order("created_at", { ascending: true });
  if (error) throw new Error("Lettura dei membri di prova fallita");
  return data as MemberRow[];
}

/** Token and dates of the pending invitation of a member (administrative key). */
export async function pendingInvitation(user: ThrowawayUser, memberId: string) {
  const { data, error } = await user.admin
    .from("invitations")
    .select("id, token, status, message, created_at, expires_at")
    .eq("member_id", memberId)
    .eq("status", "pending");
  if (error) throw new Error("Lettura degli inviti di prova fallita");
  return data as {
    id: string;
    token: string;
    status: string;
    message: string | null;
    created_at: string;
    expires_at: string;
  }[];
}

/** Every invitation of a member, whatever its status. */
export async function allInvitations(user: ThrowawayUser, memberId: string) {
  const { data, error } = await user.admin
    .from("invitations")
    .select("id, token, status, message, created_at, expires_at")
    .eq("member_id", memberId);
  if (error) throw new Error("Lettura degli inviti di prova fallita");
  return data as {
    id: string;
    token: string;
    status: string;
    message: string | null;
    created_at: string;
    expires_at: string;
  }[];
}

/**
 * Nest A of the criteria: Marco (organizes) with Casa Bianchi, Laura
 * (participates, with an account, with the Nest since September 2026), Sofia
 * (9 years), Tommaso (6), Biscotto (dog, 4), Miele (cat) and Giorgia, invited
 * yesterday at 12:00 (colour Rosa).
 */
export async function withNestA(
  body: (nest: NestA) => Promise<void>,
  options: NestOptions = {},
) {
  const {
    laura: withLaura = true,
    children = true,
    pets = true,
    giorgia = "valid",
  } = options;
  const marco = await createThrowawayUser("Marco Bianchi");
  let lauraUser: ThrowawayUser | null = null;
  try {
    const created = await marco.client.rpc("create_household", {
      name: "Casa Bianchi",
      household_type: "family_with_children",
      member_name: "Marco",
      color: "pomodoro",
    });
    if (created.error) throw new Error("Nest di prova non creato");
    const householdId = await householdOf(marco);

    if (withLaura) {
      lauraUser = await createThrowawayUser("Laura Bianchi");
      const { error } = await marco.admin.from("household_members").insert({
        household_id: householdId,
        kind: "adult",
        name: "Laura",
        color: "glicine",
        user_id: lauraUser.id,
        joined_at: "2026-09-15T10:00:00.000Z",
      });
      if (error) throw new Error("Laura di prova non aggiunta");
    }

    const add = async (values: {
      name: string;
      kind: "child" | "pet";
      color: ColorCode;
      birth?: string;
      species?: "dog" | "cat";
    }) => {
      const { error } = await marco.client.rpc("add_household_member", {
        p_name: values.name,
        p_kind: values.kind,
        p_color: values.color,
        ...(values.birth ? { p_birth_date: values.birth } : {}),
        ...(values.species ? { p_species: values.species } : {}),
      });
      if (error)
        throw new Error(`Membro di prova non aggiunto: ${values.name}`);
    };
    if (children) {
      await add({
        name: "Sofia",
        kind: "child",
        color: "salvia",
        birth: bornYearsAgo(9),
      });
      await add({
        name: "Tommaso",
        kind: "child",
        color: "cobalto",
        birth: bornYearsAgo(6),
      });
    }
    if (pets) {
      await add({
        name: "Biscotto",
        kind: "pet",
        color: "zafferano",
        birth: bornYearsAgo(4),
        species: "dog",
      });
      await add({
        name: "Miele",
        kind: "pet",
        color: "cannella",
        species: "cat",
      });
    }

    if (giorgia !== "none") {
      const invited = await marco.client.rpc("invite_adult", {
        p_name: GIORGIA.name,
        p_color: GIORGIA.color,
      });
      if (invited.error) throw new Error("Invito di prova non creato");
      const giorgiaId = invited.data as string;
      if (giorgia === "unsent") {
        const { error } = await marco.admin
          .from("invitations")
          .delete()
          .eq("member_id", giorgiaId);
        if (error) throw new Error("Invito di prova non tolto");
      } else {
        const yesterday = addDays(romeDay(), -1);
        const sent =
          giorgia === "valid"
            ? romeInstant(yesterday, 12, 0)
            : romeInstant(addDays(yesterday, -7), 12, 0);
        const expires =
          giorgia === "valid"
            ? romeInstant(addDays(yesterday, 7), 12, 0)
            : romeInstant(yesterday, 12, 0);
        const { error } = await marco.admin
          .from("invitations")
          .update({
            created_at: sent.toISOString(),
            expires_at: expires.toISOString(),
          })
          .eq("member_id", giorgiaId);
        if (error) throw new Error("Date dell'invito di prova non scritte");
      }
    }

    const rows = await memberRows(marco, householdId);
    const ids = Object.fromEntries(rows.map((row) => [row.name, row.id]));
    const nest: NestA = {
      marco,
      laura: lauraUser,
      householdId,
      ids,
      members: () => memberRows(marco, householdId),
      async addDirect(spec) {
        const { data, error } = await marco.admin
          .from("household_members")
          .insert({
            household_id: householdId,
            kind: spec.kind,
            name: spec.name,
            color: spec.color,
          })
          .select("id")
          .single();
        if (error || !data)
          throw new Error(`Membro di prova non aggiunto: ${spec.name}`);
        return data.id as string;
      },
    };
    await body(nest);
  } finally {
    await lauraUser?.remove();
    await marco.remove();
  }
}

/**
 * Laura shares a calendar: «Google «Lavoro»» seen by the Nest as «occupata».
 * Written with the administrative key: the link with Google is not part of
 * this page.
 */
export async function giveLauraACalendar(nest: NestA) {
  const lauraId = nest.ids["Laura"];
  if (!lauraId) throw new Error("Laura non c'è");
  const account = await nest.marco.admin
    .from("calendar_accounts")
    .insert({
      household_id: nest.householdId,
      member_id: lauraId,
      provider: "google",
      provider_account_id: "laura-a13-test",
      email: "laura-a13@example.test",
      credentials_ciphertext: `v1:${"a".repeat(40)}`,
      is_fake: true,
    })
    .select("id")
    .single();
  if (account.error || !account.data)
    throw new Error("Account di calendario di prova non scritto");
  const { error } = await nest.marco.admin.from("external_calendars").insert({
    household_id: nest.householdId,
    member_id: lauraId,
    account_id: account.data.id,
    provider_calendar_id: "lavoro-a13",
    name: "Lavoro",
    is_enabled: true,
    visibility: "busy",
  });
  if (error) throw new Error("Calendario di prova non scritto");
}

export type CoupleNest = {
  anna: ThrowawayUser;
  luca: ThrowawayUser;
  ids: Record<string, string>;
};

/**
 * Nest C in coppia: Anna creates it, invites Luca, Luca enters with the real
 * function (so the database makes both of them organize).
 */
export async function withCouple(
  body: (nest: CoupleNest) => Promise<void>,
  nestName = "Casa Neri",
) {
  const anna = await createThrowawayUser("Anna Neri");
  const luca = await createThrowawayUser("Luca Neri");
  try {
    const created = await anna.client.rpc("create_household", {
      name: nestName,
      household_type: "couple",
      member_name: "Anna",
      color: "pomodoro",
    });
    if (created.error) throw new Error("Nest in coppia non creato");
    const invited = await anna.client.rpc("invite_adult", {
      p_name: "Luca",
      p_color: "glicine",
    });
    if (invited.error) throw new Error("Invito di Luca non creato");
    const lucaId = invited.data as string;
    const invitation = await pendingInvitation(anna, lucaId);
    const accepted = await luca.client.rpc("accept_invitation_with_color", {
      p_token: invitation[0]!.token,
      p_color: "glicine",
    });
    if (accepted.error) throw new Error("Invito di Luca non accettato");
    const householdId = await householdOf(anna);
    const rows = await memberRows(anna, householdId);
    await body({
      anna,
      luca,
      ids: Object.fromEntries(rows.map((row) => [row.name, row.id])),
    });
  } finally {
    await luca.remove();
    await anna.remove();
  }
}

/** A user alone in a Nest (Elena, Nest D) or with another name. */
export async function withAlone(
  body: (user: ThrowawayUser) => Promise<void>,
  options: { member?: string; nest?: string } = {},
) {
  const member = options.member ?? "Elena";
  const user = await createThrowawayUser(`${member} Rossi`);
  try {
    const created = await user.client.rpc("create_household", {
      name: options.nest ?? "Casa Rossi",
      household_type: "single",
      member_name: member,
      color: "pomodoro",
    });
    if (created.error) throw new Error("Nest di prova non creato");
    await body(user);
  } finally {
    await user.remove();
  }
}

// ----------------------------------------------------------------- browser

/** Signs the user in, opens the path and waits for the h1 and the whole page. */
export async function openAs(
  page: Page,
  user: ThrowawayUser,
  baseURL: string | undefined,
  path = "/nest",
  heading: string | RegExp = "Il tuo Nest",
) {
  await user.signInContext(page.context(), baseURL as string);
  await page.goto(path);
  await expect(
    page.getByRole("heading", { level: 1, name: heading }),
  ).toBeAttached();
  await waitForStreamReveal(page);
}

/** The server action POST of the page (not the Next.js route announcer). */
export const isServerAction = (route: Route) => {
  const request = route.request();
  return request.method() === "POST" && !!request.headers()["next-action"];
};

/** Aborts every server action POST under `glob` (network down). */
export async function cutActions(page: Page, glob: string) {
  await page.route(glob, async (route) => {
    if (isServerAction(route)) await route.abort("connectionfailed");
    else await route.continue();
  });
}

/** Counts the server action POST under `glob` and lets them through. */
export async function countActions(page: Page, glob: string) {
  const counter = { count: 0 };
  await page.route(glob, async (route) => {
    if (isServerAction(route)) counter.count += 1;
    await route.continue();
  });
  return counter;
}

/**
 * Records the body of every document, fetch and xhr answer of the page, to
 * look for names, ids and tokens that must not reach the browser (LEZIONI).
 */
export function recordAnswers(page: Page) {
  const pending: Promise<string>[] = [];
  const urls: string[] = [];
  page.on("response", (response) => {
    const type = response.request().resourceType();
    if (!["document", "fetch", "xhr"].includes(type)) return;
    urls.push(response.url());
    pending.push(response.text().catch(() => ""));
  });
  return {
    urls: () => [...urls],
    /** Every body recorded so far, joined */
    text: async () => (await Promise.all(pending)).join("\n"),
  };
}

/** Day written as the app writes it for a person who has just been invited. */
export const SENT_TODAY = "Invito mandato oggi · vale ancora 7 giorni";
export const SENT_YESTERDAY = "Invito mandato ieri · vale ancora 6 giorni";
