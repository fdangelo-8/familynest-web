-- Issue #523 (DB-13 «Liste da riusare», R9): reusable_list_reminder, «te la ricordiamo la sera
-- prima» (ls1-03).
--
-- 1. private.notifications_reusable_list_reminders(): every five minutes, idempotent. At 20:00
--    (Europe/Rome) of the day before an occurrence of an event with a list attached, in the
--    same window as ride_reminder (the 15 minutes up to p_at), when the list has things, the
--    occurrence exists and has not started, and no use of that occurrence has «Fatto».
--    Recipients:
--    - who takes the children to that occurrence («Lo porta», a modified occurrence has its
--      own), when it is an adult with an account;
--    - otherwise (nobody, «Da decidere», or an adult without account) every adult with an
--      account to whom the event is open;
--    always only with «Prima di un tuo impegno» (event_reminders) on and when the event is
--    open to the recipient (private.event_open_to_member). One per recipient and occurrence
--    (unique index of the columns migration).
-- 2. notification_is_visible(): the new kind, visible while the event is open to the
--    recipient and the occurrence exists.
-- 3. push_content() and get_push_content(): the new kind, at the start of the occurrence,
--    with the title and the place of the event under the rules of DB-2 (only «Tutto il
--    Nest») and the name of the list in one column more, at the end (list_name), under the
--    same rule: only for an event «Tutto il Nest». «Nascondi il contenuto» hides title,
--    place and name of the list. Composed when read, never saved.
-- 4. push_schedule(): the new kind rings at once with «Subito quelle per me» (it is for the
--    person who prepares the bag, as ride_reminder), never once the occurrence has started.
-- 5. run_notification_job(): the job 'reusable_list_reminders' for one household (tests).
-- 6. run_scheduled_notification_jobs(): the new job every five minutes, with the other
--    reminders.
--
-- What is saved in a notification: only the recipient, the kind, the event, the day of the
-- occurrence and the list (references). Never a name of a list, of a thing or of an event.

-- ===========================================================================
-- 1. The job of the reminders of the lists
-- ===========================================================================
create or replace function private.notifications_reusable_list_reminders(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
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
      case when o.is_modified then o.escort_member_id else e.escort_member_id end as escort_member_id,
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

-- ===========================================================================
-- 2. Who sees a notification
-- ===========================================================================
-- The branches of the school_calendar_notifications_functions migration, unchanged, plus
-- reusable_list_reminder: the event is still open to the recipient and the occurrence exists.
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
        else false
      end
  );
$$;

-- ===========================================================================
-- 3. The content of the notifications on the phone
-- ===========================================================================

-- One column more each: the return types change, so both are dropped and created again
-- (privileges given again in the grants migration). Same rows as the
-- school_calendar_notifications_functions migration, plus the new kind and list_name (only
-- for the new kind of an event «Tutto il Nest»; hidden with «Nascondi il contenuto»).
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
      end as happens_at,
      case
        when n.kind = 'todo_assigned' then t.title
        when n.kind = 'deadline_reminder' then dl.title
        when n.kind = 'event_time_changed' and e.visibility = 'household' then coalesce(x.title, e.title)
        when n.kind in ('event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder')
             and e.visibility = 'household' then o.title
        when n.kind = 'occasion_reminder' then occ.title
      end as title,
      case
        when n.kind = 'event_time_changed' and e.visibility = 'household' then
          case when x.event_id is not null then x.location else e.location end
        when n.kind in ('event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder')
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
    ) o on n.kind in ('event_reminder', 'ride_reminder', 'ride_request', 'overlap_tomorrow', 'reusable_list_reminder')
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
  school_year smallint,
  list_name text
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
           c.age, c.years, c.school_region, c.school_year, c.list_name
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
-- 4. When the phone rings
-- ===========================================================================
-- As the birthday_notifications_functions migration, plus reusable_list_reminder among the
-- kinds that ring at once with «Subito quelle per me» and, like event_reminder, never once
-- the occurrence has started (silence at night).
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
        'data_export_ready', 'occasion_reminder', 'child_birthday_soon', 'reusable_list_reminder'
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
    when 'reusable_list_reminders' then private.notifications_reusable_list_reminders(p_at, p_household_id)
  end;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 6. The jobs every five minutes
-- ===========================================================================
-- Same function as the schedule_school_year_job migration, plus
-- private.notifications_reusable_list_reminders() with the other reminders; the pg_cron job
-- (every five minutes) is unchanged and keeps calling this function.
create or replace function private.run_scheduled_notification_jobs(p_at timestamptz default now())
returns public.notification_job
language plpgsql
set search_path = ''
as $$
declare
  v_local timestamp := p_at at time zone 'Europe/Rome';
  v_hour integer := extract(hour from v_local)::integer;
  v_first_minutes boolean := extract(minute from v_local) < 5;
  v_job public.notification_job;
begin
  if v_first_minutes then
    if v_hour = 8 then
      perform private.notifications_free_together(p_at, null);
      v_job := 'free_together';
    elsif v_hour = 9 then
      perform private.notifications_deadline_reminders(p_at, null);
      perform private.notifications_birthdays(p_at, null);
      perform private.notifications_school_year(p_at, null);
      v_job := 'deadline_reminders';
    elsif v_hour = 19 then
      perform private.notifications_shopping_digest(p_at, null);
      v_job := 'shopping_digest';
    elsif v_hour = 3 then
      perform private.purge_notifications(p_at, null);
      perform private.push_purge(p_at, null);
      v_job := 'purge';
    end if;
  end if;

  perform private.notifications_event_reminders(p_at, null);
  perform private.notifications_ride_reminders(p_at, null);
  perform private.notifications_reusable_list_reminders(p_at, null);
  perform private.notifications_overlaps(p_at, null);
  perform private.push_digests(p_at, null);

  return v_job;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
