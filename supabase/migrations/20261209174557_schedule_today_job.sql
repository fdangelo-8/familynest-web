-- Issue #514 (DB-5 «Oggi e benvenuto», rule 4): every day at 03:17 (UTC) the closed cards
-- that no card needs any more are deleted: morning_digest, member_joined and overlap rows
-- written more than 7 days before (private.purge_today_card_dismissals). welcome and
-- household_empty stay as long as the member (they go with the member, by the foreign key).
-- Expiry guaranteed by pg_cron, not by a write trigger (LEZIONI).
-- The job runs as the role that schedules it (postgres, owner of the function and of the
-- table). pg_cron is installed by the pg_cron_extension migration. Idempotent: an existing
-- job with the same name is replaced, and running the purge twice deletes nothing more.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-today-card-dismissals') then
    perform cron.unschedule('purge-today-card-dismissals');
  end if;
end;
$$;

select cron.schedule(
  'purge-today-card-dismissals',
  '17 3 * * *',
  'select private.purge_today_card_dismissals(now(), null);'
);
