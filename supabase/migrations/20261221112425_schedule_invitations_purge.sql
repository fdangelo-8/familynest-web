-- Issue #942 (CA-14): every hour, at minute 37, the retention rule of the invitations runs
-- (private.purge_invitations, R1-R5: message emptied once the invitation is no longer
-- valid; revoked invitations deleted 30 days after the revocation; pending invitations
-- expired for 30 days lightened; token of accepted invitations replaced; requests for a new
-- link deleted after 30 days). Every hour, so that «within 24 hours» holds even when some
-- runs fail. The job runs as the role that schedules it (postgres, owner of the functions
-- and of the tables). pg_cron is installed by the pg_cron_extension migration. Idempotent:
-- an existing job with the same name is replaced, never duplicated.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-invitations') then
    perform cron.unschedule('purge-invitations');
  end if;
end;
$$;

select cron.schedule(
  'purge-invitations',
  '37 * * * *',
  'select private.purge_invitations(now());'
);
