/**
 * Sends the queue (#691): one entry at a time, in order, with the session of
 * the signed-in person, while the network is there and the app is visible. The
 * same entry sent twice creates one event (`p_client_request_id`).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { isSharedDevice } from "@/lib/auth/shared-device";
import { canKeepLocalCopy, clearDeviceData } from "@/lib/device-data";
import { deleteDeviceDatabase } from "@/lib/device-store";
import { notifyEventsChanged } from "@/lib/events-changed";
import { readQueueIdentity } from "@/lib/offline-identity";
import {
  listPending,
  QUEUE_MAX_AGE_MS,
  removePending,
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
  /** Titles of the entries the server refused (removed) */
  rejected: string[];
};

type SendOutcome = "sent" | "retry" | "signed-out" | "rejected";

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
      if (wasCancelled(op.id)) {
        await supabase.from("events").delete().eq("id", data);
      }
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
    rejected: [],
  };
  if (!canKeepLocalCopy()) {
    // A shared phone keeps nothing. A browser tab only leaves the queue of the
    // installed app where it is: it never sends it.
    if (isSharedDevice()) await deleteDeviceDatabase();
    return report;
  }
  let entries = await listPending();
  const limit = Date.now() - QUEUE_MAX_AGE_MS;
  for (const op of entries) {
    if (Date.parse(op.createdAt) < limit) {
      await removePending(op.id);
      report.expired = true;
    }
  }
  entries = await listPending();
  const ready = () =>
    navigator.onLine && document.visibilityState === "visible";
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
    if (!(await listPending()).some((known) => known.id === op.id)) continue;
    const outcome = await send(supabase, op);
    if (outcome === "retry") return { ...report, retry: true };
    if (outcome === "signed-out") {
      await clearDeviceData();
      report.signedOut = true;
      return report;
    }
    await removePending(op.id);
    if (outcome === "sent") notifyEventsChanged();
    else report.rejected.push(op.params.p_title);
  }
  return report;
}
