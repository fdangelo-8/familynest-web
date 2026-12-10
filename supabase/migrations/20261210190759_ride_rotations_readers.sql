-- Issue #522 (DB-12 «Turni», R3, R4, R6, R9): every reader of the events uses the effective
-- «Lo porta» and «Lo riprende» of the occurrence (private.event_occurrences(), engine
-- migration), and the people of a rotation are «involved» in the whole series.
--
-- Who sees in full (R3): the people of a rotation see the event in full for the whole series,
-- like the escort and the pickup (private.can_read_event(), private.event_open_to_member(),
-- private.household_event_rows_for_member(), the policies of the events in the policies
-- migration, the checks of the changed occurrences). As busy they count only on the
-- occurrences that are theirs: the rows carry the effective escort and pickup, and
-- private.event_row_people(), «Liberi insieme», the overlapping events and the conflicts
-- read those.
--
-- Changed here (same signatures, `create or replace` keeps the privileges, except
-- get_event_occurrence(): two columns more, dropped and created again, grants in the
-- policies migration):
-- - private.is_ride_rotation_member(): new, for the policies of the events;
-- - private.can_read_event(), private.event_open_to_member(): the people of a rotation;
-- - private.household_event_rows_for_member(): the people of a rotation are involved; the
--   rides of every row are the effective ones. It feeds list_calendar_events(),
--   list_household_events_with_source(), find_event_conflicts(), list_event_overlaps(),
--   search_household() (filter by person, answer 81), «Liberi insieme», the morning digest
--   and the overlaps of the evening;
-- - get_event_occurrence(): effective values, plus escort_mode and pickup_mode at the end;
-- - private.notifications_ride_reminders(), private.notifications_reusable_list_reminders():
--   effective values;
-- - private.notifications_event_reminders(): answer 11, the reminder also goes to who takes and
--   who picks up that occurrence (adults with an account);
-- - private.notification_is_visible(), private.push_schedule(), private.push_content():
--   ride_assigned (visible only to who sees the event in full and while the occurrence
--   exists; pushed at once like ride_request, quiet hours and «Nascondi il contenuto»
--   respected; the text composed when it is read);
-- - private.event_exceptions_normalize(): a way with a value never follows the series; a
--   removed occurrence follows nothing; the people of a rotation already see the event;
-- - public.update_event_occurrence(): R4 (*_from_series);
-- - private.split_event_series(): «Tutti i prossimi» copies the rotations to the new part,
--   with the order turned so that its first occurrence goes to whoever had it;
-- - private.events_after_update_visibility(): the people of a rotation still see the event;
-- - private.event_exceptions_queue_sent_update(): a change of the rides only never goes to
--   the linked calendars (calendar_outbox).

-- ===========================================================================
-- Who sees in full
-- ===========================================================================

-- True when the caller is one of the people of a rotation of the event (any way).
create or replace function private.is_ride_rotation_member(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.event_ride_rotation_members r
    join public.household_members m on m.id = r.member_id
    where r.event_id = p_event_id
      and m.user_id = (select auth.uid())
  );
$$;

-- Same function as the events_2 functions migration, plus the people of a rotation.
create or replace function private.can_read_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    join public.household_members me
      on me.household_id = e.household_id
     and me.user_id = (select auth.uid())
    where e.id = p_event_id
      and (
        e.visibility = 'household'
        or e.author_member_id = me.id
        or e.escort_member_id = me.id
        or e.pickup_member_id = me.id
        or exists (
          select 1
          from public.event_members em
          where em.event_id = e.id
            and em.member_id = me.id
        )
        or (
          e.visibility = 'selected'
          and exists (
            select 1
            from public.event_viewers v
            where v.event_id = e.id
              and v.member_id = me.id
          )
        )
        or exists (
          select 1
          from public.event_ride_rotation_members r
          where r.event_id = e.id
            and r.member_id = me.id
        )
      )
  );
$$;

