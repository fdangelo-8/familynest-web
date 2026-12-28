-- Issue #1096 (richiesta-db of #1087, part A): every hour, at minute 43, the requests of a
-- new link older than 10 minutes are deleted (private.purge_link_request_attempts), so that
-- no fingerprint of an IP stays more than about one hour even when no new request arrives
-- (advice of legale-privacy, decision of the coordinator, open to Francesco). The job
-- runs as the role that schedules it (postgres, owner of the function and of the table).
-- pg_cron is installed by the pg_cron_extension migration. Idempotent: an existing job with
-- the same name is replaced.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-link-request-attempts') then
    perform cron.unschedule('purge-link-request-attempts');
  end if;
end;
$$;

select cron.schedule(
  'purge-link-request-attempts',
  '43 * * * *',
  'select private.purge_link_request_attempts(now());'
);
