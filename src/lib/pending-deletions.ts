import type { DeleteScope } from "@/components/impegni/save";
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
 * - On `pagehide` the entries still waiting are sent with `keepalive`.
 */

export type DeletionOutcome = "ok" | "missing" | "failed";

/** Sends the deletion; `keepalive` is true when the page is going away. */
export type SendDeletion = (options: {
  keepalive: boolean;
}) => Promise<DeletionOutcome>;

type Entry = {
  eventId: string;
  /** Rome day of the occurrence, `YYYY-MM-DD` */
  day: string;
  scope: DeleteScope;
  send: SendDeletion;
};

const entries = new Map<string, Entry>();
let listening = false;

function keyOf(eventId: string, day: string): string {
  return `${eventId}|${day}`;
}

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function flushOnPageHide(): void {
  const waiting = [...entries.values()];
  entries.clear();
  for (const entry of waiting) {
    // Nobody can show the outcome any more: the page is going away.
    void entry.send({ keepalive: true }).catch(() => {});
  }
}

function ensureListener(): void {
  if (listening || !isBrowser()) return;
  window.addEventListener("pagehide", flushOnPageHide);
  listening = true;
}

/** Puts the deletion of one occurrence in the list of the waiting ones. */
export function addPendingDeletion(entry: Entry): void {
  if (!isBrowser()) return;
  ensureListener();
  entries.set(keyOf(entry.eventId, entry.day), { ...entry });
  notifyEventsChanged();
}

/** Takes the entry out (the user chose «Annulla»). No request is sent. */
export function cancelPendingDeletion(eventId: string, day: string): void {
  if (!isBrowser()) return;
  if (!entries.delete(keyOf(eventId, day))) return;
  notifyEventsChanged();
}

/**
 * Takes the entry out and sends the deletion. Without the entry (already sent
 * or cancelled) it does nothing and says `ok`. If the sending fails the
 * occurrence shows again.
 */
export async function commitPendingDeletion(
  eventId: string,
  day: string,
): Promise<DeletionOutcome> {
  if (!isBrowser()) return "ok";
  const entry = entries.get(keyOf(eventId, day));
  if (!entry) return "ok";
  entries.delete(keyOf(eventId, day));
  let outcome: DeletionOutcome;
  try {
    outcome = await entry.send({ keepalive: false });
  } catch {
    outcome = "failed";
  }
  notifyEventsChanged();
  return outcome;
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
