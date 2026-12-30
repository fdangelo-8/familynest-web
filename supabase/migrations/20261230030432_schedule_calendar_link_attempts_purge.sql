-- Issue #1227 (richiesta-db of #36, spec 36-calendari-icloud.md §7 point 5): every 15
-- minutes the attempts of «Collega iCloud» older than 15 minutes are deleted
-- (private.purge_calendar_link_attempts), so that no attempt stays more than 30 minutes even
-- when the adult never tries again (#36 §9). The job runs as the role that schedules it
-- (postgres, owner of the function and of the table). pg_cron is installed by the
-- pg_cron_extension migration. Idempotent: an existing job with the same name is replaced.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-calendar-link-attempts') then
    perform cron.unschedule('purge-calendar-link-attempts');
  end if;
end;
$$;

select cron.schedule(
  'purge-calendar-link-attempts',
  '*/15 * * * *',
  'select private.purge_calendar_link_attempts(now());'
);
