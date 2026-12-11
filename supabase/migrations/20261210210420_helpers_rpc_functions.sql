-- Issue #531 (DB-21 «Aiutanti», point 5): the functions the app calls.
--
-- 5.1 Adults (authenticated only, never anon). The caller must be an adult with an account
--     of a household; the household is always the caller's, never an argument.
--     - create_helper(), get_helper_link(), renew_helper_access(), regenerate_helper_link():
--       the only functions a token comes out of;
--     - revoke_helper(), set_event_helper(), set_my_emergency_phone().
-- 5.2 The page of the helper without account (anon and authenticated):
--     get_helper_page(), respond_helper_occurrence(), request_helper_relay().
--
-- Error codes of 5.1 (messages never contain names, titles, tokens or ids):
-- - P0001 «use POST»: every function, before reading anything;
-- - 42501: not an adult with an account; helper or event not available (of another
--   household, or not existing: the same error, so nobody learns whether an id exists);
--   event not seen in full, imported, or people of «Solo io» changed by somebody who is not
--   the author (can_manage_event_people);
-- - 22023: arguments missing or not valid (name, duration, way, phone), helper expired;
-- - 23514: an expiry beyond 13 months from now (renewal; nothing changes), a helper on an
--   event that is not «Tutto il Nest»;
-- - FN018: a fifth helper in the household (the first FN code free, DATABASE.md).
--
-- 5.2 never raises, except P0001 for a method other than POST (checked before reading). Every
-- other case gives a result (unknown, closed, revoked, unavailable, …): the token and the
-- arguments never end up in a message of error or in the logs of the database. A token is
-- looked up only by equality; a malformed token or a null argument is
-- «unknown» / unavailable. The session of the caller is NEVER read (no auth.uid(),
-- auth.jwt(), current_household_id(), is_household_member(), can_read_event(),
-- event_open_to_member(), household_event_rows_for_member(), is_ride_rotation_member()):
-- everything comes from the token, so anon, an adult of another household and an adult of
-- the same household get the same answer and the same effects.
--
-- The token is saved in private.helper_links (requirement §0, security review of 09/12,
-- decision of the coordinator on #531): get_helper_link() («Manda di nuovo il link») reads
-- the token of the open link and writes nothing; only regenerate_helper_link() and
-- renew_helper_access() open a new link and close the previous one.
--
-- Retries (DATABASE.md, «Retry idempotenti»): create_helper(), regenerate_helper_link() and
-- renew_helper_access() take p_client_request_id. The same value again gives the saved
-- result (the helper already made, the token of its open link) after the checks of the
-- caller and of the helper and before every other check: a retry after a lost answer
-- never makes a second helper, a second link or a second extension.
--
-- Lock order (household_lock_order migration, steps 2, 4, 5): the row of the caller (`for
-- key share`), the lock of the household (only where the number of helpers is counted or a
-- helper changes: create, renew, new link, revoke), then the row of the helper, then its
-- links, then the event (`for update`, set_event_helper()). The page of the helper: the lock
-- of the link (pg_advisory_xact_lock on 'helper_link:' || id), the row of the helper (`for
-- key share`), then the link and the other rows. Nobody takes the row of a link before the
-- row of its helper.
--
-- Every function that writes as the owner catches the errors of class 23 and raises them
-- again without detail (private.raise_without_detail(), #706). The privileges are set in the
-- helpers_policies_and_grants migration; the ones given by default are revoked here at once.

-- ===========================================================================
-- Helpers of the functions of the adults
-- ===========================================================================

-- The caller as an adult with an account (step 2 of the lock order, `for key share`), or
-- 42501. Returns the member and the household.
create or replace function private.helper_caller()
returns table (member_id uuid, household_id uuid)
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
begin
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied: an adult with an account is required' using errcode = '42501';
  end if;

  member_id := v_member_id;
  household_id := v_household_id;
  return next;
end;
$$;

-- The helper p_helper_id of the household, locked `for update` (after the lock of the
-- household), or 42501 (also when it does not exist).
create or replace function private.helper_locked(p_household_id uuid, p_helper_id uuid)
returns public.household_helpers
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_helper public.household_helpers;
begin
  select h.* into v_helper
  from public.household_helpers h
  where h.id = p_helper_id
    and h.household_id = p_household_id
  for update;

  if not found then
    raise exception 'helper not available' using errcode = '42501';
  end if;

  return v_helper;
end;
$$;

-- Closes the open link of a helper ('renewed'), then opens a new one with the request of the
-- adult. Returns the token. The caller holds the lock of the household and the row of the
-- helper.
create or replace function private.helper_replace_link(
  p_household_id uuid,
  p_helper_id uuid,
  p_client_request_id uuid
)
returns text
language plpgsql
volatile
set search_path = ''
as $$
begin
  update private.helper_links l
  set closed_at = now(),
      closed_reason = 'renewed'
  where l.helper_id = p_helper_id
    and l.household_id = p_household_id
    and l.closed_at is null;

  return private.helper_new_link(p_household_id, p_helper_id, p_client_request_id);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5.1 create_helper()
-- ===========================================================================

-- A new helper of the caller's household with its link: expiry from today (Europe/Rome) for
-- p_duration. At most 4 helpers per household, expired ones included (FN018), counted after
-- the lock of the household. Returns the helper and the token. The same p_client_request_id
-- again from the same adult (looked up after the lock of the household, so two calls at the
-- same time make one helper): the helper already made and the token of its open link (null
-- if that link is no longer open), before every other check.
create or replace function public.create_helper(
  p_name text,
  p_relation public.helper_relation,
  p_duration public.helper_access_duration,
  p_client_request_id uuid default null
)
returns table (helper_id uuid, token text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_member_id uuid;
  v_household_id uuid;
  v_name text;
  v_expires_at timestamptz;
  v_helper_id uuid;
  v_token text;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.member_id, c.household_id into v_member_id, v_household_id from private.helper_caller() c;

  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));

  -- The same request again: the helper already made by the caller.
  if p_client_request_id is not null then
    select h.id into v_helper_id
    from public.household_helpers h
    where h.created_by_member_id = v_member_id
      and h.client_request_id = p_client_request_id;

    if v_helper_id is not null then
      helper_id := v_helper_id;
      token := private.helper_open_token(v_household_id, v_helper_id);
      return next;
      return;
    end if;
  end if;

  v_name := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
  if v_name is null or char_length(v_name) not between 1 and 40 or p_relation is null or p_duration is null then
    raise exception 'a name of 1 to 40 characters, a relation and a duration are required' using errcode = '22023';
  end if;

  if (select count(*) from public.household_helpers h where h.household_id = v_household_id) >= 4 then
    raise exception 'a household has at most 4 helpers' using errcode = 'FN018';
  end if;

  v_expires_at := private.helper_expires_at((now() at time zone 'Europe/Rome')::date, p_duration);
  if v_expires_at > now() + interval '13 months' then
    raise exception 'an access lasts at most 13 months' using errcode = '23514';
  end if;

  insert into public.household_helpers (
    household_id, name, relation, expires_at, created_by_member_id, client_request_id
  )
  values (v_household_id, v_name, p_relation, v_expires_at, v_member_id, p_client_request_id)
  returning id into v_helper_id;

  v_token := private.helper_new_link(v_household_id, v_helper_id);

  helper_id := v_helper_id;
  token := v_token;
  return next;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5.1 get_helper_link(), regenerate_helper_link()
-- ===========================================================================

-- «Rigenera il link» (security review of #531, point 4): a new token with the SAME expiry;
-- the previous link is closed ('renewed', the page shows «closed»). Never refused for the
-- limit of 13 months. On an expired helper nothing changes and the result is null. The same
-- p_client_request_id again for this helper: the token of its open link, nothing written.
create or replace function public.regenerate_helper_link(p_helper_id uuid, p_client_request_id uuid default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_helper public.household_helpers;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.household_id into v_household_id from private.helper_caller() c;

  if p_helper_id is null then
    raise exception 'helper not available' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));
  v_helper := private.helper_locked(v_household_id, p_helper_id);

  -- The same request again: the link it opened is already there.
  if p_client_request_id is not null and exists (
    select 1
    from private.helper_links l
    where l.helper_id = v_helper.id
      and l.client_request_id = p_client_request_id
  ) then
    return private.helper_open_token(v_household_id, v_helper.id);
  end if;

  if now() >= v_helper.expires_at then
    return null;
  end if;

  return private.helper_replace_link(v_household_id, v_helper.id, p_client_request_id);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- «Manda di nuovo il link»: the token of the open link the helper already has, read without
-- writing anything (requirement §0, test 5); null when the helper is expired. Only an adult
-- of the household of the helper (42501 otherwise, also when it does not exist). Still only
-- POST: the token must never end up in the URL of a GET.
create or replace function public.get_helper_link(p_helper_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.household_id into v_household_id from private.helper_caller() c;

  if p_helper_id is null or not exists (
    select 1
    from public.household_helpers h
    where h.id = p_helper_id
      and h.household_id = v_household_id
  ) then
    raise exception 'helper not available' using errcode = '42501';
  end if;

  return private.helper_open_token(v_household_id, p_helper_id);
end;
$$;

-- ===========================================================================
-- 5.1 renew_helper_access()
-- ===========================================================================

-- A new expiry for p_duration counted from the last valid day (or from today, when that day
-- is past: an expired helper too), the open link closed ('renewed') and a new one, in one
-- transaction. An expiry beyond 13 months from now: 23514, raised before any write (nothing
-- changes: same link, same token, same expiry). The same p_client_request_id again for this
-- helper: the token of its open link, no second extension.
create or replace function public.renew_helper_access(
  p_helper_id uuid,
  p_duration public.helper_access_duration,
  p_client_request_id uuid default null
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_helper public.household_helpers;
  v_expires_at timestamptz;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.household_id into v_household_id from private.helper_caller() c;

  if p_helper_id is null then
    raise exception 'helper not available' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));
  v_helper := private.helper_locked(v_household_id, p_helper_id);

  -- The same request again: the renewal is already done.
  if p_client_request_id is not null and exists (
    select 1
    from private.helper_links l
    where l.helper_id = v_helper.id
      and l.client_request_id = p_client_request_id
  ) then
    return private.helper_open_token(v_household_id, v_helper.id);
  end if;

  if p_duration is null then
    raise exception 'a duration is required' using errcode = '22023';
  end if;

  v_expires_at := private.helper_expires_at(
    greatest((now() at time zone 'Europe/Rome')::date, private.helper_last_valid_day(v_helper.expires_at)),
    p_duration
  );
  if v_expires_at > now() + interval '13 months' then
    raise exception 'an access lasts at most 13 months' using errcode = '23514';
  end if;

  update public.household_helpers h
  set expires_at = v_expires_at
  where h.id = v_helper.id;

  return private.helper_replace_link(v_household_id, v_helper.id, p_client_request_id);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5.1 revoke_helper()
-- ===========================================================================

-- «Togli l'accesso»: every link of the helper is closed as 'revoked' (the page shows only
-- «Questo link non è più attivo», D9) and the helper is deleted with its ways, answers and
-- notifications (cascade). The events stay, with the way empty.
create or replace function public.revoke_helper(p_helper_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_helper public.household_helpers;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.household_id into v_household_id from private.helper_caller() c;

  if p_helper_id is null then
    raise exception 'helper not available' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));
  v_helper := private.helper_locked(v_household_id, p_helper_id);

  update private.helper_links l
  set closed_at = coalesce(l.closed_at, now()),
      closed_reason = 'revoked'
  where l.helper_id = v_helper.id
    and l.household_id = v_household_id;

  delete from public.household_helpers h
  where h.id = v_helper.id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5.1 set_event_helper()
