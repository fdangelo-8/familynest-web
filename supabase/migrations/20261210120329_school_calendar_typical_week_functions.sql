-- Issue #520 (DB-10 «Calendario scolastico e settimana tipo», R10): «Metti in calendario»
-- (mn1-29), the typical week of the children put in the calendar with one tap.
--
-- public.apply_typical_week(p_school_year, p_continue_event_ids) does everything in one
-- transaction (nothing is saved when anything is refused) and returns the number of series
-- created:
-- 1. every child with school hours (child_profiles.school_starts_at) needs the effective year
--    of his region for p_school_year: otherwise 55000 (a child without region has none);
-- 2. for every day of the week, the children with the same effective year and the same
--    hours (the hours of the profile or of child_school_day_times) are a group; the days
--    with the same group, hours and rides (school_rides) become one series «Ogni
--    settimana»; with «A settimane alterne» two series «Ogni due settimane» (question 5),
--    the first one in the week of the first day of school. Every series: title «Scuola»,
--    the children as members, the place «Scuola» of the household when there is one,
--    «Tutto il Nest», first occurrence on or after the first day of school (on or after
--    tomorrow when the year has started), «Fino a: Fine della scuola» and «Salta i giorni
--    senza scuola» on, typical_week_year = p_school_year; a ride without anybody is «Da
--    decidere»;
-- 3. the series of the same school year created before: those starting today or later are
--    deleted, the others end yesterday (never two series for the same days);
-- 4. p_continue_event_ids: events «Fino a: Fine della scuola» of the previous school year
--    (the activities, cc1-10, mn1-28) get a new equal series from the first day of their
--    rule on or after the first day of school of their children, linked by
--    copied_from_event_id. 22023 when an id is not such an event of the caller's household
--    that the caller sees in full; 23505 when it was already continued; 55000 when none of
--    its children has the effective year;
-- 5. typical_week_runs: one row per household and school year (applied_at and the adult
--    written again at every run).
-- The first two steps decide before anything is written.
--
-- Errors: P0001 'use POST' with another method; 42501 without an adult with an account;
-- 22023 for a school year null or outside 2020 … 2100 and for p_continue_event_ids with
-- more than one dimension or a null.
-- Concurrency: one run at a time per household (advisory lock after the row of the caller,
-- step 2 of household_lock_order).

