-- Issue #1161 (point 1): who can execute the functions of the server-side protection for
-- changes to the identities of the account.
--
-- - allow_identity_change(): only authenticated. It acts only on the account of the
--   verified session; anon has no session, and service_role (the administrative key) has
--   no account of its own.
-- - private.guard_identity_insert(), private.guard_identity_delete(),
--   private.guard_identity_update() (the triggers), private.session_recently_verified()
--   and private.purge_identity_change_grants() run only inside the database: no API role
--   can execute them, not even the administrative key.
-- The table has no privilege for any API role (table migration).

revoke execute on function public.allow_identity_change(text, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.allow_identity_change(text, text, uuid) to authenticated;

revoke execute on function private.session_recently_verified(uuid)
  from public, anon, authenticated, service_role;

revoke execute on function private.guard_identity_insert()
  from public, anon, authenticated, service_role;

revoke execute on function private.guard_identity_delete()
  from public, anon, authenticated, service_role;

revoke execute on function private.guard_identity_update()
  from public, anon, authenticated, service_role;

revoke execute on function private.purge_identity_change_grants(timestamptz)
  from public, anon, authenticated, service_role;
