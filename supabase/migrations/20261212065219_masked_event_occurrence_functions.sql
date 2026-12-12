-- Issue #824 (for A3 #536, CA-32 and CA-34): the page «Occupato» opened from an address.
--
-- Until now get_event_occurrence() gives nothing for an event the caller cannot see in full,
-- so «gone» and «somebody else's private event» look the same, and the masked rows of the
-- calendar have no id (id is null on them).
--
-- Added here:
-- - private.masked_occurrence_id(): the opaque id of one occurrence of an event, as a uuid.
--   It is the first 16 bytes of sha256 of a fixed prefix, the id of the event and the day of
--   the start of the occurrence (Europe/Rome). Whoever does not know the id of the event
--   cannot compute it nor go back to the event, and two occurrences of the same series have
--   unrelated ids (the series stays hidden, like recurrence on a masked row). The day is
--   written as a number of days, so the text never depends on DateStyle.
-- - public.list_calendar_events(): same function as the school_calendar_events_functions
--   migration, same rows and columns, plus masked_id at the end: the opaque id on a masked
--   row, null on every other row. id stays null on a masked row (no reader changes).
-- - public.get_masked_event_occurrence(p_id, p_day): for an event of the caller's household
--   that the caller sees only as «Occupato» (busy, or selected without being chosen; the same
--   rule as the masked rows of the calendar), only the start, the end, the name of the author
--   and is_masked = true. Never id, title, location, notes, people, rides or recurrence.
--   p_id is the id of the event (the address /impegni/<id>?giorno=…) or the masked_id of a row
--   of the calendar; with masked_id the day of the start is needed (p_day), as in the address.
--   No row («non c'è») when the id is unknown, of another household, of an event the caller
--   sees in full (get_event_occurrence() gives it), of an old «private» event of somebody else
--   (not in the calendar either), or when there is no occurrence that day: the caller cannot
--   tell these cases apart.
--
-- Who sees what: the rule of «sees in full» is private.can_read_event() (the same as the
-- policy events_select); the function adds no other copy of it. Privileges in the grants
-- migration: get_masked_event_occurrence() and list_calendar_events() to authenticated and
-- service_role, never anon; masked_occurrence_id() to no API role.

-- ===========================================================================
-- 1. The opaque id of an occurrence
-- ===========================================================================

create or replace function private.masked_occurrence_id(p_event_id uuid, p_day date)
returns uuid
language sql
immutable
strict
set search_path = ''
as $$
  select encode(
    substring(
      extensions.digest(
        'familynest/masked-occurrence/' || p_event_id::text || '/' || (p_day - date '2000-01-01')::text,
        'sha256'
      )
      from 1 for 16
    ),
    'hex'
  )::uuid;
$$;

comment on function private.masked_occurrence_id(uuid, date) is
  'Opaque id of the occurrence of an event starting on a day (Europe/Rome), for masked rows only (#824).';

-- ===========================================================================
-- 2. list_calendar_events(): the opaque id on the masked rows
-- ===========================================================================

drop function public.list_calendar_events(timestamptz, timestamptz);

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
  skip_school_days_off boolean,
  masked_id uuid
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
      case when r.is_masked then null else e.skip_school_days_off end,
      -- #824: only on a masked row; never the id of the event.
      case
        when r.is_masked then private.masked_occurrence_id(r.event_id, (r.starts_at at time zone 'Europe/Rome')::date)
      end
    from private.household_event_rows_for_member(v_member_id, p_from, p_to) as r
    join public.events e on e.id = r.event_id
    order by r.starts_at, r.ends_at, r.event_id;
end;
$$;

-- ===========================================================================
-- 3. get_masked_event_occurrence(): what «Occupato» may say
-- ===========================================================================

create function public.get_masked_event_occurrence(p_id uuid, p_day date default null)
returns table (
  starts_at timestamptz,
  ends_at timestamptz,
  author_name text,
  is_masked boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_member_id uuid;
  v_household_id uuid;
  v_event public.events;
  v_occurrence record;
  v_horizon timestamptz;
  v_upper date;
  v_lower date;
begin
  if p_id is null or (select auth.uid()) is null then
    return;
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid());

  if v_member_id is null then
    return;
  end if;

  -- Only the caller's household, only events that can be masked: by the id of the event, or
  -- by the opaque id of the occurrence of that day.
  select e.* into v_event
  from public.events e
  where e.household_id = v_household_id
    and e.visibility in ('busy', 'selected')
    and (
      e.id = p_id
      or (p_day is not null and private.masked_occurrence_id(e.id, p_day) = p_id)
    )
  order by (e.id = p_id) desc, e.id
  limit 1;

  if not found then
    return;
  end if;

  -- Seen in full: get_event_occurrence() gives it, here there is nothing.
  if private.can_read_event(v_event.id) then
    return;
  end if;

  -- The opaque id holds the day: without it only the id of the event is accepted.
  if p_day is null and v_event.id <> p_id then
    return;
  end if;

  -- The occurrence: the same choice as get_event_occurrence().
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

  return query
    select
      v_occurrence.starts_at::timestamptz,
      v_occurrence.ends_at::timestamptz,
      (
        select a.name
        from public.household_members a
        where a.id = v_event.author_member_id
          and a.household_id = v_household_id
      ),
      true;
end;
$$;

comment on function public.get_masked_event_occurrence(uuid, date) is
  'Start, end and author name of an occurrence the caller sees only as «Occupato»; nothing otherwise (#824).';
