-- Issue #1117 (for A19 #552, C3): privileges of the sign of the return.
--
-- Who can see what:
-- - private.account_deletion_cancellations: no API role reads or writes it (service_role
--   included); RLS on with no policy. Only the trigger on auth.sessions writes it, only
--   take_my_account_deletion_cancelled() and the hourly job delete it.
-- - public.take_my_account_deletion_cancelled(): signed-in users only, each for their own
--   account; never anon.
-- - private.purge_account_deletion_cancellations(): the database owner only (pg_cron runs
--   as postgres).
-- - private.auth_sessions_cancel_account_deletion() and private.run_scheduled_account_jobs()
--   were replaced with the same signature: their privileges are set again here (owner only),
--   as in #513 and #884.

revoke all on table private.account_deletion_cancellations from public, anon, authenticated, service_role;

revoke execute on function private.purge_account_deletion_cancellations(timestamptz)
  from public, anon, authenticated, service_role;
revoke execute on function private.auth_sessions_cancel_account_deletion()
  from public, anon, authenticated, service_role;
revoke execute on function private.run_scheduled_account_jobs(timestamptz)
  from public, anon, authenticated, service_role;

revoke execute on function public.take_my_account_deletion_cancelled() from public, anon;
grant execute on function public.take_my_account_deletion_cancelled() to authenticated;
