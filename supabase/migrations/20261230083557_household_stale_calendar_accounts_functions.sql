-- Issue #1122 (from #1113, «Calendario di casa: riga «in ritardo»», R1 and «Dati e
-- dipendenze»): the linked accounts of the household that are not being updated, so that
-- Settimana and Giorno can say that the events coming from them may be old or missing.
--
-- 1. private.linked_calendar_visible_to_caller(visibility, owner user id): the one rule
--    «who sees a calendar switched on of an adult» (decision 1 of #617): the owner sees all
--    their own, the others never a calendar «private». Until now it was written inside
--    household_member_calendars() (R3 of #617); the lesson «a visibility rule copied in two
--    functions» asks for one source, so R3 is recreated here with the same signature,
--    columns, order, language, volatility, security definer and search_path, reading the
--    rule from the helper. Its grants do not change (create or replace keeps them).
-- 2. public.household_stale_calendar_accounts(): for the caller's household
--    (current_household_id()), one row per account of calendar_accounts that is stuck:
--    - status 'temporary_error' («In ritardo» in A12) or 'reconnect' («Da ricollegare»),
--      at once, with no extra time threshold (decision 2 of #1113). An account 'active' never
--      counts, whatever its last_synced_at or the failing_since of its calendars;
--    - of an adult with an account (kind 'adult', user_id not null);
--    - with at least one calendar switched on (is_enabled) that the caller may see by rule 1:
--      for the owner any of their calendars, for the others one that is not «private»;
--    - not of an adult with a deletion request (private.calendar_sync_suspended(), #1244):
--      while the request lasts the synchronisation is suspended on purpose, so the account
--      is not «in ritardo» (decision of the coordinator on #1122). When the request goes,
--      the account counts again with its status.
--    Columns: account_id (only for the caller's own accounts, null for the others: the page
--    of the account is only for its adult), member_id, provider, status, last_synced_at.
--    Never: the email, the id at the provider, the credentials, failing_since, is_fake, the
--    calendars or their names.
--    Order: first the caller's accounts, then the other adults by household_members
--    created_at (then id); for the same adult by connected_at (then id). No limit.
--    No session, or no household: no row. A read only: no method check (like R3), nothing
--    written, nothing logged.
--
-- calendar_accounts and external_calendars keep their policies: each adult still reads
-- directly only their own rows. No table, column, index or policy changes: the reads use
-- calendar_accounts_household_id_idx and the unique key (account_id, provider_calendar_id)
-- of external_calendars.
--
-- Grants: the new functions are revoked from every API role here, at once; execute of
-- household_stale_calendar_accounts() to authenticated is in the
-- household_stale_calendar_accounts_grants migration. The helper stays for the database
-- owner only (used inside security definer functions).

-- ===========================================================================
-- 1. The visibility rule
-- ===========================================================================
-- True when the caller may see a calendar switched on, with this visibility, of the adult
-- whose Supabase Auth id is p_owner_user_id. False without a session or for a null owner,
-- unless the calendar is not «private».
create or replace function private.linked_calendar_visible_to_caller(
  p_visibility public.event_visibility,
  p_owner_user_id uuid
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_visibility <> 'private'
      or coalesce(p_owner_user_id = (select auth.uid()), false);
$$;

revoke all on function private.linked_calendar_visible_to_caller(public.event_visibility, uuid)
  from public, anon, authenticated, service_role;

-- R3 of #617, unchanged in what it returns: the rule now comes from the helper.
create or replace function public.household_member_calendars()
returns table (
  member_id uuid,
  provider public.calendar_provider,
  calendar_name text,
  visibility public.event_visibility
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.member_id, a.provider, c.name, c.visibility
  from public.external_calendars c
  join public.calendar_accounts a
    on a.id = c.account_id
   and a.household_id = c.household_id
   and a.member_id = c.member_id
  join public.household_members m
    on m.id = c.member_id
   and m.household_id = c.household_id
  where c.household_id = (select public.current_household_id())
    and c.is_enabled
    and m.kind = 'adult'
    and m.user_id is not null
    and private.linked_calendar_visible_to_caller(c.visibility, m.user_id)
  order by m.created_at, m.id, a.provider, c.name, c.id;
$$;

-- ===========================================================================
-- 2. The stuck accounts of the household
-- ===========================================================================
create or replace function public.household_stale_calendar_accounts()
returns table (
  account_id uuid,
  member_id uuid,
  provider public.calendar_provider,
  status public.calendar_account_status,
  last_synced_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when m.user_id = (select auth.uid()) then a.id end,
    a.member_id,
    a.provider,
    a.status,
    a.last_synced_at
  from public.calendar_accounts a
  join public.household_members m
    on m.id = a.member_id
   and m.household_id = a.household_id
  where a.household_id = (select public.current_household_id())
    and a.status in ('temporary_error', 'reconnect')
    and m.kind = 'adult'
    and m.user_id is not null
    and not private.calendar_sync_suspended(m.user_id)
    and exists (
      select 1
      from public.external_calendars c
      where c.account_id = a.id
        and c.household_id = a.household_id
        and c.is_enabled
        and private.linked_calendar_visible_to_caller(c.visibility, m.user_id)
    )
  order by
    (m.user_id = (select auth.uid())) desc,
    m.created_at, m.id,
    a.connected_at, a.id;
$$;

revoke execute on function public.household_stale_calendar_accounts()
  from public, anon, authenticated, service_role;
