-- Issue #531 (DB-21 «Aiutanti», points 3 and 6): the private functions of the helpers, the
-- triggers that keep the ways of the events coherent with DB-1 and DB-12, «Tutti i prossimi»
-- and the notifications of the helpers.
--
-- 1. The link: private.helper_new_link() (the token is made here by the database and leaves
--    it only as the result of a function of the adults), private.helper_open_token() (the
--    token of the open link of a helper, read without writing), private.helper_link_of_token()
--    (the state of the link of a token: active, closed, revoked; no row = unknown).
-- 2. The expiry: private.helper_last_valid_day(), private.helper_expires_at() (the rules of
--    the requirement, file §2; the only place where a duration becomes an expiry).
-- 3. ONE rule for «occurrence entrusted to this helper», used by get_helper_page() and by
--    respond_helper_occurrence() (LEZIONI: one source): private.helper_assigned_occurrences().
--    It reads the occurrences through private.event_occurrences() (DB-10, DB-12): removed
--    occurrences and school days skipped are not there, and the ways carry the effective
--    values (the person on turn, the person chosen for that time, «Da decidere»). An
--    occurrence is entrusted when the event belongs to the household of the helper, is «Tutto
--    il Nest», is not imported, has a row of event_helpers of that helper for that way, and
--    on that occurrence nobody and no «Da decidere» is on the way. The window is from now to
--    00:00 Europe/Rome of the seventh day after today. It never reads the session of the
--    caller, places, occasions, reusable lists, rotations (except through the effective
--    values) or the data of DB-10.
-- 4. Coherence with DB-1 and DB-12 (point 3 of the issue), triggers as the owner:
--    - a person or «Da decidere» written on a way of the series (create_event(),
--      update_event(), set_event_ride(), a direct update), or the event no longer «Tutto il
--      Nest»: the row of event_helpers of that way (of every way) goes;
--    - «A turno» saved on a way (set_event_ride(), the triggers of DB-12): the row of that
--      way goes;
--    - the event linked as imported: its rows go.
--    A choice made for one time only (event_exceptions) leaves the helper on the series: on
--    that occurrence the helper is simply not entrusted (rule 3).
-- 5. «Tutti i prossimi» (private.split_event_series()): the new part keeps the helpers of
--    the series; the answers and the unread notifications of its occurrences follow it.
--    «Metti in calendario» (apply_typical_week(), DB-10) does NOT copy the helpers to the
--    series of the next school year (decision taken, modifiable by Francesco).
-- 6. Notifications: helper_accepted, helper_declined (visible while the recipient sees the
--    event in full and the occurrence exists), helper_expiring, helper_link_requested
--    (visible while the helper exists: they go with him by the cascade). Pushed at once with
--    «Subito quelle per me»; the push carries the name of the helper and, for an answer, the
--    title and place of an event «Tutto il Nest» (rules of DB-2, «Nascondi il contenuto»
--    empties them); never the names of the children, never a token.
--
-- Every function: `set search_path = ''`, fully qualified names. No new function is
-- executable by an API role (revoked here at once; nothing is granted in the policies
-- migration). The ones replaced with `create or replace` keep signature and privileges.

-- ===========================================================================
-- 1. The link
-- ===========================================================================

-- A new open link for a helper: 256 random bits from the database (default of the column).
-- Returns the token. The caller has closed the previous open link (one open link per
-- helper) and holds the row of the helper. p_client_request_id: the request of the adult
-- that opened it (regenerate_helper_link(), renew_helper_access()), or null.
create or replace function private.helper_new_link(
  p_household_id uuid,
  p_helper_id uuid,
  p_client_request_id uuid default null
)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_token text;
begin
  insert into private.helper_links (household_id, helper_id, client_request_id)
  values (p_household_id, p_helper_id, p_client_request_id)
  returning token into v_token;

  return v_token;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- The token of the open link of a helper while the helper is not expired; null otherwise.
