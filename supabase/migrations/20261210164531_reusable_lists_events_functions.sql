-- Issue #523 (DB-13 «Liste da riusare», R7): the split of a series keeps «Cosa portare».
--
-- private.split_event_series() (update_event() «questo e i successivi»): same function as the
-- school_calendar_events_functions migration (#109, #510, #530, #706, #520), plus:
-- - the new part gets the same list as the old one (event_reusable_lists), CA-20;
-- - a use for an occurrence from the day of the split on follows its occurrence to the new
--   part, as the modified occurrences (event_exceptions) do.
-- Same signature and result: `create or replace` keeps the privileges.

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

  -- DB-13: «Cosa portare» stays on both parts.
  insert into public.event_reusable_lists (event_id, household_id, list_id)
  select v_new_id, l.household_id, l.list_id
  from public.event_reusable_lists l
  where l.event_id = p_event_id;

  update public.event_exceptions x
  set event_id = v_new_id
  where x.event_id = p_event_id
    and x.occurrence_date >= p_day;

  -- DB-13: the bag being prepared for an occurrence of the new part follows it.
  update public.reusable_list_uses u
  set event_id = v_new_id
  where u.event_id = p_event_id
    and u.occurrence_date >= p_day;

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
