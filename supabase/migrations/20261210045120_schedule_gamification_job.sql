-- Issue #532 (DB-22 «Gamification», R9): every hour, at minute 23 (UTC), the job of DB-22
-- (private.run_scheduled_gamification_jobs): closes the challenges whose end day is past and
-- creates the milestones first_week_together, resolution_kept and habit_occurrences.
-- Idempotent: running it twice creates nothing more. The job of DB-5
-- (purge-today-card-dismissals, run_today_job) stays as it is and now also deletes the
-- closed cards of DB-22 after 45 days.
-- The job runs as the role that schedules it (postgres, owner of the functions and tables).
-- An existing job with the same name is replaced.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'run-gamification-jobs') then
    perform cron.unschedule('run-gamification-jobs');
  end if;
end;
$$;

select cron.schedule(
  'run-gamification-jobs',
  '23 * * * *',
  'select private.run_scheduled_gamification_jobs(now());'
);
