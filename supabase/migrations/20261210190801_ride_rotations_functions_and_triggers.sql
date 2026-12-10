-- Issue #522 (DB-12 «Turni», R4–R8): the functions of tu1-02, tu1-03, tu1-04 and computer 09,
-- the triggers that keep the rotations right when the event or the household changes, and the
-- functions of the occurrences and of the notifications that know the new columns.
--
-- Error codes the app can tell apart (R0):
-- - P0001 «use POST»: every function that writes, before reading anything (CA-31);
-- - 42501: not available (event of another household, not seen in full, imported; only the
--   author adds people to «Solo io», «Occupato» and «Solo alcune persone»);
-- - 22023: not valid (arguments, people not coherent with the mode, a person who is not an
--   adult of the household, a day without an occurrence, removed or past, a period);
-- - 23514: rule of the event («A turno» on an event that does not repeat);
-- - FN016: more than 6 people in a rotation.
-- The messages never contain names, titles or ids.
--
-- Lock order (household_lock_order migration): the caller and the chosen people (rows of
-- household_members, `for key share`, in the order of their ids), then the event (`for
-- update`). A member that leaves locks its own row first (the delete), then the events
-- (trigger household_members_leave_rotations): the same order.
--
-- Every function that writes as the owner catches the errors of class 23 and raises them
-- again without detail (private.raise_without_detail(), #706). No function writes to
-- calendar_outbox: a change of the rides only is not sent to the linked calendars.
--
-- Decisions taken (modifiable by Francesco, written in the PR):
-- - set_event_ride() with «Sempre la stessa persona» or «Si decide ogni volta» also works on an
--   event that does not repeat (it only writes the columns of the event); «A turno» needs a
--   repetition (23514).
-- - set_occurrence_ride() and reset_occurrence_ride() need an event that repeats (23514): an
--   event that happens once is changed with set_event_ride().
-- - A choice made again for the same occurrence and way removes the unread ride_assigned of
--   whoever was chosen before (it is not true any more), as «Annulla» does.
-- - When a member leaves the household, the times of a repeating event that had been given to
--   that member only for that time follow the series again (instead of «nobody»).
-- - CA-20: when the last person of a rotation leaves (the way had become «Sempre la stessa
--   persona» when the others left), the way becomes «Si decide ogni volta».
-- - The author takes a person out of a way of a «Solo io», «Occupato» or «Solo alcune
--   persone» event and she no longer sees it: her coming times chosen only for her follow the
--   series again, her unread ride_assigned of the event go.
-- - «Cambio d'orario» also reaches who takes and who picks up that time (the person on turn,
--   the one chosen for that time); for the whole series, every person of its rotations.
-- - «Metti in calendario» (apply_typical_week()): a continued series keeps its rotations,
--   same people and order, from the first person at its first occurrence.

-- ===========================================================================
-- Helpers
-- ===========================================================================

-- The days of the next p_count occurrences of an event from p_from on (removed occurrences
-- and days skipped for the school excluded), in order.
create or replace function private.next_occurrence_days(p_event_id uuid, p_from date, p_count integer)
returns setof date
language sql
stable
set search_path = ''
as $$
  select q.day
  from public.events e
  cross join lateral (
    select (s.occurrence_start at time zone 'Europe/Rome')::date as day
    from private.event_occurrence_starts(
      e.starts_at,
      e.recurrence,
      e.recurrence_weekdays,
      e.recurrence_until,
      p_from::timestamp at time zone 'Europe/Rome',
      (
        p_from
        + case e.recurrence when 'yearly' then 3300 when 'monthly' then 800 else 500 end
      )::timestamp at time zone 'Europe/Rome'
    ) as s (occurrence_start)
  ) q
  where e.id = p_event_id
    and p_from is not null
    and q.day >= p_from
    and not exists (
      select 1
      from public.event_exceptions x
      where e.recurrence <> 'none'
        and x.event_id = e.id
        and x.occurrence_date = q.day
        and x.is_cancelled
    )
    and not private.event_skips_school_day(e.id, q.day)
  order by q.day
  limit greatest(coalesce(p_count, 0), 0);
$$;

-- The day from which a rotation of the event counts: the first day with an occurrence from
-- today on (Europe/Rome), by the rule of the repetition; the first day of the series when it
-- has no occurrence left.
create or replace function private.rotation_starts_on(p_event public.events)
returns date
language sql
stable
set search_path = ''
as $$
  select coalesce(
    private.first_occurrence_on_or_after(
      p_event.starts_at,
      p_event.recurrence,
      p_event.recurrence_weekdays,
      p_event.recurrence_until,
      (now() at time zone 'Europe/Rome')::date
    ),
    (p_event.starts_at at time zone 'Europe/Rome')::date
  );
$$;

-- True when a row of event_exceptions says the same as the series on every field the linked
-- calendars know (title, place, notes, start and end): it only changes the rides.
create or replace function private.event_exception_only_rides(p_row public.event_exceptions)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select not p_row.is_cancelled
        and p_row.title is not distinct from e.title
        and p_row.location is not distinct from e.location
        and p_row.notes is not distinct from e.notes
        and p_row.starts_at = s.starts_at
        and p_row.ends_at = case
          when e.all_day then (
            p_row.occurrence_date
            + ((e.ends_at at time zone 'Europe/Rome')::date - (e.starts_at at time zone 'Europe/Rome')::date)
          )::timestamp at time zone 'Europe/Rome'
          else s.starts_at + (e.ends_at - e.starts_at)
        end
      from public.events e
      cross join lateral (
        select (p_row.occurrence_date + (e.starts_at at time zone 'Europe/Rome')::time) at time zone 'Europe/Rome'
          as starts_at
      ) s
      where e.id = p_row.event_id
    ),
    false
  );
$$;

-- ===========================================================================
-- event_exceptions: a way with a value never follows the series (R4)
-- ===========================================================================

