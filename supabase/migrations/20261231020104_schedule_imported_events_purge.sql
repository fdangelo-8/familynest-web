-- Issue #1353: every hour, at minute 31 (a minute no other job uses), the events imported
-- from the linked calendars that ended more than 30 days ago are deleted
-- (private.purge_old_imported_events), also when the synchronisation of their calendar does
-- not work. So an imported event stays at most about 30 days and one hour after its end.
-- The job runs as the role that schedules it (postgres, owner of the function and of the
-- tables). pg_cron is installed by the pg_cron_extension migration. Idempotent: an existing
-- job with the same name is replaced.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-old-imported-events') then
    perform cron.unschedule('purge-old-imported-events');
  end if;
end;
$$;

select cron.schedule(
  'purge-old-imported-events',
  '31 * * * *',
  'select private.purge_old_imported_events(now());'
);
