-- Issue #520 (DB-10 «Calendario scolastico e settimana tipo», R8): «Fino a: Fine della
-- scuola» and «Salta i giorni senza scuola» on the events (ap1-38).
--
-- 1. The trigger events_school_flags: both flags need a repetition (check of the table), a
--    child among the members and an event that is not imported (23514, for every role); with
--    «Fino a: Fine della scuola» recurrence_until is always written by the database
--    (private.school_end_until()).
-- 2. The trigger event_members_school_flags: a child added or removed changes the end; an
--    event left without children loses both flags (also when a child leaves the household:
--    the cascade never fails).
-- 3. private.event_occurrences() and private.event_occurrence_on(): an occurrence of a day
--    without school for every child of an event with «Salta i giorni senza scuola» does not
--    exist. Every expansion of the events goes through these two functions
--    (household_event_rows_for_member, list_calendar_events, get_event_occurrence,
--    find_event_conflicts, list_event_overlaps, list_place_events, search_household, the
--    reminders, the rides and the overlaps of DB-2, «Liberi insieme», the morning digest):
--    nothing is written in event_exceptions, the occurrence comes back when the closure or
--    the period goes away.
-- 4. private.split_event_series(): the new part keeps the flags and the school year of the
--    typical week; the old part ends the day before, so it loses «Fino a: Fine della scuola».
-- 5. create_event(), update_event(): two arguments more at the end, p_until_school_end and
--    p_skip_school_days_off (default false: the calls of today work and leave both off,
--    CA-27). The old signatures are dropped.
-- 6. list_calendar_events(), get_event_occurrence(): the two flags in two columns more at
--    the end (null on a masked row).
--
-- The flags are written by create_event() and update_event() after the members (the app
-- has the update privilege on the two columns, not the insert one: an event is created
-- without flags and gets them once its children are in). typical_week_year and
-- copied_from_event_id are written only by apply_typical_week().

-- ===========================================================================
-- 1. and 2. Triggers
-- ===========================================================================

create or replace function private.events_school_flags()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.recurrence_until_school_end or new.skip_school_days_off then
    if tg_op = 'INSERT' then
      -- The app creates an event without flags (no insert privilege on them); the functions
      -- of the owner (split_event_series, apply_typical_week) add the members right after.
      if current_user in ('authenticated', 'anon') then
        raise exception 'the school flags need a child among the members' using errcode = '23514';
      end if;
    else
      if private.is_imported_event(new.id) then
        raise exception 'an imported event has no school flags' using errcode = '23514';
      end if;
      if not private.event_has_child_member(new.id) then
        raise exception 'the school flags need a child among the members' using errcode = '23514';
      end if;
    end if;
  end if;

  if new.recurrence_until_school_end then
    new.recurrence_until := private.school_end_until(new.id, new.starts_at);
  end if;

  return new;
end;
$$;

-- After the triggers that normalise the row (names in alphabetical order).
create trigger events_school_flags
  before insert or update on public.events
  for each row execute function private.events_school_flags();

create or replace function private.event_members_school_flags()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_household_id uuid;
begin
  if tg_op = 'DELETE' then
    v_event_id := old.event_id;
    v_household_id := old.household_id;

    update public.events e
    set recurrence_until_school_end = false,
        skip_school_days_off = false
    where e.id = v_event_id
      and (e.recurrence_until_school_end or e.skip_school_days_off)
      and not private.event_has_child_member(e.id);
  else
    v_event_id := new.event_id;
    v_household_id := new.household_id;
  end if;

  perform private.refresh_school_end_until(v_household_id, v_event_id);
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger event_members_school_flags
  after insert or delete on public.event_members
  for each row execute function private.event_members_school_flags();

-- ===========================================================================
-- 3. The expansion of the events
-- ===========================================================================

