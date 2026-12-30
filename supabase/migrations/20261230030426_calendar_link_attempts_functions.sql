-- Issue #1227 (richiesta-db of #36, spec 36-calendari-icloud.md §7 points 3 and 4): the
-- limit of the attempts of «Collega iCloud» (POST /calendari-collegati/collega/icloud).
--
-- - public.begin_icloud_link_attempt(): called by the server (administrative key) before it
--   asks Apple to check mail and app-specific password. Under the limit it records an
--   attempt and returns its id with allowed = true; over the limit it records nothing and
--   returns allowed = false with the instant from which the adult may try again.
-- - public.end_icloud_link_attempt(): called by the server with the answer of Apple:
--     'refused'      Apple refused mail and password: the attempt stays and counts;
--     'unavailable'  Apple did not answer (network, timeout, 5xx, 429, unreadable answer):
--                    the attempt is deleted and does not count;
--     'linked'       the account is linked: every attempt of the adult is deleted (a link
--                    that worked resets the count).
-- - private.purge_calendar_link_attempts(): run by the pg_cron job every 15 minutes,
--   deletes the attempts older than 15 minutes, of every adult.
--
-- The limit (#36 requirement point 3), per adult, is the pair of constants at the top of
-- begin_icloud_link_attempt() and nowhere else: at most 5 attempts in the last 15 minutes.
-- The window is sliding: an attempt counts while it is younger than 15 minutes (created_at
-- after now() minus 15 minutes). Only the attempts refused by Apple stay in the table once
-- the server has its answer, so only they count; an attempt still waiting for Apple counts
-- too, so that requests in parallel cannot call Apple more than 5 times. An attempt over the
-- limit is not recorded, so it does not make the wait longer. retry_after is the created_at
-- of the fifth most recent attempt plus 15 minutes: from then on fewer than 5 count.
--
-- Concurrency (lesson: a limit checked with a count before the insert): the attempts of one
-- adult are serialised by a transaction advisory lock of that adult, taken before counting,
-- in both functions. Each call of the server is its own transaction (one RPC), so the lock
-- is held from the count to the end of the insert.
--
-- The adult is found from p_user_id: the server passes the id of the signed-in user taken
-- from the session, never a value of the request (lesson: security definer with data from
-- the client). Only an adult with an account in a household has a row in household_members
-- with that user_id.
--
-- Errors (the server then answers with an error and does not call Apple):
-- - P0001 'use POST': called through the Data API with a method other than POST;
-- - 22023 'invalid user', 'invalid attempt', 'invalid outcome': a missing parameter, or an
--   outcome other than refused, unavailable, linked;
-- - P0002 'member not found': the user has no household;
-- - class 23 (should a constraint ever fail, for example the adult removed from the
--   household in the meantime): raised again without detail (#706).
-- Nothing about the user, the mail or the password ever appears in an error or a result.

-- ---------------------------------------------------------------------------
-- One more attempt to link iCloud for the adult of p_user_id, if the limit allows it.
-- Security definer (owner: postgres, `set search_path = ''`): the API roles have no
-- privilege on the table. Executable only by service_role (grants migration).
-- ---------------------------------------------------------------------------
create or replace function public.begin_icloud_link_attempt(p_user_id uuid)
returns table (attempt_id uuid, allowed boolean, retry_after timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  -- The limit of #36, per adult.
  c_window constant interval := interval '15 minutes';
  c_max constant integer := 5;

  v_member public.household_members;
  v_count integer;
  v_retry_after timestamptz;
  v_attempt_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_user_id is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;

  select m.* into v_member
  from public.household_members m
  where m.user_id = p_user_id
    and m.kind = 'adult';

  if not found then
    raise exception 'member not found' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('public.calendar_link_attempts:' || v_member.id::text, 0)
  );

  -- The attempts of this adult that no longer count.
  delete from public.calendar_link_attempts a
  where a.member_id = v_member.id
    and a.created_at <= now() - c_window;

  select count(*)::integer
  into v_count
  from public.calendar_link_attempts a
  where a.member_id = v_member.id
    and a.created_at > now() - c_window;

  if v_count >= c_max then
    select a.created_at + c_window
    into v_retry_after
    from public.calendar_link_attempts a
    where a.member_id = v_member.id
      and a.created_at > now() - c_window
    order by a.created_at desc, a.id desc
    offset c_max - 1
    limit 1;

    return query select null::uuid, false, v_retry_after;
    return;
  end if;

  insert into public.calendar_link_attempts (household_id, member_id)
  values (v_member.household_id, v_member.id)
  returning id into v_attempt_id;

  return query select v_attempt_id, true, null::timestamptz;
exception
  -- #706: no detail (it would carry the ids of the row) on a failed write.
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- The default privileges of the public schema would let every API role execute it until
-- the grants migration: revoked at once.
revoke execute on function public.begin_icloud_link_attempt(uuid)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The answer of Apple to the attempt p_attempt_id of the adult of p_user_id. Only the
-- attempts of that adult are touched: an id of another adult changes nothing. Same rules of
-- security as begin_icloud_link_attempt().
-- ---------------------------------------------------------------------------
create or replace function public.end_icloud_link_attempt(
  p_user_id uuid,
  p_attempt_id uuid,
  p_outcome text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member public.household_members;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_user_id is null then
    raise exception 'invalid user' using errcode = '22023';
  end if;

  if p_attempt_id is null then
    raise exception 'invalid attempt' using errcode = '22023';
  end if;

  if p_outcome is null or p_outcome not in ('refused', 'unavailable', 'linked') then
    raise exception 'invalid outcome' using errcode = '22023';
  end if;

  select m.* into v_member
  from public.household_members m
  where m.user_id = p_user_id
    and m.kind = 'adult';

  if not found then
    raise exception 'member not found' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('public.calendar_link_attempts:' || v_member.id::text, 0)
  );

  if p_outcome = 'unavailable' then
    -- Apple did not answer: the attempt does not count.
    delete from public.calendar_link_attempts a
    where a.id = p_attempt_id
      and a.member_id = v_member.id;
  elsif p_outcome = 'linked' then
    -- A link that worked resets the count.
    delete from public.calendar_link_attempts a
    where a.member_id = v_member.id;
  end if;
  -- 'refused': the attempt stays and counts.
exception
  -- #706: no detail on a failed write.
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function public.end_icloud_link_attempt(uuid, uuid, text)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Deletes the attempts older than 15 minutes at p_now (the window of the limit), of every
-- adult. Security invoker: it runs as the role that calls it, postgres for pg_cron (owner of
-- the table). No API role can execute it (grants migration). Returns how many rows it
-- deleted.
-- ---------------------------------------------------------------------------
create or replace function private.purge_calendar_link_attempts(p_now timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if p_now is null then
    raise exception 'the reference time is required' using errcode = '22004';
  end if;

  delete from public.calendar_link_attempts a
  where a.created_at <= p_now - interval '15 minutes';

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function private.purge_calendar_link_attempts(timestamptz)
  from public, anon, authenticated, service_role;
