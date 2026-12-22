import { mkdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test as base, type Page } from "@playwright/test";
import type { Database } from "../../src/types/database";
import { skipReason, usersConfigured, type TestUserKey } from "./auth";

// Helpers for the shopping list tests (#21): data set-up through the API with
// the session of a test user (RLS applies, no secret key), a lock that keeps
// the tests on the same Nests in series, and the geometry of the "strappo".
//
// Credentials come only from environment variables (see tests/fixtures/auth.ts).

export const HOME_A = "11111111-1111-4111-8111-111111111111";
export const HOME_B = "22222222-2222-4222-8222-222222222222";

type Client = SupabaseClient<Database>;

const clients = new Map<string, Promise<Client>>();

/** Signed-in API client of a test user (A = Marco, B = Giulia, B2 = Paolo). */
export function apiAs(key: TestUserKey): Promise<Client> {
  let client = clients.get(key);
  if (!client) {
    client = (async () => {
      const created = createClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL as string,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      const { error } = await created.auth.signInWithPassword({
        email: process.env[`TEST_USER_${key}_EMAIL`] ?? "",
        password: process.env[`TEST_USER_${key}_PASSWORD`] ?? "",
      });
      if (error) throw new Error(`Accesso API fallito per ${key}`);
      return created;
    })();
    clients.set(key, client);
  }
  return client;
}

/**
 * Empties the shopping list of the Nest of a user (takes everything, tears it).
 * The page under test updates first and writes later (offline queue), so a
 * write of the page can land between the read and the tear: the whole job is
 * repeated from a fresh read until it goes through.
 */
export async function resetShopping(key: TestUserKey): Promise<void> {
  const api = await apiAs(key);
  await expect(async () => {
    const { data, error } = await api
      .from("shopping_items")
      .select("id, checked_at");
    if (error) throw new Error("Lettura della spesa fallita");
    const open = (data ?? []).filter((row) => !row.checked_at);
    if (open.length > 0) {
      const { error: takeError } = await api
        .from("shopping_items")
        .update({ checked_at: new Date().toISOString() })
        .in(
          "id",
          open.map((row) => row.id),
        );
      if (takeError) throw new Error("Spunta della spesa fallita");
    }
    const ids = (data ?? []).map((row) => row.id);
    if (ids.length > 0) {
      const { error: clearError } = await api.rpc(
        "clear_checked_shopping_items",
        { item_ids: ids },
      );
      if (clearError)
        throw new Error(`Pulizia della spesa fallita: ${clearError.message}`);
    }
  }).toPass({ timeout: 20_000, intervals: [100, 250, 500, 1000] });
}

export type NewItem = string | { name: string; quantity?: string };

/** Adds things in order (one request each, so the creation order is certain). */
export async function addShopping(
  key: TestUserKey,
  items: NewItem[],
): Promise<void> {
  const api = await apiAs(key);
  for (const item of items) {
    const row = typeof item === "string" ? { name: item } : item;
    const { error } = await api.from("shopping_items").insert(row);
    if (error) throw new Error("Aggiunta alla spesa fallita");
  }
}

