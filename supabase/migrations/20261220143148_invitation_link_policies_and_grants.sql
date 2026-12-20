-- Issue #869 (DB-8 #517): privileges of the functions of the invitation_link_functions
-- migration. No table privilege and no policy changes.
--
-- Who can do what:
-- - public.invitation_preview(text): dropped and created again, so its privileges are set
--   again exactly as before (20261118002241 kept those of 20261030133347): anonymous and
--   signed-in callers (the welcome page and the page «Link scaduto» are shown before signing
--   in), the administrative key as before; never PUBLIC.
-- - public.request_invitation_link(text): «Chiedi un link nuovo» on the page «Link scaduto»,
--   shown before signing in: anonymous and signed-in callers only, as request_helper_relay()
--   (DB-21). Never PUBLIC nor service_role. It answers nothing and tells nothing: the only
--   effect is the notification of who invited, inside the household of the invitation.
-- - private.invitation_link_requests: no API role (tables migration).
-- - public.notifications: the select policy is unchanged and uses
--   private.notification_is_visible(): only who invited reads the new notification, while
--   the invited adult is in the household without an account. Other households: 0 rows.
--   anon: nothing. No API role writes notifications.
-- - private.notification_is_visible() and private.push_schedule(): replaced with
--   `create or replace`, privileges unchanged, set again here.
-- - private.invitation_expired_inviter(uuid): the rule of «expired», called only by the two
--   security definer functions above as their owner: no API role, never PUBLIC.

revoke execute on function public.invitation_preview(text) from public;
grant execute on function public.invitation_preview(text) to anon, authenticated, service_role;

revoke execute on function public.request_invitation_link(text) from public, anon, authenticated, service_role;
grant execute on function public.request_invitation_link(text) to anon, authenticated;

revoke execute on function private.notification_is_visible(uuid) from public, anon, service_role;
grant execute on function private.notification_is_visible(uuid) to authenticated;
revoke execute on function private.push_schedule(uuid, boolean) from public, anon, authenticated, service_role;
revoke execute on function private.invitation_expired_inviter(uuid) from public, anon, authenticated, service_role;
