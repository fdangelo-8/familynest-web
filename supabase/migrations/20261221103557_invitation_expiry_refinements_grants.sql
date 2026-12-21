-- Issue #892: privileges of the two functions replaced by the
-- invitation_expired_inviter_thirty_days and renew_invitation_reads_link_requests
-- migrations. `create or replace` kept them; they are set again here exactly as before.
-- No table privilege and no policy changes.
--
-- - private.invitation_expired_inviter(uuid): the rule of «expired», called only by
--   public.invitation_preview() and public.request_invitation_link() (security definer) as
--   their owner: no API role, never PUBLIC (as 20261220143148).
-- - public.renew_invitation(uuid): «Manda di nuovo», signed-in callers only (the function
--   lets through only who organises); never PUBLIC, anon nor service_role (as
--   20261127151325).

revoke execute on function private.invitation_expired_inviter(uuid) from public, anon, authenticated, service_role;

revoke execute on function public.renew_invitation(uuid) from public, anon, service_role;
grant execute on function public.renew_invitation(uuid) to authenticated;