-- Same function as the notifications_2 functions migration, plus the people of a rotation.
create or replace function private.event_open_to_member(p_event_id uuid, p_member_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.events e
    join public.household_members m
      on m.id = p_member_id
     and m.household_id = e.household_id
    where e.id = p_event_id
      and (
        e.visibility = 'household'
        or e.author_member_id = m.id
        or e.escort_member_id = m.id
        or e.pickup_member_id = m.id
        or exists (
          select 1
          from public.event_members em
          where em.event_id = e.id
            and em.member_id = m.id
        )
        or (
          e.visibility = 'selected'
          and exists (
            select 1
            from public.event_viewers v
            where v.event_id = e.id
              and v.member_id = m.id
          )
        )
        or exists (
          select 1
          from public.event_ride_rotation_members r
          where r.event_id = e.id
            and r.member_id = m.id
        )
      )
  );
$$;

-- ===========================================================================
-- The rows of the calendar as one member sees it
-- ===========================================================================

-- Same function as the events_2 functions migration, same arguments, rows, order and
-- columns, with two changes: the people of a rotation are involved; escort_member_id,
-- pickup_member_id, escort_undecided and pickup_undecided are the effective values of the
-- occurrence (still null on a masked row).
create or replace function private.household_event_rows_for_member(
  p_member_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  event_id uuid,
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
  recurrence public.event_recurrence,
  recurrence_weekdays smallint[],
  series_starts_at timestamptz,
  source_provider public.calendar_provider,
  is_imported boolean,
  counts_for_free_time boolean,
  occurrence_date date,
  all_day boolean,
  pickup_member_id uuid,
  escort_undecided boolean,
  pickup_undecided boolean,
  reminder_minutes_before integer,
  remind_rides boolean,
  unverified_fields public.event_field[],
  viewer_ids uuid[]
)
language sql
stable
set search_path = ''
as $$
  with me as (
    select m.id as member_id, m.household_id
    from public.household_members m
    where m.id = p_member_id
  ),
  candidates as (
    select
      e.*,
      (
        e.author_member_id is not distinct from me.member_id
        or e.escort_member_id is not distinct from me.member_id
        or e.pickup_member_id is not distinct from me.member_id
        or exists (
          select 1
          from public.event_members em
          where em.event_id = e.id
            and em.member_id = me.member_id
        )
        or (
          e.visibility = 'selected'
          and exists (
            select 1
            from public.event_viewers v
            where v.event_id = e.id
              and v.member_id = me.member_id
          )
        )
        -- DB-12: the people of a rotation, for the whole series.
        or exists (
          select 1
          from public.event_ride_rotation_members r
          where r.event_id = e.id
            and r.member_id = me.member_id
        )
      ) as involved,
      src.provider as import_provider,
      src.counts as import_counts
    from me
    join public.events e on e.household_id = me.household_id
    left join lateral (
      select
        a.provider,
        (c.counts_for_free_time and l.is_busy_on_provider) as counts
      from public.event_external_links l
      join public.external_calendars c on c.id = l.calendar_id
      join public.calendar_accounts a on a.id = c.account_id
      where l.event_id = e.id
        and l.origin = 'imported'
    ) src on true
    where (
        e.starts_at < p_to
        and (
          (e.recurrence = 'none' and e.ends_at > p_from)
          or (
            e.recurrence <> 'none'
            and (
              e.recurrence_until is null
              or e.recurrence_until >= (p_from at time zone 'Europe/Rome')::date - 8
            )
          )
        )
      )
      -- An occurrence moved into the period from far away.
      or exists (
        select 1
        from public.event_exceptions x
        where x.event_id = e.id
          and not x.is_cancelled
          and x.starts_at < p_to
          and x.ends_at > p_from
      )
  ),
  visible as (
    select
      c.*,
      -- Fail closed: anything not provably involved is treated as not involved.
      (c.visibility <> 'household' and not coalesce(c.involved, false)) as masked
    from candidates c
    where coalesce(c.involved, false) or c.visibility <> 'private'
  ),
  occurrences as (
    select
      v.*,
      o.occurrence_date,
      o.occurrence_start,
      o.occurrence_end,
      o.is_modified,
      o.occurrence_title,
      o.occurrence_location,
      o.occurrence_escort_member_id,
      o.occurrence_pickup_member_id,
      o.occurrence_escort_undecided,
      o.occurrence_pickup_undecided
    from visible v
    cross join lateral private.event_occurrences(
      v.id,
      v.starts_at,
      v.ends_at,
      v.recurrence,
      v.recurrence_weekdays,
      v.recurrence_until,
      p_from,
      p_to,
      v.all_day
    ) as o (
      occurrence_date,
      occurrence_start,
      occurrence_end,
      is_modified,
      occurrence_title,
      occurrence_location,
      occurrence_notes,
      occurrence_escort_member_id,
      occurrence_pickup_member_id,
      occurrence_escort_undecided,
      occurrence_pickup_undecided
    )
  )
  select
    o.id,
    case when o.masked then null else o.id end,
    o.occurrence_start,
    o.occurrence_end,
    case when o.masked and o.visibility = 'selected' then 'busy'::public.event_visibility else o.visibility end,
    o.author_member_id,
    o.masked,
    case
      when o.masked then null
      when o.is_modified then o.occurrence_title
      else o.title
    end,
    case
      when o.masked then null
      when o.is_modified then o.occurrence_location
      else o.location
    end,
    -- DB-12: the effective values of the occurrence (engine migration).
    case when o.masked then null else o.occurrence_escort_member_id end,
    case
      when o.masked then null
      else coalesce(
        (
          select array_agg(em.member_id order by m.created_at, m.id)
          from public.event_members em
          join public.household_members m on m.id = em.member_id
          where em.event_id = o.id
        ),
        array[]::uuid[]
      )
    end,
    case when o.masked then null else o.recurrence end,
    case when o.masked then null else o.recurrence_weekdays end,
    case when o.masked then null else o.starts_at end,
    -- Fail closed: the provider only to the author, never on a masked row.
    case
      when not o.masked and o.author_member_id is not distinct from p_member_id then o.import_provider
    end,
    case when o.masked then null else o.import_provider is not null end,
    coalesce(o.import_counts, true) and not o.all_day,
    o.occurrence_date,
    o.all_day,
    case when o.masked then null else o.occurrence_pickup_member_id end,
    case when o.masked then null else o.occurrence_escort_undecided end,
    case when o.masked then null else o.occurrence_pickup_undecided end,
    case when o.masked then null else o.reminder_minutes_before end,
    case when o.masked then null else o.remind_rides end,
    case when o.masked then null else o.unverified_fields end,
    -- Fail closed: the chosen people only to the author, never on a masked row.
    case
      when not o.masked and o.author_member_id is not distinct from p_member_id then coalesce(
        (
          select array_agg(v.member_id order by m.created_at, m.id)
          from public.event_viewers v
          join public.household_members m on m.id = v.member_id
          where v.event_id = o.id
        ),
        array[]::uuid[]
      )
    end
  from occurrences o
  where o.occurrence_start < p_to
    and o.occurrence_end > p_from
  order by o.occurrence_start, o.occurrence_end, o.id;
