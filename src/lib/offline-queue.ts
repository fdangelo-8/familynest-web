/**
 * The queue «In attesa di connessione» (#691): what was written without the
 * network waits on the phone, in the `queue` store of the device database, and
 * is sent by `offline-send.ts`. Never sent by the service worker.
 *
 * An entry holds only the arguments of the call, the Nest and member it belongs
 * to and a request id made on the phone: no token and no session id.
 */

import type { createEventArgs } from "@/lib/create-event";
import { canKeepLocalCopy, onDeviceCleared } from "@/lib/device-data";
import { inStore, QUEUE_STORE } from "@/lib/device-store";
import { knownQueueIdentity, type QueueIdentity } from "@/lib/offline-identity";

export const QUEUE_EVENT = "offline-queue-changed";
export const QUEUE_MAX = 50;
export const QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type QueueKind = "create_event";

/** The arguments of `create_event`, without the request id. */
export type CreateEventParams = Omit<
  ReturnType<typeof createEventArgs>,
  "p_client_request_id"
>;

export type QueuedOp = {
  id: string;
  type: QueueKind;
  params: CreateEventParams;
  householdId: string;
  meId: string;
  createdAt: string;
  /** Makes a second send of the same entry harmless */
  clientRequestId: string;
};

export type NewQueuedOp = Pick<
  QueuedOp,
  "type" | "params" | "householdId" | "meId"
> & { clientRequestId?: string };

export type EnqueueResult =
  | { ok: true; id: string }
  | { ok: false; reason: "not-allowed" | "full" | "storage" };

/** Entries the person took back while this page was open. */
const cancelled = new Set<string>();

export function wasCancelled(id: string): boolean {
  return cancelled.has(id);
}

/** What each entry sent by this page created: «Annulla» may come after. */
const sent = new Map<string, { eventId: string; owner: QueueIdentity }>();

export function rememberSent(
  id: string,
  eventId: string,
  owner: QueueIdentity,
): void {
  sent.set(id, { eventId, owner });
}

export function sentEventOf(id: string): string | undefined {
  return sent.get(id)?.eventId;
}

/** Who wrote the entry that was sent. */
export function sentOwnerOf(id: string): QueueIdentity | undefined {
  return sent.get(id)?.owner;
}

onDeviceCleared(() => {
  cancelled.clear();
  sent.clear();
});

function changed(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(QUEUE_EVENT));
  }
}

function isQueuedOp(value: unknown): value is QueuedOp {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.type === "create_event" &&
    typeof v.id === "string" &&
    typeof v.householdId === "string" &&
    typeof v.meId === "string" &&
    typeof v.createdAt === "string" &&
    typeof v.clientRequestId === "string" &&
    typeof v.params === "object" &&
    v.params !== null &&
    typeof (v.params as Record<string, unknown>).p_title === "string"
  );
}

/** Every entry, whoever it belongs to: for the sender, which removes the others. */
export async function readQueue(): Promise<QueuedOp[]> {
  const result = await inStore(QUEUE_STORE, "readonly", (store) => {
    const request = store.getAll();
    return () => request.result as unknown[];
  });
  if (!result.ok) return [];
  return result.value
    .filter(isQueuedOp)
    .sort((a, b) =>
      a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0,
    );
}

/**
 * What is waiting for the person signed in, the oldest first. Empty where
 * nothing may be kept, and while who is signed in is not known.
 */
export async function listPending(
  kind?: QueueKind,
  identity: QueueIdentity | null = knownQueueIdentity(),
): Promise<QueuedOp[]> {
  if (!canKeepLocalCopy() || !identity) return [];
  return (await readQueue()).filter(
    (op) =>
      op.householdId === identity.householdId &&
      op.meId === identity.meId &&
      (!kind || op.type === kind),
  );
}

async function clearQueue(): Promise<void> {
  await inStore(QUEUE_STORE, "readwrite", (store) => {
    store.clear();
    return () => undefined;
  });
}

export async function enqueue(op: NewQueuedOp): Promise<EnqueueResult> {
  if (!canKeepLocalCopy()) {
    await clearQueue();
    return { ok: false, reason: "not-allowed" };
  }
  const entry: QueuedOp = {
    id: crypto.randomUUID(),
    type: op.type,
    params: op.params,
    householdId: op.householdId,
    meId: op.meId,
    createdAt: new Date().toISOString(),
    clientRequestId: op.clientRequestId ?? crypto.randomUUID(),
  };
  // Count and write in one transaction: two tabs cannot pass the limit.
  const result = await inStore(QUEUE_STORE, "readwrite", (store) => {
    let outcome: EnqueueResult = { ok: false, reason: "storage" };
    const request = store.getAll();
    request.onsuccess = () => {
      const all = (request.result as unknown[]).filter(isQueuedOp);
      const same = all.find(
        (known) => known.clientRequestId === entry.clientRequestId,
      );
      if (same) outcome = { ok: true, id: same.id };
      else if (all.length >= QUEUE_MAX) outcome = { ok: false, reason: "full" };
      else {
        store.add(entry);
        outcome = { ok: true, id: entry.id };
      }
    };
    return () => outcome;
  });
  if (!result.ok) return { ok: false, reason: "storage" };
  if (result.value.ok) changed();
  return result.value;
}

/** Takes an entry out of the queue without telling that it was taken back. */
export async function removePending(id: string): Promise<void> {
  await inStore(QUEUE_STORE, "readwrite", (store) => {
    store.delete(id);
    return () => undefined;
  });
  changed();
}

/**
 * The entry is never sent. If it is being sent right now, the sender sees it
 * was cancelled and removes what was created. «Annulla» on the screen uses
 * `undoQueued` (`offline-send.ts`), which also covers an entry already sent.
 */
export async function cancel(id: string): Promise<void> {
  cancelled.add(id);
  await removePending(id);
}
