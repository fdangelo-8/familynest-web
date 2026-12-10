-- Issue #521 (DB-11 «Compleanni e ricorrenze», R6): the job of the birthdays at 9:00 of
-- Rome, on every household. The pg_cron job of the notifications (every 5 minutes,
-- schedule_notification_jobs_every_five_minutes) already calls this function: the
-- birthdays run in its first minutes of 9:00, after the reminders of the deadlines. The
-- work on every household runs only from pg_cron (LEZIONI); the tests use
-- run_notification_job('birthdays', <household>, <instant>).
-- Everything else as before; the return value stays the job of the hour
-- ('deadline_reminders' at 9:00).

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
  perform private.notifications_overlaps(p_at, null);
  perform private.push_digests(p_at, null);

  return v_job;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