-- ===========================================================================

-- Entrusts a way of an event (the whole series) to a helper, or with p_helper_id null takes
-- the helper away. Only an event of the caller's household seen in full, not imported,
-- «Tutto il Nest» (23514 otherwise), and only who may change its people
-- (private.can_manage_event_people()). The helper: of the same household (42501) and not
-- expired (22023). Entrusting empties the way of the series (person, «Da decidere», «A
-- turno»); another helper on the way replaces the first one, whose answers go.
create or replace function public.set_event_helper(
  p_event_id uuid,
  p_ride_leg public.ride_leg,
  p_helper_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_helper public.household_helpers;
  v_event public.events;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.member_id, c.household_id into v_member_id, v_household_id from private.helper_caller() c;

  if p_event_id is null or p_ride_leg is null then
    raise exception 'event and way are required' using errcode = '22023';
  end if;

  if p_helper_id is not null then
    select h.* into v_helper
    from public.household_helpers h
    where h.id = p_helper_id
      and h.household_id = v_household_id
    for key share;

    if not found then
      raise exception 'helper not available' using errcode = '42501';
    end if;

    if now() >= v_helper.expires_at then
      raise exception 'the access of the helper has expired' using errcode = '22023';
    end if;
  end if;

  if not exists (
       select 1 from public.events e where e.id = p_event_id and e.household_id = v_household_id
     )
     or not private.can_read_event(p_event_id) then
    raise exception 'event not available' using errcode = '42501';
  end if;

  select e.* into v_event
  from public.events e
  where e.id = p_event_id
    and e.household_id = v_household_id
  for update;

  if not found then
    raise exception 'event not available' using errcode = '42501';
  end if;

  if private.is_imported_event(p_event_id) then
    raise exception 'imported events change only on their calendar' using errcode = '42501';
  end if;

  if not private.can_manage_event_people(p_event_id) then
    raise exception 'only the author can add people to this event' using errcode = '42501';
  end if;

  if p_helper_id is null then
    delete from public.event_helpers a
    where a.event_id = p_event_id
      and a.ride_leg = p_ride_leg;
    return;
  end if;

  if v_event.visibility <> 'household' then
    raise exception 'helpers only on events of the whole household' using errcode = '23514';
  end if;

  -- The way of the series is emptied: «A turno» (its people with it), then the person or
  -- «Da decidere».
  delete from public.event_ride_rotations r
  where r.event_id = p_event_id
    and r.leg = p_ride_leg;

  update public.events e
  set
    escort_member_id = case when p_ride_leg = 'escort' then null else e.escort_member_id end,
    escort_undecided = case when p_ride_leg = 'escort' then false else e.escort_undecided end,
    escort_after_rotation = case when p_ride_leg = 'escort' then false else e.escort_after_rotation end,
    pickup_member_id = case when p_ride_leg = 'pickup' then null else e.pickup_member_id end,
    pickup_undecided = case when p_ride_leg = 'pickup' then false else e.pickup_undecided end,
    pickup_after_rotation = case when p_ride_leg = 'pickup' then false else e.pickup_after_rotation end
  where e.id = p_event_id
    and (
      (p_ride_leg = 'escort' and (e.escort_member_id is not null or e.escort_undecided or e.escort_after_rotation))
      or (p_ride_leg = 'pickup' and (e.pickup_member_id is not null or e.pickup_undecided or e.pickup_after_rotation))
    );

  -- Another helper on the way: the first one goes with his answers (cascade).
  delete from public.event_helpers a
  where a.event_id = p_event_id
    and a.ride_leg = p_ride_leg
    and a.helper_id <> p_helper_id;

  insert into public.event_helpers (event_id, ride_leg, helper_id, household_id)
  values (p_event_id, p_ride_leg, p_helper_id, v_household_id)
  on conflict (event_id, ride_leg) do nothing;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5.1 set_my_emergency_phone()
-- ===========================================================================

-- The number for the emergencies of the caller (an adult with an account), on his own row
-- only. Spaces normalised; empty or null removes it at once (CA-29). Format of the phone of
-- the teachers: 22023 otherwise.
create or replace function public.set_my_emergency_phone(p_phone text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_phone text;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.member_id into v_member_id from private.helper_caller() c;

  v_phone := nullif(btrim(regexp_replace(coalesce(p_phone, ''), '\s+', ' ', 'g')), '');

  if v_phone is not null and (
       char_length(v_phone) > 20
       or v_phone !~ '^\+?[0-9 ./()-]+$'
       or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) not between 6 and 15
     ) then
    raise exception 'phone number not valid' using errcode = '22023';
  end if;

  update public.household_members m
  set emergency_phone = v_phone
  where m.id = v_member_id
    and m.emergency_phone is distinct from v_phone;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5.2 get_helper_page()
-- ===========================================================================

-- What the page of the helper shows, from the token only (file §1, §3). Exactly:
-- - {"status":"active", household_name, helper_name, last_valid_day, occurrences,
--   emergency}: the occurrences entrusted to the helper from now to 00:00 Europe/Rome of the
--   seventh day after today (private.helper_assigned_occurrences(), the one rule), each with
--   event_id, occurrence_date, ride_leg, title, starts_at, ends_at, all_day, location (the
--   text of the occurrence; never place_id or a field of places), children (names of the
--   participating children only, in order of insertion), response; emergency: the adults
--   with an account and a number (name, color, phone). last_seen_at written at most once a
--   minute.
-- - {"status":"closed", household_name, adult_names, can_relay}: closed by a renewal or a
--   new link, or expired (until the job removes it).
-- - {"status":"revoked"}: closed by a revocation (D9), nothing else.
-- - {"status":"unknown"}: anything else, nothing else.
-- Never notes, birth dates, adults or pets taking part, ids of members, contacts, profiles,
-- places, occasions, reusable lists, rotations or data of DB-10. Numbers only with active.
create or replace function public.get_helper_page(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_link record;
  v_helper public.household_helpers;
  v_household_name text;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select t.* into v_link from private.helper_link_of_token(p_token) t;

  if not found or v_link.status = 'unknown' then
    return jsonb_build_object('status', 'unknown');
  end if;

  if v_link.status = 'revoked' then
    return jsonb_build_object('status', 'revoked');
  end if;

  select h.name into v_household_name
  from public.households h
  where h.id = v_link.household_id;

  if v_link.status = 'closed' then
    return jsonb_build_object(
      'status', 'closed',
      'household_name', v_household_name,
      'adult_names', coalesce(
        (
          select jsonb_agg(m.name order by m.created_at, m.id)
          from public.household_members m
          where m.household_id = v_link.household_id
            and m.kind = 'adult'
            and m.user_id is not null
        ),
        '[]'::jsonb
      ),
      'can_relay', v_link.relay_requested_at is null
        and exists (
          select 1
          from public.household_members m
          where m.household_id = v_link.household_id
            and m.kind = 'adult'
            and m.user_id is not null
        )
    );
  end if;

  -- Active: the row of the helper is kept (a revocation in progress waits), then the state
  -- is read again.
  select h.* into v_helper
  from public.household_helpers h
  where h.id = v_link.helper_id
    and h.household_id = v_link.household_id
  for key share;

  select t.* into v_link from private.helper_link_of_token(p_token) t;

  if not found then
    return jsonb_build_object('status', 'unknown');
  end if;

  if v_link.status <> 'active' then
    -- Closed, revoked or removed in the meantime: the answer of that state, with its fields
    -- («Avvisa» for closed). A link never becomes active again, so this second call stops
    -- before this point.
    return public.get_helper_page(p_token);
  end if;

  if v_helper.id is null then
    return jsonb_build_object('status', 'unknown');
  end if;

  update public.household_helpers h
  set last_seen_at = now()
  where h.id = v_helper.id
    and (h.last_seen_at is null or h.last_seen_at <= now() - interval '1 minute');

  return jsonb_build_object(
    'status', 'active',
    'household_name', v_household_name,
    'helper_name', v_helper.name,
    'last_valid_day', private.helper_last_valid_day(v_helper.expires_at),
    'occurrences', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'event_id', o.event_id,
            'occurrence_date', o.occurrence_date,
            'ride_leg', o.ride_leg,
            'title', o.title,
            'starts_at', o.starts_at,
            'ends_at', o.ends_at,
            'all_day', o.all_day,
            'location', o.location,
            'children', coalesce(
              (
                select jsonb_agg(m.name order by m.created_at, m.id)
                from public.event_members em
                join public.household_members m
                  on m.id = em.member_id
                 and m.household_id = em.household_id
                where em.event_id = o.event_id
                  and m.kind = 'child'
              ),
              '[]'::jsonb
            ),
            'response', (
              select r.response
              from public.helper_responses r
              where r.event_id = o.event_id
                and r.occurrence_date = o.occurrence_date
                and r.ride_leg = o.ride_leg
                and r.helper_id = v_helper.id
            )
          )
          order by o.starts_at, o.event_id, o.ride_leg
        )
        from private.helper_assigned_occurrences(v_helper.id) o
      ),
      '[]'::jsonb
    ),
    'emergency', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('name', m.name, 'color', m.color, 'phone', m.emergency_phone)
          order by m.created_at, m.id
        )
        from public.household_members m
        where m.household_id = v_link.household_id
          and m.kind = 'adult'
          and m.user_id is not null
          and m.emergency_phone is not null
      ),
      '[]'::jsonb
    )
  );
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5.2 respond_helper_occurrence()
-- ===========================================================================

