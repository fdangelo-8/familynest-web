-- Issue #1122: household_stale_calendar_accounts() is called by the pages Settimana and
-- Giorno with the session of the adult, so only authenticated executes it (never anon,
-- never service_role, never public). The helper private.linked_calendar_visible_to_caller
-- stays for the database owner only (revoked in household_stale_calendar_accounts_functions).
-- household_member_calendars() keeps its grants (authenticated only).

revoke execute on function public.household_stale_calendar_accounts()
  from public, anon, service_role;
grant execute on function public.household_stale_calendar_accounts() to authenticated;
