-- Issue #522 (DB-12 «Turni», R3): the engine of «A turno» and the effective values of «Lo
-- porta» and «Lo riprende» of every occurrence, computed in ONE place.
--
-- 1. private.rotation_turn(p_member_ids, p_index): the person at position p_index modulo the
--    number of people (also negative). Shared with the things done in turns of the pets
--    (DB-6, #515): DB-12 comes first, so it creates it; DB-6 reuses it as it is.
-- 2. private.recurrence_days_between(): how many days of [p_from, p_to) have an occurrence by
--    the rule of the repetition, by formula (weeks, fortnights, months and years are counted,
--    not scanned day by day). private.ride_rotation_index(): the index of the occurrence of a
--    day, counted from starts_on (0), negative before it. Removed, changed and skipped
--    occurrences (DB-10) count as well: the turn never slips.
-- 3. private.first_occurrence_on_or_after(): the day of starts_on when a rotation is saved or
--    starts again (the first day with an occurrence from today on).
-- 4. private.event_series_ride(p_event_id, p_day, p_leg): what the SERIES says for a way on a
--    day: the person on turn («A turno»), the same person («Sempre la stessa persona») or
--    «Si decide ogni volta», with the mode.
-- 5. private.event_ride_on(p_event_id, p_day, p_leg): the EFFECTIVE value of a way on one
--    occurrence: (1) occurrence removed → nobody; (2) a row of event_exceptions with the way
--    chosen for that time (its *_from_series false) → that value, is_once true; (3) otherwise
--    the series. turn_member_id is always the person on turn by the series.
-- 6. private.event_occurrences(): same signature and columns, but escort_member_id,
--    pickup_member_id, escort_undecided and pickup_undecided are now the effective values on
--    EVERY row (before: null on the regular rows, the caller took them from the series). The
--    readers that still choose between the occurrence and the series on is_modified get the
--    same result on events without rotation, and they are all rewritten in the next migration
--    to read the occurrence only.
-- 7. private.event_occurrence_on(): same signature and columns, effective values.
--
-- Every function: `set search_path = ''`, security invoker, stable (they only read). Called
-- by the functions of the owner and by get_event_occurrence() (security invoker: the caller
-- sees the event in full, and the rotation under the RLS of the new tables). Execute grants
-- are in the ride_rotations_policies_and_grants migration.

-- ===========================================================================
-- 1. The person on turn
-- ===========================================================================
create or replace function private.rotation_turn(p_member_ids uuid[], p_index integer)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_member_ids is null or p_index is null or coalesce(cardinality(p_member_ids), 0) = 0 then null
    else p_member_ids[((p_index % cardinality(p_member_ids)) + cardinality(p_member_ids)) % cardinality(p_member_ids) + 1]
  end;
$$;

comment on function private.rotation_turn(uuid[], integer) is
  'The person at position p_index modulo the number of people, also for a negative index (DB-12 #522, shared with DB-6 #515).';

-- ===========================================================================
-- 2. Counting the occurrences by formula
-- ===========================================================================

-- How many days d with p_from <= d < p_to have an occurrence by the rule of the repetition
-- (same rule as private.event_occurrence_starts(): the days of the week, the fortnight of
-- the first occurrence, the day of the month or of the year; a month without that day has no
-- occurrence). The start and the end of the series are not considered: the caller counts
-- between two days of the series. 0 when p_to <= p_from or without repetition.
create or replace function private.recurrence_days_between(
  p_starts_at timestamptz,
  p_recurrence public.event_recurrence,
  p_weekdays smallint[],
  p_from date,
  p_to date
)
returns integer
language plpgsql
stable
set search_path = ''
as $$
declare
  v_start date;
  v_days smallint[];
  v_n integer;
  v_full integer;
  v_rest date;
  v_count integer;
  v_anchor date;
  v_dom integer;
  v_month integer;
  v_a integer;
  v_b integer;
begin
  if p_starts_at is null or p_recurrence is null or p_recurrence = 'none'
     or p_from is null or p_to is null or p_to <= p_from then
    return 0;
  end if;

  v_start := (p_starts_at at time zone 'Europe/Rome')::date;
  v_n := p_to - p_from;

  if p_recurrence = 'daily' then
    return v_n;
  end if;

  if p_recurrence in ('weekly', 'biweekly') then
    select coalesce(array_agg(distinct d), array[]::smallint[]) into v_days
    from unnest(p_weekdays) as d
    where d between 1 and 7;

    if p_recurrence = 'weekly' then
      -- Whole weeks, then at most 6 days.
      v_full := v_n / 7;
      v_rest := p_from + v_full * 7;
      select v_full * cardinality(v_days) + count(*)::integer into v_count
      from generate_series(0, p_to - v_rest - 1) as k
      where extract(isodow from v_rest + k)::smallint = any (v_days);
      return v_count;
    end if;

    -- Whole fortnights, then at most 13 days of the weeks with an occurrence: the Monday of
    -- the week of the day minus the Monday of the week of the first occurrence is an even
    -- number of weeks (as event_occurrence_starts).
    v_anchor := v_start - (extract(isodow from v_start)::integer - 1);
    v_full := v_n / 14;
    v_rest := p_from + v_full * 14;
    select v_full * cardinality(v_days) + count(*)::integer into v_count
    from generate_series(0, p_to - v_rest - 1) as k
    where extract(isodow from v_rest + k)::smallint = any (v_days)
      and (((v_rest + k) - (extract(isodow from v_rest + k)::integer - 1)) - v_anchor) % 14 = 0;
    return v_count;
  end if;

  v_dom := extract(day from v_start)::integer;

  if p_recurrence = 'monthly' then
    if v_dom <= 28 then
      -- Every month has the day: the index of the first month with an occurrence from p_to on
      -- minus the one from p_from on.
      v_a := (extract(year from p_from)::integer * 12 + extract(month from p_from)::integer)
             + case when extract(day from p_from)::integer > v_dom then 1 else 0 end;
      v_b := (extract(year from p_to)::integer * 12 + extract(month from p_to)::integer)
             + case when extract(day from p_to)::integer > v_dom then 1 else 0 end;
      return v_b - v_a;
    end if;

    -- 29, 30, 31: only the months that have the day (one row per month, not per day).
    select count(*)::integer into v_count
    from generate_series(
      date_trunc('month', p_from::timestamp),
      date_trunc('month', p_to::timestamp),
      interval '1 month'
    ) as m (first_day)
    where extract(day from (m.first_day + interval '1 month' - interval '1 day'))::integer >= v_dom
      and (m.first_day::date + (v_dom - 1)) >= p_from
      and (m.first_day::date + (v_dom - 1)) < p_to;
    return v_count;
  end if;

  if p_recurrence = 'yearly' then
    v_month := extract(month from v_start)::integer;
    if not (v_month = 2 and v_dom = 29) then
      v_a := extract(year from p_from)::integer
             + case
                 when (extract(month from p_from)::integer, extract(day from p_from)::integer) > (v_month, v_dom) then 1
                 else 0
               end;
      v_b := extract(year from p_to)::integer
             + case
                 when (extract(month from p_to)::integer, extract(day from p_to)::integer) > (v_month, v_dom) then 1
                 else 0
               end;
      return v_b - v_a;
    end if;

    -- 29 February: only the leap years (one row per year). The day is 1 February + 28 days,
    -- never make_date(y, 2, 29): the conditions of a where run in any order, and in the
    -- other years that day does not exist.
    select count(*)::integer into v_count
    from generate_series(extract(year from p_from)::integer, extract(year from p_to)::integer) as y
    where ((y % 4 = 0 and y % 100 <> 0) or y % 400 = 0)
      and make_date(y, 2, 1) + 28 >= p_from
      and make_date(y, 2, 1) + 28 < p_to;
    return v_count;
  end if;

  return 0;
end;
$$;

-- The index of the occurrence of p_day in a rotation that starts on p_starts_on: the number of
-- days with an occurrence by the rule between p_starts_on (included) and p_day (excluded);
-- negative before p_starts_on. Null without a start.
create or replace function private.ride_rotation_index(
  p_starts_at timestamptz,
  p_recurrence public.event_recurrence,
  p_weekdays smallint[],
  p_starts_on date,
  p_day date
)
returns integer
language sql
stable
set search_path = ''
as $$
  select case
    when p_starts_on is null or p_day is null then null
    when p_day >= p_starts_on then private.recurrence_days_between(p_starts_at, p_recurrence, p_weekdays, p_starts_on, p_day)
    else -private.recurrence_days_between(p_starts_at, p_recurrence, p_weekdays, p_day, p_starts_on)
  end;
$$;

-- ===========================================================================
-- 3. The first day with an occurrence from a day on
-- ===========================================================================

-- By the rule of the repetition (removed occurrences included), within the end of the series.
-- Null when the series has no occurrence from p_day on.
create or replace function private.first_occurrence_on_or_after(
  p_starts_at timestamptz,
  p_recurrence public.event_recurrence,
  p_weekdays smallint[],
  p_until date,
  p_day date
)
returns date
language sql
stable
set search_path = ''
as $$
  select (s.occurrence_start at time zone 'Europe/Rome')::date
  from private.event_occurrence_starts(
    p_starts_at,
    p_recurrence,
    p_weekdays,
    p_until,
    p_day::timestamp at time zone 'Europe/Rome',
    -- A 29 February comes back within 4 years; every other rule within one.
    (p_day + 1470)::timestamp at time zone 'Europe/Rome'
  ) as s (occurrence_start)
  where p_day is not null
    and (s.occurrence_start at time zone 'Europe/Rome')::date >= p_day
  order by s.occurrence_start
  limit 1;
$$;

-- ===========================================================================
-- 4. What the series says for a way on a day
-- ===========================================================================

-- One row when the event exists (and the caller may read it): member_id and undecided as the
-- series gives them on p_day, the mode of the series (null when the way is empty) and the
-- person on turn (null without rotation). With a rotation the columns of the way in events
-- are null/false (set_event_ride() and the triggers keep it so).
create or replace function private.event_series_ride(p_event_id uuid, p_day date, p_leg public.ride_leg)
returns table (
  member_id uuid,
  undecided boolean,
  mode public.ride_mode,
  turn_member_id uuid
)
language sql
stable
set search_path = ''
as $$
  select
    coalesce(t.turn_member_id, s.series_member_id),
    case when t.turn_member_id is not null then false else s.series_undecided end,
    case
      when t.turn_member_id is not null then 'rotation'::public.ride_mode
      when s.series_member_id is not null then 'same_person'::public.ride_mode
      when s.series_undecided then 'each_time'::public.ride_mode
    end,
    t.turn_member_id
  from (
    select
      e.id,
      e.starts_at,
      e.recurrence,
      e.recurrence_weekdays,
      case p_leg when 'escort' then e.escort_member_id else e.pickup_member_id end as series_member_id,
      coalesce(case p_leg when 'escort' then e.escort_undecided else e.pickup_undecided end, false) as series_undecided
    from public.events e
    where e.id = p_event_id
      and p_day is not null
      and p_leg is not null
  ) s
  left join lateral (
    select private.rotation_turn(
      array(
        select m.member_id
        from public.event_ride_rotation_members m
        where m.event_id = r.event_id
          and m.leg = r.leg
        order by m.position
      ),
      private.ride_rotation_index(s.starts_at, s.recurrence, s.recurrence_weekdays, r.starts_on, p_day)
    ) as turn_member_id
    from public.event_ride_rotations r
    where r.event_id = s.id
      and r.leg = p_leg
      and s.recurrence <> 'none'
  ) t on true;
$$;

-- ===========================================================================
-- 5. The effective value of a way on one occurrence
-- ===========================================================================

-- The caller checks that p_day is an occurrence of the event (event_has_occurrence_on, not
-- skipped). One row when the event exists.
create or replace function private.event_ride_on(p_event_id uuid, p_day date, p_leg public.ride_leg)
returns table (
  member_id uuid,
  undecided boolean,
  mode public.ride_mode,
  is_once boolean,
  turn_member_id uuid
)
language sql
stable
set search_path = ''
as $$
  select
    case
      when x.is_cancelled then null
      when x.once then x.member_id
      else s.member_id
    end,
    case
      when x.is_cancelled then false
      when x.once then x.undecided
      else coalesce(s.undecided, false)
    end,
    s.mode,
    coalesce(not x.is_cancelled and x.once, false),
    s.turn_member_id
  from private.event_series_ride(p_event_id, p_day, p_leg) s
  left join lateral (
    select
      ex.is_cancelled,
      case p_leg when 'escort' then not ex.escort_from_series else not ex.pickup_from_series end as once,
      case p_leg when 'escort' then ex.escort_member_id else ex.pickup_member_id end as member_id,
      case p_leg when 'escort' then ex.escort_undecided else ex.pickup_undecided end as undecided
    from public.events e
    join public.event_exceptions ex
      on ex.event_id = e.id
     and ex.occurrence_date = p_day
    where e.id = p_event_id
      and e.recurrence <> 'none'
  ) x on true;
$$;

-- ===========================================================================
-- 6. The occurrences of one event, with the effective values of the rides
-- ===========================================================================

-- Same function as the school_calendar_events_functions migration (DB-10), same signature
-- and columns. The four columns of the rides are now the effective values on every row: on a
-- regular occurrence the series (private.event_series_ride()); on a changed one the values
-- of its row, or the series for a way that follows it (*_from_series). `create or replace`
-- keeps the privileges.
create or replace function private.event_occurrences(
  p_event_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_recurrence public.event_recurrence,
  p_weekdays smallint[],
  p_until date,
  p_from timestamptz,
  p_to timestamptz,
  p_all_day boolean default false
)
returns table (
  occurrence_date date,
  starts_at timestamptz,
  ends_at timestamptz,
  is_modified boolean,
  title text,
  location text,
  notes text,
  escort_member_id uuid,
  pickup_member_id uuid,
  escort_undecided boolean,
  pickup_undecided boolean
)
language sql
stable
set search_path = ''
as $$
  with raw as (
    select
      r.occurrence_date,
      r.occurrence_start as starts_at,
      r.occurrence_end as ends_at,
      false as is_modified,
      null::text as title,
      null::text as location,
      null::text as notes,
      null::uuid as escort_member_id,
      null::uuid as pickup_member_id,
      false as escort_undecided,
      false as pickup_undecided,
      true as escort_from_series,
      true as pickup_from_series
    from (
      select
        s.occurrence_start,
        (s.occurrence_start at time zone 'Europe/Rome')::date as occurrence_date,
        case
          when coalesce(p_all_day, false) then
            (
              (s.occurrence_start at time zone 'Europe/Rome')::date
              + ((p_ends_at at time zone 'Europe/Rome')::date - (p_starts_at at time zone 'Europe/Rome')::date)
            )::timestamp at time zone 'Europe/Rome'
          else s.occurrence_start + (p_ends_at - p_starts_at)
        end as occurrence_end
      from private.event_occurrence_starts(
        p_starts_at,
        p_recurrence,
        p_weekdays,
        p_until,
        p_from - (p_ends_at - p_starts_at) - interval '1 hour',
        p_to
      ) as s (occurrence_start)
    ) r
    where r.occurrence_start < p_to
      and r.occurrence_end > p_from
      and (
        p_recurrence = 'none'
        or (
          not exists (
            select 1
            from public.event_exceptions x
            where x.event_id = p_event_id
              and x.occurrence_date = r.occurrence_date
          )
          and not private.event_skips_school_day(p_event_id, r.occurrence_date)
        )
      )
    union all
    select
      x.occurrence_date,
      x.starts_at,
      x.ends_at,
      true,
      x.title,
      x.location,
      x.notes,
      x.escort_member_id,
      x.pickup_member_id,
      x.escort_undecided,
      x.pickup_undecided,
      x.escort_from_series,
      x.pickup_from_series
    from public.event_exceptions x
    where p_recurrence <> 'none'
      and x.event_id = p_event_id
      and not x.is_cancelled
      and x.starts_at < p_to
      and x.ends_at > p_from
      and private.event_has_occurrence_on(p_starts_at, p_recurrence, p_weekdays, p_until, x.occurrence_date)
      and not private.event_skips_school_day(p_event_id, x.occurrence_date)
  )
  select
    o.occurrence_date,
    o.starts_at,
    o.ends_at,
    o.is_modified,
    o.title,
    o.location,
    o.notes,
    case when o.escort_from_series then se.member_id else o.escort_member_id end,
    case when o.pickup_from_series then sp.member_id else o.pickup_member_id end,
    case when o.escort_from_series then coalesce(se.undecided, false) else o.escort_undecided end,
    case when o.pickup_from_series then coalesce(sp.undecided, false) else o.pickup_undecided end
  from raw o
  left join lateral private.event_series_ride(p_event_id, o.occurrence_date, 'escort') se
    on o.escort_from_series
  left join lateral private.event_series_ride(p_event_id, o.occurrence_date, 'pickup') sp
    on o.pickup_from_series;
$$;

-- ===========================================================================
-- 7. The occurrence of one day
-- ===========================================================================

-- Same function as the school_calendar_events_functions migration (DB-10), same signature
-- and columns, with the effective «Lo porta» and «Lo riprende» (a changed occurrence keeps
-- the series on a way that follows it). `create or replace` keeps the privileges.
create or replace function private.event_occurrence_on(p_event_id uuid, p_day date)
returns table (
  starts_at timestamptz,
  ends_at timestamptz,
  title text,
  location text,
  escort_member_id uuid,
  pickup_member_id uuid
)
language sql
stable
set search_path = ''
as $$
  select
    x.starts_at,
    x.ends_at,
    coalesce(x.title, e.title),
    x.location,
    case when x.escort_from_series then se.member_id else x.escort_member_id end,
    case when x.pickup_from_series then sp.member_id else x.pickup_member_id end
  from public.events e
  join public.event_exceptions x
    on x.event_id = e.id
   and x.occurrence_date = p_day
  left join lateral private.event_series_ride(e.id, p_day, 'escort') se on x.escort_from_series
  left join lateral private.event_series_ride(e.id, p_day, 'pickup') sp on x.pickup_from_series
  where e.id = p_event_id
    and e.recurrence <> 'none'
    and not x.is_cancelled
    and x.starts_at is not null
    and private.event_has_occurrence_on(e.starts_at, e.recurrence, e.recurrence_weekdays, e.recurrence_until, p_day)
    and not private.event_skips_school_day(e.id, p_day)
  union all
  select o.starts_at, o.ends_at, e.title, e.location, o.escort_member_id, o.pickup_member_id
  from public.events e
  cross join lateral private.event_occurrences(
    e.id,
    e.starts_at,
    e.ends_at,
    e.recurrence,
    e.recurrence_weekdays,
    e.recurrence_until,
    (p_day::timestamp at time zone 'Europe/Rome'),
    ((p_day + 1)::timestamp at time zone 'Europe/Rome'),
    e.all_day
  ) o
  where e.id = p_event_id
    and p_day is not null
    and not o.is_modified
    and o.occurrence_date = p_day;
$$;
