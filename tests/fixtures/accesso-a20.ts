import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type BrowserContext, type Page } from "@playwright/test";
import {
  PASSWORD,
  admin,
  createPasswordUser,
  deleteMailsFor,
  newAddress,
  type PasswordUser,
} from "./accesso-password";
import { assertLocalSupabase } from "./admin-locale";
import { waitHydrated } from "./esplora";

// Helpers of tests/e2e/accesso.spec.ts and accesso-consensi.spec.ts (#553).

export const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;
export const AFTER_CONFIRM_COOKIE = "fn-dopo-conferma";
export const SHARED_COOKIE = "fn-telefono-condiviso";

export const PHONE = { width: 390, height: 844 };
export const COMPUTER = { width: 1280, height: 800 };

/**
 * A confirmed account with mail and password and NO consents (made with the
 * administrative key, so it has no step after a confirmation, #1110).
 * With `nest` it also has a Nest.
 */
export async function createUserWithoutConsents(
  options: { nest?: boolean } = {},
): Promise<PasswordUser> {
  const email = newAddress("senza-consensi");
  const client = admin();
  const { data, error } = await client.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: "Carla" },
    app_metadata: { familynest_test_user: true },
  });
  if (error || !data.user) throw new Error("Utente di prova non creato");
  const id = data.user.id;
  const remove = async () => {
    await client.auth.admin.deleteUser(id);
    await deleteMailsFor(email);
  };
  if (options.nest) {
    const own = await signedClient(email, PASSWORD);
    const created = await own.rpc("create_household", {
      name: "Casa di prova",
      household_type: "family_with_children",
      member_name: "Carla",
      color: "salvia",
    });
    if (created.error) {
      await remove();
      throw new Error("Creazione del Nest di prova fallita");
    }
  }
  return { id, email, password: PASSWORD, remove };
}

/**
 * An unconfirmed account WITHOUT a password (email identity only): the case of
 * #1110 that still has to choose one after the link of the mail.
 */
export async function createPasswordlessUser(): Promise<PasswordUser> {
  const email = newAddress("senza-password");
  const client = admin();
  const { data, error } = await client.auth.admin.createUser({
    email,
    email_confirm: false,
    user_metadata: { full_name: "Carla" },
    app_metadata: { familynest_test_user: true },
  });
  if (error || !data.user) throw new Error("Utente di prova non creato");
  const id = data.user.id;
  return {
    id,
    email,
    password: "",
    remove: async () => {
      await client.auth.admin.deleteUser(id);
      await deleteMailsFor(email);
    },
  };
}

/** A new account with mail and password that still has to open its link. */
export const createUnconfirmed = () =>
  createPasswordUser({ confirmed: false, name: "Carla" });

export async function signedClient(
  email: string,
  password: string,
): Promise<SupabaseClient> {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error("Accesso di prova fallito");
  return client;
}

/**
 * Turns the identity of the account into one of Apple or Google. The local
 * stack has no providers and the administrative API cannot write identities:
 * the SQL goes to the meta service of the LOCAL stack only.
 */
export async function setProviderIdentity(
  userId: string,
  provider: "google" | "apple",
): Promise<void> {
  assertLocalSupabase();
  if (!/^[0-9a-f-]{36}$/.test(userId)) throw new Error("Id non valido");
  const key = process.env.SUPABASE_SECRET_KEY as string;
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/pg/query`,
    {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: `update auth.identities set provider = '${provider}', provider_id = '${randomUUID()}' where user_id = '${userId}' returning provider`,
      }),
    },
  );
  const rows = (await response.json().catch(() => null)) as unknown;
  if (!response.ok || !Array.isArray(rows) || rows.length !== 1) {
    throw new Error(`Identità di prova non scritta (${response.status})`);
  }
}

export type ConsentRow = {
  kind: string;
  granted: boolean;
  required_ok: boolean;
};

export async function readConsents(
  email: string,
  password: string,
): Promise<ConsentRow[]> {
  const client = await signedClient(email, password);
  const { data, error } = await client.rpc("get_my_consents");
  if (error) throw new Error("Lettura dei consensi fallita");
  return data as ConsentRow[];
}

export async function displayName(userId: string): Promise<string | null> {
  const { data, error } = await admin()
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .single();
  if (error) throw new Error("Lettura del profilo fallita");
  return data.display_name as string | null;
}

export async function cookieNamed(context: BrowserContext, name: string) {
  return (await context.cookies()).find((cookie) => cookie.name === name);
}

export async function sessionCookies(context: BrowserContext) {
  return (await context.cookies()).filter((c) => SESSION_COOKIE.test(c.name));
}

// ------------------------------------------------------------------ screens

export const consentBox = (
  page: Page,
  which: "termini" | "adulto" | "novita",
) => page.locator(`#accesso-consenso-${which}`);

export const continueButton = (page: Page) =>
  page.getByRole("button", { name: "Continua", exact: true });

/** The three ticks of the page are there, all off, and «Continua» disabled. */
export async function expectBlankConsents(page: Page) {
  for (const which of ["termini", "adulto", "novita"] as const) {
    await expect(consentBox(page, which)).toHaveAttribute(
      "aria-checked",
      "false",
    );
  }
  await expect(continueButton(page)).toBeDisabled();
}

export async function acceptRequired(page: Page, news = false) {
  await waitHydrated(consentBox(page, "termini"));
  await consentBox(page, "termini").check();
  await consentBox(page, "adulto").check();
  if (news) await consentBox(page, "novita").check();
  await continueButton(page).click();
}

export async function savePassword(page: Page, password: string) {
  const save = page.getByRole("button", { name: "Salva la password" });
  await waitHydrated(save);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await save.click();
}
