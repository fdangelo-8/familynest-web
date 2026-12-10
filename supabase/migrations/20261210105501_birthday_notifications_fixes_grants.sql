-- Issue #716 (DB-11b): the privileges of the two functions created again by the previous
-- migrations of #716. `create or replace` with the same signature keeps them already; they
-- are restated here, unchanged, so that the migration says who can call what.
-- - private.notification_is_visible(): the select policy of notifications runs it as the
--   reader (authenticated); never anon. Same as 20261126124929_notifications_2_policies_and_grants.
-- - public.snooze_child_birthday_alert(): the signed-in adults only; never anon. Same as
--   20261210094810_occasions_policies_and_grants.
revoke execute on function private.notification_is_visible(uuid) from public, anon;
grant execute on function private.notification_is_visible(uuid) to authenticated;

revoke execute on function public.snooze_child_birthday_alert(uuid) from public, anon;
grant execute on function public.snooze_child_birthday_alert(uuid) to authenticated;