-- Reads only: «Manda di nuovo il link» never changes the link the helper already has.
create or replace function private.helper_open_token(p_household_id uuid, p_helper_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select l.token
  from private.helper_links l
  join public.household_helpers h
    on h.id = l.helper_id
   and h.household_id = l.household_id
  where l.household_id = p_household_id
    and l.helper_id = p_helper_id
    and l.closed_at is null
    and now() < h.expires_at;
$$;

-- The link of a token and its state, or no row (unknown: malformed, never existed, removed
-- by the job). Never reads the session of the caller.
-- - revoked: closed by a revocation (its helper is gone);
-- - unknown: no helper any more and not revoked (only until the job removes it);
-- - closed:  closed by a renewal or a new link, or open with the helper expired;
-- - active:  open, helper existing, now() < expires_at.
create or replace function private.helper_link_of_token(p_token text)
returns table (
  link_id uuid,
  household_id uuid,
  helper_id uuid,
  status text,
  relay_requested_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  select
    l.id,
    l.household_id,
    h.id,
    case
      when l.closed_reason = 'revoked' then 'revoked'
      when h.id is null then 'unknown'
      when l.closed_at is not null then 'closed'
      when now() >= h.expires_at then 'closed'
      else 'active'
    end,
    l.relay_requested_at
  from private.helper_links l
  left join public.household_helpers h
    on h.id = l.helper_id
   and h.household_id = l.household_id
  where p_token ~ '^[0-9a-f]{64}$'
    and l.token = p_token;
$$;

-- ===========================================================================
-- 2. The expiry
-- ===========================================================================

-- The last day the link works (Europe/Rome): the day before expires_at.
create or replace function private.helper_last_valid_day(p_expires_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_expires_at at time zone 'Europe/Rome')::date - 1;
$$;

-- expires_at for a duration counted from the day p_from (file §2): 00:00 Europe/Rome of the
-- day after the last valid day. one_month / three_months: the same day 1 or 3 months later
-- (the last day of the month when that day does not exist: 31/01 + 1 month = 28/02, or
-- 29/02); until_june: 30/06 of the same year before that day, of the next year from that day
-- on. Null for a null argument.
create or replace function private.helper_expires_at(p_from date, p_duration public.helper_access_duration)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (
    case p_duration
      when 'one_month' then (p_from + interval '1 month')::date
      when 'three_months' then (p_from + interval '3 months')::date
      when 'until_june' then
        case
          when p_from < make_date(extract(year from p_from)::integer, 6, 30)
            then make_date(extract(year from p_from)::integer, 6, 30)
          else make_date(extract(year from p_from)::integer + 1, 6, 30)
        end
    end
    + 1
  )::timestamp at time zone 'Europe/Rome';
$$;

-- ===========================================================================
-- 3. The occurrences entrusted to a helper (the one rule)
-- ===========================================================================

-- The occurrences entrusted to p_helper_id from now to 00:00 Europe/Rome of the seventh day
-- after today (only those of p_event_id when given), with the values of the occurrence (a
-- changed occurrence has its own title, place and times). Nothing when the helper does not
-- exist or is expired. Rows in order of start.
create or replace function private.helper_assigned_occurrences(p_helper_id uuid, p_event_id uuid default null)
returns table (
  event_id uuid,
  occurrence_date date,
  ride_leg public.ride_leg,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  all_day boolean,
  location text
)
language sql
stable
set search_path = ''
as $$
  select
    e.id,
    o.occurrence_date,
    a.ride_leg,
    case when o.is_modified then o.title else e.title end,
    o.starts_at,
    o.ends_at,
    e.all_day,
    case when o.is_modified then o.location else e.location end
  from public.household_helpers h
  join public.event_helpers a
    on a.helper_id = h.id
   and a.household_id = h.household_id
  join public.events e
    on e.id = a.event_id
   and e.household_id = h.household_id
  cross join lateral private.event_occurrences(
    e.id,
    e.starts_at,
    e.ends_at,
    e.recurrence,
    e.recurrence_weekdays,
    e.recurrence_until,
    now(),
    (((now() at time zone 'Europe/Rome')::date + 7)::timestamp at time zone 'Europe/Rome'),
    e.all_day
  ) o
  where h.id = p_helper_id
    and now() < h.expires_at
    and (p_event_id is null or e.id = p_event_id)
    and e.visibility = 'household'
    and not exists (
      select 1
      from public.event_external_links l
      where l.event_id = e.id
        and l.origin = 'imported'
    )
    and case a.ride_leg
      when 'escort' then o.escort_member_id is null and not coalesce(o.escort_undecided, false)
      else o.pickup_member_id is null and not coalesce(o.pickup_undecided, false)
    end
  order by o.starts_at, e.id, a.ride_leg;
$$;

-- ===========================================================================
-- 4. Coherence with DB-1 and DB-12: the triggers
-- ===========================================================================

-- After an update of an event: no longer «Tutto il Nest» → no helper; a person or «Da
-- decidere» on a way of the series → no helper on that way. Owner (the API roles cannot
-- write event_helpers).
create or replace function private.events_drop_helpers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visibility <> 'household' then
    delete from public.event_helpers a
    where a.event_id = new.id;
    return null;
  end if;

  delete from public.event_helpers a
  where a.event_id = new.id
    and (
      (a.ride_leg = 'escort' and (new.escort_member_id is not null or new.escort_undecided))
      or (a.ride_leg = 'pickup' and (new.pickup_member_id is not null or new.pickup_undecided))
    );
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger events_drop_helpers
  after update on public.events
  for each row
  when (
    new.visibility <> 'household'
    or new.escort_member_id is not null
    or new.escort_undecided
    or new.pickup_member_id is not null
    or new.pickup_undecided
  )
  execute function private.events_drop_helpers();

-- After «A turno» is saved on a way: no helper on that way.
create or replace function private.event_ride_rotations_drop_helpers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.event_helpers a
  where a.event_id = new.event_id
    and a.ride_leg = new.leg;
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger event_ride_rotations_drop_helpers
  after insert on public.event_ride_rotations
  for each row execute function private.event_ride_rotations_drop_helpers();

-- After an event is linked as imported: no helper (an imported event changes only on its
-- calendar).
create or replace function private.event_external_links_drop_helpers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.event_helpers a
  where a.event_id = new.event_id;
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger event_external_links_drop_helpers
  after insert or update of origin, event_id on public.event_external_links
  for each row
  when (new.origin = 'imported')
  execute function private.event_external_links_drop_helpers();

-- ===========================================================================
-- 5. «Tutti i prossimi»: the helpers stay on the new part
-- ===========================================================================

-- Same function as the ride_rotations_functions_and_triggers migration (DB-12), plus: the
-- new part gets the helpers of the series (same ways), and the answers and the unread
-- answers notified of its occurrences follow it. The old part keeps its helpers (it ends
-- the day before).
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

  -- DB-21: the helpers of the series, on the same ways.
  insert into public.event_helpers (event_id, ride_leg, helper_id, household_id)
  select v_new_id, a.ride_leg, a.helper_id, a.household_id
  from public.event_helpers a
  where a.event_id = p_event_id;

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

  -- DB-21: the answers of the helpers on the occurrences of the new part, and their unread
  -- notifications, follow it.
  update public.helper_responses r
  set event_id = v_new_id
  where r.event_id = p_event_id
    and r.occurrence_date >= p_day;

  update public.notifications n
  set event_id = v_new_id
  where n.event_id = p_event_id
    and n.kind in ('helper_accepted', 'helper_declined')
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
-- 6. Notifications of the helpers
-- ===========================================================================

-- Same function as the ride_rotations_functions_and_triggers migration (DB-12), plus the four
-- kinds of DB-21: an answer of a helper like ride_request (only while the recipient sees the
-- event in full and the occurrence exists); helper_expiring and helper_link_requested always
-- (they go with the helper by the cascade).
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
        -- DB-21: as ride_request.
        when 'helper_accepted' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        when 'helper_declined' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        -- DB-21: while the helper exists (cascade).
        when 'helper_expiring' then true
        when 'helper_link_requested' then true
        else false
      end
  );
$$;

-- Same function as the ride_rotations_functions_and_triggers migration (DB-12), plus the four
-- kinds of DB-21 among the notifications pushed at once with «Subito quelle per me» (quiet
-- hours as every other).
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
        'ride_assigned', 'helper_accepted', 'helper_declined', 'helper_expiring', 'helper_link_requested'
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

-- Same function as the ride_rotations_functions_and_triggers migration (DB-12), plus the four
-- kinds of DB-21: person_name is the name of the helper; for an answer, the moment of the way
-- (the end for «Lo riprende») and, only for an event «Tutto il Nest», title and place of the
-- occurrence. Never the names of the children, never a token. «Nascondi il contenuto» empties
-- them as for every other.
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
        when 'helper_accepted' then case when n.ride_leg = 'pickup' then o.ends_at else o.starts_at end
        when 'helper_declined' then case when n.ride_leg = 'pickup' then o.ends_at else o.starts_at end
      end as happens_at,
      case
        when n.kind = 'todo_assigned' then t.title
        when n.kind = 'deadline_reminder' then dl.title
        when n.kind = 'event_time_changed' and e.visibility = 'household' then coalesce(x.title, e.title)
        when n.kind in (
               'event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder',
               'ride_assigned', 'helper_accepted', 'helper_declined'
             )
             and e.visibility = 'household' then o.title
        when n.kind = 'occasion_reminder' then occ.title
      end as title,
      case
        when n.kind = 'event_time_changed' and e.visibility = 'household' then
          case when x.event_id is not null then x.location else e.location end
        when n.kind in (
               'event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder',
               'ride_assigned', 'helper_accepted', 'helper_declined'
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
        -- DB-21: the name of the helper.
        when n.kind in ('helper_accepted', 'helper_declined', 'helper_expiring', 'helper_link_requested')
          then hh.name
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
      'event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder', 'ride_assigned',
      'helper_accepted', 'helper_declined'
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
    left join public.household_helpers hh on hh.id = n.helper_id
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
-- Privileges of the new functions: nobody of the API (the policies migration grants nothing
-- to them). The functions replaced above keep theirs.
-- ===========================================================================
revoke execute on function private.helper_new_link(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.helper_open_token(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.helper_link_of_token(text) from public, anon, authenticated, service_role;
revoke execute on function private.helper_last_valid_day(timestamptz) from public, anon, authenticated, service_role;
revoke execute on function private.helper_expires_at(date, public.helper_access_duration)
  from public, anon, authenticated, service_role;
revoke execute on function private.helper_assigned_occurrences(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.events_drop_helpers() from public, anon, authenticated, service_role;
revoke execute on function private.event_ride_rotations_drop_helpers() from public, anon, authenticated, service_role;
revoke execute on function private.event_external_links_drop_helpers() from public, anon, authenticated, service_role;
