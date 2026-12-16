-- Issue #824: privileges of the functions of the masked_event_occurrence_functions migration.
--
-- - list_calendar_events() was dropped and created again: the same privileges as before
--   (school_calendar_policies_and_grants), signed-in users and service_role, never anon.
-- - get_masked_event_occurrence(): the same privileges as get_event_occurrence().
-- - private.masked_occurrence_id(): no API role; only the two functions above (owner) call it.

revoke execute on function public.list_calendar_events(timestamptz, timestamptz) from public, anon;
grant execute on function public.list_calendar_events(timestamptz, timestamptz) to authenticated, service_role;

revoke execute on function public.get_masked_event_occurrence(uuid, date) from public, anon;
grant execute on function public.get_masked_event_occurrence(uuid, date) to authenticated, service_role;

revoke execute on function private.masked_occurrence_id(uuid, date) from public, anon, authenticated, service_role;
