-- Issue #1353: the purge by age of the imported events runs only from pg_cron, as postgres.
-- No API role can execute it: not anon, not authenticated, not even the administrative key
-- (service_role). It deletes events of every household.

revoke execute on function private.purge_old_imported_events(timestamptz)
  from public, anon, authenticated, service_role;
