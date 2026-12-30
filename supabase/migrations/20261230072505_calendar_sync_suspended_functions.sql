-- Issue #1244 (CA-4 of #1117; A19 #552 §10 point 4, legal S4): the synchronisation of the
-- linked calendars is suspended while the account has a deletion request. As long as there
-- is a row in private.account_deletion_requests for an adult, the calendars of that adult
-- are neither read nor written; when the request goes (cancel_account_deletion(), a new
-- sign-in), the next run of the synchronisation takes them again. The request stays until
-- the job deletes the account, also after its delete_on: the suspension lasts as long.
--
-- 1. private.calendar_sync_suspended(user id): the only rule, «the adult has a deletion
--    request». private.calendar_account_sync_suspended(account id) and
--    private.external_calendar_sync_suspended(calendar id) find the adult of the row and ask
--    the first one. Owner only (security invoker, used inside security definer functions).
-- 2. public.list_calendar_accounts_to_sync(): the accounts the synchronisation service may
--    read, for its three entry points (src/lib/calendar-sync/sync.ts):
--    - syncAllAccounts (the job every 15 minutes): p_is_fake, p_limit;
--    - syncAccountsOfUser (after a link, and when /calendari-collegati opens or
--      /calendari-collegati/sincronizza runs): p_user_id, p_synced_before;
--    - syncAccount (one account): p_account_id.
--    Same columns and order as the reads of sync.ts today (accounts waiting for
--    «Ricollega» are left out, the oldest synchronisation first), without the accounts of
--    an adult with a deletion request. The service cannot see the private table, so this is
--    the only way for it to leave them out before decrypting their credentials.
-- 3. A block in every function the service writes with: save_calendar_account(),
--    save_external_calendars(), sync_external_calendar_events(),
--    record_calendar_sync_result(), mark_external_calendar_failing(),
--    update_calendar_account_credentials(). For an account (or calendar, or adult) with a
--    deletion request they write nothing and raise 55000 'calendar sync suspended' (no
--    detail, no data). This holds even for a run that read the account just before the
--    request was made. The outbox functions are not touched: nothing is sent to the
--    providers any more and the outbox is empty (#1112, linked_calendars_read_only_*).
--
-- How the block is added (as in #706, 20261210075428_errors_without_detail_tool.sql): a
-- temporary tool takes the current source of each function and makes it a nested block of
-- a new outermost block that first refuses a method other than POST (as the function
-- already does, so the method is checked before anything is read) and then raises 55000
-- when the guard is true:
--
--   <compiler options, if any (#variable_conflict ...): they must stay first>
--   begin
--     if <method other than POST> then raise 'use POST' (P0001); end if;
--     if <guard>(<the id argument>) then raise 'calendar sync suspended' (55000); end if;
--     <the current source: declare ... begin ... exception ... end>;
--   end;
--
-- Nothing else of the functions changes: statements, handlers (also the one of class 23 of
-- #706), signature, defaults, return type, language, security definer, search_path,
-- volatility, owner, grants and comment. A null id makes the guard false, so the function
-- gives its usual 22023. The tool is dropped at the end of this migration.
--
-- Grants: the new functions are revoked from every API role here, at once; the grant of
-- list_calendar_accounts_to_sync() to service_role is in calendar_sync_suspended_grants.
-- No table, column or policy changes; no personal data is stored, copied or logged.

-- ===========================================================================
-- 1. The rule
-- ===========================================================================

-- The adult whose Supabase Auth id is p_user_id has a deletion request. False for null.
create or replace function private.calendar_sync_suspended(p_user_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from private.account_deletion_requests r
    where r.user_id = p_user_id
  );
$$;

-- The adult of the account has a deletion request. False for null or an unknown account.
create or replace function private.calendar_account_sync_suspended(p_account_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.calendar_sync_suspended((
    select m.user_id
    from public.calendar_accounts a
    join public.household_members m on m.id = a.member_id
    where a.id = p_account_id
  )), false);
$$;

-- The adult of the calendar has a deletion request. False for null or an unknown calendar.
create or replace function private.external_calendar_sync_suspended(p_calendar_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(private.calendar_sync_suspended((
    select m.user_id
    from public.external_calendars c
    join public.household_members m on m.id = c.member_id
    where c.id = p_calendar_id
  )), false);
$$;

revoke all on function private.calendar_sync_suspended(uuid)
  from public, anon, authenticated, service_role;
revoke all on function private.calendar_account_sync_suspended(uuid)
  from public, anon, authenticated, service_role;
revoke all on function private.external_calendar_sync_suspended(uuid)
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 2. The accounts to synchronise
-- ===========================================================================
-- Every filter is optional and they add up:
-- - p_account_id: only that account;
-- - p_user_id: only the accounts of the adult with that Supabase Auth id (the id of the
--   verified session, chosen by the server);
-- - p_is_fake: only the accounts of the fake provider (true) or only the real ones (false);
-- - p_synced_before: only the accounts never synchronised or last synchronised at or before
--   this instant;
-- - p_limit: at most this many rows, from 1 to 500 (default 500).
-- Never: accounts waiting for «Ricollega» (status 'reconnect') and accounts of an adult with
-- a deletion request. Order: last_synced_at, never synchronised first, then id.
-- Errors: P0001 'use POST' (a method other than POST through the Data API); 22023 for a
-- limit out of range or an instant that is not finite.
create or replace function public.list_calendar_accounts_to_sync(
  p_account_id uuid default null,
  p_user_id uuid default null,
  p_is_fake boolean default null,
  p_synced_before timestamptz default null,
  p_limit integer default 500
)
returns table (
  id uuid,
  provider public.calendar_provider,
  is_fake boolean,
  status public.calendar_account_status,
  credentials_ciphertext text,
  last_synced_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_limit is null or p_limit not between 1 and 500
     or (p_synced_before is not null and not isfinite(p_synced_before)) then
    raise exception 'invalid filters' using errcode = '22023';
  end if;

  return query
    select a.id, a.provider, a.is_fake, a.status, a.credentials_ciphertext, a.last_synced_at
    from public.calendar_accounts a
    join public.household_members m on m.id = a.member_id
    where a.status <> 'reconnect'
      and (p_account_id is null or a.id = p_account_id)
      and (p_user_id is null or m.user_id = p_user_id)
      and (p_is_fake is null or a.is_fake = p_is_fake)
      and (p_synced_before is null or a.last_synced_at is null or a.last_synced_at <= p_synced_before)
      and not private.calendar_sync_suspended(m.user_id)
    order by a.last_synced_at asc nulls first, a.id
    limit p_limit;
end;
$$;

revoke all on function public.list_calendar_accounts_to_sync(uuid, uuid, boolean, timestamptz, integer)
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 3. The block in the functions of the service
-- ===========================================================================

-- Temporary tool: adds the block described at the top to an existing plpgsql function.
-- p_guard is a boolean expression on the arguments of the function, written below in this
-- migration (never a value from outside).
create or replace function private.add_calendar_sync_guard(p_function regprocedure, p_guard text)
returns void
language plpgsql
volatile
set search_path = ''
as $tool$
declare
  v_source text;
  v_head text;
  v_body text;
  v_new_source text;
  v_definition text;
  v_quoted text;
begin
  select p.prosrc
  into v_source
  from pg_catalog.pg_proc p
  join pg_catalog.pg_language l on l.oid = p.prolang
  where p.oid = p_function
    and l.lanname = 'plpgsql';

  if v_source is null then
    raise exception '% is not a plpgsql function', p_function;
  end if;
  if strpos(v_source, 'calendar sync suspended') > 0 then
    raise exception '% already has the block', p_function;
  end if;

  -- Compiler options: only at the very start of the source.
  v_head := coalesce(substring(v_source from '^((?:\s*#[^\n]*\n)*)'), '');
  -- The source without the final semicolon and blanks: it must end with the END of its block.
  v_body := regexp_replace(substr(v_source, length(v_head) + 1), ';?\s*$', '');
  if v_body !~* '\mend$' then
    raise exception '% does not end with the end of a block', p_function;
  end if;

  v_new_source := v_head
    || E'\nbegin\n'
    || E'  if coalesce(current_setting(''request.method'', true), '''') not in ('''', ''POST'') then\n'
    || E'    raise exception ''use POST'' using errcode = ''P0001'';\n'
    || E'  end if;\n'
    || '  if ' || p_guard || E' then\n'
    || E'    raise exception ''calendar sync suspended'' using errcode = ''55000'';\n'
    || E'  end if;\n'
    || v_body
    || E';\nend;\n';

  v_definition := pg_catalog.pg_get_functiondef(p_function);
  v_quoted := '$function$' || v_source || '$function$';
  if strpos(v_definition, v_quoted) = 0
     or strpos(substr(v_definition, strpos(v_definition, v_quoted) + 1), v_quoted) > 0 then
    raise exception 'unexpected definition of %', p_function;
  end if;

  execute replace(v_definition, v_quoted, '$function$' || v_new_source || '$function$');
end;
$tool$;

revoke all on function private.add_calendar_sync_guard(regprocedure, text)
  from public, anon, authenticated, service_role;

-- After the consent at the provider: the adult is p_user_id.
select private.add_calendar_sync_guard(
  'public.save_calendar_account(uuid,public.calendar_provider,text,text,text,boolean)'::regprocedure,
  'private.calendar_sync_suspended(p_user_id)'
);
-- The calendars of an account.
select private.add_calendar_sync_guard(
  'public.save_external_calendars(uuid,jsonb)'::regprocedure,
  'private.calendar_account_sync_suspended(p_account_id)'
);
-- The events of one calendar.
select private.add_calendar_sync_guard(
  'public.sync_external_calendar_events(uuid,jsonb,boolean,text,timestamp with time zone)'::regprocedure,
  'private.external_calendar_sync_suspended(p_calendar_id)'
);
-- How the synchronisation of an account went.
select private.add_calendar_sync_guard(
  'public.record_calendar_sync_result(uuid,public.calendar_sync_outcome,timestamp with time zone)'::regprocedure,
  'private.calendar_account_sync_suspended(p_account_id)'
);
-- One calendar alone does not synchronise.
select private.add_calendar_sync_guard(
  'public.mark_external_calendar_failing(uuid,timestamp with time zone)'::regprocedure,
  'private.external_calendar_sync_suspended(p_calendar_id)'
);
-- The credentials renewed by the provider.
select private.add_calendar_sync_guard(
  'public.update_calendar_account_credentials(uuid,text,text)'::regprocedure,
  'private.calendar_account_sync_suspended(p_account_id)'
);

drop function private.add_calendar_sync_guard(regprocedure, text);
