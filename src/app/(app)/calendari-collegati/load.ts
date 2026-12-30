import {
  PROVIDER_NAME,
  sortCalendars,
  type AccountDetail,
  type AccountRow,
  type ProviderKey,
} from "@/components/calendari-collegati/model";
import {
  atText,
  sinceText,
  updatedAgo,
  updatedText,
} from "@/components/calendari-collegati/times";
import { brandText, messages } from "@/lib/brand";
import { isOAuthProviderId } from "@/lib/calendar-sync/types";
import { formatTime } from "@/lib/datetime";
import { plural } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { narrowVisibility } from "@/lib/visibility";

/*
 * Reads «Calendari collegati» (A12, #545) with the adult's own session, so the
 * rules of the database apply: only the adult's own accounts and calendars
 * come back, never the credentials (those columns cannot be read with this
 * session). Of the other adults only what `household_member_calendars()`
 * gives (never their «Solo io») and their first name; no id, no mail.
 */

/** A synchronisation older than this is redone when the page opens (#34 §7). */
export const STALE_AFTER_MS = 5 * 60_000;

const texts = messages.calendariCollegati;

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The signed-in adult and their Nest, or null. */
async function who(supabase: Supabase) {
  const [userResult, householdResult] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("current_household_id"),
  ]);
  const user = userResult.data.user;
  if (userResult.error || !user) return null;
  if (householdResult.error || !householdResult.data) return null;
  return { userId: user.id, householdId: householdResult.data };
}

const accountTitle = (provider: ProviderKey, name: string) =>
  brandText(texts.accountTitle, { provider: PROVIDER_NAME[provider], name });

function reconnectText(
  account: {
    provider: ProviderKey;
    status: string;
    failing_since: string | null;
  },
  name: string,
  now: Date,
): string | null {
  if (account.status !== "reconnect") return null;
  return brandText(texts.reconnectNotice, {
    provider: PROVIDER_NAME[account.provider],
    name,
    when: atText(account.failing_since ?? now.toISOString(), now),
  });
}

export type ListData = {
  accounts: AccountRow[];
  titled: string[];
  busy: string[];
  stale: boolean;
  loadedAt: string;
  alreadyLinkedEmail: string | null;
};

export type Loaded<T> = { ok: true; data: T } | { ok: false };

