-- Issue #515 (DB-6, review of PR #758, point 2): a day of a thing «Per giorno della settimana»
-- that has no person (its person left the household: trigger
-- household_members_leave_recurring_todos) is shown by the pages as «Chi è libero», so its
-- reminder follows the rule of «Chi è libero» (answer 91 of Francesco in
-- docs/design/telefono/decisioni-fable.md): with «Avvisa chi è di turno» and a time, every
-- adult with an account of the household that has «Cose assegnate a me» (assigned_todos) on.
-- This replaces the «a day without a person: nobody» of the
-- recurring_todos_notifications_functions migration; everything else of the function is the
-- same. Recipients now:
-- - «A turno» and «Per giorno della settimana» with a person that day: the person on turn
--   (private.recurring_todo_turn(), the only rule), when it is an adult with an account; a
--   child or an adult without an account on turn: nobody (CA-28);
-- - «Per giorno della settimana» on a day of its repetition without a person, and «Chi è
--   libero»: every adult with an account of the household.
-- The rows in `due` are always days of the repetition (isodow in weekdays), so a null turn of a
-- 'weekday' thing there means only «no person that day». «A turno» always has at least one
-- person (otherwise the thing is 'anyone'), so its turn is never null on a day of the thing.
-- `create or replace` keeps the privileges (none for the API roles); revoked again anyway.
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
    where u.rotation = 'anyone'
       or (u.rotation = 'weekday' and x.turn_member_id is null)
       or m.id = x.turn_member_id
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

revoke execute on function private.notifications_recurring_todo_turns(timestamptz, uuid)
  from public, anon, authenticated, service_role;
