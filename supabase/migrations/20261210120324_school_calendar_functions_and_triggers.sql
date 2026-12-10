-- Issue #520 (DB-10 «Calendario scolastico e settimana tipo», R2 … R6, R9): functions and
-- triggers of the school calendar. The changes to the events are in the
-- school_calendar_events_functions migration, «Metti in calendario» in the
-- school_calendar_typical_week_functions migration, the notifications in the
-- school_calendar_notifications_functions migration.
--
-- Conventions (same as the other migrations):
-- - every function has `set search_path = ''` and fully qualified names;
-- - helpers and trigger functions live in the schema private (not exposed by the Data API,
--   not in the generated types); nobody executes them directly unless written in the grants
--   migration;
-- - the RPC that write are `security definer`: the app has no insert or update privilege on
--   the new tables. They never take the household or the author from the app: always the
--   caller's (an adult with an account). Like every function of the owner that writes, they
--   raise the errors of class 23 again without detail (#706);
-- - read-only helpers never contain the words of a write in their body (the catalog test of
--   errors_without_detail reads the source).
--
-- Dates: days of the calendar of Europe/Rome. A school year is named after the year it
-- starts in (2026 = «2026/27»): a day D belongs to the school year year(D) when its month is
-- September or later, otherwise to year(D) − 1.
--
-- The effective year of a region for a household: the official one, otherwise the manual
-- one of the household, otherwise none (private.effective_school_year_id(), the one source).
-- A day D is without school for the child F (private.school_day_off(), the one source of
-- R6) when:
--   (a) D is in a period of the effective year of the region of F for the school year of D;
--   (b) that year exists and D is before its first or after its last day of lessons;
--   (c) D is in a closure «Tutto il giorno» of F.
-- Without an effective year only the closures count: no date is ever made up.
--
-- Errors (the page recognises them by code; the messages never contain the values):
-- - 42501: no signed-in user, the caller is not an adult with an account of a household, or
--   a closure of another household or that does not exist (same answer);
-- - 22023: a value not valid (details in each function), also a member that is not a child
--   (or an adult, for the rides) of the caller's household;
-- - 55000: a manual year while the official one exists;
-- - FN014 'school closure limit reached': 200 closures in the household (reserved for
--   DB-10 in the requirement);
-- - P0001 'use POST': an RPC that writes, called through the Data API with a method other
--   than POST (lesson of #112), before anything is read.

-- ===========================================================================
-- Helpers
-- ===========================================================================

-- The school year of a day: 2026 for every day from 1 September 2026 to 31 August 2027.
create or replace function private.school_year_of(p_day date)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when extract(month from p_day) >= 9 then extract(year from p_day)::integer
    else extract(year from p_day)::integer - 1
  end;
$$;

-- The effective year of a region and school year for a household: the official one,
-- otherwise the manual one of the household, otherwise null.
create or replace function private.effective_school_year_id(
  p_household_id uuid,
  p_region public.school_region,
  p_school_year integer
)
returns uuid
language sql
stable
set search_path = ''
as $$
  select y.id
  from public.school_calendar_years y
  where y.region = p_region
    and y.school_year = p_school_year
    and (y.household_id is null or y.household_id = p_household_id)
  order by y.household_id nulls first
  limit 1;
$$;

-- R6: true when p_day is a day without school for the child p_member_id (rules (a), (b),
-- (c) above). False for a null argument, for a member without region and without closures,
-- and for a closure that is not «Tutto il giorno».
create or replace function private.school_day_off(p_member_id uuid, p_day date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_member_id is not null
    and p_day is not null
    and (
      exists (
        select 1
        from public.school_closure_members cm
        join public.school_closures c on c.id = cm.closure_id
        where cm.member_id = p_member_id
          and c.kind = 'all_day'
          and p_day between c.starts_on and c.ends_on
      )
      or exists (
        select 1
        from public.child_profiles cp
        join public.school_calendar_years y
          on y.id = private.effective_school_year_id(cp.household_id, cp.school_region, private.school_year_of(p_day))
        where cp.member_id = p_member_id
          and cp.school_region is not null
          and (
            p_day < y.starts_on
            or p_day > y.ends_on
            or exists (
              select 1
              from public.school_calendar_periods p
              where p.year_id = y.id
                and p_day between p.starts_on and p.ends_on
            )
          )
      )
    );
$$;

-- R8: true when the occurrence of the day p_day of the event does not exist because of
-- «Salta i giorni senza scuola»: the event has the flag, at least one child among its
-- members, and p_day is without school for every one of them. Used by every expansion of
-- the events (private.event_occurrences(), private.event_occurrence_on()), so the
-- calendar, the detail, the overlaps, the places, the search, the reminders and the rides
-- all agree. Security definer and read-only: the expansion runs also with the permissions
-- of the caller, who may not read the calendars of the regions row by row.
create or replace function private.event_skips_school_day(p_event_id uuid, p_day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_day is not null
    and coalesce(
      (
        select e.skip_school_days_off
          and exists (
            select 1
            from public.event_members em
            join public.household_members m on m.id = em.member_id
            where em.event_id = e.id
              and m.kind = 'child'
          )
          and not exists (
            select 1
            from public.event_members em
            join public.household_members m on m.id = em.member_id
            where em.event_id = e.id
              and m.kind = 'child'
              and not private.school_day_off(m.id, p_day)
          )
        from public.events e
        where e.id = p_event_id
      ),
      false
    );
$$;

-- R8: true when at least one child is among the members of the event.
create or replace function private.event_has_child_member(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.event_members em
    join public.household_members m on m.id = em.member_id
    where em.event_id = p_event_id
      and m.kind = 'child'
  );
$$;

-- R8: the end of «Fino a: Fine della scuola» of an event that starts at p_starts_at: the
-- latest last day of lessons of the effective years of its children (with a region), for the
-- school year of the first occurrence. When the first occurrence comes after that day (the
-- summer), the next school year. Null when no child has an effective year: the repetition
-- has no end until a calendar arrives (no date is made up).
create or replace function private.school_end_until(p_event_id uuid, p_starts_at timestamptz)
returns date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date := (p_starts_at at time zone 'Europe/Rome')::date;
  v_year integer := private.school_year_of((p_starts_at at time zone 'Europe/Rome')::date);
  v_end date;
begin
  if p_event_id is null or p_starts_at is null then
    return null;
  end if;

  for v_n in 0 .. 1 loop
    select max(y.ends_on)
    into v_end
    from public.event_members em
    join public.household_members m on m.id = em.member_id and m.kind = 'child'
    join public.child_profiles cp on cp.member_id = m.id and cp.school_region is not null
    join public.school_calendar_years y
      on y.id = private.effective_school_year_id(cp.household_id, cp.school_region, v_year + v_n)
    where em.event_id = p_event_id;

    if v_end is null then
      return null;
    end if;

    if v_end >= v_first then
      return v_end;
    end if;
  end loop;

  return null;
end;
$$;

-- R8: writes again recurrence_until of the events «Fino a: Fine della scuola» of a household
-- (or of one event of it), when a calendar, a region or the children of an event change.
-- Only the rows whose end changes are written (the trigger of the events computes the same
-- value). Called only by functions of the owner.
create or replace function private.refresh_school_end_until(p_household_id uuid, p_event_id uuid default null)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  if p_household_id is null then
    return;
  end if;

  update public.events e
  set recurrence_until = s.until
  from (
    select e2.id, private.school_end_until(e2.id, e2.starts_at) as until
    from public.events e2
    where e2.household_id = p_household_id
      and e2.recurrence_until_school_end
      and (p_event_id is null or e2.id = p_event_id)
  ) s
  where e.id = s.id
    and e.recurrence_until is distinct from s.until;
end;
$$;

-- ===========================================================================
-- Triggers of the calendars of the regions
-- ===========================================================================

-- A period: the household of its year (for the RLS), and inside the days of lessons of the
-- year (23514 for every role, also the database owner: CA-6).
create or replace function private.school_calendar_periods_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_starts_on date;
  v_ends_on date;
begin
  select y.household_id, y.starts_on, y.ends_on
  into v_household_id, v_starts_on, v_ends_on
  from public.school_calendar_years y
  where y.id = new.year_id;

  if not found then
    raise exception 'the year of the period does not exist' using errcode = '23503';
  end if;

  new.household_id := v_household_id;
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));

  if new.starts_on < v_starts_on or new.ends_on > v_ends_on then
    raise exception 'a period is outside its school year' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger school_calendar_periods_before_write
  before insert or update on public.school_calendar_periods
  for each row execute function private.school_calendar_periods_before_write();

-- A year never changes household, region or school year, and its days of lessons always
-- contain its periods.
create or replace function private.school_calendar_years_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.household_id is distinct from old.household_id
     or new.region is distinct from old.region
     or new.school_year is distinct from old.school_year then
    raise exception 'this field of a school year cannot be changed' using errcode = '23514';
  end if;

  if exists (
    select 1
    from public.school_calendar_periods p
    where p.year_id = new.id
      and (p.starts_on < new.starts_on or p.ends_on > new.ends_on)
  ) then
    raise exception 'a period is outside its school year' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger school_calendar_years_before_update
  before update on public.school_calendar_years
  for each row execute function private.school_calendar_years_before_update();

-- R2 and R7: an official year inserted (by a migration, in the same transaction):
-- 1. the manual years of that region and school year are deleted (with their periods): the
--    official one wins;
-- 2. the events «Fino a: Fine della scuola» of the households with a child of that region
--    get their end;
-- 3. school_calendar_published to every adult with an account and «Calendario scolastico»
--    on, of every household with a child of that region (once: unique index).
-- Security definer: whoever inserts, the rows of the households are written by the owner.
create or replace function private.school_calendar_years_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  if new.household_id is not null then
    return null;
  end if;

  delete from public.school_calendar_years y
  where y.region = new.region
    and y.school_year = new.school_year
    and y.household_id is not null;

  for v_household_id in
    select distinct cp.household_id
    from public.child_profiles cp
    where cp.school_region = new.region
    order by cp.household_id
  loop
    perform private.refresh_school_end_until(v_household_id, null);
  end loop;

  insert into public.notifications (household_id, recipient_member_id, kind, school_region, school_year)
  select distinct m.household_id, m.id, 'school_calendar_published'::public.notification_kind, new.region,
         new.school_year
  from public.child_profiles cp
  join public.household_members m
    on m.household_id = cp.household_id
   and m.kind = 'adult'
   and m.user_id is not null
  where cp.school_region = new.region
    and private.notification_recipient_wants(m.id, 'school_calendar')
  on conflict do nothing;

  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger school_calendar_years_after_insert
  after insert on public.school_calendar_years
  for each row execute function private.school_calendar_years_after_insert();

-- ===========================================================================
-- Triggers of the children and of the closures
-- ===========================================================================

-- R4: a day removed from school_days, or the hours removed, → its different hours are
-- deleted; a profile deleted → all of them (and the events «Fino a: Fine della scuola» get
-- their end again, if it had a region). Security definer: save_child_profile() runs with
-- the permissions of the caller, who has no privilege on child_school_day_times.
create or replace function private.child_profiles_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.child_school_day_times t
    where t.member_id = old.member_id;

    if old.school_region is not null then
      perform private.refresh_school_end_until(old.household_id, null);
    end if;

    return null;
  end if;

  delete from public.child_school_day_times t
  where t.member_id = new.member_id
    and (new.school_starts_at is null or not (t.weekday = any (new.school_days)));

  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger child_profiles_after_write
  after update of school_days, school_starts_at, school_ends_at or delete on public.child_profiles
  for each row execute function private.child_profiles_after_write();

create trigger school_closures_set_updated_at
  before update on public.school_closures
  for each row execute function public.set_updated_at();

-- R5: a closure left without children (the last one removed from the household) is deleted.
-- A constraint trigger, deferrable but immediate by default: save_school_closure() defers it
-- while it replaces the children and makes it immediate again before it returns. When the
-- closure itself is being deleted, there is nothing left to do.
create or replace function private.school_closure_members_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.school_closure_members cm where cm.closure_id = old.closure_id
  ) then
    delete from public.school_closures c
    where c.id = old.closure_id;
  end if;
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create constraint trigger school_closure_members_after_delete
  after delete on public.school_closure_members
  deferrable initially immediate
  for each row execute function private.school_closure_members_after_delete();

-- ===========================================================================
-- RPC (write): the region of the children (cc1-06, «Usa la stessa per Tommaso»)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Sets p_region (null removes it) on every child of p_member_ids, creating the profile row
-- when it is missing. All or nothing: 22023 and nothing changes when the list is null,
-- empty, has more than one dimension or a null, or a member is not a child of the caller's
-- household (a pet, an adult, a child of another household or an id that does not exist:
-- the same answer). A profile left completely empty without region is deleted (as
-- save_child_profile() does). The events «Fino a: Fine della scuola» get their end again.
-- Lock order: the row of the caller, then the rows of the children (`for key share`, step
-- 2 of household_lock_order).
-- ---------------------------------------------------------------------------
create or replace function public.set_child_school_region(
  p_member_ids uuid[],
  p_region public.school_region default null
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
  v_members uuid[];
  v_found integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function set_child_school_region' using errcode = '42501';
  end if;

  if p_member_ids is null
     or coalesce(array_ndims(p_member_ids), 1) <> 1
     or array_position(p_member_ids, null) is not null then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x order by x), '{}'::uuid[])
  into v_members
  from unnest(p_member_ids) as x;

  if cardinality(v_members) = 0 then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function set_child_school_region' using errcode = '42501';
  end if;

  select count(*)
  into v_found
  from (
    select m.id
    from public.household_members m
    where m.id = any (v_members)
      and m.household_id = v_household_id
      and m.kind = 'child'
    order by m.id
    for key share
  ) s;

  if v_found <> cardinality(v_members) then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  if p_region is not null then
    insert into public.child_profiles as p (household_id, member_id, member_kind, school_region)
    select v_household_id, x, 'child', p_region
    from unnest(v_members) as x
    order by x
    on conflict (member_id) do update
    set school_region = excluded.school_region;
  else
    update public.child_profiles p
    set school_region = null
    where p.member_id = any (v_members)
      and p.household_id = v_household_id;

    delete from public.child_profiles p
    where p.member_id = any (v_members)
      and p.household_id = v_household_id
      and p.school_region is null
      and p.school_name is null
      and p.school_class is null
      and p.school_starts_at is null
      and p.school_note is null
      and p.shoe_size is null
      and p.clothing_size is null
      and p.pajama_size is null;
  end if;

  perform private.refresh_school_end_until(v_household_id, null);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (write): «A scuola» with «Un giorno ha un orario diverso» (cc1-10, mn1-27)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- The school week of a child: the days (ISO, 1 = Monday), the hours of every day and the
