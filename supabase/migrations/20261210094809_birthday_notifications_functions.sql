-- Issue #521 (DB-11 «Compleanni e ricorrenze», R6): the notifications of the birthdays and
-- of the occasions.
--
-- 1. private.notifications_birthdays(): the job of 9:00 (Europe/Rome), idempotent.
-- 2. public.snooze_child_birthday_alert(): «Dopo» on the alert of 30 days (cc1-05).
-- 3. The switch «Compleanni»: notification_recipient_wants(), set_notification_preference(),
--    get_notification_preferences() (one column more, at the end).
-- 4. notification_is_visible(): the two new kinds.
-- 5. push_content() and get_push_content(): the new kinds, with the age of the child and
--    the years of an anniversary in two columns more, at the end. The text with name and age
--    is composed when the notification is read, never saved; «Nascondi il contenuto» hides
--    name, title, age and years.
-- 6. push_schedule(): the new kinds ring at once with «Subito quelle per me», as the
--    reminders of the deadlines of 9:00; silence at night as every other kind.
-- 7. run_notification_job(): the job 'birthdays' for one household (tests).
--
-- What is saved in a notification: only the recipient, the kind, the occasion or the child
-- (references), the day of the occasion, the days before and when «Dopo» was chosen. Never
-- the title, the name, the birth date or the age.

