-- Issue #716 (DB-11b, requirement #715 RDB-1, CA-17 and CA-18): a notification of a birthday
-- or of an occasion is visible only while its day is still the day of the occasion.
--
-- When an occasion is moved (save_occasion() with another day or month) or the birth date of
-- a child is corrected, the notifications already created keep the old occasion_date. From
-- now on they are no longer visible: not in the list (select policy of notifications), not
-- in the bell (count_unread_notifications(), security invoker under that policy), not in a
-- push (private.push_content()). The three read the same function, so they change together.
-- The job of 9:00 creates the notifications of the new day on the right days (the unique
-- keys contain the day). If the day goes back to the old one, the old notification is
-- visible again (accepted in #715).
--
-- private.notification_is_visible() is created again from its last version
-- (20261210094809_birthday_notifications_functions): same signature, same security definer
-- with `set search_path = ''`, every branch unchanged except the two kinds of DB-11:
-- - occasion_reminder of an occasion: also the day of the occasion in the year of
--   occasion_date (private.occasion_date(): 29 February falls on 28 February in the years
--   that are not leap years) is occasion_date;
-- - occasion_reminder and child_birthday_soon of a child: also the birthday of the child in
--   the year of occasion_date is occasion_date, and occasion_date comes after the birth date
--   (the same rule as private.occasion_rows(): never the day of birth itself, never an age of
--   0 or less).
-- The function keeps its privileges (create or replace; restated in the grants migration of
-- #716). It reads the birth date only to compare it, and never returns it.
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
        else false
      end
  );
$$;
