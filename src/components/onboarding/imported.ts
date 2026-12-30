import type { SupabaseClient } from "@supabase/supabase-js";
import { isProviderId } from "@/lib/calendar-sync/types";
import { addDaysToDayKey, startOfDay, toDayKey } from "@/lib/datetime";
import type { Database } from "@/types/database";

/** The first synchronisation gets this long to finish (#37 §6). */
const SYNC_WAIT_MS = 10_000;
const SYNC_POLL_MS = 500;
/** «nelle prossime quattro settimane»: today and the 27 days after it */
const WINDOW_DAYS = 28;

export type CalendarProvider = Database["public"]["Enums"]["calendar_provider"];

export type Imported = {
  /** Events of the window by provider; a provider with none is not listed */
  counts: Map<CalendarProvider, number>;
  /** Providers whose first synchronisation has not finished: count unknown */
  unsynced: Set<CalendarProvider>;
};

/**
 * The adult's own imported events from midnight of today (Rome) to midnight of
 * the 28th day after, excluded. Waits for the first synchronisation at most 10
 * seconds, then counts what has arrived. Null when there is no account or the
 * reads fail: the count is a summary, not a gate.
 */
export async function importedEvents(
  supabase: SupabaseClient<Database>,
): Promise<Imported | null> {
  try {
    const deadline = Date.now() + SYNC_WAIT_MS;
    let accounts;
    for (;;) {
      // The filter carries the current instant: Next merges identical GET
      // requests of one render, and every round needs a fresh read.
      const read = await supabase
        .from("calendar_accounts")
        .select("provider, last_synced_at, failing_since, status")
        .lte("created_at", new Date().toISOString());
      if (read.error || read.data.length === 0) return null;
      accounts = read.data;
      // Wait only for an account that is healthy and has not synced yet: a
      // failed or paused one will not finish by waiting, nor will one of a
      // service that is not synchronised yet.
      const waiting = accounts.some(
        (a) =>
          isProviderId(a.provider) &&
          a.last_synced_at === null &&
          a.failing_since === null &&
          a.status === "active",
      );
      if (!waiting || Date.now() >= deadline) break;
      await new Promise((resolve) => setTimeout(resolve, SYNC_POLL_MS));
    }
    const today = toDayKey(new Date());
    const counted = await supabase.rpc("count_imported_events", {
      p_from: startOfDay(today).toISOString(),
      p_to: startOfDay(addDaysToDayKey(today, WINDOW_DAYS)).toISOString(),
    });
    if (counted.error) return null;
    return {
      counts: new Map(
        counted.data
          .filter((row) => row.event_count > 0)
          .map((row) => [row.provider, row.event_count]),
      ),
      unsynced: new Set(
        accounts
          .filter((a) => a.last_synced_at === null)
          .map((a) => a.provider),
      ),
    };
  } catch {
    return null;
  }
}
