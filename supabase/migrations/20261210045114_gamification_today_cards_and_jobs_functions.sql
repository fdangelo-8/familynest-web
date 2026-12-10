-- Issue #532 (DB-22 «Gamification», R9): the cards of DB-22 in Oggi (extending DB-5, #514)
-- and the hourly job of DB-22.
-- Same conventions and errors as the gamification_thanks_and_tally_functions migration.

-- ===========================================================================
-- dismiss_today_card (DB-5, rule 4) with the cards of DB-22
-- ===========================================================================
-- Same function as 20261209174553 (DB-5): same checks, errors and results for the five
-- cards of DB-5, with two arguments more at the end (p_milestone_id, p_challenge_id, default
-- null): the calls of DB-5 work unchanged. A new signature cannot come from `create or
-- replace`: dropped and created again (grants in the gamification_policies_and_grants
-- migration). Each card wants exactly its own fields (22023 'invalid fields for this card'
-- otherwise):
-- - morning_digest: p_day; welcome, household_empty: nothing; member_joined:
--   p_subject_member_id; overlap: p_day, p_event_id < p_other_event_id (as DB-5);
-- - milestone: p_milestone_id, a milestone of the caller's household (22023 'invalid
--   milestone' otherwise, the same for an id that does not exist);
-- - challenge_end: p_challenge_id, a challenge of the caller's household (22023 'invalid
--   challenge' otherwise);
-- - challenge_active: p_challenge_id (as above) and p_day, a Monday (22023 'invalid day');
-- - free_together: p_day, a Monday (22023 'invalid day');
-- - resolutions_january: p_day, a 1 January (22023 'invalid day').
-- Closing twice gives no error and writes no second row. Returns nothing.
drop function public.dismiss_today_card(public.today_card, date, uuid, uuid, uuid);

