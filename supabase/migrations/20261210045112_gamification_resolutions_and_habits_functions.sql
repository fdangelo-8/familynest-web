-- Issue #532 (DB-22 «Gamification», R7, R8): «Propositi di casa» and the habits of «Stare
-- bene». Same conventions and errors as the gamification_thanks_and_tally_functions
-- migration. The year is the year of Europe/Rome.

-- ===========================================================================
-- Resolutions (R7)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- RPC (write): the resolutions of the household for the current year. Replaces the choice:
-- p_titles in their order (position 1..n), p_template_keys at the same place (null for a
-- resolution written by hand; the whole list may be null: all by hand).
-- A resolution already chosen with the same template key, or else the same title (ignoring
-- case), is kept: same id, created_at and author; its position, title and key become the
-- new ones. The others of the year are deleted, the new ones are created with the caller as
-- author.
-- - 42501: the caller is not an adult with an account;
-- - 22023 (nothing changes): a year that is not the current one, no list or not 1 to 4
--   titles, lists of different lengths or with more than one dimension, a title empty or
--   longer than 80 after normalisation, two equal titles (ignoring case), a template key
--   not in the format or twice.
-- One save at a time per household (step 4).
-- ---------------------------------------------------------------------------
create or replace function public.save_household_resolutions(
  p_year smallint,
  p_template_keys text[],
  p_titles text[]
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
  v_count integer;
  v_keys text[];
  v_titles text[];
  v_kept_id uuid;
  v_kept_ids uuid[] := array[]::uuid[];
  v_old public.household_resolutions;
  v_old_rows public.household_resolutions[];
  i integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function save_household_resolutions' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_household_resolutions' using errcode = '42501';
  end if;

  if p_year is null or p_year <> extract(year from (now() at time zone 'Europe/Rome'))::smallint then
    raise exception 'only the resolutions of the current year can be saved' using errcode = '22023';
  end if;

  if p_titles is null
     or coalesce(array_ndims(p_titles), 0) <> 1
     or cardinality(p_titles) not between 1 and 4 then
    raise exception 'from 1 to 4 resolutions' using errcode = '22023';
  end if;
  v_count := cardinality(p_titles);

  if p_template_keys is null then
    v_keys := array_fill(null::text, array[v_count]);
  elsif coalesce(array_ndims(p_template_keys), 0) <> 1 or cardinality(p_template_keys) <> v_count then
    raise exception 'the two lists must have the same length' using errcode = '22023';
  else
    v_keys := array(select x from unnest(p_template_keys) as x);
  end if;

  v_titles := array(
    select btrim(regexp_replace(coalesce(x, ''), '\s+', ' ', 'g'))
    from unnest(p_titles) with ordinality as u (x, ord)
    order by ord
  );

  if exists (select 1 from unnest(v_titles) as x where char_length(x) not between 1 and 80) then
    raise exception 'every title must have 1 to 80 characters' using errcode = '22023';
  end if;

  if (select count(distinct lower(x)) from unnest(v_titles) as x) <> v_count then
    raise exception 'two resolutions cannot have the same title' using errcode = '22023';
  end if;

  if exists (select 1 from unnest(v_keys) as x where x is not null and x !~ '^[a-z0-9_]{1,60}$')
     or (select count(x) from unnest(v_keys) as x) <> (select count(distinct x) from unnest(v_keys) as x) then
    raise exception 'invalid template key' using errcode = '22023';
  end if;

  -- Step 4: the household.
  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));

  -- The rows of the year, kept aside in memory and deleted: they are written again below
  -- (with the same id, created_at and author when kept), so that positions and titles never
  -- collide in between. Everything is in the same transaction.
  with removed as (
    delete from public.household_resolutions r
    where r.household_id = v_household_id
      and r.year = p_year
    returning r as old_row
  )
  select coalesce(
    array_agg(removed.old_row order by (removed.old_row).created_at, (removed.old_row).id),
    array[]::public.household_resolutions[]
  )
  into v_old_rows
  from removed;

  for i in 1 .. v_count loop
    v_kept_id := null;

    -- Same template key first, then same title.
    if v_keys[i] is not null then
      select o.id into v_kept_id
      from unnest(v_old_rows) o
      where o.template_key = v_keys[i]
        and o.id <> all (v_kept_ids)
      order by o.created_at, o.id
      limit 1;
    end if;

    if v_kept_id is null then
      select o.id into v_kept_id
      from unnest(v_old_rows) o
      where lower(o.title) = lower(v_titles[i])
        and o.id <> all (v_kept_ids)
      order by o.created_at, o.id
      limit 1;
    end if;

    if v_kept_id is not null then
      v_kept_ids := v_kept_ids || v_kept_id;
      select o.* into v_old from unnest(v_old_rows) o where o.id = v_kept_id;
      insert into public.household_resolutions (
        id, household_id, year, position, template_key, title, created_by_member_id, created_at
      )
      values (
        v_old.id, v_household_id, p_year, i, v_keys[i], v_titles[i], v_old.created_by_member_id, v_old.created_at
      );
    else
      insert into public.household_resolutions (
        household_id, year, position, template_key, title, created_by_member_id
      )
      values (v_household_id, p_year, i, v_keys[i], v_titles[i], v_member_id);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- The job (R7, R9): from 31 December (Europe/Rome) of a year, one milestone resolution_kept