-- «Ok, ci penso io» (yes) / «Non posso» (no) on one entrusted occurrence and way. Checks in
-- this order (file §3), each giving an outcome, never an error:
-- 1. a link active for the token, every argument present → else unavailable;
-- 2. the lock of the link (before any count), the row of the helper kept, the state read
--    again → else unavailable;
-- 3. the occurrence entrusted to this helper for that way, within the window of the page
--    (private.helper_assigned_occurrences(), the same rule as the page) → else unavailable;
-- 4. not started (now() < start; all day: before 00:00 Europe/Rome of the day) → else
--    already_started;
-- 5. the same answer as the saved one → saved, nothing written, nothing notified, no limit
--    counted;
-- 6. fewer than 10 writes on that occurrence → else too_many_changes;
-- 7. fewer than 30 writes of the link in the last 60 minutes → else rate_limited;
-- 8. the answer written, the write recorded, every adult with an account who wants the
--    notifications of «Viaggi» notified (helper_accepted / helper_declined, replacing his
--    unread one of the same occurrence and way) → saved.
create or replace function public.respond_helper_occurrence(
  p_token text,
  p_event_id uuid,
  p_occurrence_date date,
  p_ride_leg public.ride_leg,
  p_response public.helper_response
)
returns public.helper_response_outcome
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_link record;
  v_helper_id uuid;
  v_starts_at timestamptz;
  v_saved public.helper_responses;
  v_kind public.notification_kind;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_token is null or p_event_id is null or p_occurrence_date is null or p_ride_leg is null
     or p_response is null then
    return 'unavailable';
  end if;

  select t.* into v_link from private.helper_link_of_token(p_token) t;
  if not found or v_link.status <> 'active' then
    return 'unavailable';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('helper_link:' || v_link.link_id::text, 0));

  select h.id into v_helper_id
  from public.household_helpers h
  where h.id = v_link.helper_id
    and h.household_id = v_link.household_id
  for key share;

  select t.* into v_link from private.helper_link_of_token(p_token) t;
  if not found or v_link.status <> 'active' or v_helper_id is null then
    return 'unavailable';
  end if;

  select o.starts_at into v_starts_at
  from private.helper_assigned_occurrences(v_helper_id, p_event_id) o
  where o.occurrence_date = p_occurrence_date
    and o.ride_leg = p_ride_leg;

  if not found then
    return 'unavailable';
  end if;

  if now() >= v_starts_at then
    return 'already_started';
  end if;

  select r.* into v_saved
  from public.helper_responses r
  where r.event_id = p_event_id
    and r.occurrence_date = p_occurrence_date
    and r.ride_leg = p_ride_leg
  for update;

  if found and v_saved.helper_id = v_helper_id and v_saved.response = p_response then
    return 'saved';
  end if;

  if found and v_saved.helper_id = v_helper_id and v_saved.change_count >= 10 then
    return 'too_many_changes';
  end if;

  delete from private.helper_link_writes w
  where w.link_id = v_link.link_id
    and w.created_at <= now() - interval '1 hour';

  if (
    select count(*)
    from private.helper_link_writes w
    where w.link_id = v_link.link_id
      and w.created_at > now() - interval '60 minutes'
  ) >= 30 then
    return 'rate_limited';
  end if;

  insert into public.helper_responses as r (
    event_id, occurrence_date, ride_leg, helper_id, household_id, response, change_count, responded_at
  )
  values (
    p_event_id, p_occurrence_date, p_ride_leg, v_helper_id, v_link.household_id, p_response, 1, now()
  )
  on conflict (event_id, occurrence_date, ride_leg) do update
  set response = excluded.response,
      helper_id = excluded.helper_id,
      change_count = case when r.helper_id = excluded.helper_id then r.change_count + 1 else 1 end,
      responded_at = excluded.responded_at;

  insert into private.helper_link_writes (link_id)
  values (v_link.link_id);

  v_kind := case p_response when 'yes' then 'helper_accepted' else 'helper_declined' end;

  delete from public.notifications n
  where n.household_id = v_link.household_id
    and n.event_id = p_event_id
    and n.occurrence_date = p_occurrence_date
    and n.ride_leg = p_ride_leg
    and n.kind in ('helper_accepted', 'helper_declined')
    and n.read_at is null;

  insert into public.notifications (
    household_id, recipient_member_id, kind, helper_id, event_id, occurrence_date, ride_leg
  )
  select v_link.household_id, m.id, v_kind, v_helper_id, p_event_id, p_occurrence_date, p_ride_leg
  from public.household_members m
  where m.household_id = v_link.household_id
    and m.kind = 'adult'
    and m.user_id is not null
    and private.notification_recipient_wants(m.id, 'rides')
  order by m.id
  on conflict do nothing;

  return 'saved';
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5.2 request_helper_relay()
-- ===========================================================================

