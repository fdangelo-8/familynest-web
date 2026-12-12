import { notifyEventsChanged } from "@/lib/events-changed";

/**
 * Deletions of events that are «in attesa» (A3 #536, request #793): after the
 * confirmation the deletion is not sent at once, it waits for the seconds of
 * the message with «Annulla». While it waits, the common readings
 * (`household-events.ts`, `search-household.ts`) leave the occurrence out.
 *
 * - Lives only in the memory of the browser: no storage, cookie, address or
 *   log, and an entry holds no title or text, only id, day and scope.
 * - On the server every function does nothing and the list is always empty (a
 *   server module is shared by all the users).
 * - Survives the change of page inside the app (same module instance).
 * - An entry is `waiting` (can be cancelled) or `sending` (the request is on
 *   its way): a `sending` entry stays hidden until the answer arrives, and
 *   neither a second confirmation, nor «Annulla», nor the sending on exit
 *   touch it. When the answer arrives the entry is removed: with `ok` or
 *   `missing` the database no longer has the occurrence, with `failed` the
 *   occurrence shows again (the same as #793, CA-5). Either way the pages
 *   read again.
 * - The entries still `waiting` are sent with `keepalive` when the page goes
 *   away: on `pagehide` and when it becomes `hidden` (app in the background).
 */

/** Deletes the open occurrence («this»), or it and the following ones. */
export type DeleteScope = "this" | "following";

export type DeletionOutcome = "ok" | "missing" | "failed";

/** Sends the deletion; `keepalive` is true when the page is going away. */
export type SendDeletion = (options: {
  keepalive: boolean;
}) => Promise<DeletionOutcome>;

type Entry = {
  eventId: string;
  /**
   * Day the occurrence starts, in Rome, `YYYY-MM-DD`: `toDayKey(startsAt)` of
   * the occurrence shown, the same as the `?giorno=` of `eventHref`. NOT
   * `occurrenceDate` of the series (an occurrence moved alone to another day
   * has a different one): that one stays inside `send`, as `p_day`.
   */
  day: string;
  scope: DeleteScope;
  send: SendDeletion;
};

type Stored = Entry & { state: "waiting" | "sending" };

const entries = new Map<string, Stored>();
let listening = false;

function keyOf(eventId: string, day: string): string {
  return `${eventId}|${day}`;
}

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

/** Sends one entry and removes it when the answer arrives. */
async function sendEntry(
  key: string,
  entry: Stored,
  keepalive: boolean,
): Promise<DeletionOutcome> {
  entry.state = "sending";
  let outcome: DeletionOutcome;
  try {
    outcome = await entry.send({ keepalive });
  } catch {
    outcome = "failed";
  }
  if (entries.get(key) === entry) entries.delete(key);
  notifyEventsChanged();
  return outcome;
}

function flushWaiting(): void {
  for (const [key, entry] of [...entries]) {
    if (entry.state !== "waiting") continue;
    // Nobody can show the outcome any more: it is only sent. A failing entry
    // never stops the next ones (`sendEntry` does not throw).
    void sendEntry(key, entry, true);
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === "hidden") flushWaiting();
}

function ensureListeners(): void {
  if (listening || !isBrowser()) return;
  window.addEventListener("pagehide", flushWaiting);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  listening = true;
}

/** Puts the deletion of one occurrence in the list of the waiting ones. */
export function addPendingDeletion(entry: Entry): void {
  if (!isBrowser()) return;
  ensureListeners();
  const key = keyOf(entry.eventId, entry.day);
  // One already on its way is not replaced.
  if (entries.get(key)?.state === "sending") return;
  entries.set(key, { ...entry, state: "waiting" });
  notifyEventsChanged();
}

/** Takes a waiting entry out (the user chose «Annulla»). No request is sent. */
export function cancelPendingDeletion(eventId: string, day: string): void {
  if (!isBrowser()) return;
  const key = keyOf(eventId, day);
  if (entries.get(key)?.state !== "waiting") return;
  entries.delete(key);
  notifyEventsChanged();
}

/**
 * Sends the deletion of a waiting entry and gives the outcome when the answer
 * arrives (the entry stays hidden until then). Without a waiting entry
 * (cancelled, already sent or on its way) it does nothing and says `ok`.
 */
export async function commitPendingDeletion(
  eventId: string,
  day: string,
): Promise<DeletionOutcome> {
  if (!isBrowser()) return "ok";
  const key = keyOf(eventId, day);
  const entry = entries.get(key);
  if (!entry || entry.state !== "waiting") return "ok";
  return sendEntry(key, entry, false);
}

/**
 * True if the occurrence of `day` is hidden: with `this` only that day, with
 * `following` that day and every later one of the same event.
 */
export function isPendingDeletion(eventId: string, day: string): boolean {
  if (!isBrowser()) return false;
  for (const entry of entries.values()) {
    if (entry.eventId !== eventId) continue;
    if (entry.scope === "this" ? day === entry.day : day >= entry.day) {
      return true;
    }
  }
  return false;
}