-- ===========================================================================
-- 1. The job of 9:00
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Creates, at the instant p_at (the day is the day of Rome of p_at):
-- - occasion_reminder 7 days before an occasion with «Avvisami una settimana prima», and
--   the day itself with «Avvisami il giorno stesso»;
-- - for the birthday of a child (household_members.birth_date): child_birthday_soon 30 days
--   before; occasion_reminder 7 days before and the day itself (question 5: always, no
--   choice per child);
-- - child_birthday_soon 23 days before for each alert of 30 days put off with «Dopo»
--   (snooze_child_birthday_alert()), to its recipient only, once; it cannot be put off
--   again.
-- Recipients: the adults with an account of the household with «Compleanni» on; never the
-- adult whose birthday it is (question 7: a surprise); everybody for the other occasions.
-- The rows come from private.occasion_rows(), the same source as list_occasions().
-- Idempotent: at most one notification per recipient, origin, day and days before (unique
-- indexes); a run again the same day creates nothing. p_household_id null = every household
-- (only from the pg_cron job). Returns how many notifications it created. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.notifications_birthdays(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_today date := (p_at at time zone 'Europe/Rome')::date;
  v_created integer;
  v_again integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  with due as (
    select h.id as household_id, r.source, r.occasion_id, r.child_member_id, r.kind, r.member_ids, r.occurs_on,
           (r.occurs_on - v_today)::smallint as days_before
    from public.households h
    cross join lateral private.occasion_rows(h.id, v_today, v_today + 30) r
    where (p_household_id is null or h.id = p_household_id)
      and (
        (r.occurs_on = v_today and r.remind_same_day)
        or (r.occurs_on = v_today + 7 and r.remind_week_before)
        or (r.occurs_on = v_today + 30 and r.source = 'child_birthday')
      )
  )
  insert into public.notifications (
    household_id, recipient_member_id, kind, occasion_id, birthday_member_id, occasion_date, days_before,
    created_at
  )
  select
    d.household_id,
    m.id,
    case when d.days_before = 30 then 'child_birthday_soon' else 'occasion_reminder' end::public.notification_kind,
    d.occasion_id,
    d.child_member_id,
    d.occurs_on,
    d.days_before,
    p_at
  from due d
  join public.household_members m
    on m.household_id = d.household_id
   and m.kind = 'adult'
   and m.user_id is not null
  where not (d.source = 'occasion' and d.kind = 'birthday' and m.id = any (d.member_ids))
    and private.notification_recipient_wants(m.id, 'birthdays')
  order by d.household_id, d.occurs_on, d.occasion_id, d.child_member_id, m.id
  on conflict do nothing;

  get diagnostics v_created = row_count;

  -- «Dopo»: the alert again, 23 days before, for the same child and day, if the birthday is
  -- still that day.
  insert into public.notifications (
    household_id, recipient_member_id, kind, birthday_member_id, occasion_date, days_before, created_at
  )
  select n.household_id, n.recipient_member_id, 'child_birthday_soon', n.birthday_member_id, n.occasion_date, 23, p_at
  from public.notifications n
  join public.household_members c
    on c.id = n.birthday_member_id
   and c.household_id = n.household_id
   and c.kind = 'child'
   and c.birth_date is not null
  where n.kind = 'child_birthday_soon'
    and n.days_before = 30
    and n.snoozed_at is not null
    and n.occasion_date = v_today + 23
    and (p_household_id is null or n.household_id = p_household_id)
    and private.occasion_date(
      extract(year from n.occasion_date)::integer,
      extract(month from c.birth_date)::integer,
      extract(day from c.birth_date)::integer
    ) = n.occasion_date
    and private.notification_recipient_wants(n.recipient_member_id, 'birthdays')
  order by n.household_id, n.id
  on conflict do nothing;

  get diagnostics v_again = row_count;
  return v_created + v_again;
end;
$$;

-- ===========================================================================
-- 2. «Dopo» on the alert of 30 days
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Only the recipient (42501 for a notification of someone else or that does not exist:
-- the same answer), only a child_birthday_soon of 30 days not put off yet (55000
-- otherwise: a second call, the alert of 23 days or another kind). Writes snoozed_at; the
-- job sends the alert again 7 days later (23 days before). Returns nothing.
-- ---------------------------------------------------------------------------
create or replace function public.snooze_child_birthday_alert(p_notification_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_id uuid;
  v_kind public.notification_kind;
  v_days_before smallint;
  v_snoozed_at timestamptz;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function snooze_child_birthday_alert' using errcode = '42501';
  end if;

  if p_notification_id is null then
    raise exception 'the notification is required' using errcode = '22023';
  end if;

  -- Step 2 of the lock order: the row of the caller.
  select m.id
  into v_member_id
  from public.household_members m
  where m.user_id = (select auth.uid())
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function snooze_child_birthday_alert' using errcode = '42501';
  end if;

  select n.id, n.kind, n.days_before, n.snoozed_at
  into v_id, v_kind, v_days_before, v_snoozed_at
  from public.notifications n
  where n.id = p_notification_id
    and n.recipient_member_id = v_member_id
  for update;

  if v_id is null then
    raise exception 'permission denied for function snooze_child_birthday_alert' using errcode = '42501';
  end if;

  if v_kind <> 'child_birthday_soon' or v_days_before is distinct from 30 or v_snoozed_at is not null then
    raise exception 'this alert cannot be put off' using errcode = '55000';
  end if;

  update public.notifications n
  set snoozed_at = now()
  where n.id = v_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 3. The switch «Compleanni»
-- ===========================================================================

create or replace function private.notification_recipient_wants(p_member_id uuid, p_preference public.notification_preference)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members m
    left join public.notification_preferences p on p.member_id = m.id
    where m.id = p_member_id
      and m.kind = 'adult'
      and m.user_id is not null
      and (
        p_preference is null
        or coalesce(
          case p_preference
            when 'events' then coalesce(p.events, true)
            when 'assigned_todos' then coalesce(p.assigned_todos, true)
            when 'shopping' then coalesce(p.shopping, true)
            when 'free_together' then coalesce(p.free_together, true)
            when 'morning_digest' then coalesce(p.morning_digest, true)
            when 'quiet_hours' then coalesce(p.quiet_hours, true)
            when 'hide_content' then coalesce(p.hide_content, false)
            when 'rides' then coalesce(p.rides, true)
            when 'event_reminders' then coalesce(p.event_reminders, true)
            when 'deadlines' then coalesce(p.deadlines, true)
            when 'gifts' then coalesce(p.gifts, true)
            when 'digest_events' then coalesce(p.digest_events, true)
            when 'digest_rides' then coalesce(p.digest_rides, true)
            when 'digest_deadlines' then coalesce(p.digest_deadlines, true)
            when 'digest_thanks' then coalesce(p.digest_thanks, true)
            when 'digest_shopping' then coalesce(p.digest_shopping, false)
            when 'birthdays' then coalesce(p.birthdays, true)
          end,
          false
        )
      )
  );
$$;

create or replace function public.set_notification_preference(p_preference public.notification_preference, p_enabled boolean)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_preference is null or p_enabled is null then
    raise exception 'preference and value are required' using errcode = '22004';
  end if;

  -- Raises 42501 (before insert trigger) when the caller has no household.
  insert into public.notification_preferences default values
  on conflict (member_id) do nothing;

  update public.notification_preferences p
  set
    events = case when p_preference = 'events' then p_enabled else p.events end,
    assigned_todos = case when p_preference = 'assigned_todos' then p_enabled else p.assigned_todos end,
    shopping = case when p_preference = 'shopping' then p_enabled else p.shopping end,
    free_together = case when p_preference = 'free_together' then p_enabled else p.free_together end,
    morning_digest = case when p_preference = 'morning_digest' then p_enabled else p.morning_digest end,
    quiet_hours = case when p_preference = 'quiet_hours' then p_enabled else p.quiet_hours end,
    hide_content = case when p_preference = 'hide_content' then p_enabled else p.hide_content end,
    rides = case when p_preference = 'rides' then p_enabled else p.rides end,
    event_reminders = case when p_preference = 'event_reminders' then p_enabled else p.event_reminders end,
    deadlines = case when p_preference = 'deadlines' then p_enabled else p.deadlines end,
    gifts = case when p_preference = 'gifts' then p_enabled else p.gifts end,
    digest_events = case when p_preference = 'digest_events' then p_enabled else p.digest_events end,
    digest_rides = case when p_preference = 'digest_rides' then p_enabled else p.digest_rides end,
    digest_deadlines = case when p_preference = 'digest_deadlines' then p_enabled else p.digest_deadlines end,
    digest_thanks = case when p_preference = 'digest_thanks' then p_enabled else p.digest_thanks end,
    digest_shopping = case when p_preference = 'digest_shopping' then p_enabled else p.digest_shopping end,
    birthdays = case when p_preference = 'birthdays' then p_enabled else p.birthdays end
  where p.member_id = (select private.current_member_id());
end;
$$;

-- One column more: the return type changes, so the function is dropped and created again
-- (same privileges, given again in the grants migration). The column is last: the names
-- and the order of the others stay.
drop function public.get_notification_preferences();

create function public.get_notification_preferences()
returns table (
  events boolean,
  assigned_todos boolean,
  shopping boolean,
  free_together boolean,
  morning_digest boolean,
  quiet_hours boolean,
  hide_content boolean,
  rides boolean,
  event_reminders boolean,
  deadlines boolean,
  gifts boolean,
  digest_events boolean,
  digest_rides boolean,
  digest_deadlines boolean,
  digest_thanks boolean,
  digest_shopping boolean,
  delivery_mode public.notification_delivery_mode,
  evening_digest_time time,
  birthdays boolean
)
language sql
stable
set search_path = ''
as $$
  select
    coalesce(p.events, true),
    coalesce(p.assigned_todos, true),
    coalesce(p.shopping, true),
    coalesce(p.free_together, true),
    coalesce(p.morning_digest, true),
    coalesce(p.quiet_hours, true),
    coalesce(p.hide_content, false),
    coalesce(p.rides, true),
    coalesce(p.event_reminders, true),
    coalesce(p.deadlines, true),
    coalesce(p.gifts, true),
    coalesce(p.digest_events, true),
    coalesce(p.digest_rides, true),
    coalesce(p.digest_deadlines, true),
    coalesce(p.digest_thanks, true),
    coalesce(p.digest_shopping, false),
    coalesce(p.delivery_mode, 'mine_now'::public.notification_delivery_mode),
    coalesce(p.evening_digest_time, time '19:00'),
    coalesce(p.birthdays, true)
  from (select private.current_member_id() as member_id) c
  left join public.notification_preferences p on p.member_id = c.member_id
  where c.member_id is not null;
$$;

-- ===========================================================================
-- 4. Who sees a notification
-- ===========================================================================
-- The branches of before, unchanged, plus:
-- - occasion_reminder of an occasion: the occasion still exists in the household and, for a
--   birthday, the recipient is not the adult whose birthday it is;
-- - occasion_reminder and child_birthday_soon of a child: the child still has a birth date.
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
            )
          end
        when 'child_birthday_soon' then exists (
          select 1
          from public.household_members c
          where c.id = n.birthday_member_id
            and c.household_id = n.household_id
            and c.kind = 'child'
            and c.birth_date is not null
        )
        else false
      end
  );
