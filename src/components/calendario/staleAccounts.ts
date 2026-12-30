import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

/** A linked account of the Nest that is not updating (#1113). */
export type StaleAccount = {
  /** Only for the accounts of who is looking, otherwise null */
  accountId: string | null;
  memberId: string;
  provider: Database["public"]["Enums"]["calendar_provider"];
  status: Database["public"]["Enums"]["calendar_account_status"];
  /** Null when no synchronisation has ever finished */
  lastSyncedAt: string | null;
};

/**
 * `household_stale_calendar_accounts()`, already in the order of the rows. The
 * rows are only an extra piece of information: on any failure there are none,
 * and the reading of the events goes on.
 */
export async function readStaleAccounts(
  client: SupabaseClient<Database>,
): Promise<StaleAccount[]> {
  try {
    const { data, error } = await client.rpc(
      "household_stale_calendar_accounts",
    );
    if (error || !Array.isArray(data)) return [];
    return data.map((row) => ({
      // The generated types say `string`, the function sends null: for the
      // accounts of the other adults and for the ones never updated.
      accountId: row.account_id as string | null,
      memberId: row.member_id,
      provider: row.provider,
      status: row.status,
      lastSyncedAt: row.last_synced_at as string | null,
    }));
  } catch {
    return [];
  }
}