-- per resolution of that year still chosen (year, source_id, template_key, title_snapshot),
-- without measuring whether it was kept (question 9 of #532). Running it again writes
-- nothing more. p_household_id null = every household (pg_cron only). Returns how many
-- milestones it created. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.create_resolution_milestones(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_created integer;
begin
  insert into public.household_milestones (
    household_id, kind, year, source_id, template_key, title_snapshot, reached_at
  )
  select r.household_id, 'resolution_kept', r.year, r.id, r.template_key, r.title, p_at
  from public.household_resolutions r
  where make_date(r.year, 12, 31) <= (p_at at time zone 'Europe/Rome')::date
    and (p_household_id is null or r.household_id = p_household_id)
  on conflict do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;

-- ===========================================================================
-- Habits of «Stare bene» (R8)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- True when an event can be a habit: of the household p_household_id, «Tutto il Nest»,
-- repeated, with at least one adult with an account among its participants (question 7 of
-- #532: no milestone of a child only). Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.event_can_be_habit(p_event_id uuid, p_household_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    where e.id = p_event_id
      and e.household_id = p_household_id
      and e.visibility = 'household'
      and e.recurrence <> 'none'
      and exists (
        select 1
        from public.event_members em
        join public.household_members m
          on m.id = em.member_id
         and m.household_id = em.household_id
        where em.event_id = e.id
          and m.kind = 'adult'
          and m.user_id is not null
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- wellbeing_habits, before insert, two triggers (they fire in the order of their names):
-- 1. wellbeing_habits_before_insert_api, only for the Data API roles (condition WHEN on
--    current_user, evaluated as the role that runs the statement, as todos_before_write_
--    trusted of #362): only an adult with an account (42501); household, author and time set
--    by the database, never by the app;
-- 2. wellbeing_habits_before_insert_check, every role: the event must be able to be a habit
--    (22023 otherwise: «Solo io», «Occupato», «Solo alcune persone», not repeated, only
--    children, another household or an id that does not exist).
-- Both security definer (owner postgres): the participants of the event may not be readable
-- in full by the caller, and service_role has no usage on the schema private. They read
-- only the row being written and the caller.
-- ---------------------------------------------------------------------------
create or replace function private.wellbeing_habits_set_author()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
begin
  v_member_id := (select private.current_adult_member_id());
  if v_member_id is null then
    raise exception 'new row violates row-level security policy for table "wellbeing_habits"'
      using errcode = '42501';
  end if;
  new.household_id := (select public.current_household_id());
  new.created_by_member_id := v_member_id;
  new.created_at := now();
  return new;
end;
$$;

create trigger wellbeing_habits_before_insert_api
  before insert on public.wellbeing_habits
  for each row
  when (current_user in ('authenticated', 'anon'))
  execute function private.wellbeing_habits_set_author();

create or replace function private.wellbeing_habits_check_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.event_can_be_habit(new.event_id, new.household_id) then
    raise exception 'this event cannot be a habit' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger wellbeing_habits_before_insert_check
  before insert on public.wellbeing_habits
  for each row execute function private.wellbeing_habits_check_event();

-- ---------------------------------------------------------------------------
-- After update of events (every role): when an event that is a habit stops being «Tutto il
-- Nest» (becomes «Solo io», «Occupato» or «Solo alcune persone») or stops repeating, its
-- habit is deleted. Its milestones stay. Security definer: the habit is deleted whoever
-- changes the event; it reads only the row of the statement.
-- ---------------------------------------------------------------------------
create or replace function private.events_drop_wellbeing_habit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.wellbeing_habits h
  where h.event_id = new.id;
  return null;
end;
$$;

create trigger events_drop_wellbeing_habit
  after update of visibility, recurrence on public.events
  for each row
  when (new.visibility <> 'household' or new.recurrence = 'none')
  execute function private.events_drop_wellbeing_habit();

-- ---------------------------------------------------------------------------
-- The job (R8, R9): for each habit, the past occurrences of its event (ended by p_at,
-- private.event_occurrences: the removed ones are not counted, the moved ones are), and one
-- milestone habit_occurrences for each multiple of 10 reached (10, 20, …), with the title of
-- the event (first 80 characters). Running it again writes nothing more. p_household_id
-- null = every household (pg_cron only). Returns how many milestones it created. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.create_habit_milestones(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_created integer;
begin
  insert into public.household_milestones (
    household_id, kind, count_value, source_id, title_snapshot, reached_at
  )
  select h.household_id, 'habit_occurrences', s.n, h.id, btrim(left(e.title, 80)), p_at
  from public.wellbeing_habits h
  join public.events e
    on e.id = h.event_id
   and e.household_id = h.household_id
  cross join lateral (
    select count(*)::integer as past
    from private.event_occurrences(
      e.id, e.starts_at, e.ends_at, e.recurrence, e.recurrence_weekdays, e.recurrence_until,
      e.starts_at, p_at, e.all_day
    ) o
    where o.ends_at <= p_at
  ) c
  cross join lateral generate_series(10, c.past, 10) as s (n)
  where (p_household_id is null or h.household_id = p_household_id)
    and e.starts_at < p_at
  on conflict do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;