create function public.dismiss_today_card(
  p_card public.today_card,
  p_day date default null,
  p_subject_member_id uuid default null,
  p_event_id uuid default null,
  p_other_event_id uuid default null,
  p_milestone_id uuid default null,
  p_challenge_id uuid default null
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
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function dismiss_today_card' using errcode = '42501';
  end if;

  if p_card is null then
    raise exception 'the card is required' using errcode = '22023';
  end if;

  if not coalesce(
    case p_card
      when 'morning_digest' then
        p_day is not null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is null and p_challenge_id is null
      when 'welcome' then
        p_day is null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is null and p_challenge_id is null
      when 'household_empty' then
        p_day is null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is null and p_challenge_id is null
      when 'member_joined' then
        p_day is null and p_subject_member_id is not null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is null and p_challenge_id is null
      when 'overlap' then
        p_day is not null and p_subject_member_id is null and p_event_id is not null and p_other_event_id is not null
        and p_milestone_id is null and p_challenge_id is null
      when 'milestone' then
        p_day is null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is not null and p_challenge_id is null
      when 'challenge_end' then
        p_day is null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is null and p_challenge_id is not null
      when 'challenge_active' then
        p_day is not null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is null and p_challenge_id is not null
      when 'free_together' then
        p_day is not null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is null and p_challenge_id is null
      when 'resolutions_january' then
        p_day is not null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
        and p_milestone_id is null and p_challenge_id is null
      else false
    end,
    false
  ) then
    raise exception 'invalid fields for this card' using errcode = '22023';
  end if;

  if (p_card in ('challenge_active', 'free_together') and extract(isodow from p_day) <> 1)
     or (p_card = 'resolutions_january' and (extract(month from p_day) <> 1 or extract(day from p_day) <> 1)) then
    raise exception 'invalid day' using errcode = '22023';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function dismiss_today_card' using errcode = '42501';
  end if;

  if p_card = 'member_joined' and not exists (
    select 1
    from public.household_members m
    where m.id = p_subject_member_id
      and m.household_id = v_household_id
      and m.kind = 'adult'
      and m.user_id is not null
      and m.id <> v_member_id
  ) then
    raise exception 'invalid member' using errcode = '22023';
  end if;

  if p_card = 'overlap' then
    if p_event_id >= p_other_event_id then
      raise exception 'the first event must come before the other' using errcode = '22023';
    end if;

    if not private.event_open_to_member(p_event_id, v_member_id)
       or not private.event_open_to_member(p_other_event_id, v_member_id) then
      raise exception 'invalid event' using errcode = '22023';
    end if;
  end if;

  if p_card = 'milestone' and not exists (
    select 1
    from public.household_milestones h
    where h.id = p_milestone_id
      and h.household_id = v_household_id
  ) then
    raise exception 'invalid milestone' using errcode = '22023';
  end if;

  if p_card in ('challenge_end', 'challenge_active') and not exists (
    select 1
    from public.challenges c
    where c.id = p_challenge_id
      and c.household_id = v_household_id
  ) then
    raise exception 'invalid challenge' using errcode = '22023';
  end if;

  insert into public.today_card_dismissals (
    household_id, member_id, card, day, subject_member_id, event_id, other_event_id, milestone_id, challenge_id
  )
  values (
    v_household_id, v_member_id, p_card, p_day, p_subject_member_id, p_event_id, p_other_event_id,
    p_milestone_id, p_challenge_id
  )
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- The daily job of DB-5 (same signature, same schedule, same caller run_today_job()):
-- deletes the morning_digest, member_joined and overlap rows written more than 7 days
-- before p_at (unchanged), and now also the rows of the cards of DB-22 (milestone,
-- challenge_active, challenge_end, free_together, resolutions_january) written more than 45
-- days before. welcome and household_empty stay as long as the member. `create or replace`
-- keeps owner and privileges (owner only).
-- ---------------------------------------------------------------------------
create or replace function private.purge_today_card_dismissals(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_deleted integer;
  v_deleted_gamification integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  delete from public.today_card_dismissals d
  where d.card in ('morning_digest', 'member_joined', 'overlap')
    and d.created_at < p_at - interval '7 days'
    and (p_household_id is null or d.household_id = p_household_id);

  get diagnostics v_deleted = row_count;

  delete from public.today_card_dismissals d
  where d.card in ('milestone', 'challenge_active', 'challenge_end', 'free_together', 'resolutions_january')
    and d.created_at < p_at - interval '45 days'
    and (p_household_id is null or d.household_id = p_household_id);

  get diagnostics v_deleted_gamification = row_count;
  return v_deleted + v_deleted_gamification;
end;
$$;

-- ===========================================================================
-- The hourly job of DB-22
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- The milestone first_week_together: 7 days after the second adult with an account joined
-- the household (the second joined_at among the adults with an account present at p_at).
-- Once per household (unique index): running it again writes nothing more. p_household_id
-- null = every household (pg_cron only). Returns how many milestones it created. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.create_first_week_milestones(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_created integer;
begin
  insert into public.household_milestones (household_id, kind, reached_at)
  select s.household_id, 'first_week_together', p_at
  from (
    select m.household_id,
           m.joined_at,
           row_number() over (partition by m.household_id order by m.joined_at, m.id) as nth
    from public.household_members m
    where m.kind = 'adult'
      and m.user_id is not null
      and m.joined_at is not null
      and (p_household_id is null or m.household_id = p_household_id)
  ) s
  where s.nth = 2
    and s.joined_at + interval '7 days' <= p_at
  on conflict do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;

-- ---------------------------------------------------------------------------
-- Everything the job of DB-22 does at the instant p_at, for one household or every
-- household (p_household_id null, pg_cron only): closes the challenges whose end day is past
-- and creates the milestones first_week_together, resolution_kept and habit_occurrences.
-- Idempotent. Returns how many rows it changed or created. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.gamification_jobs(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  return private.close_finished_challenges(p_at, p_household_id)
    + private.create_first_week_milestones(p_at, p_household_id)
    + private.create_resolution_milestones(p_at, p_household_id)
    + private.create_habit_milestones(p_at, p_household_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- The pg_cron job (every hour): every household, at p_at. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.run_scheduled_gamification_jobs(p_at timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
begin
  return private.gamification_jobs(p_at, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC for the tests (as run_today_job): runs the job of DB-22 for ONE household
-- (p_household_id required: lesson of #237) as if it ran at the instant p_at (default now).
-- Nothing of the other households changes. Returns how many rows it changed or created.
-- Executable only by service_role and the database owner (grants). Security definer:
-- service_role has no privilege on the private schema. Only POST through the Data API.
-- ---------------------------------------------------------------------------
create or replace function public.run_gamification_job(p_household_id uuid, p_at timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;
  if p_household_id is null then
    raise exception 'the household is required' using errcode = '22023';
  end if;
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  return private.gamification_jobs(p_at, p_household_id);
end;
$$;
