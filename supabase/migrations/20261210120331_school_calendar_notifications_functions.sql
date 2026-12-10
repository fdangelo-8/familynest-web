-- Issue #520 (DB-10 «Calendario scolastico e settimana tipo», R7): the notifications of the
-- school calendar.
--
-- 1. The switch «Calendario scolastico» (cc1-11 «Avvisami quando esce»):
--    notification_recipient_wants(), set_notification_preference(),
--    get_notification_preferences() (one column more, at the end).
-- 2. private.notifications_school_year(): the job of 9:00 (Europe/Rome), idempotent:
--    typical_week_review («A giugno ti chiediamo», mn1-29) the day after the last day of
--    school, to the adults with an account of the households that put their typical week in
--    the calendar for that school year. school_calendar_published is created by the trigger
--    of the official years (functions migration), in the same transaction.
-- 3. notification_is_visible(): the two new kinds.
-- 4. push_content() and get_push_content(): the region and the school year in two columns
--    more, at the end (the page writes «Lombardia · 2026/27»).
-- 5. run_notification_job(): the job 'school_year' for one household (tests).
--
-- push_schedule() needs no change: the two new kinds are not among those that ring at once
-- with «Subito quelle per me», so they go to the evening digest (or ring at once with «Ogni
-- notifica»), with the silence at night as every other kind.
--
-- What is saved in a notification: only the recipient, the kind, the region and the school
-- year. Never a name, a reason of a closure or a date of a child.

-- ===========================================================================
-- 1. The switch «Calendario scolastico»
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
            when 'school_calendar' then coalesce(p.school_calendar, true)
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
    birthdays = case when p_preference = 'birthdays' then p_enabled else p.birthdays end,
    school_calendar = case when p_preference = 'school_calendar' then p_enabled else p.school_calendar end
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
  birthdays boolean,
  school_calendar boolean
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
    coalesce(p.birthdays, true),
    coalesce(p.school_calendar, true)
  from (select private.current_member_id() as member_id) c
  left join public.notification_preferences p on p.member_id = c.member_id
  where c.member_id is not null;
$$;

-- ===========================================================================
-- 2. The job of 9:00: typical_week_review
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- At the instant p_at (the day is the day of Rome of p_at), for every household with a
-- typical_week_runs row of a school year whose last day of school was yesterday: one
-- typical_week_review per adult with an account of the household. The last day of school
-- of a household is the latest last day of lessons of the effective years of its children
-- (the same as «Fino a: Fine della scuola»). Idempotent: at most one notification per
-- recipient and school year (unique index); a run again the same day creates nothing.
-- p_household_id null = every household (only from the pg_cron job). Returns how many
-- notifications it created. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.notifications_school_year(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_today date := (p_at at time zone 'Europe/Rome')::date;
  v_created integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  with ended as (
    select r.household_id, r.school_year
    from public.typical_week_runs r
    where (p_household_id is null or r.household_id = p_household_id)
      and (
        select max(y.ends_on)
        from public.household_members c
        join public.child_profiles cp on cp.member_id = c.id and cp.school_region is not null
        join public.school_calendar_years y
          on y.id = private.effective_school_year_id(r.household_id, cp.school_region, r.school_year)
        where c.household_id = r.household_id
          and c.kind = 'child'
      ) = v_today - 1
  )
  insert into public.notifications (household_id, recipient_member_id, kind, school_year, created_at)
  select e.household_id, m.id, 'typical_week_review', e.school_year, p_at
  from ended e
  join public.household_members m
    on m.household_id = e.household_id
   and m.kind = 'adult'
   and m.user_id is not null
  order by e.household_id, m.id
  on conflict do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end;
$$;

-- ===========================================================================
-- 3. Who sees a notification
-- ===========================================================================
-- The branches of before, unchanged, plus:
-- - school_calendar_published: the official year of that region and school year exists;
-- - typical_week_review: the household still has the run of that school year.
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
        else false
      end
  );
$$;

-- ===========================================================================
-- 4. The content of the notifications on the phone
-- ===========================================================================

-- One column more each: the return types change, so both are dropped and created again
-- (privileges given again in the grants migration). Same rows as before, plus school_region
-- and school_year (only for the kinds of DB-10; never hidden: they are not personal).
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
  years smallint,
  school_region public.school_region,
  school_year smallint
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
      end as years,
      n.school_region,
      n.school_year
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
      r.place, r.person_name, r.item_count, r.hide, r.age, r.years, r.school_region, r.school_year,
      1 as sort_group, r.created_at as sort_at, r.notification_id as sort_id, 0::bigint as sort_ord
    from notification_rows r
    union all
    select
      null::uuid, null::public.notification_kind, g.line, g.at, g.title, null::text, g.person_name, g.count,
      g.hide, null::smallint, null::smallint, null::public.school_region, null::smallint,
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
    w.school_year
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
  years smallint,
  school_region public.school_region,
  school_year smallint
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
           c.age, c.years, c.school_region, c.school_year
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
-- 5. The job for one household (tests)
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
    when 'school_year' then private.notifications_school_year(p_at, p_household_id)
  end;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