-- days with different hours, as a list of objects {weekday, starts_at, ends_at} (times as
-- 'HH:MM'). Replaces the days, the hours and the different hours; creates the profile row
-- when it is missing. Without days and hours the different hours and the note of the hours
-- (school_note, which needs hours) are removed, and a profile left empty without region is
-- deleted. Name, class and sizes never change.
-- 42501 when the member is not a child of the caller's household (or does not exist).
-- 22023 (nothing changes) when the days are not valid (outside 1 … 7, a null, more than one
-- dimension), days without hours or hours without days, the end not after the start, or the
-- different hours are not a list of at most 7 objects with only those keys, a day not among
-- the days, the same day twice, a time not valid or an end not after its start.
-- ---------------------------------------------------------------------------
create or replace function public.save_child_school_week(
  p_member_id uuid,
  p_days smallint[] default null,
  p_starts_at time default null,
  p_ends_at time default null,
  p_day_times jsonb default null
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
  v_child_id uuid;
  v_days smallint[];
  v_times jsonb := coalesce(p_day_times, '[]'::jsonb);
  v_item jsonb;
  v_weekday integer;
  v_starts time;
  v_ends time;
  v_rows jsonb := '[]'::jsonb;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function save_child_school_week' using errcode = '42501';
  end if;

  if p_member_id is null then
    raise exception 'the child is required' using errcode = '22023';
  end if;

  if p_days is not null
     and (coalesce(array_ndims(p_days), 1) <> 1 or array_position(p_days, null) is not null
          or not (p_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])) then
    raise exception 'invalid days' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct d order by d), '{}'::smallint[])
  into v_days
  from unnest(coalesce(p_days, '{}'::smallint[])) as d;

  if (p_starts_at is null) <> (p_ends_at is null)
     or (p_starts_at is null) <> (cardinality(v_days) = 0)
     or p_ends_at <= p_starts_at then
    raise exception 'invalid hours' using errcode = '22023';
  end if;

  if jsonb_typeof(v_times) <> 'array' or jsonb_array_length(v_times) > 7 then
    raise exception 'invalid different hours' using errcode = '22023';
  end if;

  for v_item in select t.value from jsonb_array_elements(v_times) as t (value) loop
    if jsonb_typeof(v_item) <> 'object'
       or exists (
         select 1 from jsonb_object_keys(v_item) as k (key)
         where k.key not in ('weekday', 'starts_at', 'ends_at')
       )
       or jsonb_typeof(v_item -> 'weekday') is distinct from 'number'
       or jsonb_typeof(v_item -> 'starts_at') is distinct from 'string'
       or jsonb_typeof(v_item -> 'ends_at') is distinct from 'string' then
      raise exception 'invalid different hours' using errcode = '22023';
    end if;

    begin
      v_weekday := (v_item ->> 'weekday')::integer;
      v_starts := (v_item ->> 'starts_at')::time;
      v_ends := (v_item ->> 'ends_at')::time;
    exception
      when others then
        raise exception 'invalid different hours' using errcode = '22023';
    end;

    if v_weekday is null or not (v_weekday = any (v_days)) or v_ends <= v_starts
       or (v_item ->> 'weekday') !~ '^[1-7]$'
       or exists (select 1 from jsonb_array_elements(v_rows) as r (value) where (r.value ->> 'weekday')::integer = v_weekday) then
      raise exception 'invalid different hours' using errcode = '22023';
    end if;

    v_rows := v_rows || jsonb_build_array(
      jsonb_build_object('weekday', v_weekday, 'starts_at', v_starts::text, 'ends_at', v_ends::text)
    );
  end loop;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_child_school_week' using errcode = '42501';
  end if;

  select m.id
  into v_child_id
  from public.household_members m
  where m.id = p_member_id
    and m.household_id = v_household_id
    and m.kind = 'child'
  for key share;

  if v_child_id is null then
    raise exception 'permission denied for function save_child_school_week' using errcode = '42501';
  end if;

  -- Same lock as save_child_profile() for the teachers of the child: one save of the child
  -- at a time.
  perform pg_advisory_xact_lock(hashtextextended('public.child_teachers:' || v_child_id::text, 0));

  if p_starts_at is not null or exists (
    select 1 from public.child_profiles p where p.member_id = v_child_id
  ) then
    insert into public.child_profiles as p (
      household_id, member_id, member_kind, school_starts_at, school_ends_at, school_days
    )
    values (v_household_id, v_child_id, 'child', p_starts_at, p_ends_at, v_days)
    on conflict (member_id) do update
    set school_starts_at = excluded.school_starts_at,
        school_ends_at = excluded.school_ends_at,
        school_days = excluded.school_days,
        school_note = case when excluded.school_starts_at is null then null else p.school_note end;
  end if;

  delete from public.child_school_day_times t
  where t.member_id = v_child_id;

  insert into public.child_school_day_times (household_id, member_id, member_kind, weekday, starts_at, ends_at)
  select v_household_id, v_child_id, 'child', (r.value ->> 'weekday')::smallint, (r.value ->> 'starts_at')::time,
         (r.value ->> 'ends_at')::time
  from jsonb_array_elements(v_rows) as r (value)
  order by (r.value ->> 'weekday')::integer;

  delete from public.child_profiles p
  where p.member_id = v_child_id
    and p.school_region is null
    and p.school_name is null
    and p.school_class is null
    and p.school_starts_at is null
    and p.school_note is null
    and p.shoe_size is null
    and p.clothing_size is null
    and p.pajama_size is null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (write): «Scrivo io le date» (cc1-11)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- The manual year of the caller's household for a region and school year: replaces the year
