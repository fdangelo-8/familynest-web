-- Issue #532 (DB-22 «Gamification», R5): the challenges of the household.
-- Same conventions and errors as the gamification_thanks_and_tally_functions migration
-- (P0001 'use POST' first, 42501 not available, 22023 not valid, 55000 state). «Today» is
-- the day of Europe/Rome. The steps are counted for the challenge, never for a person.

create trigger challenges_set_updated_at
  before update on public.challenges
  for each row execute function public.set_updated_at();

create trigger challenge_participants_set_updated_at
  before update on public.challenge_participants
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RPC (write): a new challenge. The caller takes part at once (accepted); the adults with an
-- account of p_member_ids are asked (pending). The caller may be in the list (ignored) and
-- an id may appear twice (once); the list may be null or empty (a challenge of the caller
-- only).
-- - 42501: the caller is not an adult with an account;
-- - 22023 (nothing written): title empty or longer than 80 after normalisation, icon or
--   template key not in the format, end day before today or after today + 62 days, a goal
--   outside 1–31, a list with more than one dimension or an empty value, a member that is
--   not an adult with an account of the household (a child, another household, an id that
--   does not exist);
-- - 55000: the household already has a challenge in progress.
-- One proposal at a time per household (lock of the household, step 4).
-- Returns the id of the challenge.
-- ---------------------------------------------------------------------------
create or replace function public.propose_challenge(
  p_title text,
  p_icon text,
  p_template_key text,
  p_ends_on date,
  p_target_count smallint,
  p_member_ids uuid[]
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_title text;
  v_today date := (now() at time zone 'Europe/Rome')::date;
  v_others uuid[];
  v_challenge_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function propose_challenge' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function propose_challenge' using errcode = '42501';
  end if;

  -- Step 4: the household (one challenge in progress at a time).
  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));

  v_title := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  if char_length(v_title) not between 1 and 80 then
    raise exception 'the title must have 1 to 80 characters' using errcode = '22023';
  end if;

  if p_icon is null or p_icon !~ '^[a-z_]{1,30}$' then
    raise exception 'invalid icon' using errcode = '22023';
  end if;

  if p_template_key is not null and p_template_key !~ '^[a-z0-9_]{1,60}$' then
    raise exception 'invalid template key' using errcode = '22023';
  end if;

  if p_ends_on is null or p_ends_on < v_today or p_ends_on > v_today + 62 then
    raise exception 'the end day must be between today and 62 days from today' using errcode = '22023';
  end if;

  if p_target_count is not null and p_target_count not between 1 and 31 then
    raise exception 'the goal must be between 1 and 31' using errcode = '22023';
  end if;

  if p_member_ids is not null and cardinality(p_member_ids) > 0 then
    if array_ndims(p_member_ids) <> 1 or array_position(p_member_ids, null) is not null then
      raise exception 'invalid list of members' using errcode = '22023';
    end if;

    select coalesce(array_agg(distinct x), array[]::uuid[]) into v_others
    from unnest(p_member_ids) as x
    where x <> v_member_id;

    if exists (
      select 1
      from unnest(v_others) as x
      where not exists (
        select 1
        from public.household_members m
        where m.id = x
          and m.household_id = v_household_id
          and m.kind = 'adult'
          and m.user_id is not null
      )
    ) then
      raise exception 'invalid member' using errcode = '22023';
    end if;
  else
    v_others := array[]::uuid[];
  end if;

  if exists (
    select 1
    from public.challenges c
    where c.household_id = v_household_id
      and c.status = 'active'
  ) then
    raise exception 'a challenge is already in progress' using errcode = '55000';
  end if;

  insert into public.challenges (
    household_id, title, icon, template_key, ends_on, target_count, proposed_by_member_id
  )
  values (
    v_household_id, v_title, p_icon, p_template_key, p_ends_on, p_target_count, v_member_id
  )
  returning id into v_challenge_id;

  insert into public.challenge_participants (challenge_id, member_id, household_id, response)
  select v_challenge_id, v_member_id, v_household_id, 'accepted'::public.challenge_response
  union all
  select v_challenge_id, x, v_household_id, 'pending'::public.challenge_response
  from unnest(v_others) as x;

  return v_challenge_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC (write): the answer of an adult asked to a challenge. Yes → accepted. No → the row is
