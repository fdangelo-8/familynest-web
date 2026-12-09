-- Issue #692 (DB-24, for F7b #691): create_event() with the optional p_client_request_id.
--
-- The same nineteen arguments of DB-1 (#510), then p_client_request_id with a default, so
-- every call of today stays valid and behaves as before. The old signature is dropped
-- (two signatures would make the calls ambiguous).
--
-- p_client_request_id (uuid made on the phone for one queued event):
-- - null: as before, a new event every time;
-- - an event of the caller (same author, so same household) already has it: its id is
--   returned and nothing is written (no event, no people, no notification), whatever the
--   other arguments say;
-- - otherwise the event is created with it. Two calls at the same time with the same
--   value: the unique index (author, client_request_id) lets one insert win, the other
--   one waits for it and returns the same id.
-- The lookup only reads the events of the caller (author = caller, under RLS): the value
-- of another person or another household is never found and never revealed.
--
-- Security invoker as before: RLS, triggers and constraints of the events apply.

drop function public.create_event(
  text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid,
  public.event_recurrence, smallint[], date, text,
  boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[]
);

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
  p_client_request_id uuid default null
)
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
  v_member_id uuid;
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

  insert into public.events (
    title, location, notes, starts_at, ends_at, visibility, escort_member_id,
    recurrence, recurrence_weekdays, recurrence_until,
    all_day, pickup_member_id, escort_undecided, pickup_undecided, reminder_minutes_before,
    remind_rides, unverified_fields, client_request_id
  )
  values (
    p_title, p_location, p_notes, p_starts_at, p_ends_at, p_visibility, p_escort_member_id,
    p_recurrence, p_recurrence_weekdays, p_recurrence_until,
    coalesce(p_all_day, false), p_pickup_member_id, coalesce(p_escort_undecided, false),
    coalesce(p_pickup_undecided, false), p_reminder_minutes_before, coalesce(p_remind_rides, false),
    coalesce(p_unverified_fields, array[]::public.event_field[]), p_client_request_id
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

  return v_id;
end;
$$;
