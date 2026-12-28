// First on purpose: it must run before the Supabase library loads (#1107).
import { restoreStorage } from "./supabase/blocked-storage";
import { createBrowserClient } from "@supabase/ssr";
import { getPublicEnv } from "@/lib/env";
import { failureOf } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/types/database";

restoreStorage();

/**
 * Single writer of the checkmarks (request #949, for #921, #925 and #941):
 * `todos.done_at` and `shopping_items.checked_at`, and their undoing.
 *
 * - The write starts at once and the database always ends with the LAST
 *   choice of each row. For one row there is only one request on its way: a
 *   new choice made meanwhile waits for the answer of the previous one (so
 *   answers in a different order cannot leave the old state), then the final
 *   state is sent.
 * - On `pagehide` and when the page becomes `hidden` the final state of every
 *   row not yet aligned is sent again with `keepalive`
 *   (`createKeepaliveClient`), as `pending-deletions.ts` does.
 * - A `keepalive` request is tracked too: while one is on its way no NORMAL
 *   request of the same row is sent and the page gets no outcome. When it has
 *   answered, the final state is sent again if the keepalive carried a
 *   different one (the arrival order of two requests is not guaranteed). Every
 *   row not yet confirmed gets a keepalive with its wanted state, even if a
 *   normal request with the same state is in flight (#988): the browser
 *   aborts that one on `pagehide`. Repeating the same state is harmless. Only
 *   a keepalive with the same state already on its way makes another useless.
 *   If the normal request then fails but a keepalive with the same state
 *   answered `ok`, the page gets `ok`: the choice is saved.
 * - Known limit: when the page really goes away (`pagehide`), the normal
 *   request still in flight and the keepalive can reach the server in any
 *   order, and the client cannot fix it: nobody is left to resend.
 * - Lives only in the memory of the browser: no storage, no cookie, no title
 *   or name. An entry holds table, id and the wanted state. On the server
 *   every function does nothing (a server module is shared by all users).
 * - Survives the change of page inside the app (same module instance).
 * - A write that fails (network or server) is dropped from memory: the page
 *   gets the outcome, shows its own message and decides whether to try again.
 */

export type CheckTable = "todos" | "shopping_items";

/**
 * - `ok`: the database has the wanted state.
 * - `network`: no answer arrived (status 0 or offline).
 * - `rejected`: the server answered with an error.
 * - `superseded`: a later choice on the same row replaced this one; the
 *   page shows nothing for it, the outcome belongs to the later call.
 */
export type CheckOutcome = "ok" | "network" | "rejected" | "superseded";

type Client = ReturnType<typeof createClient>;

/**
 * A client of the signed-in user whose requests are sent with `keepalive`, so
 * the browser finishes them even if the page goes away (#793). The session is
 * the one of the browser cookies; `isSingleton: false` leaves the shared
 * client of the page as it is. `supabase-js` has no `keepalive` for a single
 * call, so the `fetch` of the client adds it.
 */
export function createKeepaliveClient(): Client {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey, {
    isSingleton: false,
    global: {
      fetch: (input, init) => fetch(input, { ...init, keepalive: true }),
    },
  });
}

/** Sends one state of one row. `keepalive` is true when the page goes away. */
export type SendCheck = (options: {
  table: CheckTable;
  id: string;
  checked: boolean;
  keepalive: boolean;
}) => Promise<"ok" | "network" | "rejected">;

/** The real write: only the one column, nothing is read back. */
const sendToDatabase: SendCheck = async ({ table, id, checked, keepalive }) => {
  try {
    const client = keepalive ? createKeepaliveClient() : createClient();
    const at = checked ? new Date().toISOString() : null;
    const { error, status } =
      table === "todos"
        ? await client.from("todos").update({ done_at: at }).eq("id", id)
        : await client
            .from("shopping_items")
            .update({ checked_at: at })
            .eq("id", id);
    if (!error) return "ok";
    return failureOf(status) === "network" ? "network" : "rejected";
  } catch {
    return "network";
  }
};

type Waiter = { checked: boolean; resolve: (outcome: CheckOutcome) => void };

type Entry = {
  table: CheckTable;
  id: string;
  /** The last state chosen. */
  wanted: boolean;
  send: SendCheck;
  waiters: Waiter[];
  /** Keepalive requests on their way, with the state each one carries. */
  keepalives: { value: boolean; promise: Promise<void> }[];
  /**
   * States carried by keepalives sent since the last normal request began,
   * with the outcome of each (`network` until it has answered).
   */
  keepaliveValues: Map<boolean, "ok" | "network" | "rejected">;
};

const entries = new Map<string, Entry>();
let listening = false;

const EVENT_NAME = "nest:checks-changed";

function keyOf(table: CheckTable, id: string): string {
  return `${table}|${id}`;
}

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function notify(): void {
  if (isBrowser()) window.dispatchEvent(new Event(EVENT_NAME));
}

/** Sends the wanted state; repeats until the database has the last one. */
async function settleKeepalives(entry: Entry): Promise<void> {
  while (entry.keepalives.length > 0) {
    await Promise.all(entry.keepalives.map((k) => k.promise));
  }
}