-- «Avvisa Marco e Laura» from a closed link (renewal, new link, expiry): once per link, one
-- helper_link_requested for every adult with an account. On an active, revoked or unknown
-- link, or the second time, nothing happens and nothing tells it.
create or replace function public.request_helper_relay(p_token text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_link record;
  v_helper_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select t.* into v_link from private.helper_link_of_token(p_token) t;
  if not found or v_link.status <> 'closed' or v_link.relay_requested_at is not null then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('helper_link:' || v_link.link_id::text, 0));

  select h.id into v_helper_id
  from public.household_helpers h
  where h.id = v_link.helper_id
    and h.household_id = v_link.household_id
  for key share;

  select t.* into v_link from private.helper_link_of_token(p_token) t;
  if not found or v_link.status <> 'closed' or v_link.relay_requested_at is not null or v_helper_id is null then
    return;
  end if;

  update private.helper_links l
  set relay_requested_at = now()
  where l.id = v_link.link_id
    and l.relay_requested_at is null;

  if not found then
    return;
  end if;

  insert into public.notifications (household_id, recipient_member_id, kind, helper_id)
  select v_link.household_id, m.id, 'helper_link_requested', v_helper_id
  from public.household_members m
  where m.household_id = v_link.household_id
    and m.kind = 'adult'
    and m.user_id is not null
  order by m.id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- Privileges given by default: revoked at once (the grants are in the policies migration).
-- ===========================================================================
revoke execute on function private.helper_caller() from public, anon, authenticated, service_role;
revoke execute on function private.helper_locked(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.helper_replace_link(uuid, uuid, uuid) from public, anon, authenticated, service_role;

revoke execute on function public.create_helper(text, public.helper_relation, public.helper_access_duration, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function public.get_helper_link(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.renew_helper_access(uuid, public.helper_access_duration, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function public.regenerate_helper_link(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function public.revoke_helper(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.set_event_helper(uuid, public.ride_leg, uuid) from public, anon, authenticated, service_role;
revoke execute on function public.set_my_emergency_phone(text) from public, anon, authenticated, service_role;
revoke execute on function public.get_helper_page(text) from public, anon, authenticated, service_role;
revoke execute on function public.respond_helper_occurrence(
  text, uuid, date, public.ride_leg, public.helper_response
) from public, anon, authenticated, service_role;
revoke execute on function public.request_helper_relay(text) from public, anon, authenticated, service_role;