-- Same function as the events_2_functions_and_triggers migration, plus «Salta i giorni senza
-- scuola» in both branches (regular and modified occurrences). Same signature and result:
-- `create or replace` keeps the privileges.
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
  select
    r.occurrence_date,
    r.occurrence_start,
    r.occurrence_end,
    false,
    null::text,
    null::text,
    null::text,
    null::uuid,
    null::uuid,
    null::boolean,
    null::boolean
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
    x.pickup_undecided
  from public.event_exceptions x
  where p_recurrence <> 'none'
    and x.event_id = p_event_id
    and not x.is_cancelled
    and x.starts_at < p_to
    and x.ends_at > p_from
    and private.event_has_occurrence_on(p_starts_at, p_recurrence, p_weekdays, p_until, x.occurrence_date)
    and not private.event_skips_school_day(p_event_id, x.occurrence_date);
$$;

-- Same function as before, plus «Salta i giorni senza scuola» on the modified occurrence
-- (the regular one comes from private.event_occurrences()).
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
  select x.starts_at, x.ends_at, coalesce(x.title, e.title), x.location, x.escort_member_id, x.pickup_member_id
  from public.events e
  join public.event_exceptions x
    on x.event_id = e.id
   and x.occurrence_date = p_day
  where e.id = p_event_id
    and e.recurrence <> 'none'
    and not x.is_cancelled
    and x.starts_at is not null
    and private.event_has_occurrence_on(e.starts_at, e.recurrence, e.recurrence_weekdays, e.recurrence_until, p_day)
    and not private.event_skips_school_day(e.id, p_day)
  union all
  select o.starts_at, o.ends_at, e.title, e.location, e.escort_member_id, e.pickup_member_id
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

-- ===========================================================================
-- 4. The split of a series
-- ===========================================================================