$$;

-- ===========================================================================
-- get_event_occurrence(): effective values and the two modes
-- ===========================================================================

drop function public.get_event_occurrence(uuid, date);

-- Same function as the school_calendar_events_functions migration (DB-10), with the
-- effective «Lo porta» and «Lo riprende» of the occurrence and, at the end, escort_mode and
-- pickup_mode: how the way is chosen in the series (tu1-01: «Laura, questa settimana» with
-- rotation, «Marco, sempre» with same_person); null when the way of the series is empty.
-- The function returns only events the caller sees in full (RLS of events).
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
  skip_school_days_off boolean,
  escort_mode public.ride_mode,
  pickup_mode public.ride_mode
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
      -- DB-12: the effective values of the occurrence.
      v_occurrence.escort_member_id::uuid,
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
      v_occurrence.pickup_member_id::uuid,
      v_occurrence.escort_undecided::boolean,
      v_occurrence.pickup_undecided::boolean,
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
      v_event.skip_school_days_off,
      (select s.mode from private.event_series_ride(v_event.id, v_occurrence.occurrence_date::date, 'escort') s),
      (select s.mode from private.event_series_ride(v_event.id, v_occurrence.occurrence_date::date, 'pickup') s);
end;
$$;

-- ===========================================================================
-- Notifications
-- ===========================================================================