create or replace function public.apply_typical_week(
  p_school_year integer,
  p_continue_event_ids uuid[] default '{}'
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_today date := (now() at time zone 'Europe/Rome')::date;
  v_place_id uuid;
  v_place_name text;
  v_continue uuid[];
  v_id uuid;
  v_source public.events;
  v_series record;
  v_first date;
  v_base date;
  v_anchor date;
  v_escort uuid;
  v_pickup uuid;
  v_event_id uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_created integer := 0;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function apply_typical_week' using errcode = '42501';
  end if;

  if p_school_year is null or p_school_year not between 2020 and 2100 then
    raise exception 'invalid school year' using errcode = '22023';
  end if;

  if p_continue_event_ids is not null
     and (coalesce(array_ndims(p_continue_event_ids), 1) <> 1
          or array_position(p_continue_event_ids, null) is not null) then
    raise exception 'invalid events' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x order by x), '{}'::uuid[])
  into v_continue
  from unnest(coalesce(p_continue_event_ids, '{}'::uuid[])) as x;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function apply_typical_week' using errcode = '42501';
  end if;

  -- One run at a time per household.
  perform pg_advisory_xact_lock(hashtextextended('public.typical_week_runs:' || v_household_id::text, 0));

  -- 1. Every child with hours has the effective year.
  if exists (
    select 1
    from public.household_members m
    join public.child_profiles cp on cp.member_id = m.id
    where m.household_id = v_household_id
      and m.kind = 'child'
      and cp.school_starts_at is not null
      and (
        cp.school_region is null
        or private.effective_school_year_id(v_household_id, cp.school_region, p_school_year) is null
      )
  ) then
    raise exception 'a child has no school calendar for this year' using errcode = '55000';
  end if;

  -- 4 (checks, before any write). The events to continue.
  foreach v_id in array v_continue loop
    select e.* into v_source
    from public.events e
    where e.id = v_id
      and e.household_id = v_household_id;

    if not found
       or not private.can_read_event(v_id)
       or not v_source.recurrence_until_school_end
       or v_source.recurrence = 'none'
       or v_source.recurrence_until is null
       or private.school_year_of((v_source.starts_at at time zone 'Europe/Rome')::date) <> p_school_year - 1 then
      raise exception 'invalid events' using errcode = '22023';
    end if;

    if exists (select 1 from public.events c where c.copied_from_event_id = v_id) then
      raise exception 'duplicate key value violates unique constraint "events_copied_from_event_id_key"'
        using errcode = '23505';
    end if;

    if not exists (
      select 1
      from public.event_members em
      join public.household_members m on m.id = em.member_id and m.kind = 'child'
      join public.child_profiles cp on cp.member_id = m.id and cp.school_region is not null
      where em.event_id = v_id
        and private.effective_school_year_id(v_household_id, cp.school_region, p_school_year) is not null
    ) then
      raise exception 'a child has no school calendar for this year' using errcode = '55000';
    end if;
  end loop;

  -- 3. The series of this school year created before.
  delete from public.events e
  where e.household_id = v_household_id
    and e.typical_week_year = p_school_year
    and (e.starts_at at time zone 'Europe/Rome')::date >= v_today;

  update public.events e
  set recurrence_until_school_end = false,
      recurrence_until = v_today - 1
  where e.household_id = v_household_id
    and e.typical_week_year = p_school_year
    and (e.recurrence_until is null or e.recurrence_until >= v_today);

  -- 2. The series of the typical week.
  select p.id, p.name
  into v_place_id, v_place_name
  from public.places p
  where p.household_id = v_household_id
    and p.category = 'school'
  order by p.created_at, p.id
  limit 1;

  for v_series in
    with children as (
      select m.id as member_id, cp.school_days, cp.school_starts_at, cp.school_ends_at,
             private.effective_school_year_id(v_household_id, cp.school_region, p_school_year) as year_id
      from public.household_members m
      join public.child_profiles cp on cp.member_id = m.id
      where m.household_id = v_household_id
        and m.kind = 'child'
        and cp.school_starts_at is not null
    ),
    days as (
      select c.member_id, c.year_id, d.weekday::smallint as weekday,
             coalesce(t.starts_at, c.school_starts_at) as starts_at,
             coalesce(t.ends_at, c.school_ends_at) as ends_at
      from children c
      cross join unnest(c.school_days) as d (weekday)
      left join public.child_school_day_times t on t.member_id = c.member_id and t.weekday = d.weekday
    ),
    groups as (
      select d.weekday, d.year_id, d.starts_at, d.ends_at, array_agg(d.member_id order by d.member_id) as member_ids
      from days d
      group by d.weekday, d.year_id, d.starts_at, d.ends_at
    ),
    with_rides as (
      select
        g.*,
        es.member_id as escort_a,
        coalesce(es.alternate_member_id, es.member_id) as escort_b,
        pk.member_id as pickup_a,
        coalesce(pk.alternate_member_id, pk.member_id) as pickup_b,
        (es.alternate_member_id is not null or pk.alternate_member_id is not null) as alternate
      from groups g
      left join public.school_rides es
        on es.household_id = v_household_id and es.weekday = g.weekday and es.leg = 'escort'
      left join public.school_rides pk
        on pk.household_id = v_household_id and pk.weekday = g.weekday and pk.leg = 'pickup'
    ),
    series as (
      select w.year_id, w.starts_at, w.ends_at, w.member_ids, w.escort_a, w.escort_b, w.pickup_a, w.pickup_b,
             w.alternate, array_agg(w.weekday order by w.weekday)::smallint[] as weekdays
      from with_rides w
      group by w.year_id, w.starts_at, w.ends_at, w.member_ids, w.escort_a, w.escort_b, w.pickup_a, w.pickup_b,
               w.alternate
    ),
    parts as (
      select s.*, 0 as week from series s
      union all
      select s.*, 1 as week from series s where s.alternate
    )
    select pt.*, y.starts_on as year_starts_on, y.ends_on as year_ends_on
    from parts pt
    join public.school_calendar_years y on y.id = pt.year_id
    order by pt.weekdays, pt.starts_at, pt.ends_at, pt.member_ids, pt.week
  loop
    v_base := greatest(v_series.year_starts_on, v_today + 1);
    -- Monday of the week of the first day of school: the weeks of the first person.
    v_anchor := v_series.year_starts_on - (extract(isodow from v_series.year_starts_on)::integer - 1);

    select min(d::date)
    into v_first
    from generate_series(v_base::timestamp, (v_base + 20)::timestamp, interval '1 day') as d
    where extract(isodow from d)::smallint = any (v_series.weekdays)
      and (
        not v_series.alternate
        or (((d::date - (extract(isodow from d)::integer - 1)) - v_anchor) / 7) % 2 = v_series.week
      );

    -- The school year is over: nothing to put in the calendar.
    continue when v_first is null or v_first > v_series.year_ends_on;

    v_escort := case when v_series.week = 0 then v_series.escort_a else v_series.escort_b end;
    v_pickup := case when v_series.week = 0 then v_series.pickup_a else v_series.pickup_b end;

    insert into public.events (
      household_id, author_member_id, title, location, place_id, starts_at, ends_at, visibility,
      escort_member_id, escort_undecided, pickup_member_id, pickup_undecided,
      recurrence, recurrence_weekdays, recurrence_until_school_end, skip_school_days_off, typical_week_year
    )
    values (
      v_household_id, v_member_id, 'Scuola', v_place_name, v_place_id,
      (v_first + v_series.starts_at) at time zone 'Europe/Rome',
      (v_first + v_series.ends_at) at time zone 'Europe/Rome',
      'household',
      v_escort, v_escort is null, v_pickup, v_pickup is null,
      case when v_series.alternate then 'biweekly' else 'weekly' end::public.event_recurrence,
      v_series.weekdays, true, true, p_school_year
    )
    returning id into v_event_id;

    insert into public.event_members (event_id, member_id, household_id)
    select v_event_id, x, v_household_id
    from unnest(v_series.member_ids) as x
    order by x;

    v_created := v_created + 1;
  end loop;

  -- 4. The events continued from the previous school year.
  foreach v_id in array v_continue loop
    select e.* into v_source
    from public.events e
    where e.id = v_id;

    select greatest(min(y.starts_on), v_today + 1)
    into v_base
    from public.event_members em
    join public.household_members m on m.id = em.member_id and m.kind = 'child'
    join public.child_profiles cp on cp.member_id = m.id and cp.school_region is not null
    join public.school_calendar_years y
      on y.id = private.effective_school_year_id(v_household_id, cp.school_region, p_school_year)
    where em.event_id = v_id;

    select min(d::date)
    into v_first
    from generate_series(v_base::timestamp, (v_base + 400)::timestamp, interval '1 day') as d
    where private.event_has_occurrence_on(
      v_source.starts_at, v_source.recurrence, v_source.recurrence_weekdays, null, d::date
    );

    if v_first is null then
      raise exception 'invalid events' using errcode = '22023';
    end if;

    v_start := (v_first + (v_source.starts_at at time zone 'Europe/Rome')::time) at time zone 'Europe/Rome';
    if v_source.all_day then
      v_end := (
        v_first + ((v_source.ends_at at time zone 'Europe/Rome')::date - (v_source.starts_at at time zone 'Europe/Rome')::date)
      )::timestamp at time zone 'Europe/Rome';
    else
      v_end := v_start + (v_source.ends_at - v_source.starts_at);
    end if;

    insert into public.events (
      household_id, author_member_id, title, location, notes, starts_at, ends_at, visibility,
      escort_member_id, recurrence, recurrence_weekdays,
      all_day, pickup_member_id, escort_undecided, pickup_undecided, reminder_minutes_before,
      remind_rides, place_id, recurrence_until_school_end, skip_school_days_off, copied_from_event_id
    )
    values (
      v_household_id, v_source.author_member_id, v_source.title, v_source.location, v_source.notes,
      v_start, v_end, v_source.visibility,
      v_source.escort_member_id, v_source.recurrence, v_source.recurrence_weekdays,
      v_source.all_day, v_source.pickup_member_id, v_source.escort_undecided, v_source.pickup_undecided,
      v_source.reminder_minutes_before, v_source.remind_rides, v_source.place_id,
      true, v_source.skip_school_days_off, v_id
    )
    returning id into v_event_id;

    insert into public.event_members (event_id, member_id, household_id)
    select v_event_id, em.member_id, em.household_id
    from public.event_members em
    where em.event_id = v_id
    order by em.member_id;

    insert into public.event_viewers (event_id, member_id, household_id)
    select v_event_id, v.member_id, v.household_id
    from public.event_viewers v
    where v.event_id = v_id
    order by v.member_id;

    v_created := v_created + 1;
  end loop;

  -- 5. The run of this school year.
  insert into public.typical_week_runs (household_id, school_year, applied_at, applied_by_member_id)
  values (v_household_id, p_school_year, now(), v_member_id)
  on conflict (household_id, school_year) do update
  set applied_at = excluded.applied_at,
      applied_by_member_id = excluded.applied_by_member_id;

  return v_created;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
