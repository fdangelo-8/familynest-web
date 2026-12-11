-- Issue #515 (DB-6, requirement #460 part B, «Avvisa chi è di turno»): the reminder «Cibo di
-- Biscotto: tocca a te, alle 19:00» and the jobs of the things of every day.
--
-- 1. private.notifications_recurring_todo_turns(): every five minutes, idempotent. At the
--    time of a thing with «Avvisa chi è di turno» on a day of its repetition (Mattina 08:00,
--    Sera 19:00, «Alle» its time; in the 15 minutes up to p_at, as the other reminders), when
--    the thing is not done yet that day. Recipients, always only adults with an account with
--    «Cose assegnate a me» (assigned_todos) on:
--    - «A turno» and «Per giorno della settimana»: the person on turn
--      (private.recurring_todo_turn(), the only rule), when it is an adult with an account. A
--      child or an adult without an account on turn: nobody (CA-28); a day without a person:
--      nobody;
--    - «Chi è libero»: every adult with an account of the household (answer 91 of Francesco in
--      docs/design/telefono/decisioni-fable.md, which replaces the «nessuna notifica» of CA-28
--      for this case).
--    One per thing, recipient and day (unique index of the tables migration).
-- 2. private.notification_is_visible(): the new kind, visible while the thing exists.
-- 3. private.push_schedule(): the new kind never rings on the phone and never enters the
--    evening digest: it stays in Notifiche of the app (legal opinion on #460, CA-L8: «Arriva
--    solo in Notifiche, senza mail né push»). private.push_content() needs no change.
-- 4. public.run_recurring_todos_job(): the jobs for one household (tests).
-- 5. private.run_scheduled_recurring_todos_jobs(): the entry point of pg_cron (every five
--    minutes, schedule_recurring_todos_job migration): the reminders every time, the checks
--    older than 7 days at 3:00 of Rome.
--
-- What is saved in a notification: only the recipient, the kind, the thing and the day
-- (references). Never the title: the app composes the text when it reads it.

-- ===========================================================================
-- 1. The reminder
-- ===========================================================================
create or replace function private.notifications_recurring_todo_turns(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_today date;
  v_created integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  v_today := (p_at at time zone 'Europe/Rome')::date;

  with due as (
    select t.id, t.household_id, t.rotation, d.day
    from public.recurring_todos t
    -- Today and yesterday: at 00:05 the window still reaches a thing of 23:55.
    cross join lateral (values (v_today), (v_today - 1)) as d (day)
    where t.notify
      and (p_household_id is null or t.household_id = p_household_id)
      and extract(isodow from d.day)::smallint = any (t.weekdays)
      and d.day >= (t.created_at at time zone 'Europe/Rome')::date
      and ((d.day + private.recurring_todo_clock(t.time_slot, t.at_time)) at time zone 'Europe/Rome') <= p_at
      and ((d.day + private.recurring_todo_clock(t.time_slot, t.at_time)) at time zone 'Europe/Rome')
          > p_at - interval '15 minutes'
      and not exists (
        select 1
        from public.recurring_todo_checks c
        where c.todo_id = t.id
          and c.done_on = d.day
      )
  ),
  recipients as (
    select u.household_id, u.id as todo_id, u.day, m.id as member_id
    from due u
    cross join lateral (select private.recurring_todo_turn_on(u.id, u.day) as turn_member_id) x
    join public.household_members m
      on m.household_id = u.household_id
     and m.kind = 'adult'
     and m.user_id is not null
    where (u.rotation = 'anyone' or m.id = x.turn_member_id)
  )
  insert into public.notifications (
    household_id, recipient_member_id, kind, recurring_todo_id, occurrence_date, created_at
  )
  select r.household_id, r.member_id, 'recurring_todo_turn', r.todo_id, r.day, p_at
  from recipients r
  where private.notification_recipient_wants(r.member_id, 'assigned_todos')
  order by r.household_id, r.todo_id, r.day, r.member_id
  on conflict do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;

-- ===========================================================================
-- 2. Who sees a notification
-- ===========================================================================
-- The branches of the helpers_functions_and_triggers migration (DB-21, the last one),
-- unchanged, plus recurring_todo_turn: visible while the thing exists (the cascade deletes the
-- notification with it).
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
        -- DB-6: while the thing exists in the household of the recipient.
        when 'recurring_todo_turn' then exists (
          select 1
          from public.recurring_todos t
          where t.id = n.recurring_todo_id
            and t.household_id = n.household_id
        )
        else false
      end
  );
$$;

-- ===========================================================================
-- 3. The phone never rings for the new kind
-- ===========================================================================
-- Same function as the helpers_functions_and_triggers migration (DB-21, the last one), plus
-- the first check: recurring_todo_turn stays in Notifiche of the app only (CA-L8): no single
-- push and no row in the evening digest.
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

  -- DB-6 (CA-L8): only in Notifiche, never on the phone.
  if v_note.kind = 'recurring_todo_turn' then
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

-- ===========================================================================
-- 4. The jobs for one household (tests)
-- ===========================================================================

-- As run_reusable_lists_job(): runs the reminders and the deletion of the old checks for ONE
-- household (p_household_id required: lesson of #237) as if they ran at the instant p_at
-- (default now). Nothing of the other households changes. An instant in the future is refused
-- (22023, DATABASE.md, #658): passed by mistake it would delete at once the checks of the
-- household. Executable only by service_role and the database owner (grants). Security
-- definer: service_role has no privilege on the private schema. Only POST through the Data
-- API. Returns how many notifications it created and how many checks it deleted.
create or replace function public.run_recurring_todos_job(p_household_id uuid, p_at timestamptz default now())
returns table (notifications_created integer, checks_deleted integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;
  if p_household_id is null then
    raise exception 'the household is required' using errcode = '22023';
  end if;
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;
  if p_at > now() then
    raise exception 'the instant cannot be in the future' using errcode = '22023';
  end if;

  notifications_created := private.notifications_recurring_todo_turns(p_at, p_household_id);
  checks_deleted := private.purge_recurring_todo_checks(p_at, p_household_id);
  return next;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 5. The entry point of pg_cron
-- ===========================================================================

-- Every five minutes: the reminders; in the first five minutes of the hour of 3 of Rome (so at
-- 3:00 with summer and winter time) the checks older than 7 days of every household. Returns
-- how many notifications it created.
create or replace function private.run_scheduled_recurring_todos_jobs(p_at timestamptz default now())
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_local timestamp := p_at at time zone 'Europe/Rome';
begin
  if extract(hour from v_local)::integer = 3 and extract(minute from v_local)::integer < 5 then
    perform private.purge_recurring_todo_checks(p_at, null);
  end if;

  return private.notifications_recurring_todo_turns(p_at, null);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