$$;

-- ===========================================================================
-- 5. The content of a push
-- ===========================================================================
-- Two columns more at the end (age, years): the return type changes, so both functions are
-- dropped and created again (same privileges, given again in the grants migration).
-- For the new kinds:
-- - at: the day of the occasion, at 00:00 of Rome (a day without time, as a deadline);
-- - title: the title of the occasion (null for the birthday of a child);
-- - person_name: the name of the child, or the names of the members of the occasion in the
--   order of the household («Marco, Laura»);
-- - age: the age the child turns that day; years: the years of an anniversary with a year,
--   when at least 1. Null for every other row.
-- «Nascondi il contenuto» hides title, place, person_name, age and years.
drop function public.get_push_content(uuid, uuid);
drop function private.push_content(uuid);

create function private.push_content(p_delivery_id uuid)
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
  years smallint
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
      end as happens_at,
      case
        when n.kind = 'todo_assigned' then t.title
        when n.kind = 'deadline_reminder' then dl.title
        when n.kind = 'event_time_changed' and e.visibility = 'household' then coalesce(x.title, e.title)
        when n.kind in ('event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow')
             and e.visibility = 'household' then o.title
        when n.kind = 'occasion_reminder' then occ.title
      end as title,
      case
        when n.kind = 'event_time_changed' and e.visibility = 'household' then
          case when x.event_id is not null then x.location else e.location end
        when n.kind in ('event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow')
             and e.visibility = 'household' then o.location
      end as place,
      case
        when n.kind in (
          'todo_assigned', 'event_time_changed', 'shopping_added', 'member_joined', 'ride_request',
          'household_handed_over'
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
      end as years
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
    ) o on n.kind in ('event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow')
    left join lateral (
      select oc.starts_at
      from private.event_occurrence_on(n.other_event_id, n.other_occurrence_date) oc
      limit 1
    ) o2 on n.kind = 'overlap_tomorrow'
    left join public.household_members a on a.id = n.actor_member_id
    left join public.household_members s on s.id = n.subject_member_id
    left join public.occasions occ on occ.id = n.occasion_id
    left join public.household_members bm on bm.id = n.birthday_member_id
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
      r.place, r.person_name, r.item_count, r.hide, r.age, r.years,
      1 as sort_group, r.created_at as sort_at, r.notification_id as sort_id, 0::bigint as sort_ord
    from notification_rows r
    union all
    select
      null::uuid, null::public.notification_kind, g.line, g.at, g.title, null::text, g.person_name, g.count,
      g.hide, null::smallint, null::smallint, 2, null::timestamptz, null::uuid, g.ord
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
    case when w.hide then null else w.years end
  from all_rows w
  order by w.sort_group, w.sort_at, w.sort_id, w.sort_ord;