-- Same function as the notifications_2_part_2 functions migration, with the effective
-- «Lo porta» and «Lo riprende» of every occurrence (CA-23: the person on turn, or the one
-- chosen for that time).
create or replace function private.notifications_ride_reminders(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_created integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  with occ as (
    select
      e.id as event_id,
      e.household_id,
      o.occurrence_date,
      o.starts_at,
      o.ends_at,
      o.escort_member_id,
      o.pickup_member_id
    from public.events e
    cross join lateral private.event_occurrences(
      e.id,
      e.starts_at,
      e.ends_at,
      e.recurrence,
      e.recurrence_weekdays,
      e.recurrence_until,
      p_at - interval '1 hour',
      p_at + interval '2 days',
      e.all_day
    ) o
    where e.remind_rides
      and (p_household_id is null or e.household_id = p_household_id)
  ),
  legs as (
    select c.event_id, c.household_id, c.occurrence_date, c.starts_at, 'escort'::public.ride_leg as leg,
           c.escort_member_id as member_id, c.starts_at as moment, false as same_person
    from occ c
    where c.escort_member_id is not null
    union all
    select c.event_id, c.household_id, c.occurrence_date, c.starts_at, 'pickup'::public.ride_leg,
           c.pickup_member_id, c.ends_at, c.pickup_member_id is not distinct from c.escort_member_id
    from occ c
    where c.pickup_member_id is not null
  ),
  due as (
    select l.*, 1::smallint as days_before,
           ((((l.starts_at at time zone 'Europe/Rome')::date - 1) + time '20:00') at time zone 'Europe/Rome') as fire_at
    from legs l
    where not l.same_person
    union all
    select l.*, 0::smallint, l.moment - interval '1 hour'
    from legs l
  )
  insert into public.notifications (
    household_id, recipient_member_id, kind, event_id, occurrence_date, ride_leg, days_before, created_at
  )
  select d.household_id, d.member_id, 'ride_reminder', d.event_id, d.occurrence_date, d.leg, d.days_before, p_at
  from due d
  where d.fire_at <= p_at
    and d.fire_at > p_at - interval '15 minutes'
    and d.moment > p_at
    and private.notification_recipient_wants(d.member_id, 'rides')
    and private.event_open_to_member(d.event_id, d.member_id)
  order by d.household_id, d.event_id, d.occurrence_date, d.member_id, d.leg, d.days_before
  on conflict do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;

-- Same function as the reusable_lists_notifications_functions migration (DB-13), with the
-- effective «Lo porta» of the occurrence.
create or replace function private.notifications_reusable_list_reminders(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_created integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  with occ as (
    select
      el.household_id,
      el.event_id,
      el.list_id,
      o.occurrence_date,
      o.escort_member_id,
      (((o.starts_at at time zone 'Europe/Rome')::date - 1) + time '20:00') at time zone 'Europe/Rome' as fire_at
    from public.event_reusable_lists el
    join public.events e
      on e.id = el.event_id
     and e.household_id = el.household_id
    cross join lateral private.event_occurrences(
      e.id,
      e.starts_at,
      e.ends_at,
      e.recurrence,
      e.recurrence_weekdays,
      e.recurrence_until,
      p_at,
      p_at + interval '2 days',
      e.all_day
    ) o
    where (p_household_id is null or el.household_id = p_household_id)
      and o.starts_at > p_at
      and exists (
        select 1
        from public.reusable_list_items i
        where i.list_id = el.list_id
      )
      and not exists (
        select 1
        from public.reusable_list_uses u
        where u.list_id = el.list_id
          and u.event_id = el.event_id
          and u.occurrence_date = o.occurrence_date
          and u.finished_on is not null
      )
  ),
  due as (
    select c.*
    from occ c
    where c.fire_at <= p_at
      and c.fire_at > p_at - interval '15 minutes'
  ),
  recipients as (
    -- Who takes, when an adult with an account.
    select d.household_id, d.event_id, d.list_id, d.occurrence_date, m.id as member_id
    from due d
    join public.household_members m
      on m.id = d.escort_member_id
     and m.household_id = d.household_id
     and m.kind = 'adult'
     and m.user_id is not null
    union
    -- Otherwise every adult with an account (the event must be open to him, below).
    select d.household_id, d.event_id, d.list_id, d.occurrence_date, m.id
    from due d
    join public.household_members m
      on m.household_id = d.household_id
     and m.kind = 'adult'
     and m.user_id is not null
    where not exists (
      select 1
      from public.household_members x
      where x.id = d.escort_member_id
        and x.household_id = d.household_id
        and x.kind = 'adult'
        and x.user_id is not null
    )
  )
  insert into public.notifications (
    household_id, recipient_member_id, kind, event_id, occurrence_date, reusable_list_id, created_at
  )
  select r.household_id, r.member_id, 'reusable_list_reminder', r.event_id, r.occurrence_date, r.list_id, p_at
  from recipients r
  where private.notification_recipient_wants(r.member_id, 'event_reminders')
    and private.event_open_to_member(r.event_id, r.member_id)
  order by r.household_id, r.event_id, r.occurrence_date, r.member_id
  on conflict do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;

-- Same function as the notifications_2_part_2 functions migration, plus answer 11: the
-- reminder of an event goes to who created it and its people (as before) and to who takes
-- and who picks up THAT occurrence (effective values: the person on turn, or the one chosen
-- for that time), when adults with an account.
create or replace function private.notifications_event_reminders(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_created integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  insert into public.notifications (household_id, recipient_member_id, kind, event_id, occurrence_date, created_at)
  select distinct e.household_id, r.member_id, 'event_reminder'::public.notification_kind, e.id, o.occurrence_date, p_at
  from public.events e
  cross join lateral private.event_occurrences(
    e.id,
    e.starts_at,
    e.ends_at,
    e.recurrence,
    e.recurrence_weekdays,
    e.recurrence_until,
    p_at,
    p_at + make_interval(mins => e.reminder_minutes_before) + interval '1 minute',
    e.all_day
  ) o
  cross join lateral (
    select em.member_id
    from public.event_members em
    join public.household_members m
      on m.id = em.member_id
     and m.kind = 'adult'
     and m.user_id is not null
    where em.event_id = e.id
    union
    select a.id
    from public.household_members a
    where a.id = e.author_member_id
      and a.kind = 'adult'
      and a.user_id is not null
      and not exists (
        select 1
        from public.event_members em
        join public.household_members m
          on m.id = em.member_id
         and m.kind = 'adult'
         and m.user_id is not null
        where em.event_id = e.id
      )
    union
    -- DB-12 (answer 11): who takes and who picks up this occurrence.
    select d.id
    from public.household_members d
    where d.id in (o.escort_member_id, o.pickup_member_id)
      and d.household_id = e.household_id
      and d.kind = 'adult'
      and d.user_id is not null
  ) r
  where e.reminder_minutes_before is not null
    and (p_household_id is null or e.household_id = p_household_id)
    and (
      (e.recurrence = 'none' and e.starts_at > p_at)
      or (e.recurrence <> 'none' and (e.recurrence_until is null or e.recurrence_until >= (p_at at time zone 'Europe/Rome')::date - 8))
      or exists (
        select 1 from public.event_exceptions x
        where x.event_id = e.id and not x.is_cancelled and x.starts_at > p_at
      )
    )
    and o.starts_at > p_at
    and o.starts_at - make_interval(mins => e.reminder_minutes_before) <= p_at
    and o.starts_at - make_interval(mins => e.reminder_minutes_before) > p_at - interval '15 minutes'
    and private.notification_recipient_wants(r.member_id, 'event_reminders')
    and private.event_open_to_member(e.id, r.member_id)
  on conflict do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;
