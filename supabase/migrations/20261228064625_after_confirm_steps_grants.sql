-- Issue #1105 (richiesta-db of A20 #553, CA-S14b): who can execute the functions of the
-- step after the confirmation of the address.
--
-- - get_after_confirm_step(), advance_after_confirm_step(), finish_after_confirm_step():
--   only authenticated. They act only on the account of the verified session; anon has no
--   session, and service_role (the administrative key) has no account of its own.
-- - private.start_after_confirm_step() (the trigger) and
--   private.session_opened_from_mail_link() run only inside the database: no API role can
--   execute them, not even the administrative key.
-- The table has no privilege for any API role (table migration).

revoke execute on function public.get_after_confirm_step()
  from public, anon, authenticated, service_role;
grant execute on function public.get_after_confirm_step() to authenticated;

revoke execute on function public.advance_after_confirm_step()
  from public, anon, authenticated, service_role;
grant execute on function public.advance_after_confirm_step() to authenticated;

revoke execute on function public.finish_after_confirm_step()
  from public, anon, authenticated, service_role;
grant execute on function public.finish_after_confirm_step() to authenticated;

revoke execute on function private.start_after_confirm_step()
  from public, anon, authenticated, service_role;

revoke execute on function private.session_opened_from_mail_link()
  from public, anon, authenticated, service_role;