-- deleted, without trace and without telling anybody.
-- - 42501: the caller is not an adult with an account, or was not asked (another household,
--   a challenge that does not exist, not a participant);
-- - 22023: no answer (null);
-- - 55000: already answered yes, or the challenge is no longer in progress.
-- ---------------------------------------------------------------------------
create or replace function public.respond_challenge(p_challenge_id uuid, p_accept boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_response public.challenge_response;
  v_status public.challenge_status;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function respond_challenge' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function respond_challenge' using errcode = '42501';
  end if;

  -- Step 5: the challenge, then the row of the caller.
  select c.status into v_status
  from public.challenges c
  where c.id = p_challenge_id
    and c.household_id = v_household_id
  for update;

  select p.response into v_response
  from public.challenge_participants p
  where p.challenge_id = p_challenge_id
    and p.member_id = v_member_id
    and p.household_id = v_household_id
  for update;

  if v_status is null or v_response is null then
    raise exception 'challenge not available' using errcode = '42501';
  end if;

  if p_accept is null then
    raise exception 'the answer is required' using errcode = '22023';
  end if;

  if v_response <> 'pending' or v_status <> 'active' then
    raise exception 'already answered or no longer in progress' using errcode = '55000';
  end if;

  if p_accept then
    update public.challenge_participants p
    set response = 'accepted'
    where p.challenge_id = p_challenge_id
      and p.member_id = v_member_id;
  else
    delete from public.challenge_participants p
    where p.challenge_id = p_challenge_id
      and p.member_id = v_member_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC (write): «Fatta una». One step more for the challenge and last_step_at, without
-- saving who did it. At the goal the challenge succeeds (ended_at) and the adults who did
-- not answer are no longer asked.
-- p_client_request_id (uuid made on the phone for one queued step, as DB-24): the same
-- value counts once; the second call changes nothing and returns the current count, also
-- when the challenge is no longer in progress (checked after who the caller is, before the
-- state).
-- - 42501: the caller is not an adult with an account, the challenge is of another
--   household or does not exist, or the caller does not take part (accepted);
-- - 55000: the challenge is no longer in progress, or its end day is past.
-- Returns progress_count after the call.
-- ---------------------------------------------------------------------------
create or replace function public.record_challenge_step(
  p_challenge_id uuid,
  p_client_request_id uuid default null
)
returns smallint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_challenge public.challenges%rowtype;
  v_today date := (now() at time zone 'Europe/Rome')::date;
  v_inserted integer;
  v_progress smallint;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function record_challenge_step' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function record_challenge_step' using errcode = '42501';
  end if;

  -- Step 5: the challenge (one step at a time).
  select c.* into v_challenge
  from public.challenges c
  where c.id = p_challenge_id
    and c.household_id = v_household_id
  for update;

  if v_challenge.id is null or not exists (
    select 1
    from public.challenge_participants p
    where p.challenge_id = p_challenge_id
      and p.member_id = v_member_id
      and p.response = 'accepted'
  ) then
    raise exception 'challenge not available' using errcode = '42501';
  end if;

  -- A step of the queue already counted (as DB-24): the saved result, before the state is
  -- checked, so a retry after the challenge succeeded or ended still gets the count and
  -- writes nothing.
  if p_client_request_id is not null and exists (
    select 1
    from public.challenge_step_requests r
    where r.challenge_id = p_challenge_id
      and r.client_request_id = p_client_request_id
  ) then
    return v_challenge.progress_count;
  end if;

  if v_challenge.status <> 'active' or v_challenge.ends_on < v_today then
    raise exception 'the challenge is no longer in progress' using errcode = '55000';
  end if;

  -- The row of the challenge is locked: the same id cannot arrive in between; the arbiter
  -- stays anyway.
  if p_client_request_id is not null then
    insert into public.challenge_step_requests (challenge_id, client_request_id, household_id)
    values (p_challenge_id, p_client_request_id, v_household_id)
    on conflict (challenge_id, client_request_id) do nothing;

    get diagnostics v_inserted = row_count;
    if v_inserted = 0 then
      return v_challenge.progress_count;
    end if;
  end if;

  update public.challenges c
  set progress_count = c.progress_count + 1,
      last_step_at = now(),
      status = case
        when c.target_count is not null and c.progress_count + 1 >= c.target_count then 'succeeded'
        else c.status
      end,
      ended_at = case
        when c.target_count is not null and c.progress_count + 1 >= c.target_count then now()
        else c.ended_at
      end
  where c.id = p_challenge_id
  returning c.progress_count into v_progress;

  delete from public.challenge_participants p
  using public.challenges c
  where c.id = p_challenge_id
    and c.status <> 'active'
    and p.challenge_id = c.id
    and p.response = 'pending';

  return v_progress;
end;
$$;

-- ---------------------------------------------------------------------------
-- The job (R5, R9): the active challenges whose end day is before the day of p_at
-- (Europe/Rome) end: succeeded when the goal was reached, or with no goal and at least one
-- step; ended otherwise. ended_at = p_at. The adults who did not answer are no longer asked
-- (their rows are deleted). p_household_id null = every household (only from the pg_cron
-- job). Returns how many challenges it closed. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.close_finished_challenges(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_closed integer;
begin
  with closed as (
    update public.challenges c
    set status = case
          when (c.target_count is not null and c.progress_count >= c.target_count)
            or (c.target_count is null and c.progress_count >= 1)
          then 'succeeded'::public.challenge_status
          else 'ended'::public.challenge_status
        end,
        ended_at = p_at
    where c.status = 'active'
      and c.ends_on < (p_at at time zone 'Europe/Rome')::date
      and (p_household_id is null or c.household_id = p_household_id)
    returning c.id
  ),
  dropped as (
    delete from public.challenge_participants p
    using closed
    where p.challenge_id = closed.id
      and p.response = 'pending'
    returning 1
  )
  select count(*)::integer into v_closed
  from closed;

  return v_closed;
end;
$$;
