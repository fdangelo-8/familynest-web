-- Issue #825 (for A3 #536, «Cambia chi lo vede» on an event that repeats): change only who
-- sees an event, for the whole series or from one occurrence on, without touching anything
-- else.
--
-- Until now the only way was update_event() «da qui in poi»: it deletes the exceptions of
-- the series and writes the values of the opened occurrence (rides, times, place) on the
-- whole series. public.update_event_visibility() writes only the visibility and the chosen
-- people («Solo alcune persone»):
-- - p_day null: the whole event (every occurrence, also the past ones);
-- - p_day an occurrence of the series (its day in the series, as for update_event()): from
--   that occurrence on. On the first occurrence it is the whole event; on a later one the
--   series is split with private.split_event_series() (the same split as update_event():
--   the new part keeps title, times, people, rides, rotations, helpers, lists and every
--   exception from p_day on, the old part ends the day before) and only the new part
--   changes. When the old part has no occurrence left it is deleted, as in update_event().
--
-- Nothing else of the event or of its exceptions changes: no field of the series is copied
-- from the opened occurrence, no exception is deleted or moved (except by the split, which
-- moves them unchanged to the new part). The only change to an exception is the existing
-- rule of the trigger events_after_update_visibility (#109, #510, #522): when the event
-- becomes «Solo io», «Occupato» or «Solo alcune persone», who takes or picks up that one time
-- and no longer sees the event in full is taken off that time (an occurrence never names
-- somebody who cannot see it). For «Solo alcune persone» the rule is applied with the final
-- chosen people: whoever is chosen keeps their rides (see the steps below).
--
-- Who may do it: only the author of the event (the same rule as update_event() and the
-- trigger events_before_update: «only the author changes who sees an event»). The function
-- runs as the caller (security invoker): RLS of events, event_viewers and event_exceptions
-- and every trigger apply.
--
-- Errors the app can tell apart (no message carries names, titles or ids):
-- - P0001 «use POST»: any Data API method other than POST, before reading anything;
-- - P0002: the event is not seen in full by the caller (another household, «Occupato» or
--   «Solo alcune persone» of somebody else, unknown id), or p_day is not an occurrence of
--   it or is a removed occurrence;
-- - 42501: the caller is not the author; an imported event changed from a later occurrence
--   (an imported event changes only as a whole: its link to the calendar stays with it);
--   the rules of imported events (never «Solo alcune persone», never «Tutto il Nest» when
--   private at the provider: trigger events_guard_imported);
-- - 22023: p_visibility null; chosen people with a null, chosen people for another
--   visibility, or «Solo alcune persone» without anybody chosen. As in update_event(), an
--   empty list of chosen people with another visibility is the same as null;
-- - 23514 / 23503: a chosen person who is not an adult of the household (triggers and
--   foreign keys of event_viewers).
-- Every error rolls back the whole call: the split included.
--
-- Result: the id of the event that now has the new visibility (the new part after a split)
-- and the day (Europe/Rome) on which the opened occurrence starts, as update_event() does,
-- to read it again with get_event_occurrence(id, day). Nothing changes when the visibility
-- and the chosen people are already those asked: no split, the same id.

create or replace function public.update_event_visibility(
  p_event_id uuid,
  p_day date,
  p_visibility public.event_visibility,
  p_viewer_ids uuid[] default null
)
returns table (id uuid, day date)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_event public.events;
  v_day date;
  v_open_start timestamptz;
  v_target uuid;
  v_old_viewers uuid[] := array[]::uuid[];
  v_new_viewers uuid[];
  v_saved public.event_exceptions[];
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  -- Arguments, before reading anything.
  if p_visibility is null then
    raise exception 'invalid visibility' using errcode = '22023';
  end if;

  if array_position(p_viewer_ids, null) is not null
     or (p_visibility is distinct from 'selected' and coalesce(cardinality(p_viewer_ids), 0) > 0)
     or (p_visibility = 'selected' and p_viewer_ids is not null and cardinality(p_viewer_ids) = 0) then
    raise exception 'invalid chosen people' using errcode = '22023';
  end if;

  -- RLS: only an event the caller sees in full. Locked as in update_event().
  select e.* into v_event
  from public.events e
  where e.id = p_event_id
  for update;

  if not found then
    raise exception 'event not found' using errcode = 'P0002';
  end if;

  -- Only the author changes who sees an event (also checked by events_before_update), here
  -- before any write: nobody else splits the series.
  if v_event.author_member_id is null
     or v_event.author_member_id is distinct from (select private.current_member_id()) then
    raise exception 'only the author can change who sees an event' using errcode = '42501';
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

  -- The opened occurrence: its day in the series and where it starts (its exception, if it
  -- was changed for that time only).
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

  -- The chosen people of today (the author reads all of them: RLS of event_viewers) and the
  -- chosen people asked (null: those of today).
  select coalesce(array_agg(v.member_id order by v.member_id), array[]::uuid[]) into v_old_viewers
  from public.event_viewers v
  where v.event_id = p_event_id;

  if p_visibility = 'selected' then
    if p_viewer_ids is null then
      v_new_viewers := case when v_event.visibility = 'selected' then v_old_viewers else array[]::uuid[] end;
    else
      select coalesce(array_agg(distinct w order by w), array[]::uuid[]) into v_new_viewers
      from unnest(p_viewer_ids) as w;
    end if;

    if cardinality(v_new_viewers) = 0 then
      raise exception 'invalid chosen people' using errcode = '22023';
    end if;
  end if;

  -- Nothing to change: no split, nothing written.
  if p_visibility = v_event.visibility
     and (p_visibility <> 'selected' or v_new_viewers = v_old_viewers) then
    return query
      select p_event_id, (v_open_start at time zone 'Europe/Rome')::date;
    return;
  end if;

  if v_day <= (v_event.starts_at at time zone 'Europe/Rome')::date then
    v_target := p_event_id;
  else
    -- An imported event changes only as a whole (its link to the calendar would stay with
    -- the old part only).
    if private.is_imported_event(p_event_id) then
      raise exception 'imported events change only on their calendar' using errcode = '42501';
    end if;

    -- Exceptions, chosen people, rides, rotations and helpers from v_day on go unchanged to
    -- the new part.
    v_target := private.split_event_series(p_event_id, v_day);

    -- The old part may have nothing left (every occurrence before v_day removed).
    if not private.event_has_remaining_occurrence(p_event_id) then
      delete from public.events e
      where e.id = p_event_id;
    end if;
  end if;

  if p_visibility is distinct from 'selected' then
    -- The trigger events_after_update_visibility removes the chosen people (no longer «Solo
    -- alcune persone») and takes off a single time whoever no longer sees the event.
    update public.events e
    set visibility = p_visibility
    where e.id = v_target;
  else
    -- «Solo alcune persone». The rule of the trigger events_after_update_visibility is the
    -- only place that decides who is taken off a single time; it must see the final chosen
    -- people, but they can be chosen only once the event is «Solo alcune persone» (trigger
    -- event_viewers_before_insert). So:
    -- 1. the rides written for a single time are kept aside;
    -- 2. an event already «Solo alcune persone» goes through «Occupato» (the trigger removes
    --    the chosen people of today and takes off whoever is not involved otherwise), then
    --    becomes «Solo alcune persone» (the trigger again);
    -- 3. the final chosen people are added;
    -- 4. a ride of a single time taken off in 2 goes back only to a person chosen in 3: she
    --    sees the event in full, as before the change.
    -- The result is the rule of the trigger applied with the final chosen people.
    select array_agg(x) into v_saved
    from public.event_exceptions x
    where x.event_id = v_target
      and not x.is_cancelled
      and (x.escort_member_id is not null or x.pickup_member_id is not null);

    if v_event.visibility = 'selected' then
      update public.events e
      set visibility = 'busy'
      where e.id = v_target;
    end if;

    update public.events e
    set visibility = 'selected'
    where e.id = v_target;

    insert into public.event_viewers (event_id, member_id, household_id)
    select v_target, w, v_event.household_id
    from unnest(v_new_viewers) as w;

    if v_saved is not null then
      update public.event_exceptions x
      set
        escort_member_id = case
          when x.escort_member_id is null and s.escort_member_id = any (v_new_viewers) then s.escort_member_id
          else x.escort_member_id
        end,
        pickup_member_id = case
          when x.pickup_member_id is null and s.pickup_member_id = any (v_new_viewers) then s.pickup_member_id
          else x.pickup_member_id
        end
      from unnest(v_saved) as s
      where x.event_id = v_target
        and x.occurrence_date = s.occurrence_date
        and not x.is_cancelled
        and (
          (x.escort_member_id is null and s.escort_member_id = any (v_new_viewers))
          or (x.pickup_member_id is null and s.pickup_member_id = any (v_new_viewers))
        );
    end if;
  end if;

  return query
    select v_target, (v_open_start at time zone 'Europe/Rome')::date;
end;
$$;

comment on function public.update_event_visibility(uuid, date, public.event_visibility, uuid[]) is
  'Only the author changes who sees an event, whole or from one occurrence on, without touching its other values or exceptions (#825).';
