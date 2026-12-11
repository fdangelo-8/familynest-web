-- Issue #515 (DB-6): the jobs of the things of every day. Every five minutes: the reminders
-- «tocca a te» (window of 15 minutes, one per thing, person and day whatever the number of
-- runs); at 3:00 of Rome the checks older than 7 days (private.run_scheduled_recurring_todos_jobs
-- works out the hour of Rome, summer and winter time). Expiry guaranteed by pg_cron, not by a
-- write trigger (LEZIONI). The job runs as the role that schedules it (postgres, owner of the
-- functions and tables). Idempotent: an existing job with the same name is replaced.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'recurring-todos-jobs') then
    perform cron.unschedule('recurring-todos-jobs');
  end if;
end;
$$;

select cron.schedule(
  'recurring-todos-jobs',
  '*/5 * * * *',
  'select private.run_scheduled_recurring_todos_jobs(now());'
);
