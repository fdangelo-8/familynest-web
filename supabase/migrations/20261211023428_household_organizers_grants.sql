-- Issue #752, part 3 of 3: privileges of set_household_organizers().
-- Only authenticated (never anon, nor service_role or public). No new policy: the table
-- private.household_organizer_requests has row level security on, no policy and no
-- privilege for any API role (household_organizers_tables migration).

revoke execute on function public.set_household_organizers(uuid[], uuid) from public, anon, service_role;
grant execute on function public.set_household_organizers(uuid[], uuid) to authenticated;
