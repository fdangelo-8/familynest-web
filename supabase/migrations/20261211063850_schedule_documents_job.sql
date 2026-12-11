-- Issue #527 (DB-17 «Documenti»): the job of the documents. Every 15 minutes it deletes the
-- uploads not finished within their hour (private.run_scheduled_documents_jobs): their bytes
-- are no longer reserved and their names do not stay. Expiry guaranteed by pg_cron, not by a
-- write trigger (LEZIONI). The job runs as the role that schedules it (postgres, owner of the
-- functions and tables). Idempotent: an existing job with the same name is replaced.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'documents-jobs') then
    perform cron.unschedule('documents-jobs');
  end if;
end;
$$;

select cron.schedule(
  'documents-jobs',
  '*/15 * * * *',
  'select private.run_scheduled_documents_jobs(now());'
);
