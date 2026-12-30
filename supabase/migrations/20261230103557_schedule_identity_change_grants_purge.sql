-- Issue #1161 (point 1): every 15 minutes the expired permissions to change the identities
-- of the account are deleted (private.purge_identity_change_grants), also when nobody calls
-- allow_identity_change() again. The job runs as the role that schedules it (postgres,
-- owner of the function and of the table). pg_cron is installed by the pg_cron_extension
-- migration. Idempotent: an existing job with the same name is replaced.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-identity-change-grants') then
    perform cron.unschedule('purge-identity-change-grants');
  end if;
end;
$$;

select cron.schedule(
  'purge-identity-change-grants',
  '*/15 * * * *',
  'select private.purge_identity_change_grants(now());'
);