-- Same function as before (#109, #510, #530, #706), plus: the new part keeps «Fino a: Fine
-- della scuola», «Salta i giorni senza scuola» and the school year of the typical week (its
-- end is written again once its children are in); the old part ends the day before, so it
-- loses «Fino a: Fine della scuola» (recurrence_until stays the day before). The link to the
-- continued series stays with the old part (a series is continued once).
create or replace function private.split_event_series(p_event_id uuid, p_day date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_start timestamptz;
  v_end timestamptz;
  v_new_id uuid;
begin
  if p_event_id is null or p_day is null or not private.can_read_event(p_event_id) then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  select e.* into v_event
  from public.events e
  where e.id = p_event_id
  for update;

  if not found then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  if v_event.recurrence = 'none'
     or p_day <= (v_event.starts_at at time zone 'Europe/Rome')::date
     or not private.event_has_occurrence_on(
       v_event.starts_at, v_event.recurrence, v_event.recurrence_weekdays, v_event.recurrence_until, p_day
     ) then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  -- Same local time as every occurrence of the series (see event_occurrence_starts).
  v_start := (p_day + (v_event.starts_at at time zone 'Europe/Rome')::time) at time zone 'Europe/Rome';
  if v_event.all_day then
    v_end := (
      p_day + ((v_event.ends_at at time zone 'Europe/Rome')::date - (v_event.starts_at at time zone 'Europe/Rome')::date)
    )::timestamp at time zone 'Europe/Rome';
  else
    v_end := v_start + (v_event.ends_at - v_event.starts_at);
  end if;

  insert into public.events (
    household_id, author_member_id, title, location, notes, starts_at, ends_at, visibility,
    escort_member_id, recurrence, recurrence_weekdays, recurrence_until,
    all_day, pickup_member_id, escort_undecided, pickup_undecided, reminder_minutes_before,
    remind_rides, unverified_fields, place_id,
    recurrence_until_school_end, skip_school_days_off, typical_week_year
  )
  values (
    v_event.household_id, v_event.author_member_id, v_event.title, v_event.location, v_event.notes,
    v_start, v_end, v_event.visibility,
    v_event.escort_member_id, v_event.recurrence, v_event.recurrence_weekdays, v_event.recurrence_until,
    v_event.all_day, v_event.pickup_member_id, v_event.escort_undecided, v_event.pickup_undecided,
    v_event.reminder_minutes_before, v_event.remind_rides, v_event.unverified_fields, v_event.place_id,
    v_event.recurrence_until_school_end, v_event.skip_school_days_off, v_event.typical_week_year
  )
  returning id into v_new_id;

  insert into public.event_members (event_id, member_id, household_id)
  select v_new_id, em.member_id, em.household_id
  from public.event_members em
  where em.event_id = p_event_id;

  insert into public.event_viewers (event_id, member_id, household_id)
  select v_new_id, v.member_id, v.household_id
  from public.event_viewers v
  where v.event_id = p_event_id;

  update public.event_exceptions x
  set event_id = v_new_id
  where x.event_id = p_event_id
    and x.occurrence_date >= p_day;

  update public.events e
  set recurrence_until_school_end = false,
      recurrence_until = p_day - 1
  where e.id = p_event_id;

  return v_new_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5. create_event() and update_event()
-- ===========================================================================

drop function public.create_event(
  text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence,
  smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[],
  uuid, uuid
);

-- Same function as the create_event_client_request_id and events_place functions
-- migrations, plus p_until_school_end and p_skip_school_days_off: written after the members
-- (the trigger events_school_flags refuses them, 23514, without repetition, without a child
-- among the members). A retry with the same p_client_request_id returns the event already
-- created before any check.
create function public.create_event(
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_visibility public.event_visibility,
  p_member_ids uuid[],
  p_location text default null,
  p_escort_member_id uuid default null,
  p_recurrence public.event_recurrence default 'none',
  p_recurrence_weekdays smallint[] default null,
  p_recurrence_until date default null,
  p_notes text default null,
  p_all_day boolean default false,
  p_pickup_member_id uuid default null,
  p_escort_undecided boolean default false,
  p_pickup_undecided boolean default false,
  p_reminder_minutes_before integer default null,
  p_remind_rides boolean default false,
  p_unverified_fields public.event_field[] default '{}',
  p_viewer_ids uuid[] default null,
  p_client_request_id uuid default null,
  p_place_id uuid default null,
  p_until_school_end boolean default false,
  p_skip_school_days_off boolean default false
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_member_id uuid;
  v_place_name text;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  -- The same request again: the event already created by the caller.
  if p_client_request_id is not null then
    v_member_id := (select private.current_member_id());

    select e.id into v_id
    from public.events e
    where e.author_member_id = v_member_id
      and e.client_request_id = p_client_request_id;

    if v_id is not null then
      return v_id;
    end if;
  end if;

  if array_position(p_member_ids, null) is not null then
    raise exception 'invalid participants' using errcode = '22023';
  end if;

  if array_position(p_viewer_ids, null) is not null
     or (p_visibility = 'selected' and coalesce(cardinality(p_viewer_ids), 0) = 0)
     or (p_visibility is distinct from 'selected' and coalesce(cardinality(p_viewer_ids), 0) > 0) then
    raise exception 'invalid chosen people' using errcode = '22023';
  end if;

  -- Both flags need a repetition (as the check of the table, before any write).
  if (coalesce(p_until_school_end, false) or coalesce(p_skip_school_days_off, false))
     and p_recurrence is not distinct from 'none' then
    raise exception 'the school flags need a repetition' using errcode = '23514';
  end if;

  -- RLS of places: only a place of the caller's household.
  if p_place_id is not null then
    select p.name into v_place_name
    from public.places p
    where p.id = p_place_id;

    if not found then
      raise exception 'place not found' using errcode = '23503';
    end if;
  end if;

  insert into public.events (
    title, location, notes, starts_at, ends_at, visibility, escort_member_id,
    recurrence, recurrence_weekdays, recurrence_until,
    all_day, pickup_member_id, escort_undecided, pickup_undecided, reminder_minutes_before,
    remind_rides, unverified_fields, client_request_id, place_id
  )
  values (
    p_title,
    case when p_place_id is not null then v_place_name else p_location end,
    p_notes, p_starts_at, p_ends_at, p_visibility, p_escort_member_id,
    p_recurrence, p_recurrence_weekdays, p_recurrence_until,
    coalesce(p_all_day, false), p_pickup_member_id, coalesce(p_escort_undecided, false),
    coalesce(p_pickup_undecided, false), p_reminder_minutes_before, coalesce(p_remind_rides, false),
    coalesce(p_unverified_fields, array[]::public.event_field[]), p_client_request_id, p_place_id
  )
  on conflict (author_member_id, client_request_id) where client_request_id is not null
  do nothing
  returning id into v_id;

  -- A call at the same time with the same value won: its event, nothing written here.
  if v_id is null then
    select e.id into v_id
    from public.events e
    where e.author_member_id = (select private.current_member_id())
      and e.client_request_id = p_client_request_id;

    return v_id;
  end if;

  insert into public.event_members (event_id, member_id)
  select distinct v_id, m.member_id
  from unnest(coalesce(p_member_ids, array[]::uuid[])) as m (member_id);

  insert into public.event_viewers (event_id, member_id)
  select distinct v_id, v.member_id
  from unnest(coalesce(p_viewer_ids, array[]::uuid[])) as v (member_id);

  -- The flags once the children are in (the trigger checks them and writes the end).
  if coalesce(p_until_school_end, false) or coalesce(p_skip_school_days_off, false) then
    update public.events e
    set recurrence_until_school_end = coalesce(p_until_school_end, false),
        skip_school_days_off = coalesce(p_skip_school_days_off, false)
    where e.id = v_id;
  end if;

  return v_id;
end;
$$;

drop function public.update_event(
  uuid, date, text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid,
  public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, uuid[], uuid
);

-- Same function as the events_place functions migration, plus p_until_school_end and
-- p_skip_school_days_off. A flag turned off is written with the other fields; a flag turned
-- on only after the members (the trigger events_school_flags checks the children). With
-- «Fino a: Fine della scuola» p_recurrence_until is ignored: the database writes the end.
create function public.update_event(
  p_event_id uuid,
  p_day date,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_visibility public.event_visibility,
  p_member_ids uuid[],
  p_location text,
  p_escort_member_id uuid,
  p_recurrence public.event_recurrence,
  p_recurrence_weekdays smallint[],
  p_recurrence_until date,
  p_notes text,
  p_all_day boolean default false,
  p_pickup_member_id uuid default null,
  p_escort_undecided boolean default false,
  p_pickup_undecided boolean default false,
  p_reminder_minutes_before integer default null,
  p_remind_rides boolean default false,
  p_viewer_ids uuid[] default null,
  p_place_id uuid default null,
  p_until_school_end boolean default false,
  p_skip_school_days_off boolean default false
)
returns table (id uuid, day date)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_event public.events;
  v_day date;
  v_target uuid;
  v_open_start timestamptz;
  v_delta integer := 0;
  v_same_rule boolean := false;
  v_new_start timestamptz := p_starts_at;
  v_cancelled date[] := array[]::date[];
  v_changed public.events;
  v_viewers uuid[];
  v_new_viewers uuid[];
  v_place_name text;
  v_until_school_end boolean := coalesce(p_until_school_end, false);
  v_skip_school_days_off boolean := coalesce(p_skip_school_days_off, false);
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_member_ids is null or array_position(p_member_ids, null) is not null then
    raise exception 'invalid participants' using errcode = '22023';
  end if;

  if array_position(p_viewer_ids, null) is not null
     or (p_visibility is distinct from 'selected' and coalesce(cardinality(p_viewer_ids), 0) > 0) then
    raise exception 'invalid chosen people' using errcode = '22023';
  end if;

  -- RLS of places: only a place of the caller's household. Before any write.
  if p_place_id is not null then
    select p.name into v_place_name
    from public.places p
    where p.id = p_place_id;

    if not found then
      raise exception 'place not found' using errcode = '23503';
    end if;
  end if;

  -- RLS: only an event the caller sees in full (and may therefore change).
  select e.* into v_event
  from public.events e
  where e.id = p_event_id
  for update;

  if not found then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  if p_day is not null and (
    not private.event_has_occurrence_on(
      v_event.starts_at, v_event.recurrence, v_event.recurrence_weekdays, v_event.recurrence_until, p_day
    )
    or (
      v_event.recurrence <> 'none'
      and exists (
        select 1
        from public.event_exceptions x
        where x.event_id = p_event_id
          and x.occurrence_date = p_day
          and x.is_cancelled
      )
    )
  ) then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  -- Both flags need a repetition (as the check of the table, before any write).
  if (v_until_school_end or v_skip_school_days_off) and p_recurrence is not distinct from 'none' then
    raise exception 'the school flags need a repetition' using errcode = '23514';
  end if;

  -- The opened occurrence: its day in the series and where it starts now.
  v_day := coalesce(p_day, (v_event.starts_at at time zone 'Europe/Rome')::date);
  v_open_start := coalesce(
    (
      select x.starts_at
      from public.event_exceptions x
      where v_event.recurrence <> 'none'
        and x.event_id = p_event_id
        and x.occurrence_date = v_day
        and not x.is_cancelled
    ),
    (v_day + (v_event.starts_at at time zone 'Europe/Rome')::time) at time zone 'Europe/Rome'
  );

  if v_day <= (v_event.starts_at at time zone 'Europe/Rome')::date then
    v_target := p_event_id;
  else
    v_target := private.split_event_series(p_event_id, v_day);

    -- The old part may have nothing left (every occurrence before v_day removed).
    if not private.event_has_remaining_occurrence(p_event_id) then
      delete from public.events e
      where e.id = p_event_id;
    end if;
  end if;

  if v_event.recurrence <> 'none' then
    v_delta := (p_starts_at at time zone 'Europe/Rome')::date - (v_open_start at time zone 'Europe/Rome')::date;
    v_same_rule := coalesce(
      p_recurrence = v_event.recurrence
      and (
        p_recurrence not in ('weekly', 'biweekly')
        or (
          select array_agg(d order by d)
          from (select distinct w as d from unnest(p_recurrence_weekdays) as w) s
        ) = (
          select array_agg(d order by d)
          from (
            select distinct ((((w - 1 + v_delta) % 7) + 7) % 7 + 1)::smallint as d
            from unnest(v_event.recurrence_weekdays) as w
          ) s
        )
      ),
      false
    );

    if v_same_rule then
      -- Keep the rhythm of the series: start on v_day + shift, at the time of the form.
      v_new_start := ((v_day + v_delta) + (p_starts_at at time zone 'Europe/Rome')::time) at time zone 'Europe/Rome';

      select coalesce(array_agg(x.occurrence_date + v_delta), array[]::date[]) into v_cancelled
      from public.event_exceptions x
      where x.event_id = v_target
        and x.is_cancelled;
    elsif p_recurrence is distinct from 'none' then
      -- A new rule (issue #122): removed days stay removed where the new rule still has
      -- an occurrence (filtered below); never the day the opened occurrence starts now,
      -- unless the opened occurrence was itself removed (only possible without p_day:
      -- the whole event changed from its first occurrence, which stays as it was).
      select coalesce(array_agg(x.occurrence_date), array[]::date[]) into v_cancelled
      from public.event_exceptions x
      where x.event_id = v_target
        and x.is_cancelled
        and (
          x.occurrence_date <> (v_new_start at time zone 'Europe/Rome')::date
          or exists (
            select 1
            from public.event_exceptions o
            where o.event_id = v_target
              and o.occurrence_date = v_day
              and o.is_cancelled
          )
        );
    end if;

    delete from public.event_exceptions x
    where x.event_id = v_target;
  end if;

  update public.events e
  set
    title = p_title,
    -- With a place: its name (the trigger writes it anyway). Without: the text of the form,
    -- which keeps the link only when it is the name of the place (trigger).
    location = case when p_place_id is not null then v_place_name else p_location end,
    place_id = coalesce(p_place_id, e.place_id),
    notes = p_notes,
    starts_at = v_new_start,
    -- «Tutto il giorno»: the same number of calendar days, ending at 0:00 also when the
    -- clock changes in between (as in split_event_series).
    ends_at = case
      when coalesce(p_all_day, false) then (
        (v_new_start at time zone 'Europe/Rome')::date
        + ((p_ends_at at time zone 'Europe/Rome')::date - (p_starts_at at time zone 'Europe/Rome')::date)
      )::timestamp at time zone 'Europe/Rome'
      else v_new_start + (p_ends_at - p_starts_at)
    end,
    visibility = p_visibility,
    escort_member_id = p_escort_member_id,
    recurrence = p_recurrence,
    recurrence_weekdays = p_recurrence_weekdays,
    recurrence_until = p_recurrence_until,
    all_day = coalesce(p_all_day, false),
    pickup_member_id = p_pickup_member_id,
    escort_undecided = coalesce(p_escort_undecided, false),
    pickup_undecided = coalesce(p_pickup_undecided, false),
    reminder_minutes_before = p_reminder_minutes_before,
    remind_rides = coalesce(p_remind_rides, false),
    -- A flag turned off now; a flag turned on only after the members (below).
    recurrence_until_school_end = e.recurrence_until_school_end and v_until_school_end,
    skip_school_days_off = e.skip_school_days_off and v_skip_school_days_off
  where e.id = v_target;

  if cardinality(v_cancelled) > 0 then
    select e.* into v_changed
    from public.events e
    where e.id = v_target;

    insert into public.event_exceptions (event_id, household_id, occurrence_date, is_cancelled)
    select v_target, v_changed.household_id, d, true
    from unnest(v_cancelled) as d
    where v_changed.recurrence <> 'none'
      and private.event_has_occurrence_on(
        v_changed.starts_at, v_changed.recurrence, v_changed.recurrence_weekdays,
        v_changed.recurrence_until, d
      );
  end if;

  -- The chosen people («Solo alcune persone»): only the author reads all of them (RLS of
  -- event_viewers) and changes them. Anybody else keeps them as they are: p_viewer_ids
  -- null, otherwise 42501 (they never know who else was chosen).
  if p_visibility = 'selected' and not private.is_event_author(v_target) then
    if p_viewer_ids is not null then
      raise exception 'only the author chooses who sees the event' using errcode = '42501';
    end if;
  elsif p_visibility = 'selected' then
    select coalesce(array_agg(v.member_id order by v.member_id), array[]::uuid[]) into v_viewers
    from public.event_viewers v
    where v.event_id = v_target;

    if p_viewer_ids is not null then
      select coalesce(array_agg(distinct w order by w), array[]::uuid[]) into v_new_viewers
      from unnest(p_viewer_ids) as w;

      if v_new_viewers is distinct from v_viewers then
        insert into public.event_viewers (event_id, member_id, household_id)
        select v_target, w, v_event.household_id
        from unnest(v_new_viewers) as w
        where w <> all (v_viewers);

        delete from public.event_viewers v
        where v.event_id = v_target
          and v.member_id <> all (v_new_viewers);

        v_viewers := v_new_viewers;
      end if;
    end if;

    if cardinality(v_viewers) = 0 then
      raise exception 'invalid chosen people' using errcode = '22023';
    end if;
  end if;

  -- Additions first: removing oneself from a «Solo io» or «Occupato» event of someone
  -- else ends what the caller may do on it.
  insert into public.event_members (event_id, member_id, household_id)
  select distinct v_target, m.member_id, v_event.household_id
  from unnest(p_member_ids) as m (member_id)
  where not exists (
    select 1
    from public.event_members em
    where em.event_id = v_target
      and em.member_id = m.member_id
  );

  delete from public.event_members em
  where em.event_id = v_target
    and em.member_id <> all (p_member_ids);

  -- The flags turned on, once the children are in (the trigger checks them and writes the
  -- end). Also when they were already on: the end follows the new start and children.
  if v_until_school_end or v_skip_school_days_off then
    update public.events e
    set recurrence_until_school_end = v_until_school_end,
        skip_school_days_off = v_skip_school_days_off
    where e.id = v_target;
  end if;

  return query
    select v_target, (v_new_start at time zone 'Europe/Rome')::date;
end;
$$;

-- ===========================================================================
-- 6. list_calendar_events() and get_event_occurrence()
-- ===========================================================================

drop function public.list_calendar_events(timestamptz, timestamptz);

-- Same function as the events_2 functions migration, plus the two flags at the end (null on
-- a masked row).
create function public.list_calendar_events(p_from timestamptz, p_to timestamptz)
returns table (
  id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  visibility public.event_visibility,
  author_member_id uuid,
  is_masked boolean,
  title text,
  location text,
  escort_member_id uuid,
  member_ids uuid[],
  source_provider public.calendar_provider,
  is_imported boolean,
  counts_for_free_time boolean,
  all_day boolean,
  pickup_member_id uuid,
  escort_undecided boolean,
  pickup_undecided boolean,
  reminder_minutes_before integer,
  remind_rides boolean,
  unverified_fields public.event_field[],
  viewer_ids uuid[],
  recurrence_until_school_end boolean,
  skip_school_days_off boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_member_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'permission denied for function list_calendar_events' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_to <= p_from then
    raise exception 'invalid period' using errcode = '22023';
  end if;
  if (p_to at time zone 'Europe/Rome') - (p_from at time zone 'Europe/Rome') > interval '42 days' then
    raise exception 'the period cannot last more than 42 days' using errcode = '22023';
  end if;

  select m.id into v_member_id
  from public.household_members m
  where m.user_id = (select auth.uid());

  if v_member_id is null then
    return;
  end if;

  return query
    select
      r.id,
      r.starts_at,
      r.ends_at,
      r.visibility,
      r.author_member_id,
      r.is_masked,
      r.title,
      r.location,
      r.escort_member_id,
      r.member_ids,
      r.source_provider,
      r.is_imported,
      r.counts_for_free_time,
      case when r.is_masked then null else r.all_day end,
      r.pickup_member_id,
      r.escort_undecided,
      r.pickup_undecided,
      r.reminder_minutes_before,
      r.remind_rides,
      r.unverified_fields,
      r.viewer_ids,
      case when r.is_masked then null else e.recurrence_until_school_end end,
      case when r.is_masked then null else e.skip_school_days_off end
    from private.household_event_rows_for_member(v_member_id, p_from, p_to) as r
    join public.events e on e.id = r.event_id
    order by r.starts_at, r.ends_at, r.event_id;
end;
$$;

drop function public.get_event_occurrence(uuid, date);

-- Same function as the events_2 functions migration, plus the two flags at the end.
create function public.get_event_occurrence(p_event_id uuid, p_day date default null)
returns table (
  id uuid,
  occurrence_date date,
  starts_at timestamptz,
  ends_at timestamptz,
  title text,
  location text,
  notes text,
  visibility public.event_visibility,
  author_member_id uuid,
  escort_member_id uuid,
  member_ids uuid[],
  recurrence public.event_recurrence,
  recurrence_weekdays smallint[],
  recurrence_until date,
  series_starts_at timestamptz,
  series_ends_at timestamptz,
  is_modified boolean,
  all_day boolean,
  pickup_member_id uuid,
  escort_undecided boolean,
  pickup_undecided boolean,
  reminder_minutes_before integer,
  remind_rides boolean,
  unverified_fields public.event_field[],
  viewer_ids uuid[],
  recurrence_until_school_end boolean,
  skip_school_days_off boolean
)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_event public.events;
  v_occurrence record;
  v_horizon timestamptz;
  v_upper date;
  v_lower date;
  v_member_id uuid;
begin
  if p_event_id is null or (select auth.uid()) is null then
    return;
  end if;

  -- RLS: only an event the caller sees in full.
  select e.* into v_event
  from public.events e
  where e.id = p_event_id;

  if not found then
    return;
  end if;

  if p_day is not null then
    select o.* into v_occurrence
    from private.event_occurrences(
      v_event.id, v_event.starts_at, v_event.ends_at, v_event.recurrence,
      v_event.recurrence_weekdays, v_event.recurrence_until,
      p_day::timestamp at time zone 'Europe/Rome',
      (p_day + 1)::timestamp at time zone 'Europe/Rome',
      v_event.all_day
    ) o
    where (o.starts_at at time zone 'Europe/Rome')::date = p_day
    order by o.starts_at, o.occurrence_date
    limit 1;
  elsif v_event.recurrence = 'none' then
    select o.* into v_occurrence
    from private.event_occurrences(
      v_event.id, v_event.starts_at, v_event.ends_at, v_event.recurrence,
      v_event.recurrence_weekdays, v_event.recurrence_until,
      v_event.starts_at, v_event.ends_at,
      v_event.all_day
    ) o
    limit 1;
  else
    -- In progress or next.
    v_horizon := greatest(now(), v_event.starts_at) + interval '400 days';
    select o.* into v_occurrence
    from private.event_occurrences(
      v_event.id, v_event.starts_at, v_event.ends_at, v_event.recurrence,
      v_event.recurrence_weekdays, v_event.recurrence_until,
      now(), v_horizon,
      v_event.all_day
    ) o
    order by o.starts_at, o.occurrence_date
    limit 1;

    -- Otherwise the last one.
    if not found then
      v_upper := coalesce(v_event.recurrence_until, (v_horizon at time zone 'Europe/Rome')::date);
      v_lower := greatest((v_event.starts_at at time zone 'Europe/Rome')::date, v_upper - 1000);
      select o.* into v_occurrence
      from private.event_occurrences(
        v_event.id, v_event.starts_at, v_event.ends_at, v_event.recurrence,
        v_event.recurrence_weekdays, v_event.recurrence_until,
        (v_lower - 8)::timestamp at time zone 'Europe/Rome',
        (v_upper + 1)::timestamp at time zone 'Europe/Rome',
        v_event.all_day
      ) o
      order by o.starts_at desc, o.occurrence_date desc
      limit 1;
    end if;
  end if;

  if not found then
    return;
  end if;

  v_member_id := (select private.current_member_id());

  return query
    select
      v_event.id,
      v_occurrence.occurrence_date::date,
      v_occurrence.starts_at::timestamptz,
      v_occurrence.ends_at::timestamptz,
      case when v_occurrence.is_modified then v_occurrence.title::text else v_event.title end,
      case when v_occurrence.is_modified then v_occurrence.location::text else v_event.location end,
      case when v_occurrence.is_modified then v_occurrence.notes::text else v_event.notes end,
      v_event.visibility,
      v_event.author_member_id,
      case
        when v_occurrence.is_modified then v_occurrence.escort_member_id::uuid
        else v_event.escort_member_id
      end,
      coalesce(
        (
          select array_agg(em.member_id order by m.created_at, m.id)
          from public.event_members em
          join public.household_members m on m.id = em.member_id
          where em.event_id = v_event.id
        ),
        array[]::uuid[]
      ),
      v_event.recurrence,
      v_event.recurrence_weekdays,
      v_event.recurrence_until,
      v_event.starts_at,
      v_event.ends_at,
      v_occurrence.is_modified::boolean,
      v_event.all_day,
      case
        when v_occurrence.is_modified then v_occurrence.pickup_member_id::uuid
        else v_event.pickup_member_id
      end,
      case
        when v_occurrence.is_modified then v_occurrence.escort_undecided::boolean
        else v_event.escort_undecided
      end,
      case
        when v_occurrence.is_modified then v_occurrence.pickup_undecided::boolean
        else v_event.pickup_undecided
      end,
      v_event.reminder_minutes_before,
      v_event.remind_rides,
      v_event.unverified_fields,
      case
        when v_member_id is not null and v_event.author_member_id = v_member_id then coalesce(
          (
            select array_agg(v.member_id order by m.created_at, m.id)
            from public.event_viewers v
            join public.household_members m on m.id = v.member_id
            where v.event_id = v_event.id
          ),
          array[]::uuid[]
        )
      end,
      v_event.recurrence_until_school_end,
      v_event.skip_school_days_off;
end;
$$;
