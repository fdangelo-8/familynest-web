-- Issue #1244: list_calendar_accounts_to_sync() is for the synchronisation service only
-- (administrative key and database owner), never for authenticated or anon: it returns the
-- encrypted credentials of the accounts of every household.
-- The three private helpers of the rule stay for the database owner only (revoked in
-- calendar_sync_suspended_functions). The functions that got the block keep their grants
-- (service_role only).

grant execute on function public.list_calendar_accounts_to_sync(uuid, uuid, boolean, timestamptz, integer)
  to service_role;