/** Takes things in order: the last one in the list is the last one taken. */
export async function takeShopping(
  key: TestUserKey,
  names: string[],
): Promise<void> {
  const api = await apiAs(key);
  for (const name of names) {
    const { data } = await api
      .from("shopping_items")
      .select("id")
      .eq("name", name)
      .is("checked_at", null);
    const id = data?.[0]?.id;
    if (!id) throw new Error("Cosa da spuntare non trovata");
    const { error } = await api
      .from("shopping_items")
      .update({ checked_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error("Spunta fallita");
  }
}

/** Tears all the taken things through the API (what another member does). */
export async function tearShopping(key: TestUserKey): Promise<void> {
  const api = await apiAs(key);
  const { data } = await api
    .from("shopping_items")
    .select("id")
    .not("checked_at", "is", null);
  const ids = (data ?? []).map((row) => row.id);
  if (ids.length === 0) return;
  const { error } = await api.rpc("clear_checked_shopping_items", {
    item_ids: ids,
  });
  if (error) throw new Error("Strappo fallito");
}

/** What the database holds for the Nest of the user, in the order of the page. */
export async function readShopping(key: TestUserKey): Promise<{
  toTake: string[];
  taken: string[];
}> {
  const api = await apiAs(key);
  const { data, error } = await api
    .from("shopping_items")
    .select("name, checked_at, created_at, id");
  if (error) throw new Error("Lettura della spesa fallita");
  const rows = data ?? [];
  return {
    toTake: rows
      .filter((row) => row.checked_at === null)
      .sort(
        (a, b) =>
          a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
      )
      .map((row) => row.name),
    taken: rows
      .filter((row) => row.checked_at !== null)
      .sort(
        (a, b) =>
          (b.checked_at as string).localeCompare(a.checked_at as string) ||
          a.id.localeCompare(b.id),
      )
      .map((row) => row.name),
  };
}

/** The ids of the things of the Nest of the user (for privacy checks). */
export async function idsOfShopping(key: TestUserKey): Promise<string[]> {
  const api = await apiAs(key);
  const { data, error } = await api.from("shopping_items").select("id");
  if (error) throw new Error("Lettura della spesa fallita");
  return (data ?? []).map((row) => row.id);
}

// ---------------------------------------------------------------------- lock

// Desktop and mobile run in parallel and share the same two Nests: the tests
// that touch a shopping list take this lock, so they run one at a time.
const LOCK_DIR = join(tmpdir(), "familynest-spesa-test-lock");
const STALE_MS = 3 * 60 * 1000;

function tryLock(): boolean {
  try {
    mkdirSync(LOCK_DIR);
    return true;
  } catch {
    try {
      if (Date.now() - statSync(LOCK_DIR).mtimeMs > STALE_MS) {
        rmSync(LOCK_DIR, { recursive: true, force: true });
      }
    } catch {
      // the other test just released it
    }
    return false;
  }
}

/**
 * `test` with the lock and clean lists: before and after each test the lists
 * of Casa D'Angelo and Casa Bianchi are empty, so every test creates its data.
 */
export const test = base.extend<{ cleanLists: void }>({
  cleanLists: [
    async ({}, provide) => {
      base.skip(!usersConfigured("A", "B"), skipReason("A", "B"));
      await expect
        .poll(() => tryLock(), {
          timeout: 20 * 60 * 1000,
          intervals: [50, 100, 250],
        })
        .toBe(true);
      try {
        await resetShopping("A");
        await resetShopping("B");
        await provide();
      } finally {
        try {
          await resetShopping("A");
          await resetShopping("B");
        } finally {
          rmSync(LOCK_DIR, { recursive: true, force: true });
        }
      }
    },
    // The wait for the lock must not eat the time of the test.
    { auto: true, timeout: 21 * 60 * 1000 },
  ],
});

// --------------------------------------------------------------------- helpers

/**
 * Checks that `predicate` stays true for `ms` milliseconds (to prove that
 * nothing happens, without a fixed wait).
 */
export async function holdsFor(
  ms: number,
  predicate: () => Promise<boolean>,
  message: string,
): Promise<void> {
  const start = Date.now();
  let failed = false;
  await expect
    .poll(
      async () => {
        if (!(await predicate())) failed = true;
        return failed || Date.now() - start >= ms;
      },
      { timeout: ms + 10_000, intervals: [100] },
    )
    .toBe(true);
  expect(failed, message).toBe(false);
}

/**
 * Tells when the realtime server really listens to the database for this page.
 * The channel is «SUBSCRIBED» for the app as soon as it joins, but the server
 * starts watching the table a moment later and says so with the system message
 * «Subscribed to PostgreSQL»; a change made before that is never sent (the
 * flake of #780, #729). Call it before the page is opened, then wait with
 * `expect.poll(listens).toBe(true)` before a second person writes.
 */
export function watchRealtime(page: Page): () => boolean {
  let listening = false;
  page.on("websocket", (socket) => {
    if (!/\/realtime\/v1\/websocket/.test(socket.url())) return;
    socket.on("framereceived", ({ payload }) => {
      const text = typeof payload === "string" ? payload : payload.toString();
      // Frame of the protocol v2: [join_ref, ref, topic, event, payload].
      let frame: unknown;
      try {
        frame = JSON.parse(text);
      } catch {
        return;
      }
      if (!Array.isArray(frame)) return;
      const [, , topic, event, body] = frame as [
        unknown,
        unknown,
        unknown,
        unknown,
        { message?: unknown; status?: unknown } | null,
      ];
      if (
        typeof topic === "string" &&
        topic.startsWith("realtime:shopping-items-") &&
        event === "system" &&
        body?.status === "ok" &&
        body.message === "Subscribed to PostgreSQL"
      ) {
        listening = true;
      }
    });
    // A closed socket is no longer listening: the app opens another one.
    socket.on("close", () => {
      listening = false;
    });
  });
  return () => listening;
}

// ------------------------------------------------------- the page (A7, #540)

/** The title of the column: «Spesa», with the count on the phone. */
export const spesaTitle = (page: Page) =>
  page.getByRole("heading", { level: 2, name: /^Spesa/ });

/** The quick field: always there on the computer, after the + on the phone. */
export const spesaField = (page: Page) =>
  page.getByRole("textbox", { name: "Aggiungi alla spesa" });

/** The phone shape: the field is closed until the + opens it. */
export function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) < 900;
}

/** Waits for the list to be read (the title is drawn while it loads). */
export async function waitSpesaReady(page: Page): Promise<void> {
  await expect(spesaTitle(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("spesa-caricamento")).toHaveCount(0, {
    timeout: 20_000,
  });
}

/** Opens the field on the phone (nothing to do on the computer). */
export async function showSpesaField(page: Page): Promise<void> {
  if (isPhone(page) && (await spesaField(page).count()) === 0) {
    await page.getByTestId("spesa-piu").click();
  }
  await expect(spesaField(page)).toBeVisible();
}

/** «Svuota» (not the one of the sheet «Svuota la lista»). */
export const svuotaButton = (page: Page) =>
  page.getByRole("button", { name: "Svuota", exact: true });

/** The sheet «Svuota la lista» (its title is its name). */
export const svuotaSheet = (page: Page) =>
  page.getByRole("dialog", { name: "Svuota la lista" });

/** Opens «Svuota» and takes out the taken things. */
export async function clearTakenByUi(page: Page): Promise<void> {
  await svuotaButton(page).click();
  const sheet = svuotaSheet(page);
  await expect(sheet).toBeVisible();
  await sheet.getByTestId("sheet-azione-piede").click();
  // The sheet leaves with its exit animation: wait, or the next one is mixed up.
  await expect(sheet).toHaveCount(0);
}

/** Opens «Svuota» and empties the whole list, confirmed. */
export async function clearAllByUi(page: Page): Promise<void> {
  await svuotaButton(page).click();
  const sheet = svuotaSheet(page);
  await expect(sheet).toBeVisible();
  await sheet.getByRole("radio", { name: /^Svuota tutta la lista/ }).click();
  await sheet.getByTestId("sheet-azione-piede").click();
  await page
    .getByRole("alertdialog", { name: "Svuotare tutta la lista?" })
    .getByRole("button", { name: "Svuota tutto" })
    .click();
}
