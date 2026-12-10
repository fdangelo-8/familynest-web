-- Issue #523 (DB-13 «Liste da riusare», R8): the archive of the uses «il giorno dopo» at 3:00 of
-- Rome. pg_cron counts in UTC, so the job runs every hour (minute 0) and
-- private.run_scheduled_reusable_lists_jobs() works only in the hour of 3 of Rome (summer and
-- winter time). Expiry guaranteed by pg_cron, not by a write trigger (LEZIONI). The job runs
-- as the role that schedules it (postgres, owner of the functions and tables). Idempotent: an
-- existing job with the same name is replaced, and the archive run twice deletes nothing more.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'reusable-lists-archive') then
    perform cron.unschedule('reusable-lists-archive');
  end if;
end;
$$;

select cron.schedule(
  'reusable-lists-archive',
  '0 * * * *',
  'select private.run_scheduled_reusable_lists_jobs(now());'
);
