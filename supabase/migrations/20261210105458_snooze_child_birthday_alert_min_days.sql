-- Issue #716 (DB-11b, requirement #715 RDB-2, CA-11 and CA-13): «Dopo» only while it can
-- still work.
--
-- The alert comes back only when the job of 9:00 finds occasion_date = today + 23, so «Dopo»
-- makes sense only with at least 24 days left before the birthday. The page hides «Dopo»
-- below 24 days; the database refuses the same case (a page left open for days) with 55000,
-- the answer already given to an alert that cannot be put off. Nothing is written.
--
-- public.snooze_child_birthday_alert() is created again from its last version
-- (20261210094809_birthday_notifications_functions): same signature, same security definer
-- with `set search_path = ''`, same checks in the same order, same lock order and the same
-- block of the errors of class 23 (private.raise_without_detail, #706). Only new: the day of
-- the birthday is read with the notification, and fewer than 24 days between today
-- (Europe/Rome) and that day give 55000. The function keeps its privileges (create or
-- replace; restated in the grants migration of #716).
--
-- Errors: P0001 'use POST' (a method other than POST through the Data API); 42501 without a
-- signed-in user, without a household, or for a notification of someone else or that does
-- not exist (the same answer); 22023 when the id is null; 55000 for a kind other than
-- child_birthday_soon, the alert of 23 days, an alert already put off, or fewer than 24 days
-- left.
create or replace function public.snooze_child_birthday_alert(p_notification_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- The job sends the alert again 23 days before: «Dopo» needs at least one day more.
  c_min_days_left constant integer := 24;
  v_member_id uuid;
  v_id uuid;
  v_kind public.notification_kind;
  v_days_before smallint;
  v_snoozed_at timestamptz;
  v_occasion_date date;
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

  select n.id, n.kind, n.days_before, n.snoozed_at, n.occasion_date
  into v_id, v_kind, v_days_before, v_snoozed_at, v_occasion_date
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

  -- #716 RDB-2: too late, the alert would never come back.
  if v_occasion_date is null
     or v_occasion_date - (now() at time zone 'Europe/Rome')::date < c_min_days_left then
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
