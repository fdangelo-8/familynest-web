-- Issue #1096 (richiesta-db of #1087, part A): consume_link_request_slot() is only for the
-- server, which calls it with the administrative key (createAdminClient) before it asks
-- Supabase Auth for a mail: the request arrives before any sign-in. Not for anon and not
-- for authenticated: a browser must never record, read or reset the requests of an IP
-- (CA-13).
-- The fingerprint and the purge run only inside the database (the function, and pg_cron as
-- postgres): no API role can execute them, not even the administrative key. The two tables
-- have no privilege for any API role (tables migration).

revoke execute on function public.consume_link_request_slot(text)
  from public, anon, authenticated, service_role;
grant execute on function public.consume_link_request_slot(text) to service_role;

revoke execute on function private.link_request_key_hash(text)
  from public, anon, authenticated, service_role;

revoke execute on function private.purge_link_request_attempts(timestamptz)
  from public, anon, authenticated, service_role;