async function drain(key: string, entry: Entry): Promise<void> {
  while (entries.get(key) === entry) {
    // Never overtake a keepalive still on its way.
    if (entry.keepalives.length > 0) await settleKeepalives(entry);
    const checked = entry.wanted;
    entry.keepaliveValues.clear();
    let outcome: "ok" | "network" | "rejected";
    try {
      outcome = await entry.send({
        table: entry.table,
        id: entry.id,
        checked,
        keepalive: false,
      });
    } catch {
      outcome = "network";
    }
    // A keepalive sent meanwhile must have answered before the outcome.
    if (entry.keepalives.length > 0) await settleKeepalives(entry);
    // The page was hidden and the normal request failed, but a keepalive with
    // the same state reached the database: the choice is saved, no false error.
    if (outcome !== "ok" && entry.keepaliveValues.get(checked) === "ok") {
      outcome = "ok";
    }
    const staleKeepalive = [...entry.keepaliveValues.keys()].some(
      (v) => v !== checked,
    );
    if (entry.wanted !== checked || staleKeepalive) {
      // A later choice arrived: the earlier ones do not need an outcome, the
      // last state is sent next.
      for (const waiter of entry.waiters) {
        if (waiter.checked !== entry.wanted) waiter.resolve("superseded");
      }
      entry.waiters = entry.waiters.filter((w) => w.checked === entry.wanted);
      continue;
    }
    entries.delete(key);
    for (const waiter of entry.waiters) {
      waiter.resolve(waiter.checked === checked ? outcome : "superseded");
    }
    entry.waiters = [];
    notify();
    return;
  }
}

/**
 * Chooses the state of one row (`true` = checked, `false` = unchecked). The
 * write starts at once. Resolves with the outcome of THIS choice, or
 * `superseded` if another choice on the same row came after it.
 */
export function setPendingCheck(
  table: CheckTable,
  id: string,
  checked: boolean,
  send: SendCheck = sendToDatabase,
): Promise<CheckOutcome> {
  if (!isBrowser()) return Promise.resolve("ok");
  ensureListeners();
  const key = keyOf(table, id);
  return new Promise<CheckOutcome>((resolve) => {
    const existing = entries.get(key);
    if (existing) {
      // Older choices still waiting for an answer are replaced.
      for (const waiter of existing.waiters) waiter.resolve("superseded");
      existing.waiters = [{ checked, resolve }];
      existing.wanted = checked;
      notify();
      return;
    }
    const entry: Entry = {
      table,
      id,
      wanted: checked,
      send,
      waiters: [{ checked, resolve }],
      keepalives: [],
      keepaliveValues: new Map(),
    };
    entries.set(key, entry);
    notify();
    void drain(key, entry);
  });
}

/**
 * The state wanted for the row while a write is not yet confirmed, or
 * `undefined` when nothing is waiting. A page that reads again from the
 * server uses it so an old reading does not overwrite the row.
 */
export function getPendingCheck(
  table: CheckTable,
  id: string,
): boolean | undefined {
  if (!isBrowser()) return undefined;
  return entries.get(keyOf(table, id))?.wanted;
}

/** True if a write for the row is not yet confirmed. */
export function hasPendingCheck(table: CheckTable, id: string): boolean {
  return getPendingCheck(table, id) !== undefined;
}

/** Calls `listener` when a write is added or finished. Returns the unsubscribe. */
export function subscribePendingChecks(listener: () => void): () => void {
  if (!isBrowser()) return () => {};
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}

/**
 * The page goes away: the final state of every row not yet aligned is sent
 * with `keepalive`. Nobody can show the outcome any more. The entries stay, so
 * a page that is not unloaded after all (app in the background) still gets
 * the outcome of the normal write.
 */
function flushWithKeepalive(): void {
  for (const entry of entries.values()) {
    const value = entry.wanted;
    // An entry lives until the server confirms it, so every entry here is not
    // confirmed. A normal request with the same state may be in flight, but
    // the browser aborts it when the page goes away: it does not count. Only
    // a keepalive already on its way with this state makes another useless.
    if (entry.keepalives.some((k) => k.value === value)) continue;
    if (!entry.keepaliveValues.has(value)) {
      entry.keepaliveValues.set(value, "network");
    }
    const promise: Promise<void> = entry
      .send({
        table: entry.table,
        id: entry.id,
        checked: value,
        keepalive: true,
      })
      .then(
        (outcome) => {
          // An answer `ok` is kept: the database has this state.
          if (entry.keepaliveValues.get(value) !== "ok") {
            entry.keepaliveValues.set(value, outcome);
          }
        },
        () => undefined,
      )
      .then(() => {
        entry.keepalives = entry.keepalives.filter(
          (k) => k.promise !== promise,
        );
      });
    entry.keepalives.push({ value, promise });
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === "hidden") flushWithKeepalive();
}

function ensureListeners(): void {
  if (listening || !isBrowser()) return;
  window.addEventListener("pagehide", flushWithKeepalive);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  listening = true;
}
