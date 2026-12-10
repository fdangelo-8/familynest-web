-- Issue #530 (DB-20 «Luoghi»): the events linked to a place.
--
-- 1. A trigger of the events, the same function for every role (as #288): the text «Dove»
--    of a linked event is always the name of its place, never the address.
-- 2. The imported events are never linked (also on event_external_links).
-- 3. private.split_event_series() copies the place to the new part of a series.
-- 4. create_event() and update_event() with the optional p_place_id at the end.
-- 5. list_place_events(), «Gli impegni qui».
--
-- Conventions (same as the events migrations of #86, #109, #288, #510, #692): every
-- function has `set search_path = ''` and fully qualified names; helpers and trigger
-- functions live in the schema private; the functions that write refuse every Data API
-- method other than POST (lesson of #112). Execute grants are in the
-- places_policies_and_grants migration.
--
-- Errors the app can tell apart (in addition to those of the events):
-- - 23503: the place does not exist or is of another household (same answer: nothing about
--   another household leaks);
-- - 23514: a place given to an imported event;
-- - 22023: list_place_events() without a place;
-- - 42501: list_place_events() without a session.
--
-- Privacy: the address of a place is never read by these functions. events.location, the
-- only text that goes to the external calendars (calendar_outbox), search_household(), the
-- notifications and the events shown as «Occupato», is the name of the place.

-- ===========================================================================
-- 1. events: the text «Dove» of a linked event (rules 1, 2 and 5 of the issue)
-- ===========================================================================
-- Before insert or update of place_id or location, every role:
-- - no place: nothing to do (a text written by hand stays as it is);
-- - an imported event (private.is_imported_event) is never linked: 23514;
-- - the place must be of the household of the event: 23503 otherwise, whether it exists or
--   not (checked here so that the error does not depend on the order of the checks);
-- - a new event with a place, or an event given another place: location = name of the
--   place (rule 1, written by the database whatever the caller sent);
-- - same place, but the write changes location into a text that is not the name of the
--   place: the event is no longer linked, place_id = null, and keeps the new text (rule 2,
--   «Usa così com'è», cc1-35). A null location unlinks too;
-- - otherwise location = name of the place (the name is unchanged, or a renamed place:
--   rule 3, places_after_update_name).
-- The location compared is already normalised (events_normalize, in the guard triggers
-- that fire before this one), as the name of the place.
--
-- Security definer (owner postgres): it reads the place for every role (service_role has
-- no usage on the schema private) and only the place named by the row, in the household of
-- the row. For the Data API roles the household of the row is already the caller's
-- (events_before_insert refuses any other with 42501; events_before_update never lets it
-- change). Named so that it fires after events_before_insert, events_before_update,
-- events_before_write_trusted and events_guard_imported (alphabetical order), and before
-- events_set_updated_at.
create or replace function private.events_link_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if new.place_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and private.is_imported_event(new.id) then
    raise exception 'an imported event is not linked to a place' using errcode = '23514';
  end if;

  select p.name into v_name
  from public.places p
  where p.id = new.place_id
    and p.household_id = new.household_id;

  if not found then
    raise exception 'place not found' using errcode = '23503';
  end if;

  if tg_op = 'INSERT' or new.place_id is distinct from old.place_id then
    new.location := v_name;
  elsif new.location is distinct from old.location and new.location is distinct from v_name then
    new.place_id := null;
  else
    new.location := v_name;
  end if;

  return new;
end;
$$;

create trigger events_place_link
  before insert or update of place_id, location on public.events
  for each row execute function private.events_link_place();

-- ===========================================================================
-- 2. An event becomes imported (the link of the synchronisation service): never with a
--    place (rule 5). The synchronisation creates its own events without a place, so this
--    never fires for it; it only keeps the rule true for every role. Security definer:
--    the link is written by the trusted roles, which have no usage on private helpers.
-- ===========================================================================
create or replace function private.event_external_links_imported_without_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.events e
    where e.id = new.event_id
      and e.place_id is not null
  ) then
    raise exception 'an imported event is not linked to a place' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger event_external_links_imported_without_place
  before insert or update of origin, event_id on public.event_external_links
  for each row
  when (new.origin = 'imported')
  execute function private.event_external_links_imported_without_place();

-- ===========================================================================
-- 3. «Tutti i prossimi» on an occurrence after the first one: the series is split in two
-- (same function as #510, same rules). The new part also keeps the place (place_id); its
-- text «Dove» is the name of the place, as for the old part. Security definer only
-- because the copy must keep the author.
-- ===========================================================================
create or replace function private.split_event_series(p_event_id uuid, p_day date)
returns uuid
language plpgsql
volatile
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
    remind_rides, unverified_fields, place_id
  )
  values (
    v_event.household_id, v_event.author_member_id, v_event.title, v_event.location, v_event.notes,
    v_start, v_end, v_event.visibility,
    v_event.escort_member_id, v_event.recurrence, v_event.recurrence_weekdays, v_event.recurrence_until,
    v_event.all_day, v_event.pickup_member_id, v_event.escort_undecided, v_event.pickup_undecided,
    v_event.reminder_minutes_before, v_event.remind_rides, v_event.unverified_fields, v_event.place_id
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
  set recurrence_until = p_day - 1
  where e.id = p_event_id;

  return v_new_id;
end;
$$;

-- ===========================================================================
-- 4a. RPC: a new event (new version of #692: the same twenty arguments, then p_place_id
-- with a default, so every call of today stays valid and behaves as before). The old
-- signature is dropped (two signatures would make the calls ambiguous).
-- - p_place_id: the place chosen in «Dove». The event is linked to it and its text «Dove»
--   is the name of the place (p_location is ignored). A place the caller does not see (of
--   another household, or deleted): 23503, nothing is created.
-- - The same request sent again (p_client_request_id) still returns the event already
--   created before anything else, as in #692.
-- Security invoker as before: RLS, triggers and constraints of the events apply.
-- ===========================================================================
drop function public.create_event(
  text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid,
  public.event_recurrence, smallint[], date, text,
  boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid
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
  p_client_request_id uuid default null,
  p_place_id uuid default null
)
returns uuid
language plpgsql
volatile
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

  return v_id;
end;
$$;

-- ===========================================================================
-- 4b. RPC: change a whole event, or a repeated event from one occurrence on (new version
-- of #510: the same twenty arguments and rules, then p_place_id with a default). The old
-- signature is dropped.
-- - p_place_id null: the link stays as it is; then the rule of the trigger applies: the
--   same text «Dove» (the name of the place) keeps the link, another text or null unlinks
--   the event (this is how the page unlinks it). Every call of today behaves as before.
-- - p_place_id given: the event (or, with «Tutti i prossimi», the new part) is linked to
--   that place and its text «Dove» is the name of the place (p_location is ignored). A
--   place the caller does not see: 23503 before anything is written.
-- - The split of a series («da qui in poi») copies the place to the new part
--   (split_event_series).
-- One occurrence alone (update_event_occurrence) does not change: the place of one time is
-- text in event_exceptions.location (question 4 of the issue).
-- ===========================================================================
drop function public.update_event(
  uuid, date, text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid,
  public.event_recurrence, smallint[], date, text,
  boolean, uuid, boolean, boolean, integer, boolean, uuid[]
);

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
  p_place_id uuid default null
)
returns table (id uuid, day date)
language plpgsql
volatile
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
    remind_rides = coalesce(p_remind_rides, false)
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

  return query
    select v_target, (v_new_start at time zone 'Europe/Rome')::date;
end;
$$;

-- ===========================================================================
-- 5. RPC: «Gli impegni qui» and «ci andate ogni mercoledì» (computer, Passo 12).
-- The events linked to a place that the caller sees in full, with their next occurrence:
-- - visibility: private.can_read_event(), the private twin of the policy events_select
--   (author, escort, pickup, participants, chosen people, or «Tutto il Nest»). The «Solo
--   io», «Occupato» and «Solo alcune persone» events of the others never appear, not even
--   masked;
-- - next_starts_at, next_ends_at: the first occurrence not removed (modified occurrences
--   with their own times and title) that is not over at the time of the call, within 366
--   days: an occurrence in progress counts as the next one. Events without one in that
--   window are left out (an event in the past without repetitions);
-- - ordered by next_starts_at, at most 20 rows.
-- A place of another household or that does not exist: 0 rows (no error that would reveal
-- that it exists). p_place_id null: 22023. No session: 42501.
-- Security definer because the occurrences need the exceptions of every event of the place;
-- every row is filtered by the household of the caller and by can_read_event(). It never
-- reads the address of the place.
-- ===========================================================================
create function public.list_place_events(p_place_id uuid)
returns table (
  event_id uuid,
  title text,
  next_starts_at timestamptz,
  next_ends_at timestamptz,
  all_day boolean,
  recurrence public.event_recurrence,
  recurrence_weekdays smallint[]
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
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  if p_place_id is null then
    raise exception 'a place is required' using errcode = '22023';
  end if;

  v_household_id := (select public.current_household_id());
  if v_household_id is null then
    return;
  end if;

  return query
    select e.id, coalesce(n.title, e.title), n.starts_at, n.ends_at, e.all_day, e.recurrence, e.recurrence_weekdays
    from public.places p
    join public.events e
      on e.place_id = p.id
     and e.household_id = p.household_id
    cross join lateral (
      select o.starts_at, o.ends_at, o.title
      from private.event_occurrences(
        e.id, e.starts_at, e.ends_at, e.recurrence, e.recurrence_weekdays, e.recurrence_until,
        now(), now() + interval '366 days', e.all_day
      ) o
      order by o.starts_at
      limit 1
    ) n
    where p.id = p_place_id
      and p.household_id = v_household_id
      and private.can_read_event(e.id)
    order by n.starts_at, e.id
    limit 20;
end;
$$;
