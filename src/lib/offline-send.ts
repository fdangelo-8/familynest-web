/**
 * Sends the queue (#691): one entry at a time, in order, with the session of
 * the signed-in person, while the network is there and the app is visible. The
 * same entry sent twice creates one event (`p_client_request_id`).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { isSharedDevice } from "@/lib/auth/shared-device";
import {
  canKeepLocalCopy,
  clearDeviceData,
  deviceClearedAt,
  onDeviceCleared,
} from "@/lib/device-data";
import { deleteDeviceDatabase } from "@/lib/device-store";
import { notifyEventsChanged } from "@/lib/events-changed";
import { readQueueIdentity, type QueueIdentity } from "@/lib/offline-identity";
import {
  cancel,
  QUEUE_EVENT,
  QUEUE_MAX_AGE_MS,
  readQueue,
  rememberSent,
  removePending,
  sentEventOf,
  sentOwnerOf,
  wasCancelled,
  type QueuedOp,
} from "@/lib/offline-queue";
import type { Database } from "@/types/database";

export type FlushReport = {
  /** Something is left for a later try */
  retry: boolean;
  /** The session or the Nest is gone: the device was cleared */
  signedOut: boolean;
  /** Some entries were too old and were removed without being sent */
  expired: boolean;
  /** Titles of the entries that left and were saved */
  sent: string[];
  /** Titles of the entries the server refused (removed) */
  rejected: string[];
  /** An entry taken back while it travelled could not be removed yet */
  undoFailed: boolean;
};

type SendOutcome = "sent" | "undo-failed" | "retry" | "signed-out" | "rejected";

/**
 * Events taken back that could not be deleted yet, with who took them back:
 * tried again later, only for the same person in the same Nest.
 */
const toDelete = new Map<string, QueueIdentity>();

onDeviceCleared(() => toDelete.clear());

async function deleteCreated(
  supabase: SupabaseClient<Database>,
  eventId: string,
  owner: QueueIdentity,
): Promise<boolean> {
  const clearedBefore = deviceClearedAt();
  try {
    const { error } = await supabase.from("events").delete().eq("id", eventId);
    if (!error) {
      toDelete.delete(eventId);
      notifyEventsChanged();
      return true;
    }
  } catch {
    // Same as an error answer.
  }
  // The device was cleared while the call travelled: nothing is kept.
  if (deviceClearedAt() === clearedBefore) toDelete.set(eventId, owner);
  return false;
}

/**
 * Tries again what could not be deleted, after checking who is signed in: what
 * belongs to someone else is dropped without any call. True when something is
 * left for a later try.
 */
async function retryDeletions(
  supabase: SupabaseClient<Database>,
): Promise<boolean> {
  const read = await readQueueIdentity(supabase);
  if (read.status === "retry") return true;
  let left = false;
  for (const [eventId, owner] of [...toDelete]) {
    if (
      read.status !== "ok" ||
      read.identity.householdId !== owner.householdId ||
      read.identity.meId !== owner.meId
    ) {
      toDelete.delete(eventId);
    } else if (!(await deleteCreated(supabase, eventId, owner))) {
      left = true;
    }
  }
  return left;
}

/**
 * «Annulla» of something saved on the phone: it never leaves, or, if it has
 * already left, what it created is deleted. False when that delete failed: the
 * caller says so, and the sender tries again.
 */
export async function undoQueued(
  supabase: SupabaseClient<Database>,
  id: string,
): Promise<boolean> {
  await cancel(id);
  const eventId = sentEventOf(id);
  const owner = sentOwnerOf(id);
  if (!eventId || !owner) return true;
  const done = await deleteCreated(supabase, eventId, owner);
  if (!done) window.dispatchEvent(new Event(QUEUE_EVENT));
  return done;
}

async function send(
  supabase: SupabaseClient<Database>,
  op: QueuedOp,
): Promise<SendOutcome> {
  try {
    const { data, error, status } = await supabase.rpc("create_event", {
      ...op.params,
      p_client_request_id: op.clientRequestId,
    });
    if (!error) {
      if (typeof data !== "string") return "retry";
      // Taken back while it was travelling: what it created goes away.
      // No `await` between this check and `rememberSent`: «Annulla» lands on
      // one side or the other.
      const owner = { householdId: op.householdId, meId: op.meId };
      if (wasCancelled(op.id)) {
        return (await deleteCreated(supabase, data, owner))
          ? "sent"
          : "undo-failed";
      }
      rememberSent(op.id, data, owner);
      return "sent";
    }
    if (status === 401 || error.code === "42501" || error.code === "PGRST301") {
      return "signed-out";
    }
    if (status === 0 || status === 408 || status === 429 || status >= 500) {
      return "retry";
    }
    return "rejected";
  } catch {
    return "retry";
  }
}

export async function flushQueue(
  supabase: SupabaseClient<Database>,
): Promise<FlushReport> {
  const report: FlushReport = {
    retry: false,
    signedOut: false,
    expired: false,
    sent: [],
    rejected: [],
    undoFailed: false,
  };
  if (!canKeepLocalCopy()) {
    // A shared phone keeps nothing. A browser tab only leaves the queue of the
    // installed app where it is: it never sends it.
    if (isSharedDevice()) await deleteDeviceDatabase();
    return report;
  }
  const ready = () =>
    navigator.onLine && document.visibilityState === "visible";
  if (toDelete.size > 0 && ready() && (await retryDeletions(supabase))) {
    report.retry = true;
  }
  let entries = await readQueue();
  const limit = Date.now() - QUEUE_MAX_AGE_MS;
  for (const op of entries) {
    if (Date.parse(op.createdAt) < limit) {
      await removePending(op.id);
      report.expired = true;
    }
  }
  entries = await readQueue();
  if (entries.length === 0 || !ready()) return report;

  const read = await readQueueIdentity(supabase);
  if (read.status === "retry") return { ...report, retry: true };
  const mine =
    read.status === "ok" &&
    entries.every(
      (op) =>
        op.householdId === read.identity.householdId &&
        op.meId === read.identity.meId,
    );
  if (!mine) {
    // Nobody signed in, or what waits belongs to someone else: never sent.
    await clearDeviceData();
    report.signedOut = read.status === "gone";
    return report;
  }

  for (const op of entries) {
    if (!ready()) return report;
    // Read again: the entry may have been cancelled or the device cleared.
    if (!(await readQueue()).some((known) => known.id === op.id)) continue;
    const outcome = await send(supabase, op);
    if (outcome === "retry") return { ...report, retry: true };
    if (outcome === "signed-out") {
      await clearDeviceData();
      report.signedOut = true;
      return report;
    }
    await removePending(op.id);
    if (outcome === "sent") {
      if (!wasCancelled(op.id)) report.sent.push(op.params.p_title);
      notifyEventsChanged();
    } else if (outcome === "undo-failed") {
      report.undoFailed = true;
      report.retry = true;
    } else if (!wasCancelled(op.id)) report.rejected.push(op.params.p_title);
  }
  return report;
}