-- and its periods (a list of at most 30 objects {name, starts_on, ends_on}, dates as
-- 'YYYY-MM-DD'). Returns the id of the year.
-- 22023 (nothing changes) when region, school year or a day is null, the school year is not
-- 2020 … 2100, the first day is not before the last, the days are outside the school year,
-- or the periods are not a list of at most 30 objects with only those keys, a name
-- (normalised) empty or longer than 60 characters, a date not valid, a period that ends
-- before it starts or is outside the days of lessons.
-- 55000 when the official year of that region and school year exists (the official one
-- wins). The events «Fino a: Fine della scuola» get their end again.
-- ---------------------------------------------------------------------------
create or replace function public.save_manual_school_year(
  p_region public.school_region,
  p_school_year integer,
  p_starts_on date,
  p_ends_on date,
  p_periods jsonb default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_max_periods constant integer := 30;
  v_member_id uuid;
  v_household_id uuid;
  v_periods jsonb := coalesce(p_periods, '[]'::jsonb);
  v_item jsonb;
  v_name text;
  v_starts date;
  v_ends date;
  v_rows jsonb := '[]'::jsonb;
  v_year_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function save_manual_school_year' using errcode = '42501';
  end if;

  if p_region is null or p_school_year is null or p_starts_on is null or p_ends_on is null
     or p_school_year not between 2020 and 2100
     or p_starts_on >= p_ends_on
     or p_starts_on < make_date(p_school_year, 9, 1)
     or p_ends_on > make_date(p_school_year + 1, 8, 31) then
    raise exception 'invalid school year' using errcode = '22023';
  end if;

  if jsonb_typeof(v_periods) <> 'array' or jsonb_array_length(v_periods) > c_max_periods then
    raise exception 'invalid periods' using errcode = '22023';
  end if;

  for v_item in select t.value from jsonb_array_elements(v_periods) as t (value) loop
    if jsonb_typeof(v_item) <> 'object'
       or exists (
         select 1 from jsonb_object_keys(v_item) as k (key)
         where k.key not in ('name', 'starts_on', 'ends_on')
       )
       or jsonb_typeof(v_item -> 'name') is distinct from 'string'
       or jsonb_typeof(v_item -> 'starts_on') is distinct from 'string'
       or jsonb_typeof(v_item -> 'ends_on') is distinct from 'string' then
      raise exception 'invalid periods' using errcode = '22023';
    end if;

    v_name := btrim(regexp_replace(v_item ->> 'name', '\s+', ' ', 'g'));
    begin
      v_starts := (v_item ->> 'starts_on')::date;
      v_ends := (v_item ->> 'ends_on')::date;
    exception
      when others then
        raise exception 'invalid periods' using errcode = '22023';
    end;

    if char_length(v_name) not between 1 and 60
       or v_starts > v_ends
       or v_starts < p_starts_on
       or v_ends > p_ends_on then
      raise exception 'invalid periods' using errcode = '22023';
    end if;

    v_rows := v_rows || jsonb_build_array(
      jsonb_build_object('name', v_name, 'starts_on', v_starts::text, 'ends_on', v_ends::text)
    );
  end loop;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_manual_school_year' using errcode = '42501';
  end if;

  -- One save at a time per household.
  perform pg_advisory_xact_lock(hashtextextended('public.school_calendar_years:' || v_household_id::text, 0));

  if exists (
    select 1
    from public.school_calendar_years y
    where y.region = p_region
      and y.school_year = p_school_year
      and y.household_id is null
  ) then
    raise exception 'the official calendar of this year exists' using errcode = '55000';
  end if;

  delete from public.school_calendar_years y
  where y.household_id = v_household_id
    and y.region = p_region
    and y.school_year = p_school_year;

  insert into public.school_calendar_years (household_id, region, school_year, starts_on, ends_on)
  values (v_household_id, p_region, p_school_year, p_starts_on, p_ends_on)
  returning id into v_year_id;

  insert into public.school_calendar_periods (year_id, household_id, name, starts_on, ends_on)
  select v_year_id, v_household_id, r.value ->> 'name', (r.value ->> 'starts_on')::date,
         (r.value ->> 'ends_on')::date
  from jsonb_array_elements(v_rows) with ordinality as r (value, n)
  order by r.n;

  perform private.refresh_school_end_until(v_household_id, null);

  return v_year_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- Deletes the manual year of the caller's household for a region and school year (nothing
-- happens when there is none). 22023 when region or school year is null. The events «Fino
-- a: Fine della scuola» get their end again.
-- ---------------------------------------------------------------------------
create or replace function public.delete_manual_school_year(
  p_region public.school_region,
  p_school_year integer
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
    raise exception 'permission denied for function delete_manual_school_year' using errcode = '42501';
  end if;

  if p_region is null or p_school_year is null then
    raise exception 'invalid school year' using errcode = '22023';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function delete_manual_school_year' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.school_calendar_years:' || v_household_id::text, 0));

  delete from public.school_calendar_years y
  where y.household_id = v_household_id
    and y.region = p_region
    and y.school_year = p_school_year;

  perform private.refresh_school_end_until(v_household_id, null);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (write): «Scuola chiusa» (cc1-09)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- p_closure_id null creates a closure of the caller's household, otherwise changes it
