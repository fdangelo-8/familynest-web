-- Issue #1111: grants of count_imported_events(timestamptz, timestamptz), as for the old
-- one-argument function (linked_calendars_policies_and_grants): signed-in users only,
-- never anon nor public.
revoke execute on function public.count_imported_events(timestamptz, timestamptz) from public, anon;
grant execute on function public.count_imported_events(timestamptz, timestamptz) to authenticated;