-- Same function as the events_2 policies migration (#510), plus:
-- - a removed occurrence follows nothing (*_from_series false);
-- - a way with a person or «Da decidere» does not follow the series (*_from_series false);
-- - the people of a rotation already see the event (they may be chosen for one occurrence of
--   a «Solo io», «Occupato» or «Solo alcune persone» event).
create or replace function private.event_exceptions_normalize(
  p_row public.event_exceptions,
  p_old_escort_member_id uuid,
  p_old_pickup_member_id uuid,
  p_old_starts_at timestamptz
)
returns public.event_exceptions
language plpgsql
stable
set search_path = ''
as $$
declare
  v_event public.events;
begin
  p_row.title := btrim(regexp_replace(p_row.title, '\s+', ' ', 'g'));
  p_row.location := nullif(btrim(regexp_replace(p_row.location, '\s+', ' ', 'g')), '');
  p_row.notes := nullif(regexp_replace(p_row.notes, '^\s+|\s+$', '', 'g'), '');

  if p_row.is_cancelled then
    p_row.pickup_member_id := null;
    p_row.escort_undecided := false;
    p_row.pickup_undecided := false;
    p_row.escort_from_series := false;
    p_row.pickup_from_series := false;
  end if;

  -- DB-12: a value written on a way is that time's value.
  if p_row.escort_member_id is not null or coalesce(p_row.escort_undecided, false) then
    p_row.escort_from_series := false;
  end if;
  if p_row.pickup_member_id is not null or coalesce(p_row.pickup_undecided, false) then
    p_row.pickup_from_series := false;
  end if;

  select e.* into v_event
  from public.events e
  where e.id = p_row.event_id
    and e.household_id = p_row.household_id;

  if not found then
    raise exception 'new row violates row-level security policy for table "event_exceptions"'
      using errcode = '42501';
  end if;

  if v_event.recurrence = 'none' then
    raise exception 'only repeated events have exceptions' using errcode = '22023';
  end if;

  if not private.event_has_occurrence_on(
    v_event.starts_at, v_event.recurrence, v_event.recurrence_weekdays, v_event.recurrence_until,
    p_row.occurrence_date
  ) then
    raise exception 'the day is not an occurrence of the event' using errcode = '22023';
  end if;

  if p_row.escort_member_id is not null
     and p_row.escort_member_id is distinct from p_old_escort_member_id then
    if not exists (
      select 1
      from public.household_members m
      where m.id = p_row.escort_member_id
        and m.household_id = p_row.household_id
        and m.kind = 'adult'
    ) then
      raise exception 'the escort must be an adult of the household' using errcode = '23514';
    end if;

    if v_event.visibility <> 'household'
       and p_row.escort_member_id is distinct from v_event.author_member_id
       and p_row.escort_member_id is distinct from v_event.escort_member_id
       and p_row.escort_member_id is distinct from v_event.pickup_member_id
       and not exists (
         select 1
         from public.event_members em
         where em.event_id = v_event.id
           and em.member_id = p_row.escort_member_id
       )
       and not exists (
         select 1
         from public.event_viewers v
         where v_event.visibility = 'selected'
           and v.event_id = v_event.id
           and v.member_id = p_row.escort_member_id
       )
       and not exists (
         select 1
         from public.event_ride_rotation_members r
         where r.event_id = v_event.id
           and r.member_id = p_row.escort_member_id
       ) then
      raise exception 'the escort of one occurrence must already see the event' using errcode = '42501';
    end if;
  end if;

  if p_row.pickup_member_id is not null
     and p_row.pickup_member_id is distinct from p_old_pickup_member_id then
    -- A person of another household is refused by the composite foreign key (23503).
    if exists (
      select 1
      from public.household_members m
      where m.id = p_row.pickup_member_id
        and m.household_id = p_row.household_id
        and m.kind <> 'adult'
    ) then
      raise exception 'the pickup must be an adult of the household' using errcode = '23514';
    end if;

    if v_event.visibility <> 'household'
       and p_row.pickup_member_id is distinct from v_event.author_member_id
       and p_row.pickup_member_id is distinct from v_event.escort_member_id
       and p_row.pickup_member_id is distinct from v_event.pickup_member_id
       and not exists (
         select 1
         from public.event_members em
         where em.event_id = v_event.id
           and em.member_id = p_row.pickup_member_id
       )
       and not exists (
         select 1
         from public.event_viewers v
         where v_event.visibility = 'selected'
           and v.event_id = v_event.id
           and v.member_id = p_row.pickup_member_id
       )
       and not exists (
         select 1
         from public.event_ride_rotation_members r
         where r.event_id = v_event.id
           and r.member_id = p_row.pickup_member_id
       ) then
      raise exception 'the pickup of one occurrence must already see the event' using errcode = '42501';
    end if;
  end if;

  if v_event.all_day
     and not p_row.is_cancelled
     and (
       (p_row.starts_at at time zone 'Europe/Rome')::time <> time '00:00'
       or (p_row.ends_at at time zone 'Europe/Rome')::time <> time '00:00'
     ) then
    raise exception 'an occurrence of an event «tutto il giorno» starts and ends at 0:00' using errcode = '23514';
  end if;

  if current_user in ('authenticated', 'anon')
     and not p_row.is_cancelled
     and p_row.starts_at is not null
     and (
       p_old_starts_at is null
       or (p_old_starts_at at time zone 'Europe/Rome')::date
          <> (p_row.starts_at at time zone 'Europe/Rome')::date
     )
     and exists (
       select 1
       from private.event_occurrences(
         v_event.id, v_event.starts_at, v_event.ends_at, v_event.recurrence,
         v_event.recurrence_weekdays, v_event.recurrence_until,
         ((p_row.starts_at at time zone 'Europe/Rome')::date)::timestamp at time zone 'Europe/Rome',
         ((p_row.starts_at at time zone 'Europe/Rome')::date + 1)::timestamp at time zone 'Europe/Rome',
         v_event.all_day
       ) o
       where o.occurrence_date <> p_row.occurrence_date
         and (o.starts_at at time zone 'Europe/Rome')::date = (p_row.starts_at at time zone 'Europe/Rome')::date
     ) then
    raise exception 'another occurrence of the event starts on that day' using errcode = 'P0001';
  end if;

  return p_row;
end;
$$;

-- Same function as the events_2 functions migration (signature unchanged, security invoker),
-- plus R4: for each way, the value passed equal to the effective one of the occurrence keeps
-- whether the way follows the series (true on a new row): the form of one occurrence, sent
-- with the values it shows, never pins the person on turn. A different value is that time's
-- value (*_from_series false).
create or replace function public.update_event_occurrence(
  p_event_id uuid,
  p_day date,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_location text,
  p_escort_member_id uuid,
  p_notes text,
  p_pickup_member_id uuid default null,
  p_escort_undecided boolean default false,
  p_pickup_undecided boolean default false
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
  v_row public.event_exceptions;
  v_escort record;
  v_pickup record;
  v_escort_from_series boolean;
  v_pickup_from_series boolean;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select e.* into v_event
  from public.events e
  where e.id = p_event_id
  for update;

  if not found then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  if v_event.recurrence = 'none' then
    raise exception 'the event does not repeat' using errcode = '22023';
  end if;

  if not private.event_has_occurrence_on(
    v_event.starts_at, v_event.recurrence, v_event.recurrence_weekdays, v_event.recurrence_until, p_day
  )
  or exists (
    select 1
    from public.event_exceptions x
    where x.event_id = p_event_id
      and x.occurrence_date = p_day
      and x.is_cancelled
  ) then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  select x.* into v_row
  from public.event_exceptions x
  where x.event_id = p_event_id
    and x.occurrence_date = p_day;

  -- The effective values before the change (engine migration).
  select r.member_id, r.undecided into v_escort
  from private.event_ride_on(p_event_id, p_day, 'escort') r;
  select r.member_id, r.undecided into v_pickup
  from private.event_ride_on(p_event_id, p_day, 'pickup') r;

  if p_escort_member_id is not distinct from v_escort.member_id
     and coalesce(p_escort_undecided, false) = coalesce(v_escort.undecided, false) then
    v_escort_from_series := coalesce(v_row.escort_from_series, true);
  else
    v_escort_from_series := false;
  end if;

  if p_pickup_member_id is not distinct from v_pickup.member_id
     and coalesce(p_pickup_undecided, false) = coalesce(v_pickup.undecided, false) then
    v_pickup_from_series := coalesce(v_row.pickup_from_series, true);
  else
    v_pickup_from_series := false;
  end if;

  -- The event row is locked: no concurrent call can insert the same exception.
  update public.event_exceptions x
  set
    is_cancelled = false,
    title = p_title,
    location = p_location,
    notes = p_notes,
    starts_at = p_starts_at,
    ends_at = p_ends_at,
    escort_member_id = case when v_escort_from_series then null else p_escort_member_id end,
    pickup_member_id = case when v_pickup_from_series then null else p_pickup_member_id end,
    escort_undecided = case when v_escort_from_series then false else coalesce(p_escort_undecided, false) end,
    pickup_undecided = case when v_pickup_from_series then false else coalesce(p_pickup_undecided, false) end,
    escort_from_series = v_escort_from_series,
    pickup_from_series = v_pickup_from_series
  where x.event_id = p_event_id
    and x.occurrence_date = p_day;

  if not found then
    insert into public.event_exceptions (
      event_id, household_id, occurrence_date, is_cancelled, title, location, notes,
      starts_at, ends_at, escort_member_id, pickup_member_id, escort_undecided, pickup_undecided,
      escort_from_series, pickup_from_series
    )
    values (
      p_event_id, v_event.household_id, p_day, false, p_title, p_location, p_notes,
      p_starts_at, p_ends_at,
      case when v_escort_from_series then null else p_escort_member_id end,
      case when v_pickup_from_series then null else p_pickup_member_id end,
      case when v_escort_from_series then false else coalesce(p_escort_undecided, false) end,
      case when v_pickup_from_series then false else coalesce(p_pickup_undecided, false) end,
      v_escort_from_series, v_pickup_from_series
    );
  end if;
end;
$$;

-- Same function as the events_2 functions migration (#510), plus: the people of a rotation
-- still see the event, so their value on a changed occurrence stays.
create or replace function private.events_after_update_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.visibility = 'selected' and new.visibility is distinct from 'selected' then
    delete from public.event_viewers v
    where v.event_id = new.id;
  end if;

  if new.visibility <> 'household' and new.visibility is distinct from old.visibility then
    update public.event_exceptions x
    set escort_member_id = null
    where x.event_id = new.id
      and x.escort_member_id is not null
      and x.escort_member_id is distinct from new.author_member_id
      and x.escort_member_id is distinct from new.escort_member_id
      and x.escort_member_id is distinct from new.pickup_member_id
      and not exists (
        select 1
        from public.event_members em
        where em.event_id = new.id
          and em.member_id = x.escort_member_id
      )
      and not exists (
        select 1
        from public.event_viewers v
        where new.visibility = 'selected'
          and v.event_id = new.id
          and v.member_id = x.escort_member_id
      )
      and not exists (
        select 1
        from public.event_ride_rotation_members r
        where r.event_id = new.id
          and r.member_id = x.escort_member_id
      );

    update public.event_exceptions x
    set pickup_member_id = null
    where x.event_id = new.id
      and x.pickup_member_id is not null
      and x.pickup_member_id is distinct from new.author_member_id
      and x.pickup_member_id is distinct from new.escort_member_id
      and x.pickup_member_id is distinct from new.pickup_member_id
      and not exists (
        select 1
        from public.event_members em
        where em.event_id = new.id
          and em.member_id = x.pickup_member_id
      )
      and not exists (
        select 1
        from public.event_viewers v
        where new.visibility = 'selected'
          and v.event_id = new.id
          and v.member_id = x.pickup_member_id
      )
      and not exists (
        select 1
        from public.event_ride_rotation_members r
        where r.event_id = new.id
          and r.member_id = x.pickup_member_id
      );
  end if;
  return null;
end;
$$;

-- Same function as the errors_without_detail_calendar migration (#706), plus: a row that only
-- changes the rides (written, changed or removed) is not sent to the linked calendars: they
-- know title, place, notes and times, never who takes whom.
create or replace function private.event_exceptions_queue_sent_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and new.is_cancelled = old.is_cancelled
     and new.title is not distinct from old.title
     and new.location is not distinct from old.location
     and new.notes is not distinct from old.notes
     and new.starts_at is not distinct from old.starts_at
     and new.ends_at is not distinct from old.ends_at then
    return null;
  end if;

  if tg_op = 'INSERT' and private.event_exception_only_rides(new) then
    return null;
  end if;

  if tg_op = 'DELETE' and private.event_exception_only_rides(old) then
    return null;
  end if;

  perform private.queue_sent_event_update(coalesce(new.event_id, old.event_id));
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- «Tutti i prossimi»: the rotations go to the new part (R8)
-- ===========================================================================

-- Same function as the reusable_lists_events_functions migration (DB-13), plus: the new part
-- gets the rotations of the old one, counted from its first day and with the order turned
-- so that its first occurrence goes to whoever had it in the old series (CA-19); an unread
-- ride_assigned of an occurrence of the new part follows it. The old part keeps its
-- rotations (it ends the day before).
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
    recurrence_until_school_end, skip_school_days_off, typical_week_year,
    escort_after_rotation, pickup_after_rotation
  )
  values (
    v_event.household_id, v_event.author_member_id, v_event.title, v_event.location, v_event.notes,
    v_start, v_end, v_event.visibility,
    v_event.escort_member_id, v_event.recurrence, v_event.recurrence_weekdays, v_event.recurrence_until,
    v_event.all_day, v_event.pickup_member_id, v_event.escort_undecided, v_event.pickup_undecided,
    v_event.reminder_minutes_before, v_event.remind_rides, v_event.unverified_fields, v_event.place_id,
    v_event.recurrence_until_school_end, v_event.skip_school_days_off, v_event.typical_week_year,
    v_event.escort_after_rotation, v_event.pickup_after_rotation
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

  -- DB-13: «Cosa portare» stays on both parts.
  insert into public.event_reusable_lists (event_id, household_id, list_id)
  select v_new_id, l.household_id, l.list_id
  from public.event_reusable_lists l
  where l.event_id = p_event_id;

  -- DB-12: the rotations, counted from p_day, the person of p_day first.
  insert into public.event_ride_rotations (event_id, household_id, leg, starts_on, updated_by_member_id)
  select v_new_id, r.household_id, r.leg, p_day, r.updated_by_member_id
  from public.event_ride_rotations r
  where r.event_id = p_event_id;

  insert into public.event_ride_rotation_members (event_id, leg, household_id, position, member_id)
  select
    v_new_id,
    m.leg,
    m.household_id,
    (((m.position - t.turn_index) % t.people) + t.people) % t.people,
    m.member_id
  from public.event_ride_rotation_members m
  join (
    select
      r.leg,
      private.ride_rotation_index(
        v_event.starts_at, v_event.recurrence, v_event.recurrence_weekdays, r.starts_on, p_day
      ) as turn_index,
      (
        select count(*)::integer
        from public.event_ride_rotation_members c
        where c.event_id = r.event_id
          and c.leg = r.leg
      ) as people
    from public.event_ride_rotations r
    where r.event_id = p_event_id
  ) t on t.leg = m.leg
  where m.event_id = p_event_id
    and t.people > 0;

  update public.event_exceptions x
  set event_id = v_new_id
  where x.event_id = p_event_id
    and x.occurrence_date >= p_day;

  -- DB-13: the bag being prepared for an occurrence of the new part follows it.
  update public.reusable_list_uses u
  set event_id = v_new_id
  where u.event_id = p_event_id
    and u.occurrence_date >= p_day;

  -- DB-12: an unread «solo questa volta» of an occurrence of the new part follows it.
  update public.notifications n
  set event_id = v_new_id
  where n.event_id = p_event_id
    and n.kind = 'ride_assigned'
    and n.read_at is null
    and n.occurrence_date >= p_day;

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
-- Notifications: ride_assigned
-- ===========================================================================

-- Same function as the reusable_lists_notifications_functions migration (DB-13), plus
-- ride_assigned: like ride_request, only while the recipient sees the event in full and the
-- occurrence exists.
create or replace function private.notification_is_visible(p_notification_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.notifications n
    join public.household_members r
      on r.id = n.recipient_member_id
     and r.household_id = n.household_id
    where n.id = p_notification_id
      and r.kind = 'adult'
      and r.user_id is not null
      and ((select auth.uid()) is null or r.user_id = (select auth.uid()))
      and case n.kind
        when 'todo_assigned' then exists (
          select 1
          from public.todos t
          where t.id = n.todo_id
            and t.household_id = n.household_id
            and (not t.is_private or t.created_by_member_id = r.id)
        )
        when 'deadline_reminder' then exists (
          select 1
          from public.deadlines d
          where d.id = n.deadline_id
            and d.household_id = n.household_id
            and private.deadline_open_to_member(d.is_private, d.created_by_member_id, r.id)
        )
        when 'event_time_changed' then
          private.event_open_to_member(n.event_id, r.id)
          and (
            n.occurrence_date is null
            or exists (
              select 1
              from public.events e
              where e.id = n.event_id
                and e.recurrence <> 'none'
                and private.event_has_occurrence_on(
                  e.starts_at, e.recurrence, e.recurrence_weekdays, e.recurrence_until, n.occurrence_date
                )
                and not exists (
                  select 1
                  from public.event_exceptions x
                  where x.event_id = e.id
                    and x.occurrence_date = n.occurrence_date
                    and x.is_cancelled
                )
            )
          )
        when 'gift_taken' then exists (
          select 1
          from public.wishlist_reservations w
          where w.id = n.wishlist_reservation_id
            and w.household_id = n.household_id
        )
        when 'free_together' then true
        when 'shopping_added' then true
        when 'member_joined' then true
        when 'event_reminder' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        when 'ride_reminder' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        when 'ride_request' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        when 'overlap_tomorrow' then
          private.event_open_to_member(n.event_id, r.id)
          and private.event_open_to_member(n.other_event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
          and exists (select 1 from private.event_occurrence_on(n.other_event_id, n.other_occurrence_date))
        when 'household_handed_over' then true
        when 'data_export_ready' then true
        when 'occasion_reminder' then
          case
            when n.occasion_id is not null then exists (
              select 1
              from public.occasions o
              where o.id = n.occasion_id
                and o.household_id = n.household_id
                -- #716 RDB-1: the occasion still falls on the day of the notification.
                and private.occasion_date(extract(year from n.occasion_date)::integer, o.month, o.day)
                    = n.occasion_date
                and not (
                  o.kind = 'birthday'
                  and exists (
                    select 1
                    from public.occasion_members om
                    where om.occasion_id = o.id
                      and om.member_id = r.id
                  )
                )
            )
            else exists (
              select 1
              from public.household_members c
              where c.id = n.birthday_member_id
                and c.household_id = n.household_id
                and c.kind = 'child'
                and c.birth_date is not null
                -- #716 RDB-1: the birthday of the child still falls on the day of the
                -- notification.
                and n.occasion_date > c.birth_date
                and private.occasion_date(
                  extract(year from n.occasion_date)::integer,
                  extract(month from c.birth_date)::integer,
                  extract(day from c.birth_date)::integer
                ) = n.occasion_date
            )
          end
        when 'child_birthday_soon' then exists (
          select 1
          from public.household_members c
          where c.id = n.birthday_member_id
            and c.household_id = n.household_id
            and c.kind = 'child'
            and c.birth_date is not null
            -- #716 RDB-1: as above.
            and n.occasion_date > c.birth_date
            and private.occasion_date(
              extract(year from n.occasion_date)::integer,
              extract(month from c.birth_date)::integer,
              extract(day from c.birth_date)::integer
            ) = n.occasion_date
        )
        -- DB-10: the official calendar is still there.
        when 'school_calendar_published' then exists (
          select 1
          from public.school_calendar_years y
          where y.region = n.school_region
            and y.school_year = n.school_year
            and y.household_id is null
        )
        -- DB-10: the household still has the run of that school year.
        when 'typical_week_review' then exists (
          select 1
          from public.typical_week_runs w
          where w.household_id = n.household_id
            and w.school_year = n.school_year
        )
        -- DB-13: the event is still open to the recipient and the occurrence exists.
        when 'reusable_list_reminder' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        -- DB-12: as ride_request.
        when 'ride_assigned' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        else false
      end
  );
$$;

-- Same function as the reusable_lists_notifications_functions migration (DB-13), plus
-- ride_assigned among the notifications pushed at once with «Subito quelle per me» (as
-- ride_request; quiet hours as every other).
create or replace function private.push_schedule(p_notification_id uuid, p_urgent boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_note record;
  v_mode public.notification_delivery_mode;
  v_quiet boolean;
  v_now boolean;
  v_due timestamptz;
  v_moment timestamptz;
begin
  select n.id, n.kind, n.household_id, n.recipient_member_id, n.created_at, n.event_id, n.occurrence_date,
         n.ride_leg
  into v_note
  from public.notifications n
  where n.id = p_notification_id;
  if not found then
    return;
  end if;

  if not exists (
    select 1 from public.push_subscriptions s where s.member_id = v_note.recipient_member_id
  ) then
    return;
  end if;

  select coalesce(p.delivery_mode, 'mine_now'), coalesce(p.quiet_hours, true)
  into v_mode, v_quiet
  from (select 1) one
  left join public.notification_preferences p on p.member_id = v_note.recipient_member_id;

  v_now := v_mode = 'each'
    or (
      v_mode = 'mine_now'
      and v_note.kind in (
        'todo_assigned', 'deadline_reminder', 'event_reminder', 'ride_reminder', 'ride_request', 'member_joined',
        'data_export_ready', 'occasion_reminder', 'child_birthday_soon', 'reusable_list_reminder',
        'ride_assigned'
      )
    )
    or (v_note.kind = 'event_time_changed' and coalesce(p_urgent, false))
    or v_note.kind = 'household_handed_over';

  if not v_now then
    if v_note.kind = 'overlap_tomorrow' and exists (
      select 1
      from private.push_deliveries x
      where x.recipient_member_id = v_note.recipient_member_id
        and x.kind = 'evening_digest'
        and x.digest_day = (v_note.created_at at time zone 'Europe/Rome')::date
    ) then
      return;
    end if;
    insert into private.push_digest_items (notification_id, household_id, recipient_member_id, created_at)
    values (v_note.id, v_note.household_id, v_note.recipient_member_id, v_note.created_at)
    on conflict do nothing;
    return;
  end if;

  v_due := private.push_ring_at(v_note.created_at, v_quiet or v_note.kind = 'member_joined');

  if v_note.kind = 'overlap_tomorrow'
     and v_due >= (((v_note.created_at at time zone 'Europe/Rome')::date + 1)::timestamp at time zone 'Europe/Rome') then
    return;
  end if;

  if v_due > v_note.created_at and v_note.kind in ('event_reminder', 'ride_reminder', 'reusable_list_reminder') then
    select case when v_note.ride_leg = 'pickup' then o.ends_at else o.starts_at end
    into v_moment
    from private.event_occurrence_on(v_note.event_id, v_note.occurrence_date) o
    limit 1;
    if v_moment is null or v_moment <= v_due then
      return;
    end if;
  end if;

  insert into private.push_deliveries (household_id, recipient_member_id, kind, notification_id, due_at)
  values (v_note.household_id, v_note.recipient_member_id, 'single', v_note.id, v_due)
  on conflict do nothing;
end;
$$;

-- Same function as the reusable_lists_notifications_functions migration (DB-13), plus
-- ride_assigned, composed when it is read like ride_request: the moment of the way (the end
-- for «Lo riprende»), title and place only for an event «Tutto il Nest», the name of who chose.
-- «Nascondi il contenuto» empties them as for every other.
create or replace function private.push_content(p_delivery_id uuid)
returns table (
  notification_id uuid,
  kind public.notification_kind,
  line public.morning_digest_line,
  at timestamptz,
  title text,
  place text,
  person_name text,
  item_count integer,
  is_hidden boolean,
  age smallint,
  years smallint,
  school_region public.school_region,
  school_year smallint,
  list_name text
)
language sql
stable
set search_path = ''
as $$
  with delivery as (
    select
      pd.id,
      pd.kind,
      pd.notification_id,
      pd.recipient_member_id,
      pd.digest_day,
      coalesce(p.hide_content, false) as hide
    from private.push_deliveries pd
    left join public.notification_preferences p on p.member_id = pd.recipient_member_id
    where pd.id = p_delivery_id
  ),
  carried as (
    select d.recipient_member_id, d.hide, d.notification_id
    from delivery d
    where d.kind = 'single'
    union all
    select d.recipient_member_id, d.hide, i.notification_id
    from delivery d
    join private.push_digest_items i
      on i.delivery_id = d.id
     and i.recipient_member_id = d.recipient_member_id
    where d.kind = 'evening_digest'
  ),
  notification_rows as (
    select
      n.id as notification_id,
      n.kind,
      n.created_at,
      case n.kind
        when 'todo_assigned' then t.due_date::timestamp at time zone 'Europe/Rome'
        when 'deadline_reminder' then dl.due_date::timestamp at time zone 'Europe/Rome'
        when 'event_time_changed' then
          case
            when n.occurrence_date is not null then coalesce(
              x.starts_at,
              (n.occurrence_date + (e.starts_at at time zone 'Europe/Rome')::time) at time zone 'Europe/Rome'
            )
            when e.recurrence = 'none' then e.starts_at
          end
        when 'free_together' then n.free_from
        when 'event_reminder' then o.starts_at
        when 'ride_request' then o.starts_at
        when 'ride_reminder' then case when n.ride_leg = 'pickup' then o.ends_at else o.starts_at end
        when 'overlap_tomorrow' then greatest(o.starts_at, o2.starts_at)
        when 'occasion_reminder' then n.occasion_date::timestamp at time zone 'Europe/Rome'
        when 'child_birthday_soon' then n.occasion_date::timestamp at time zone 'Europe/Rome'
        when 'reusable_list_reminder' then o.starts_at
        when 'ride_assigned' then case when n.ride_leg = 'pickup' then o.ends_at else o.starts_at end
      end as happens_at,
      case
        when n.kind = 'todo_assigned' then t.title
        when n.kind = 'deadline_reminder' then dl.title
        when n.kind = 'event_time_changed' and e.visibility = 'household' then coalesce(x.title, e.title)
        when n.kind in (
               'event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder',
               'ride_assigned'
             )
             and e.visibility = 'household' then o.title
        when n.kind = 'occasion_reminder' then occ.title
      end as title,
      case
        when n.kind = 'event_time_changed' and e.visibility = 'household' then
          case when x.event_id is not null then x.location else e.location end
        when n.kind in (
               'event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder',
               'ride_assigned'
             )
             and e.visibility = 'household' then o.location
      end as place,
      case
        when n.kind in (
          'todo_assigned', 'event_time_changed', 'shopping_added', 'member_joined', 'ride_request',
          'household_handed_over', 'ride_assigned'
        )
          then a.name
        when n.kind = 'overlap_tomorrow' then s.name
        when n.kind in ('occasion_reminder', 'child_birthday_soon') and n.birthday_member_id is not null
          then bm.name
        when n.kind = 'occasion_reminder' and n.occasion_id is not null then (
          select string_agg(om_m.name, ', ' order by om_m.created_at, om_m.id)
          from public.occasion_members om
          join public.household_members om_m on om_m.id = om.member_id
          where om.occasion_id = n.occasion_id
        )
      end as person_name,
      n.item_count,
      c.hide,
      case
        when n.kind in ('occasion_reminder', 'child_birthday_soon') and bm.birth_date is not null
          then (extract(year from n.occasion_date)::integer - extract(year from bm.birth_date)::integer)::smallint
      end as age,
      case
        when n.kind = 'occasion_reminder' and occ.kind = 'anniversary' and occ.year is not null
             and extract(year from n.occasion_date)::integer - occ.year >= 1
          then (extract(year from n.occasion_date)::integer - occ.year)::smallint
      end as years,
      n.school_region,
      n.school_year,
      -- Same rule as title and place (DB-2): the name of a list may tell what an event is
      -- about («Borsa visita»), so only for an event «Tutto il Nest».
      case when n.kind = 'reusable_list_reminder' and e.visibility = 'household' then rl.name end as list_name
    from carried c
    join public.notifications n
      on n.id = c.notification_id
     and n.recipient_member_id = c.recipient_member_id
    left join public.todos t on t.id = n.todo_id
    left join public.deadlines dl on dl.id = n.deadline_id
    left join public.events e on e.id = n.event_id
    left join public.event_exceptions x
      on n.kind = 'event_time_changed'
     and x.event_id = n.event_id
     and x.occurrence_date = n.occurrence_date
     and not x.is_cancelled
    left join lateral (
      select oc.starts_at, oc.ends_at, oc.title, oc.location
      from private.event_occurrence_on(n.event_id, n.occurrence_date) oc
      limit 1
    ) o on n.kind in (
      'event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder', 'ride_assigned'
    )
    left join lateral (
      select oc.starts_at
      from private.event_occurrence_on(n.other_event_id, n.other_occurrence_date) oc
      limit 1
    ) o2 on n.kind = 'overlap_tomorrow'
    left join public.household_members a on a.id = n.actor_member_id
    left join public.household_members s on s.id = n.subject_member_id
    left join public.occasions occ on occ.id = n.occasion_id
    left join public.household_members bm on bm.id = n.birthday_member_id
    left join public.reusable_lists rl on rl.id = n.reusable_list_id
    where private.notification_is_visible(n.id)
  ),
  digest_rows as (
    select m.line, m.at, m.title, dm.name as person_name, m.count, d.hide, m.ord
    from delivery d
    cross join lateral private.morning_digest(d.recipient_member_id, d.digest_day)
      with ordinality as m (line, at, count, event_id, title, leg, driver_member_id, member_ids, ord)
    left join public.household_members dm on dm.id = m.driver_member_id
    where d.kind = 'morning_digest'
  ),
  all_rows as (
    select
      r.notification_id, r.kind, null::public.morning_digest_line as line, r.happens_at as at, r.title,
      r.place, r.person_name, r.item_count, r.hide, r.age, r.years, r.school_region, r.school_year,
      r.list_name,
      1 as sort_group, r.created_at as sort_at, r.notification_id as sort_id, 0::bigint as sort_ord
    from notification_rows r
    union all
    select
      null::uuid, null::public.notification_kind, g.line, g.at, g.title, null::text, g.person_name, g.count,
      g.hide, null::smallint, null::smallint, null::public.school_region, null::smallint,
      null::text,
      2, null::timestamptz, null::uuid, g.ord
    from digest_rows g
  )
  select
    w.notification_id,
    w.kind,
    w.line,
    w.at,
    case when w.hide then null else w.title end,
    case when w.hide then null else w.place end,
    case when w.hide then null else w.person_name end,
    w.item_count,
    w.hide,
    case when w.hide then null else w.age end,
    case when w.hide then null else w.years end,
    w.school_region,
    w.school_year,
    case when w.hide then null else w.list_name end
  from all_rows w
  order by w.sort_group, w.sort_at, w.sort_id, w.sort_ord;
$$;

-- ===========================================================================
-- R5: set_event_ride() — «Salva» of tu1-02, on the whole series
-- ===========================================================================

-- Validates the people of a mode and locks them (`for key share`, in the order of their ids):
-- the caller's household, adults only (with or without an account, like «Lo porta»).
-- same_person: exactly one; each_time: none; rotation: 2 to 6, all different (the seventh:
-- FN016). Anything else: 22023. Returns the people in the order given.
create or replace function private.ride_people_checked(
  p_household_id uuid,
  p_mode public.ride_mode,
  p_member_ids uuid[]
)
returns uuid[]
language plpgsql
set search_path = ''
as $$
declare
  v_people uuid[] := coalesce(p_member_ids, array[]::uuid[]);
  v_found integer;
begin
  if p_mode is null or array_position(v_people, null) is not null then
    raise exception 'invalid people' using errcode = '22023';
  end if;

  if (select count(distinct p) from unnest(v_people) as p) <> cardinality(v_people) then
    raise exception 'invalid people' using errcode = '22023';
  end if;

  if (p_mode = 'same_person' and cardinality(v_people) <> 1)
     or (p_mode = 'each_time' and cardinality(v_people) <> 0)
     or (p_mode = 'rotation' and cardinality(v_people) < 2) then
    raise exception 'invalid people' using errcode = '22023';
  end if;

  select count(*)::integer into v_found
  from (
    select m.id
    from public.household_members m
    where m.id = any (v_people)
      and m.household_id = p_household_id
      and m.kind = 'adult'
    order by m.id
    for key share
  ) s;

  if v_found <> cardinality(v_people) then
    raise exception 'invalid people' using errcode = '22023';
  end if;

  if p_mode = 'rotation' and cardinality(v_people) > 6 then
    raise exception 'a rotation has at most 6 people' using errcode = 'FN016';
  end if;

  return v_people;
end;
$$;

-- The checks shared by the functions of the rotations, after the people: the event of the
-- caller's household, seen in full (42501 otherwise, also for another household), not
-- imported (42501), locked `for update`. «Solo io», «Occupato», «Solo alcune persone»: only
-- the author adds people to a way (42501); anybody who sees it in full may keep, reorder or
-- remove the people already there. Returns the event.
create or replace function private.ride_event_checked(
  p_event_id uuid,
  p_household_id uuid,
  p_leg public.ride_leg,
  p_people uuid[]
)
returns public.events
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if p_event_id is null
     or not exists (
       select 1 from public.events e where e.id = p_event_id and e.household_id = p_household_id
     )
     or not private.can_read_event(p_event_id) then
    raise exception 'event not available' using errcode = '42501';
  end if;

  select e.* into v_event
  from public.events e
  where e.id = p_event_id
    and e.household_id = p_household_id
  for update;

  if not found then
    raise exception 'event not available' using errcode = '42501';
  end if;

  if private.is_imported_event(p_event_id) then
    raise exception 'imported events change only on their calendar' using errcode = '42501';
  end if;

  if not private.can_manage_event_people(p_event_id)
     and exists (
       select 1
       from unnest(coalesce(p_people, array[]::uuid[])) as p
       where p is distinct from case p_leg when 'escort' then v_event.escort_member_id else v_event.pickup_member_id end
         and not exists (
           select 1
           from public.event_ride_rotation_members r
           where r.event_id = p_event_id
             and r.leg = p_leg
             and r.member_id = p
         )
     ) then
    raise exception 'only the author can add people to this event' using errcode = '42501';
  end if;

  return v_event;
end;
$$;

create or replace function public.set_event_ride(
  p_event_id uuid,
  p_leg public.ride_leg,
  p_mode public.ride_mode,
  p_member_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_people uuid[];
  v_event public.events;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function set_event_ride' using errcode = '42501';
  end if;

  if p_event_id is null or p_leg is null or p_mode is null then
    raise exception 'event, way and mode are required' using errcode = '22023';
  end if;

  v_people := private.ride_people_checked(v_household_id, p_mode, p_member_ids);
  v_event := private.ride_event_checked(p_event_id, v_household_id, p_leg, v_people);

  if p_mode = 'rotation' and v_event.recurrence = 'none' then
    raise exception 'a rotation needs a repetition' using errcode = '23514';
  end if;

  -- The rotation of the way goes (its people with it); the columns of the way in events.
  delete from public.event_ride_rotations r
  where r.event_id = p_event_id
    and r.leg = p_leg;

  update public.events e
  set
    escort_member_id = case
      when p_leg <> 'escort' then e.escort_member_id
      when p_mode = 'same_person' then v_people[1]
    end,
    escort_undecided = case
      when p_leg <> 'escort' then e.escort_undecided
      else p_mode = 'each_time'
    end,
    pickup_member_id = case
      when p_leg <> 'pickup' then e.pickup_member_id
      when p_mode = 'same_person' then v_people[1]
    end,
    pickup_undecided = case
      when p_leg <> 'pickup' then e.pickup_undecided
      else p_mode = 'each_time'
    end,
    -- A choice of the way made now: no longer what the rotation left (CA-20).
    escort_after_rotation = case when p_leg = 'escort' then false else e.escort_after_rotation end,
    pickup_after_rotation = case when p_leg = 'pickup' then false else e.pickup_after_rotation end
  where e.id = p_event_id;

  if p_mode = 'rotation' then
    insert into public.event_ride_rotations (event_id, household_id, leg, starts_on, updated_by_member_id)
    values (p_event_id, v_household_id, p_leg, private.rotation_starts_on(v_event), v_member_id);

    insert into public.event_ride_rotation_members (event_id, leg, household_id, position, member_id)
    select p_event_id, p_leg, v_household_id, (p.ord - 1)::smallint, p.member_id
    from unnest(v_people) with ordinality as p (member_id, ord);
  end if;

  -- «Solo io», «Occupato», «Solo alcune persone»: a person taken out of the way who no longer
  -- sees the event loses the coming times chosen for her only (they follow the series again,
  -- as when a member leaves the household) and her unread ride_assigned of this event.
  if v_event.visibility <> 'household' then
    update public.event_exceptions x
    set
      escort_member_id = case when c.escort_out then null else x.escort_member_id end,
      escort_from_series = x.escort_from_series or c.escort_out,
      pickup_member_id = case when c.pickup_out then null else x.pickup_member_id end,
      pickup_from_series = x.pickup_from_series or c.pickup_out
    from (
      select
        y.event_id,
        y.occurrence_date,
        coalesce(y.escort_member_id is not null
                 and not private.event_open_to_member(p_event_id, y.escort_member_id), false) as escort_out,
        coalesce(y.pickup_member_id is not null
                 and not private.event_open_to_member(p_event_id, y.pickup_member_id), false) as pickup_out
      from public.event_exceptions y
      where y.event_id = p_event_id
        and y.occurrence_date >= (now() at time zone 'Europe/Rome')::date
        and not y.is_cancelled
    ) c
    where x.event_id = c.event_id
      and x.occurrence_date = c.occurrence_date
      and (c.escort_out or c.pickup_out);

    delete from public.notifications n
    where n.event_id = p_event_id
      and n.kind = 'ride_assigned'
      and n.read_at is null
      and not private.event_open_to_member(p_event_id, n.recipient_member_id);
  end if;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- R7: preview_ride_rotation() — «Le prossime quattro volte» of tu1-02, nothing written
-- ===========================================================================
create or replace function public.preview_ride_rotation(
  p_event_id uuid,
  p_leg public.ride_leg,
  p_member_ids uuid[],
  p_count integer
)
returns table (occurrence_date date, member_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_household_id uuid;
  v_people uuid[];
  v_event public.events;
  v_starts_on date;
begin
  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    raise exception 'permission denied for function preview_ride_rotation' using errcode = '42501';
  end if;

  if p_event_id is null or p_leg is null or p_count is null or p_count not between 1 and 8 then
    raise exception 'event, way and a count from 1 to 8 are required' using errcode = '22023';
  end if;

  if array_position(p_member_ids, null) is not null
     or (select count(distinct p) from unnest(p_member_ids) as p) <> coalesce(cardinality(p_member_ids), 0)
     or coalesce(cardinality(p_member_ids), 0) < 2
     or (
       select count(*)
       from public.household_members m
       where m.id = any (p_member_ids)
         and m.household_id = v_household_id
         and m.kind = 'adult'
     ) <> cardinality(p_member_ids) then
    raise exception 'invalid people' using errcode = '22023';
  end if;
  if cardinality(p_member_ids) > 6 then
    raise exception 'a rotation has at most 6 people' using errcode = 'FN016';
  end if;
  v_people := p_member_ids;

  if not exists (
       select 1 from public.events e where e.id = p_event_id and e.household_id = v_household_id
     )
     or not private.can_read_event(p_event_id)
     or private.is_imported_event(p_event_id) then
    raise exception 'event not available' using errcode = '42501';
  end if;

  select e.* into v_event
  from public.events e
  where e.id = p_event_id;

  if not private.can_manage_event_people(p_event_id)
     and exists (
       select 1
       from unnest(v_people) as p
       where p is distinct from case p_leg when 'escort' then v_event.escort_member_id else v_event.pickup_member_id end
         and not exists (
           select 1
           from public.event_ride_rotation_members r
           where r.event_id = p_event_id
             and r.leg = p_leg
             and r.member_id = p
         )
     ) then
    raise exception 'only the author can add people to this event' using errcode = '42501';
  end if;

  if v_event.recurrence = 'none' then
    raise exception 'a rotation needs a repetition' using errcode = '23514';
  end if;

  v_starts_on := private.rotation_starts_on(v_event);

  return query
    select
      d.day,
      private.rotation_turn(
        v_people,
        private.ride_rotation_index(v_event.starts_at, v_event.recurrence, v_event.recurrence_weekdays, v_starts_on, d.day)
      )
    from private.next_occurrence_days(p_event_id, (now() at time zone 'Europe/Rome')::date, p_count) as d (day)
    order by d.day;
end;
$$;

-- ===========================================================================
-- R6: set_occurrence_ride() and reset_occurrence_ride() — «solo questa volta»
-- ===========================================================================

-- Checks the day of a change for one time: an occurrence of the event, not removed, not
-- skipped for the school, from today on (22023 otherwise).
create or replace function private.ride_day_checked(p_event public.events, p_day date)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_day is null
     or p_day < (now() at time zone 'Europe/Rome')::date
     or not private.event_has_occurrence_on(
       p_event.starts_at, p_event.recurrence, p_event.recurrence_weekdays, p_event.recurrence_until, p_day
     )
     or private.event_skips_school_day(p_event.id, p_day)
     or exists (
       select 1
       from public.event_exceptions x
       where x.event_id = p_event.id
         and x.occurrence_date = p_day
         and x.is_cancelled
     ) then
    raise exception 'not a coming occurrence of the event' using errcode = '22023';
  end if;
end;
$$;

-- tu1-03: a person (a face) or «Chi è libero» (p_undecided) for one occurrence and one way,
-- in every mode. The turn goes on after it (the occurrence still counts). The chosen adult
-- with an account, other than the caller and with «Viaggi» on, gets ride_assigned (computer
-- 09: «A Laura arriva un avviso»); «Chi è libero» tells nobody.
create or replace function public.set_occurrence_ride(
  p_event_id uuid,
  p_day date,
  p_leg public.ride_leg,
  p_member_id uuid,
  p_undecided boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_people uuid[];
  v_event public.events;
  v_undecided boolean := coalesce(p_undecided, false);
  v_start timestamptz;
  v_end timestamptz;
  v_target public.household_members;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function set_occurrence_ride' using errcode = '42501';
  end if;

  -- Exactly one of a person and «Chi è libero».
  if p_event_id is null or p_day is null or p_leg is null
     or (p_member_id is not null) = v_undecided then
    raise exception 'a person or «Chi è libero», not both' using errcode = '22023';
  end if;

  v_people := private.ride_people_checked(
    v_household_id,
    case when p_member_id is null then 'each_time'::public.ride_mode else 'same_person'::public.ride_mode end,
    case when p_member_id is null then array[]::uuid[] else array[p_member_id] end
  );
  v_event := private.ride_event_checked(p_event_id, v_household_id, p_leg, v_people);

  if v_event.recurrence = 'none' then
    raise exception 'only an event that repeats changes for one time' using errcode = '23514';
  end if;

  perform private.ride_day_checked(v_event, p_day);

  -- «Solo io», «Occupato», «Solo alcune persone»: the person of one occurrence already sees
  -- the event (as private.event_exceptions_normalize()).
  if p_member_id is not null
     and v_event.visibility <> 'household'
     and not private.event_open_to_member(p_event_id, p_member_id) then
    raise exception 'only the author can add people to this event' using errcode = '42501';
  end if;

  update public.event_exceptions x
  set
    escort_member_id = case when p_leg = 'escort' then p_member_id else x.escort_member_id end,
    escort_undecided = case when p_leg = 'escort' then v_undecided else x.escort_undecided end,
    escort_from_series = case when p_leg = 'escort' then false else x.escort_from_series end,
    pickup_member_id = case when p_leg = 'pickup' then p_member_id else x.pickup_member_id end,
    pickup_undecided = case when p_leg = 'pickup' then v_undecided else x.pickup_undecided end,
    pickup_from_series = case when p_leg = 'pickup' then false else x.pickup_from_series end
  where x.event_id = p_event_id
    and x.occurrence_date = p_day;

  if not found then
    -- The values of the occurrence, the other way following the series.
    v_start := (p_day + (v_event.starts_at at time zone 'Europe/Rome')::time) at time zone 'Europe/Rome';
    if v_event.all_day then
      v_end := (
        p_day + ((v_event.ends_at at time zone 'Europe/Rome')::date - (v_event.starts_at at time zone 'Europe/Rome')::date)
      )::timestamp at time zone 'Europe/Rome';
    else
      v_end := v_start + (v_event.ends_at - v_event.starts_at);
    end if;

    insert into public.event_exceptions (
      event_id, household_id, occurrence_date, is_cancelled, title, location, notes, starts_at, ends_at,
      escort_member_id, escort_undecided, escort_from_series,
      pickup_member_id, pickup_undecided, pickup_from_series
    )
    values (
      p_event_id, v_household_id, p_day, false, v_event.title, v_event.location, v_event.notes, v_start, v_end,
      case when p_leg = 'escort' then p_member_id end, p_leg = 'escort' and v_undecided, p_leg <> 'escort',
      case when p_leg = 'pickup' then p_member_id end, p_leg = 'pickup' and v_undecided, p_leg <> 'pickup'
    );
  end if;

  -- Whoever was chosen before for this time is not any more.
  delete from public.notifications n
  where n.event_id = p_event_id
    and n.kind = 'ride_assigned'
    and n.occurrence_date = p_day
    and n.ride_leg = p_leg
    and n.read_at is null
    and n.recipient_member_id is distinct from p_member_id;

  if p_member_id is not null and p_member_id <> v_member_id then
    select m.* into v_target
    from public.household_members m
    where m.id = p_member_id;

    if v_target.kind = 'adult' and v_target.user_id is not null
       and private.notification_recipient_wants(v_target.id, 'rides') then
      insert into public.notifications (
        household_id, recipient_member_id, kind, actor_member_id, event_id, occurrence_date, ride_leg
      )
      values (v_household_id, v_target.id, 'ride_assigned', v_member_id, p_event_id, p_day, p_leg)
      on conflict do nothing;
    end if;
  end if;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- «Annulla» of computer 09: the way of that occurrence follows the series again. A row that
-- no longer differs from the series goes; the unread ride_assigned of that time and way goes.
-- Nothing to undo: nothing happens.
create or replace function public.reset_occurrence_ride(
  p_event_id uuid,
  p_day date,
  p_leg public.ride_leg
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_event public.events;
  v_row public.event_exceptions;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function reset_occurrence_ride' using errcode = '42501';
  end if;

  if p_event_id is null or p_day is null or p_leg is null then
    raise exception 'event, day and way are required' using errcode = '22023';
  end if;

  v_event := private.ride_event_checked(p_event_id, v_household_id, p_leg, array[]::uuid[]);

  if v_event.recurrence = 'none' then
    raise exception 'only an event that repeats changes for one time' using errcode = '23514';
  end if;

  perform private.ride_day_checked(v_event, p_day);

  update public.event_exceptions x
  set
    escort_member_id = case when p_leg = 'escort' then null else x.escort_member_id end,
    escort_undecided = case when p_leg = 'escort' then false else x.escort_undecided end,
    escort_from_series = case when p_leg = 'escort' then true else x.escort_from_series end,
    pickup_member_id = case when p_leg = 'pickup' then null else x.pickup_member_id end,
    pickup_undecided = case when p_leg = 'pickup' then false else x.pickup_undecided end,
    pickup_from_series = case when p_leg = 'pickup' then true else x.pickup_from_series end
  where x.event_id = p_event_id
    and x.occurrence_date = p_day
  returning x.* into v_row;

  if v_row.event_id is not null
     and v_row.escort_from_series
     and v_row.pickup_from_series
     and private.event_exception_only_rides(v_row) then
    delete from public.event_exceptions x
    where x.event_id = p_event_id
      and x.occurrence_date = p_day;
  end if;

  delete from public.notifications n
  where n.event_id = p_event_id
    and n.kind = 'ride_assigned'
    and n.occurrence_date = p_day
    and n.ride_leg = p_leg
    and n.read_at is null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- R7: list_event_rides() — tu1-01 and tu1-03
-- ===========================================================================

-- The next p_count (1–8) occurrences from p_from on (removed and skipped ones excluded), one
-- row per way that has a value or a turn: the effective person, «Da decidere», the mode of
-- the series, whether it was chosen for that time only and who is on turn by the series.
create or replace function public.list_event_rides(p_event_id uuid, p_from date, p_count integer)
returns table (
  occurrence_date date,
  leg public.ride_leg,
  member_id uuid,
  undecided boolean,
  mode public.ride_mode,
  is_once boolean,
  turn_member_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_household_id uuid;
begin
  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    raise exception 'permission denied for function list_event_rides' using errcode = '42501';
  end if;

  if p_event_id is null or p_from is null or p_count is null or p_count not between 1 and 8 then
    raise exception 'event, day and a count from 1 to 8 are required' using errcode = '22023';
  end if;

  if not exists (
       select 1 from public.events e where e.id = p_event_id and e.household_id = v_household_id
     )
     or not private.can_read_event(p_event_id) then
    raise exception 'event not available' using errcode = '42501';
  end if;

  return query
    select d.day, l.leg, r.member_id, r.undecided, r.mode, r.is_once, r.turn_member_id
    from private.next_occurrence_days(p_event_id, p_from, p_count) as d (day)
    cross join (values ('escort'::public.ride_leg), ('pickup'::public.ride_leg)) as l (leg)
    cross join lateral private.event_ride_on(p_event_id, d.day, l.leg) r
    where r.member_id is not null or r.undecided or r.turn_member_id is not null
    order by d.day, l.leg;
end;
$$;

-- ===========================================================================
-- R7: list_rides() — «La settimana» of tu1-04, the rides of Oggi (tu1-05)
-- ===========================================================================

-- One row per occurrence and way of the events the caller sees in full, when the way has a
-- person, «Da decidere» or a turn, between two days (Europe/Rome, both included, at most 42
-- days). Removed occurrences and days skipped for the school excluded (they are not
-- occurrences). ride_at: «Lo porta» at the start minus the travel time of the place of the
-- event, when it has one («uscita da casa»); «Lo riprende» at the end.
create or replace function public.list_rides(p_from date, p_to date)
returns table (
  event_id uuid,
  occurrence_date date,
  leg public.ride_leg,
  ride_at timestamptz,
  title text,
  child_member_ids uuid[],
  member_id uuid,
  undecided boolean,
  mode public.ride_mode,
  is_once boolean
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
  select m.id into v_member_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_member_id is null then
    raise exception 'permission denied for function list_rides' using errcode = '42501';
  end if;

  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_to < p_from then
    raise exception 'invalid period' using errcode = '22023';
  end if;
  if p_to - p_from + 1 > 42 then
    raise exception 'the period cannot last more than 42 days' using errcode = '22023';
  end if;

  return query
    with seen as (
      -- The rows of the calendar as the caller sees it (one place for the visibility rules):
      -- only the events seen in full.
      select r.*
      from private.household_event_rows_for_member(
        v_member_id,
        p_from::timestamp at time zone 'Europe/Rome',
        (p_to + 1)::timestamp at time zone 'Europe/Rome'
      ) r
      where not r.is_masked
        and (r.starts_at at time zone 'Europe/Rome')::date between p_from and p_to
    ),
    legs as (
      select
        r.event_id, r.occurrence_date, 'escort'::public.ride_leg as leg,
        r.starts_at - make_interval(mins => coalesce(p.travel_minutes, 0)) as ride_at,
        r.title, r.escort_member_id as member_id, coalesce(r.escort_undecided, false) as undecided
      from seen r
      join public.events e on e.id = r.event_id
      left join public.places p on p.id = e.place_id
      union all
      select
        r.event_id, r.occurrence_date, 'pickup'::public.ride_leg, r.ends_at,
        r.title, r.pickup_member_id, coalesce(r.pickup_undecided, false)
      from seen r
    )
    select
      l.event_id,
      l.occurrence_date,
      l.leg,
      l.ride_at,
      l.title,
      coalesce(
        (
          select array_agg(em.member_id order by m.created_at, m.id)
          from public.event_members em
          join public.household_members m on m.id = em.member_id
          where em.event_id = l.event_id
            and m.kind = 'child'
        ),
        array[]::uuid[]
      ),
      l.member_id,
      l.undecided,
      w.mode,
      w.is_once
    from legs l
    cross join lateral private.event_ride_on(l.event_id, l.occurrence_date, l.leg) w
    where l.member_id is not null or l.undecided or w.mode = 'rotation'
    order by l.ride_at, l.title, l.event_id, l.leg;
end;
$$;

-- ===========================================================================
-- R8: the triggers
-- ===========================================================================

-- Before an update of an event: the repetition taken away turns every way with a rotation
-- into «Si decide ogni volta» (decision 8 of the requirement). The rotations themselves go
-- in the after trigger. Security definer only to read the rotations (it writes nothing).
create or replace function private.events_ride_rotations_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.recurrence = 'none' and old.recurrence <> 'none' then
    if new.escort_member_id is null and exists (
      select 1 from public.event_ride_rotations r where r.event_id = new.id and r.leg = 'escort'
    ) then
      new.escort_undecided := true;
    end if;
    if new.pickup_member_id is null and exists (
      select 1 from public.event_ride_rotations r where r.event_id = new.id and r.leg = 'pickup'
    ) then
      new.pickup_undecided := true;
    end if;
  end if;
  return new;
end;
$$;

-- After the triggers that normalise the row (names in alphabetical order).
create trigger events_ride_rotations_before_update
  before update of recurrence on public.events
  for each row
  when (new.recurrence is distinct from old.recurrence)
  execute function private.events_ride_rotations_before_update();

-- After an update of an event:
-- - without repetition: no rotation;
-- - a person or «Da decidere» written on a way with a rotation (create_event(),
--   update_event(), set_event_ride()): the rotation of that way goes; null/false leaves it;
-- - the rule of the repetition changed (frequency, days, first day): every rotation starts
--   again from the first day with an occurrence from today on, with the first person.
create or replace function private.events_ride_rotations_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.recurrence = 'none' then
    delete from public.event_ride_rotations r
    where r.event_id = new.id;
    return null;
  end if;

  delete from public.event_ride_rotations r
  where r.event_id = new.id
    and (
      (r.leg = 'escort' and (new.escort_member_id is not null or new.escort_undecided))
      or (r.leg = 'pickup' and (new.pickup_member_id is not null or new.pickup_undecided))
    );

  if new.recurrence is distinct from old.recurrence
     or new.recurrence_weekdays is distinct from old.recurrence_weekdays
     or (new.starts_at at time zone 'Europe/Rome')::date <> (old.starts_at at time zone 'Europe/Rome')::date then
    update public.event_ride_rotations r
    set starts_on = private.rotation_starts_on(new)
    where r.event_id = new.id;
  end if;

  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger events_ride_rotations_after_update
  after update on public.events
  for each row
  when (
    new.recurrence is distinct from old.recurrence
    or new.recurrence_weekdays is distinct from old.recurrence_weekdays
    or new.starts_at is distinct from old.starts_at
    or new.escort_member_id is not null
    or new.pickup_member_id is not null
    or new.escort_undecided
    or new.pickup_undecided
  )
  execute function private.events_ride_rotations_after_update();

-- Before a member leaves the household (also the deletion of the account, by the cascade):
-- out of every rotation. With 2 or more people left the positions are packed again and the
-- turn starts again from the first day with an occurrence from today on (CA-21); with one
-- person left the way becomes «Sempre la stessa persona» with that person (*_after_rotation
-- true); when that last person leaves too, «Si decide ogni volta» (CA-20). The times chosen
-- for the member only follow the series again. When the whole household goes, nothing to
-- do: the cascade removes everything.
create or replace function private.household_members_leave_rotations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rotation record;
  v_left uuid[];
  v_event public.events;
begin
  if not exists (select 1 from public.households h where h.id = old.household_id) then
    return old;
  end if;

  -- The events touched (rotations of the member, times chosen for the member), locked
  -- first and in the order of their ids, before any of their rows changes.
  perform 1
  from public.events e
  where e.household_id = old.household_id
    and (
      exists (select 1 from public.event_ride_rotation_members m where m.event_id = e.id and m.member_id = old.id)
      or (e.escort_after_rotation and e.escort_member_id = old.id)
      or (e.pickup_after_rotation and e.pickup_member_id = old.id)
      or exists (
        select 1
        from public.event_exceptions x
        where x.event_id = e.id
          and (x.escort_member_id = old.id or x.pickup_member_id = old.id)
      )
    )
  order by e.id
  for update;

  -- A time the member had been chosen for only that time follows the series again (the
  -- turn or the person of the series), instead of staying without anybody.
  update public.event_exceptions x
  set
    escort_member_id = case when x.escort_member_id = old.id then null else x.escort_member_id end,
    escort_from_series = x.escort_from_series or x.escort_member_id is not distinct from old.id,
    pickup_member_id = case when x.pickup_member_id = old.id then null else x.pickup_member_id end,
    pickup_from_series = x.pickup_from_series or x.pickup_member_id is not distinct from old.id
  where x.household_id = old.household_id
    and (x.escort_member_id = old.id or x.pickup_member_id = old.id)
    and not x.is_cancelled
    and exists (select 1 from public.events e where e.id = x.event_id and e.recurrence <> 'none');

  -- CA-20: the last person of a rotation leaves (the way had become «Sempre la stessa
  -- persona» when the others left): «Si decide ogni volta», not «nobody».
  update public.events e
  set
    escort_member_id = case when e.escort_after_rotation and e.escort_member_id = old.id then null else e.escort_member_id end,
    escort_undecided = e.escort_undecided or (e.escort_after_rotation and e.escort_member_id = old.id),
    escort_after_rotation = e.escort_after_rotation and e.escort_member_id <> old.id,
    pickup_member_id = case when e.pickup_after_rotation and e.pickup_member_id = old.id then null else e.pickup_member_id end,
    pickup_undecided = e.pickup_undecided or (e.pickup_after_rotation and e.pickup_member_id = old.id),
    pickup_after_rotation = e.pickup_after_rotation and e.pickup_member_id <> old.id
  where e.household_id = old.household_id
    and (
      (e.escort_after_rotation and e.escort_member_id = old.id)
      or (e.pickup_after_rotation and e.pickup_member_id = old.id)
    );

  for v_rotation in
    select distinct m.event_id, m.leg
    from public.event_ride_rotation_members m
    where m.member_id = old.id
    order by m.event_id, m.leg
  loop
    select coalesce(array_agg(m.member_id order by m.position), array[]::uuid[]) into v_left
    from public.event_ride_rotation_members m
    where m.event_id = v_rotation.event_id
      and m.leg = v_rotation.leg
      and m.member_id <> old.id;

    if cardinality(v_left) >= 2 then
      select e.* into v_event
      from public.events e
      where e.id = v_rotation.event_id
      for update;

      delete from public.event_ride_rotation_members m
      where m.event_id = v_rotation.event_id
        and m.leg = v_rotation.leg;

      insert into public.event_ride_rotation_members (event_id, leg, household_id, position, member_id)
      select v_rotation.event_id, v_rotation.leg, old.household_id, (p.ord - 1)::smallint, p.member_id
      from unnest(v_left) with ordinality as p (member_id, ord);

      update public.event_ride_rotations r
      set starts_on = private.rotation_starts_on(v_event)
      where r.event_id = v_rotation.event_id
        and r.leg = v_rotation.leg;
    else
      delete from public.event_ride_rotations r
      where r.event_id = v_rotation.event_id
        and r.leg = v_rotation.leg;

      update public.events e
      set
        escort_member_id = case
          when v_rotation.leg = 'escort' then v_left[1] else e.escort_member_id
        end,
        escort_undecided = case
          when v_rotation.leg = 'escort' then cardinality(v_left) = 0 else e.escort_undecided
        end,
        pickup_member_id = case
          when v_rotation.leg = 'pickup' then v_left[1] else e.pickup_member_id
        end,
        pickup_undecided = case
          when v_rotation.leg = 'pickup' then cardinality(v_left) = 0 else e.pickup_undecided
        end,
        escort_after_rotation = case
          when v_rotation.leg = 'escort' then cardinality(v_left) = 1 else e.escort_after_rotation
        end,
        pickup_after_rotation = case
          when v_rotation.leg = 'pickup' then cardinality(v_left) = 1 else e.pickup_after_rotation
        end
      where e.id = v_rotation.event_id;
    end if;
  end loop;

  return old;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- After the triggers that delete the private things of the member (names in alphabetical
-- order): a «Solo io» event of the member is already gone with its rotations.
create trigger household_members_leave_rotations
  before delete on public.household_members
  for each row execute function private.household_members_leave_rotations();

-- Any change of a way that does not say *_after_rotation itself (create_event(),
-- update_event(), the `set null` of the foreign key, …) means the way is no longer what the
-- rotation left: back to false.
create or replace function private.events_ride_after_rotation_reset()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.escort_after_rotation
     and old.escort_after_rotation
     and (new.escort_member_id is distinct from old.escort_member_id
          or new.escort_undecided is distinct from old.escort_undecided) then
    new.escort_after_rotation := false;
  end if;
  if new.pickup_after_rotation
     and old.pickup_after_rotation
     and (new.pickup_member_id is distinct from old.pickup_member_id
          or new.pickup_undecided is distinct from old.pickup_undecided) then
    new.pickup_after_rotation := false;
  end if;
  return new;
end;
$$;

create trigger events_ride_after_rotation_reset
  before update of escort_member_id, escort_undecided, pickup_member_id, pickup_undecided on public.events
  for each row
  when (old.escort_after_rotation or old.pickup_after_rotation)
  execute function private.events_ride_after_rotation_reset();

-- ===========================================================================
-- «Metti in calendario» (apply_typical_week() of DB-10): a continued series keeps its turns
-- ===========================================================================

-- A series continued by «Metti in calendario» (copied_from_event_id, written by
-- apply_typical_week() only) keeps the rotations of the series it continues, as DB-13 does
-- for «Cosa portare» (events_copy_reusable_list): the same people in the same order, counted
-- from the first occurrence of the new series from today on, with the first person (as a
-- rotation saved again, decision 11). Only the ways the new series leaves empty (null and
-- not «Da decidere»), as the old one did. Before the insert (after the trusted trigger, names
-- in alphabetical order), a way of the old series that its rotation left to one person keeps
-- saying so when the new series has the same person (*_after_rotation, CA-20). Owner only
-- (apply_typical_week() is security definer).
create or replace function private.events_ride_copy_after_rotation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_source public.events;
begin
  select e.* into v_source
  from public.events e
  where e.id = new.copied_from_event_id
    and e.household_id = new.household_id;

  if found then
    new.escort_after_rotation := coalesce(
      v_source.escort_after_rotation and new.escort_member_id = v_source.escort_member_id, false
    );
    new.pickup_after_rotation := coalesce(
      v_source.pickup_after_rotation and new.pickup_member_id = v_source.pickup_member_id, false
    );
  end if;
  return new;
end;
$$;

create trigger events_ride_copy_after_rotation
  before insert on public.events
  for each row
  when (new.copied_from_event_id is not null)
  execute function private.events_ride_copy_after_rotation();

create or replace function private.events_copy_ride_rotations()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.recurrence = 'none' then
    return null;
  end if;

  insert into public.event_ride_rotations (event_id, household_id, leg, starts_on, updated_by_member_id)
  select new.id, r.household_id, r.leg, private.rotation_starts_on(new), r.updated_by_member_id
  from public.event_ride_rotations r
  where r.event_id = new.copied_from_event_id
    and r.household_id = new.household_id
    and (
      (r.leg = 'escort' and new.escort_member_id is null and not new.escort_undecided)
      or (r.leg = 'pickup' and new.pickup_member_id is null and not new.pickup_undecided)
    )
  order by r.leg;

  insert into public.event_ride_rotation_members (event_id, leg, household_id, position, member_id)
  select new.id, m.leg, m.household_id, m.position, m.member_id
  from public.event_ride_rotation_members m
  join public.event_ride_rotations r
    on r.event_id = new.id
   and r.leg = m.leg
  where m.event_id = new.copied_from_event_id
    and m.household_id = new.household_id
  order by m.leg, m.position;

  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger events_copy_ride_rotations
  after insert on public.events
  for each row
  when (new.copied_from_event_id is not null)
  execute function private.events_copy_ride_rotations();

-- ===========================================================================
-- «Cambio d'orario» (event_time_changed) also to who takes and who picks up (R3)
-- ===========================================================================

-- Same function as the notifications_2_part_2 functions migration (with the handler of
-- class 23 of 20261210075433_errors_without_detail_calendar.sql), plus the people of the
-- rotations of the event: with «A turno» the columns of the event are empty, and each of
-- them takes the child on some of the times that changed.
create or replace function private.events_notify_time_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_ids uuid[];
  v_urgent boolean;
begin
  v_actor := private.notification_actor(new.household_id);
  if v_actor is null then
    return null;
  end if;

  with created as (
    insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id, event_id)
    select new.household_id, r.member_id, 'event_time_changed', v_actor, new.id
    from (
      select new.author_member_id as member_id
      union
      select new.escort_member_id
      union
      select new.pickup_member_id
      union
      select em.member_id
      from public.event_members em
      where em.event_id = new.id
      union
      -- DB-12: the people of the rotations.
      select rm.member_id
      from public.event_ride_rotation_members rm
      where rm.event_id = new.id
    ) r
    where r.member_id is not null
      and r.member_id <> v_actor
      and private.notification_recipient_wants(r.member_id, 'events')
    returning id
  )
  select array_agg(c.id) into v_ids from created c;

  if v_ids is null then
    return null;
  end if;

  v_urgent := exists (
      select 1
      from private.event_occurrence_starts(
        old.starts_at, old.recurrence, old.recurrence_weekdays, old.recurrence_until, now(), now() + interval '24 hours'
      ) s (starts_at)
      where s.starts_at >= now()
        and s.starts_at <= now() + interval '24 hours'
    )
    or exists (
      select 1
      from private.event_occurrences(
        new.id, new.starts_at, new.ends_at, new.recurrence, new.recurrence_weekdays, new.recurrence_until,
        now(), now() + interval '24 hours', new.all_day
      ) o
      where o.starts_at >= now()
        and o.starts_at <= now() + interval '24 hours'
    );

  perform private.push_schedule(i.id, v_urgent) from unnest(v_ids) as i (id);

  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- Same function as the notifications_2_part_2 functions migration (with the handler of
-- class 23), but who takes and who picks up that time are the effective values
-- (private.event_ride_on(): the person on turn, the person of the series or the one chosen
-- for that time), instead of the columns of the row, empty when the way follows the series.
-- The people of the series stay among the recipients, as before.
create or replace function private.event_exceptions_notify_time_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_event public.events;
  v_before_start timestamptz;
  v_before_end timestamptz;
  v_ids uuid[];
  v_urgent boolean;
begin
  if new.is_cancelled or new.starts_at is null or new.ends_at is null then
    return null;
  end if;

  v_actor := private.notification_actor(new.household_id);
  if v_actor is null then
    return null;
  end if;

  select e.* into v_event
  from public.events e
  where e.id = new.event_id;
  if not found then
    return null;
  end if;

  if tg_op = 'UPDATE' then
    if not old.is_cancelled and old.starts_at is not null then
      v_before_start := old.starts_at;
      v_before_end := old.ends_at;
    end if;
  end if;
  if v_before_start is null then
    -- Same local time as every occurrence of the series (event_occurrence_starts).
    v_before_start := (new.occurrence_date + (v_event.starts_at at time zone 'Europe/Rome')::time)
      at time zone 'Europe/Rome';
    if v_event.all_day then
      v_before_end := (
        new.occurrence_date
        + ((v_event.ends_at at time zone 'Europe/Rome')::date - (v_event.starts_at at time zone 'Europe/Rome')::date)
      )::timestamp at time zone 'Europe/Rome';
    else
      v_before_end := v_before_start + (v_event.ends_at - v_event.starts_at);
    end if;
  end if;

  if new.starts_at = v_before_start and new.ends_at = v_before_end then
    return null;
  end if;

  with created as (
    insert into public.notifications (
      household_id, recipient_member_id, kind, actor_member_id, event_id, occurrence_date
    )
    select new.household_id, r.member_id, 'event_time_changed', v_actor, new.event_id, new.occurrence_date
    from (
      select v_event.author_member_id as member_id
      union
      select v_event.escort_member_id
      union
      select v_event.pickup_member_id
      union
      -- DB-12: who takes and who picks up that time.
      select w.member_id
      from private.event_ride_on(new.event_id, new.occurrence_date, 'escort') w
      union
      select w.member_id
      from private.event_ride_on(new.event_id, new.occurrence_date, 'pickup') w
      union
      select em.member_id
      from public.event_members em
      where em.event_id = new.event_id
    ) r
    where r.member_id is not null
      and r.member_id <> v_actor
      and private.notification_recipient_wants(r.member_id, 'events')
    returning id
  )
  select array_agg(c.id) into v_ids from created c;

  if v_ids is null then
    return null;
  end if;

  v_urgent := (v_before_start >= now() and v_before_start <= now() + interval '24 hours')
    or (new.starts_at >= now() and new.starts_at <= now() + interval '24 hours');

  perform private.push_schedule(i.id, v_urgent) from unnest(v_ids) as i (id);

  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