-- (42501 when it is of another household or does not exist). The children are replaced in
-- the same transaction; nothing is saved when anything is refused. Returns the id.
-- 22023 (nothing changes) when:
-- - a day or the kind is null; the last day is before the first; more than 31 days;
-- - «Tutto il giorno» with a time, or «Esce prima»/«Entra dopo» without a time;
-- - the reason, normalised as contacts.name, is longer than 60 characters (empty = none);
-- - the children are null, empty, have more than one dimension or a null, or one is not a
--   child of the caller's household (a pet, an adult, a child of another household or an
--   id that does not exist: the same answer).
-- FN014 when the household already has 200 closures (only when creating).
-- Concurrency: the saves of a household are serialised by an advisory lock taken before
-- counting (lesson of #192). Lock order: the row of the caller and the rows of the children
-- (`for key share`, step 2 of household_lock_order), then the lock of the closures of the
-- household, then the closure.
-- ---------------------------------------------------------------------------
create or replace function public.save_school_closure(
  p_closure_id uuid default null,
  p_member_ids uuid[] default null,
  p_starts_on date default null,
  p_ends_on date default null,
  p_kind public.school_closure_kind default null,
  p_at_time time default null,
  p_reason text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Maximum number of closures of a household (#520, question 6). The app has its own
  -- constant.
  c_max_closures constant integer := 200;
  v_member_id uuid;
  v_household_id uuid;
  v_reason text;
  v_members uuid[];
  v_found integer;
  v_count integer;
  v_closure_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function save_school_closure' using errcode = '42501';
  end if;

  if p_starts_on is null or p_ends_on is null or p_kind is null
     or p_ends_on < p_starts_on
     or p_ends_on - p_starts_on > 30 then
    raise exception 'invalid days' using errcode = '22023';
  end if;

  if (p_kind = 'all_day') <> (p_at_time is null) then
    raise exception 'invalid time' using errcode = '22023';
  end if;

  v_reason := nullif(btrim(regexp_replace(p_reason, '\s+', ' ', 'g')), '');
  if char_length(v_reason) > 60 then
    raise exception 'invalid reason' using errcode = '22023';
  end if;

  if p_member_ids is null
     or coalesce(array_ndims(p_member_ids), 1) <> 1
     or array_position(p_member_ids, null) is not null then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x order by x), '{}'::uuid[])
  into v_members
  from unnest(p_member_ids) as x;

  if cardinality(v_members) = 0 then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_school_closure' using errcode = '42501';
  end if;

  select count(*)
  into v_found
  from (
    select m.id
    from public.household_members m
    where m.id = any (v_members)
      and m.household_id = v_household_id
      and m.kind = 'child'
    order by m.id
    for key share
  ) s;

  -- One save at a time per household (limit).
  perform pg_advisory_xact_lock(hashtextextended('public.school_closures:' || v_household_id::text, 0));

  if p_closure_id is not null then
    select c.id
    into v_closure_id
    from public.school_closures c
    where c.id = p_closure_id
      and c.household_id = v_household_id
    for update;

    if v_closure_id is null then
      raise exception 'permission denied for function save_school_closure' using errcode = '42501';
    end if;
  end if;

  if v_found <> cardinality(v_members) then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  if v_closure_id is null then
    select count(*)
    into v_count
    from public.school_closures c
    where c.household_id = v_household_id;

    if v_count >= c_max_closures then
      raise exception 'school closure limit reached' using errcode = 'FN014';
    end if;

    insert into public.school_closures (
      household_id, starts_on, ends_on, kind, at_time, reason, created_by_member_id
    )
    values (v_household_id, p_starts_on, p_ends_on, p_kind, p_at_time, v_reason, v_member_id)
    returning id into v_closure_id;
  else
    -- The trigger school_closure_members_after_delete waits until the new children are in.
    set constraints public.school_closure_members_after_delete deferred;

    delete from public.school_closure_members cm
    where cm.closure_id = v_closure_id;

    update public.school_closures c
    set starts_on = p_starts_on,
        ends_on = p_ends_on,
        kind = p_kind,
        at_time = p_at_time,
        reason = v_reason
    where c.id = v_closure_id;
  end if;

  insert into public.school_closure_members (closure_id, member_id, household_id, member_kind)
  select v_closure_id, x, v_household_id, 'child'
  from unnest(v_members) as x
  order by x;

  set constraints public.school_closure_members_after_delete immediate;

  return v_closure_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (write): «Scuola: Li porta / Li riprende» (mn1-28)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Replaces the plan of the rides to school of the caller's household (one plan for every
-- child, question 3) with p_rides: a list of objects {weekday, leg, member_id,
-- alternate_member_id, undecided}; weekday 1 … 7, leg 'escort' («Li porta») or 'pickup'
-- («Li riprende»), the other keys optional. A day and leg not in the list is «Ancora
-- nessuno». An empty list removes the plan.
-- 22023 (nothing changes) when the list is null or not a list, an object has other keys, a
-- weekday or a leg is not valid, the same day and leg twice, a person and «Da decidere»
-- together, an alternate person without the first one or equal to it, or a person is not an
-- adult of the caller's household.
-- ---------------------------------------------------------------------------
create or replace function public.save_school_rides(p_rides jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_item jsonb;
  v_weekday integer;
  v_leg public.ride_leg;
  v_person uuid;
  v_alternate uuid;
  v_undecided boolean;
  v_rows jsonb := '[]'::jsonb;
  v_people uuid[] := '{}';
  v_found integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function save_school_rides' using errcode = '42501';
  end if;

  if p_rides is null or jsonb_typeof(p_rides) <> 'array' or jsonb_array_length(p_rides) > 14 then
    raise exception 'invalid rides' using errcode = '22023';
  end if;

  for v_item in select t.value from jsonb_array_elements(p_rides) as t (value) loop
    if jsonb_typeof(v_item) <> 'object'
       or exists (
         select 1 from jsonb_object_keys(v_item) as k (key)
         where k.key not in ('weekday', 'leg', 'member_id', 'alternate_member_id', 'undecided')
       )
       or jsonb_typeof(v_item -> 'weekday') is distinct from 'number'
       or (v_item ->> 'weekday') !~ '^[1-7]$'
       or jsonb_typeof(v_item -> 'leg') is distinct from 'string'
       or (v_item ->> 'leg') not in ('escort', 'pickup')
       or coalesce(jsonb_typeof(v_item -> 'member_id'), 'null') not in ('string', 'null')
       or coalesce(jsonb_typeof(v_item -> 'alternate_member_id'), 'null') not in ('string', 'null')
       or coalesce(jsonb_typeof(v_item -> 'undecided'), 'null') not in ('boolean', 'null')
       or (v_item ->> 'member_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or (v_item ->> 'alternate_member_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'invalid rides' using errcode = '22023';
    end if;

    v_weekday := (v_item ->> 'weekday')::integer;
    v_leg := (v_item ->> 'leg')::public.ride_leg;
    v_person := (v_item ->> 'member_id')::uuid;
    v_alternate := (v_item ->> 'alternate_member_id')::uuid;
    v_undecided := coalesce((v_item ->> 'undecided')::boolean, false);

    if (v_undecided and num_nonnulls(v_person, v_alternate) > 0)
       or (v_alternate is not null and (v_person is null or v_alternate = v_person))
       or exists (
         select 1 from jsonb_array_elements(v_rows) as r (value)
         where (r.value ->> 'weekday')::integer = v_weekday
           and r.value ->> 'leg' = v_leg::text
       ) then
      raise exception 'invalid rides' using errcode = '22023';
    end if;

    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'weekday', v_weekday, 'leg', v_leg, 'member_id', v_person, 'alternate_member_id', v_alternate,
      'undecided', v_undecided
    ));

    if v_person is not null then
      v_people := v_people || v_person;
    end if;
    if v_alternate is not null then
      v_people := v_people || v_alternate;
    end if;
  end loop;

  select coalesce(array_agg(distinct x order by x), '{}'::uuid[])
  into v_people
  from unnest(v_people) as x;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_school_rides' using errcode = '42501';
  end if;

  select count(*)
  into v_found
  from (
    select m.id
    from public.household_members m
    where m.id = any (v_people)
      and m.household_id = v_household_id
      and m.kind = 'adult'
    order by m.id
    for key share
  ) s;

  if v_found <> cardinality(v_people) then
    raise exception 'invalid rides' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.school_rides:' || v_household_id::text, 0));

  delete from public.school_rides r
  where r.household_id = v_household_id;

  insert into public.school_rides (household_id, weekday, leg, member_id, alternate_member_id, undecided)
  select v_household_id, (r.value ->> 'weekday')::smallint, (r.value ->> 'leg')::public.ride_leg,
         (r.value ->> 'member_id')::uuid, (r.value ->> 'alternate_member_id')::uuid,
         (r.value ->> 'undecided')::boolean
  from jsonb_array_elements(v_rows) as r (value)
  order by (r.value ->> 'weekday')::integer, r.value ->> 'leg';
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (read): the days without school of a period (cc1-06, cc1-08, ap1-26)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- One row per period of an effective year, closure, first day or last day of lessons that
-- touches p_from … p_to (both included) and is about children of the caller's household:
-- - source 'official' or 'manual': a period of the official or of the manual year; name
--   is the name of the period;
-- - source 'closure': a closure (also «Esce prima»/«Entra dopo»: closure_kind and at_time
--   say which); name is the reason;
-- - source 'year_start', 'year_end': the first and the last day of lessons of an effective
--   year (starts_on = ends_on = that day; the days before and after it are without school);
-- member_ids: the children it is about, in the order of the members of the household. Order:
-- starts_on, source, then the id. Never the name of the school, never a birth date.
-- 42501 without a signed-in user; 22023 when a date is null, p_to comes before p_from, or
-- the period is longer than 400 days. A signed-in user without household gets no row; a
-- child without region and without closures gives no row (CA-11).
-- ---------------------------------------------------------------------------
create or replace function public.list_school_days_off(p_from date, p_to date)
returns table (
  source text,
  period_id uuid,
  closure_id uuid,
  name text,
  starts_on date,
  ends_on date,
  member_ids uuid[],
  closure_kind public.school_closure_kind,
  at_time time
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'permission denied for function list_school_days_off' using errcode = '42501';
  end if;

  if p_from is null or p_to is null or p_to < p_from or p_to - p_from >= 400 then
    raise exception 'invalid period' using errcode = '22023';
  end if;

  select m.household_id
  into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    return;
  end if;

  return query
    with children as (
      select m.id, m.created_at, cp.school_region
      from public.household_members m
      join public.child_profiles cp on cp.member_id = m.id
      where m.household_id = v_household_id
        and m.kind = 'child'
        and cp.school_region is not null
    ),
    effective as (
      select c.id as member_id, c.created_at, y.id as year_id, y.household_id is null as official,
             y.starts_on as year_starts_on, y.ends_on as year_ends_on
      from children c
      cross join generate_series(private.school_year_of(p_from), private.school_year_of(p_to)) as s (school_year)
      join public.school_calendar_years y
        on y.id = private.effective_school_year_id(v_household_id, c.school_region, s.school_year)
    ),
    rows_of_periods as (
      select
        case when bool_or(e.official) then 'official' else 'manual' end as row_source,
        p.id as row_period_id,
        null::uuid as row_closure_id,
        p.name as row_name,
        p.starts_on as row_starts_on,
        p.ends_on as row_ends_on,
        array_agg(e.member_id order by e.created_at, e.member_id) as row_member_ids,
        null::public.school_closure_kind as row_closure_kind,
        null::time as row_at_time
      from effective e
      join public.school_calendar_periods p on p.year_id = e.year_id
      where p.starts_on <= p_to
        and p.ends_on >= p_from
      group by p.id, p.name, p.starts_on, p.ends_on
    ),
    rows_of_years as (
      select
        b.bound as row_source,
        null::uuid as row_period_id,
        null::uuid as row_closure_id,
        null::text as row_name,
        b.day as row_starts_on,
        b.day as row_ends_on,
        array_agg(e.member_id order by e.created_at, e.member_id) as row_member_ids,
        null::public.school_closure_kind as row_closure_kind,
        null::time as row_at_time
      from effective e
      cross join lateral (
        values ('year_start', e.year_starts_on), ('year_end', e.year_ends_on)
      ) as b (bound, day)
      where b.day between p_from and p_to
      group by e.year_id, b.bound, b.day
    ),
    rows_of_closures as (
      select
        'closure'::text as row_source,
        null::uuid as row_period_id,
        c.id as row_closure_id,
        c.reason as row_name,
        c.starts_on as row_starts_on,
        c.ends_on as row_ends_on,
        array_agg(cm.member_id order by m.created_at, m.id) as row_member_ids,
        c.kind as row_closure_kind,
        c.at_time as row_at_time
      from public.school_closures c
      join public.school_closure_members cm on cm.closure_id = c.id
      join public.household_members m on m.id = cm.member_id
      where c.household_id = v_household_id
        and c.starts_on <= p_to
        and c.ends_on >= p_from
      group by c.id, c.reason, c.starts_on, c.ends_on, c.kind, c.at_time
    ),
    all_rows as (
      select * from rows_of_periods
      union all
      select * from rows_of_years
      union all
      select * from rows_of_closures
    )
    select a.row_source, a.row_period_id, a.row_closure_id, a.row_name, a.row_starts_on, a.row_ends_on,
           a.row_member_ids, a.row_closure_kind, a.row_at_time
    from all_rows a
    order by a.row_starts_on, a.row_source, coalesce(a.row_period_id, a.row_closure_id), a.row_member_ids;
end;
$$;

-- ===========================================================================
-- save_child_profile(): the region stays (R3, CA-3)
-- ===========================================================================
-- Same function as the child_profiles and contacts migrations (signature, checks, errors
-- and privileges unchanged), with one difference: «everything empty» deletes the row only
-- when the child has no region; with a region the row stays, with school and sizes emptied.
-- It never writes the region nor child_school_day_times (the trigger child_profiles_after_write
-- removes the different hours of the days taken away).
create or replace function public.save_child_profile(
  p_member_id uuid,
  p_name text,
  p_color public.member_color,
  p_teachers jsonb,
  p_birth_date date default null,
  p_school_name text default null,
  p_school_class text default null,
  p_school_starts_at time default null,
  p_school_ends_at time default null,
  p_school_days smallint[] default null,
  p_school_note text default null,
  p_shoe_size text default null,
  p_clothing_size text default null,
  p_pajama_size text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  c_max_teachers constant integer := 5;
  v_household_id uuid;
  v_kind public.member_kind;
  v_teacher jsonb;
  v_rows integer;
  v_days smallint[];
  v_count integer;
  -- For each place of the list (1 … n), the id of the teacher kept there; null = new.
  v_ids uuid[] := '{}';
  v_id uuid;
  v_n integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_member_id is null or p_name is null or p_color is null or p_teachers is null then
    raise exception 'member, name, colour and teachers are required' using errcode = '22004';
  end if;

  v_household_id := (select public.current_household_id());
  if v_household_id is null then
    raise exception 'permission denied for function save_child_profile' using errcode = '42501';
  end if;

  select m.kind into v_kind
  from public.household_members m
  where m.id = p_member_id
    and m.household_id = v_household_id;

  if not found then
    raise exception 'permission denied for function save_child_profile' using errcode = '42501';
  end if;

  if v_kind <> 'child' then
    raise exception 'only children have a school, sizes and teachers' using errcode = '23514';
  end if;

  if jsonb_typeof(p_teachers) <> 'array' then
    raise exception 'the teachers must be a list' using errcode = '23514';
  end if;

  v_count := jsonb_array_length(p_teachers);
  if v_count > c_max_teachers then
    raise exception 'teacher limit reached' using errcode = 'FN004';
  end if;

  for v_teacher in select t.value from jsonb_array_elements(p_teachers) as t (value) loop
    if jsonb_typeof(v_teacher) <> 'object'
       or exists (
         select 1
         from jsonb_object_keys(v_teacher) as k (key)
         where k.key not in ('id', 'name', 'subject', 'phone')
       )
       or jsonb_typeof(v_teacher -> 'name') is distinct from 'string'
       or coalesce(jsonb_typeof(v_teacher -> 'subject'), 'null') not in ('string', 'null')
       or coalesce(jsonb_typeof(v_teacher -> 'phone'), 'null') not in ('string', 'null')
       or coalesce(jsonb_typeof(v_teacher -> 'id'), 'null') not in ('string', 'null')
       or (jsonb_typeof(v_teacher -> 'id') = 'string'
           and (v_teacher ->> 'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
      raise exception 'a teacher is not valid' using errcode = '23514';
    end if;
  end loop;

  -- The same teacher twice in the list.
  if exists (
    select 1
    from jsonb_array_elements(p_teachers) as t (value)
    where t.value ->> 'id' is not null
    group by lower(t.value ->> 'id')
    having count(*) > 1
  ) then
    raise exception 'a teacher is not valid' using errcode = '23514';
  end if;

  -- Same lock as the trigger of contacts for the teachers of a child: taken before the
  -- teachers are read or anything is written, so that two saves of the same child never mix
  -- their teachers.
  perform pg_advisory_xact_lock(hashtextextended('public.child_teachers:' || p_member_id::text, 0));

  -- The teacher kept at each place, read as the caller (RLS): first the ids sent, then the
  -- names.
  for v_n in 1 .. v_count loop
    v_id := (p_teachers -> (v_n - 1) ->> 'id')::uuid;
    if v_id is not null and not exists (
      select 1
      from public.child_teachers t
      where t.id = v_id
        and t.member_id = p_member_id
    ) then
      raise exception 'a teacher is not valid' using errcode = '23514';
    end if;
    v_ids := array_append(v_ids, v_id);
  end loop;

  for v_n in 1 .. v_count loop
    if v_ids[v_n] is null then
      select t.id into v_id
      from public.child_teachers t
      where t.member_id = p_member_id
        and lower(t.name) = lower(btrim(regexp_replace(p_teachers -> (v_n - 1) ->> 'name', '\s+', ' ', 'g')))
        and not (t.id = any (array_remove(v_ids, null)))
      order by t.sort_order
      limit 1;

      if found then
        v_ids[v_n] := v_id;
      end if;
    end if;
  end loop;

  -- 1. The member (colour already taken: 23505; birth date in the future: 23514).
  update public.household_members m
  set name = p_name,
      color = p_color,
      birth_date = p_birth_date
  where m.id = p_member_id
    and m.household_id = v_household_id;

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'permission denied for function save_child_profile' using errcode = '42501';
  end if;

  -- 2. School and sizes: one row, or none when everything is empty and the child has no
  --    region (#520: the region stays, with its row).
  if p_school_starts_at is null and p_school_ends_at is null then
    v_days := '{}'::smallint[];
  else
    v_days := coalesce(p_school_days, '{}'::smallint[]);
  end if;

  if nullif(btrim(regexp_replace(p_school_name, '\s+', ' ', 'g')), '') is null
     and nullif(btrim(regexp_replace(p_school_class, '\s+', ' ', 'g')), '') is null
     and p_school_starts_at is null
     and p_school_ends_at is null
     and nullif(btrim(regexp_replace(p_school_note, '\s+', ' ', 'g')), '') is null
     and nullif(btrim(regexp_replace(p_shoe_size, '\s+', ' ', 'g')), '') is null
     and nullif(btrim(regexp_replace(p_clothing_size, '\s+', ' ', 'g')), '') is null
     and nullif(btrim(regexp_replace(p_pajama_size, '\s+', ' ', 'g')), '') is null then
    delete from public.child_profiles p
    where p.member_id = p_member_id
      and p.school_region is null;

    update public.child_profiles p
    set school_name = null,
        school_class = null,
        school_starts_at = null,
        school_ends_at = null,
        school_days = '{}'::smallint[],
        school_note = null,
        shoe_size = null,
        clothing_size = null,
        pajama_size = null
    where p.member_id = p_member_id;
  else
    insert into public.child_profiles as p (
      member_id, school_name, school_class, school_starts_at, school_ends_at, school_days,
      school_note, shoe_size, clothing_size, pajama_size
    )
    values (
      p_member_id, p_school_name, p_school_class, p_school_starts_at, p_school_ends_at, v_days,
      p_school_note, p_shoe_size, p_clothing_size, p_pajama_size
    )
    on conflict (member_id) do update
    set school_name = excluded.school_name,
        school_class = excluded.school_class,
        school_starts_at = excluded.school_starts_at,
        school_ends_at = excluded.school_ends_at,
        school_days = excluded.school_days,
        school_note = excluded.school_note,
        shoe_size = excluded.shoe_size,
        clothing_size = excluded.clothing_size,
        pajama_size = excluded.pajama_size;
  end if;

  -- 3. Teachers: the list is the new state, in the given order. The places may be swapped
  --    while the rows move, so their uniqueness is checked at the end of the save.
  set constraints public.contacts_teacher_order_key deferred;

  delete from public.child_teachers t
  where t.member_id = p_member_id
    and not (t.id = any (array_remove(v_ids, null)));

  for v_n in 1 .. v_count loop
    if v_ids[v_n] is not null then
      update public.child_teachers t
      set sort_order = v_n,
          name = p_teachers -> (v_n - 1) ->> 'name',
          subject = p_teachers -> (v_n - 1) ->> 'subject',
          phone = p_teachers -> (v_n - 1) ->> 'phone'
      where t.id = v_ids[v_n];
    end if;
  end loop;

  for v_n in 1 .. v_count loop
    if v_ids[v_n] is null then
      insert into public.child_teachers (member_id, sort_order, name, subject, phone)
      values (
        p_member_id,
        v_n,
        p_teachers -> (v_n - 1) ->> 'name',
        p_teachers -> (v_n - 1) ->> 'subject',
        p_teachers -> (v_n - 1) ->> 'phone'
      );
    end if;
  end loop;

  set constraints public.contacts_teacher_order_key immediate;
end;
$$;