$$;

create function public.get_push_content(p_delivery_id uuid, p_claim_token uuid)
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
  years smallint
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_delivery_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_delivery_id is null or p_claim_token is null then
    raise exception 'invalid delivery' using errcode = '22023';
  end if;

  select d.id into v_delivery_id
  from private.push_deliveries d
  where d.id = p_delivery_id
    and d.claim_token = p_claim_token
    and d.closed_at is null
  for update;

  if v_delivery_id is null then
    return;
  end if;

  return query
    select c.notification_id, c.kind, c.line, c.at, c.title, c.place, c.person_name, c.item_count, c.is_hidden,
           c.age, c.years
    from private.push_content(v_delivery_id) c;

  if not found then
    update private.push_deliveries d
    set closed_at = now(),
        outcome = 'skipped',
        claimed_until = null,
        claim_token = null
    where d.id = v_delivery_id;
  end if;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 6. When the phone rings
-- ===========================================================================
-- As before, plus occasion_reminder and child_birthday_soon among the kinds that ring at
-- once with «Subito quelle per me» (they are made at 9:00, as the reminders of the
-- deadlines); with «Solo il riepilogo» they wait for the evening summary.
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
        'data_export_ready', 'occasion_reminder', 'child_birthday_soon'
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

  if v_due > v_note.created_at and v_note.kind in ('event_reminder', 'ride_reminder') then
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
-- 7. The job for one household (tests)
-- ===========================================================================
create or replace function public.run_notification_job(
  p_job public.notification_job,
  p_household_id uuid,
  p_at timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;
  if p_job is null or p_household_id is null or p_at is null or not isfinite(p_at) then
    raise exception 'invalid job, household or instant' using errcode = '22023';
  end if;

  if p_job = 'push_purge' then
    perform private.push_purge(p_at, p_household_id);
    return 0;
  end if;

  return case p_job
    when 'free_together' then private.notifications_free_together(p_at, p_household_id)
    when 'deadline_reminders' then private.notifications_deadline_reminders(p_at, p_household_id)
    when 'shopping_digest' then private.notifications_shopping_digest(p_at, p_household_id)
    when 'purge' then private.purge_notifications(p_at, p_household_id)
    when 'event_reminders' then private.notifications_event_reminders(p_at, p_household_id)
    when 'ride_reminders' then private.notifications_ride_reminders(p_at, p_household_id)
    when 'overlaps' then private.notifications_overlaps(p_at, p_household_id)
    when 'push_digests' then private.push_digests(p_at, p_household_id)
    when 'birthdays' then private.notifications_birthdays(p_at, p_household_id)
  end;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
