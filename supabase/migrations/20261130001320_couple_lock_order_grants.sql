-- Privileges of the couples_equal_after_delete, household_lock_order and
-- previous_consent_hmacs_never_fail migrations.
--
-- Who can execute what:
-- - private.household_make_couple_equal(), private.household_members_couple_after_delete():
--   the database owner only (a trigger function needs no execute privilege to fire).
-- - private.previous_consent_subject_hmacs(): the database owner only, as before.
-- - public.accept_invitation_with_color(), public.delete_own_account(),
--   public.request_account_deletion(): replaced with the same signature, they keep their
--   privileges (signed-in users and the server; never anon), set again here.

revoke execute on function private.household_make_couple_equal(uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.household_members_couple_after_delete()
  from public, anon, authenticated, service_role;
revoke execute on function private.previous_consent_subject_hmacs(text)
  from public, anon, authenticated, service_role;

revoke execute on function public.accept_invitation_with_color(text, public.member_color) from public, anon;
grant execute on function public.accept_invitation_with_color(text, public.member_color) to authenticated;
revoke execute on function public.delete_own_account(boolean) from public, anon;
grant execute on function public.delete_own_account(boolean) to authenticated;
revoke execute on function public.request_account_deletion(boolean) from public, anon;
grant execute on function public.request_account_deletion(boolean) to authenticated;
