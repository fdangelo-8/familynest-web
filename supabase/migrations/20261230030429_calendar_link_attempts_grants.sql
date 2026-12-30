-- Issue #1227 (richiesta-db of #36, spec 36-calendari-icloud.md §7 points 2 and 3): who may
-- use the limit of the attempts of «Collega iCloud».
--
-- - calendar_link_attempts: no privilege for anon and authenticated (and RLS with no
--   policy, tables migration). No session of any household reads, adds, moves or deletes an
--   attempt, not even its own (#36 CA-17). service_role keeps the default privileges of
--   Supabase: the administrative key is used only by the server and by the page tests,
--   which read the attempts and move them back in time (#36 CA-12, CA-14, CA-26).
-- - begin_icloud_link_attempt() and end_icloud_link_attempt(): only service_role. The
--   server calls them with the administrative key and the id of the signed-in user taken
--   from the session; a browser must never record, read or reset the attempts of an adult.
-- - private.purge_calendar_link_attempts(): no API role, not even the administrative key;
--   only pg_cron runs it, as postgres.

revoke all on table public.calendar_link_attempts from public, anon, authenticated;

revoke execute on function public.begin_icloud_link_attempt(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.begin_icloud_link_attempt(uuid) to service_role;

revoke execute on function public.end_icloud_link_attempt(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.end_icloud_link_attempt(uuid, uuid, text) to service_role;

revoke execute on function private.purge_calendar_link_attempts(timestamptz)
  from public, anon, authenticated, service_role;