export async function loadLinkedCalendars(
  fallbackName: string,
  alreadyLinkedProvider: string | null = null,
): Promise<Loaded<ListData>> {
  const supabase = await createClient();
  const now = new Date();
  const me = await who(supabase);
  if (!me) return { ok: false };

  const [accounts, calendars, shared] = await Promise.all([
    supabase
      .from("calendar_accounts")
      .select(
        "id, provider, email, status, failing_since, last_synced_at, connected_at, updated_at",
      )
      .order("connected_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase.from("external_calendars").select("account_id, is_enabled"),
    supabase.rpc("household_member_calendars"),
  ]);
  if (accounts.error || calendars.error || shared.error) return { ok: false };

  // An account of a service this page cannot show yet (iCloud, #36) is left
  // out, as if it were not there.
  const linked = accounts.data.flatMap(({ provider, ...account }) =>
    isOAuthProviderId(provider) ? [{ ...account, provider }] : [],
  );

  // Who has no account sees the empty state, without «Come li vedono gli
  // altri»: nothing of the others is sent to their browser.
  const rowsSeen = linked.length > 0 ? shared.data : [];

  // Only my name and the names of those who have a calendar to show.
  const others = [...new Set(rowsSeen.map((row) => row.member_id))];
  const filter = [`user_id.eq.${me.userId}`];
  if (others.length > 0) filter.push(`id.in.(${others.join(",")})`);
  const members = await supabase
    .from("household_members")
    .select("id, name, user_id")
    .eq("household_id", me.householdId)
    .or(filter.join(","));
  if (members.error) return { ok: false };
  const mine = members.data.find((m) => m.user_id === me.userId);
  const myName = mine?.name ?? fallbackName;

  let stale = false;
  const rows = linked.map((account): AccountRow => {
    const last = account.last_synced_at
      ? Date.parse(account.last_synced_at)
      : null;
    if (
      account.status !== "reconnect" &&
      (last === null || now.getTime() - last >= STALE_AFTER_MS)
    ) {
      stale = true;
    }
    const count = calendars.data.filter(
      (c) => c.account_id === account.id && c.is_enabled,
    ).length;
    let line: string;
    if (account.status === "reconnect") {
      line = texts.reconnectLine;
    } else if (account.status === "temporary_error") {
      const provider = PROVIDER_NAME[account.provider];
      line = account.last_synced_at
        ? brandText(texts.lateLineUpdated, {
            provider,
            when: updatedText(account.last_synced_at, now),
          })
        : brandText(texts.lateLine, { provider });
    } else {
      line = brandText(texts.accountLine, {
        calendars: plural(texts.calendars, count),
        updated: updatedAgo(account.last_synced_at, now),
      });
    }
    return {
      id: account.id,
      provider: account.provider,
      title: accountTitle(account.provider, myName),
      line,
      status: account.status,
      reconnectText: reconnectText(account, myName, now),
    };
  });

  // Mine first, then the others, each in the order of the database.
  const ordered = [
    ...rowsSeen.filter((row) => row.member_id === mine?.id),
    ...rowsSeen.filter((row) => row.member_id !== mine?.id),
  ];
  const seenBy = (visibility: "household" | "busy") =>
    ordered
      .filter((row) => row.visibility === visibility)
      .flatMap((row) => {
        const name = members.data.find((m) => m.id === row.member_id)?.name;
        return name
          ? [
              brandText(texts.calendarOf, {
                calendar: row.calendar_name,
                name,
              }),
            ]
          : [];
      });

  const touched = linked
    .filter((a) => a.provider === alreadyLinkedProvider)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];

  return {
    ok: true,
    data: {
      accounts: rows,
      titled: seenBy("household"),
      busy: seenBy("busy"),
      stale,
      loadedAt: formatTime(now),
      alreadyLinkedEmail: touched?.email ?? null,
    },
  };
}

export type AccountData = { account: AccountDetail; loadedAt: string };

/**
 * One account of the adult. `data: null` when there is no such account for
 * them (wrong id, removed, of another adult or Nest): the same answer for all.
 */
export async function loadAccount(
  accountId: string,
  fallbackName: string,
): Promise<Loaded<AccountData | null>> {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      accountId,
    )
  ) {
    return { ok: true, data: null };
  }
  const supabase = await createClient();
  const now = new Date();
  const me = await who(supabase);
  if (!me) return { ok: false };

  const [account, calendars, member] = await Promise.all([
    supabase
      .from("calendar_accounts")
      .select("id, provider, email, status, failing_since, last_synced_at")
      .eq("id", accountId)
      .maybeSingle(),
    supabase
      .from("external_calendars")
      .select("id, name, is_primary, is_enabled, visibility, failing_since")
      .eq("account_id", accountId),
    supabase
      .from("household_members")
      .select("name")
      .eq("household_id", me.householdId)
      .eq("user_id", me.userId)
      .maybeSingle(),
  ]);
  if (account.error || calendars.error || member.error) return { ok: false };
  if (!account.data) return { ok: true, data: null };

  const row = account.data;
  const { provider } = row;
  // No page yet for an iCloud account (#36): same answer as for no account.
  if (!isOAuthProviderId(provider)) return { ok: true, data: null };
  const name = member.data?.name ?? fallbackName;
  return {
    ok: true,
    data: {
      loadedAt: formatTime(now),
      account: {
        id: row.id,
        provider,
        title: accountTitle(provider, name),
        email: row.email,
        updated: updatedAgo(row.last_synced_at, now),
        neverSynced: row.last_synced_at === null,
        reconnectText: reconnectText({ ...row, provider }, name, now),
        calendars: sortCalendars(
          calendars.data.map((c) => ({
            id: c.id,
            name: c.name,
            isPrimary: c.is_primary,
            isEnabled: c.is_enabled,
            visibility: narrowVisibility(c.visibility),
            failingSince: c.failing_since
              ? sinceText(c.failing_since, now)
              : null,
          })),
        ),
      },
    },
  };
}
