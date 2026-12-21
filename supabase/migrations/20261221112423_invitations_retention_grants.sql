-- Issue #942: privileges of the functions of the invitations_retention_functions_and_triggers
-- migration. No table privilege and no policy changes.
--
-- - private.purge_invitations(timestamptz): the job of the retention rule, for every
--   household. Only the pg_cron job runs it, as the database owner (LEZIONI: the global work
--   only from the job, via private). No API role, not even service_role; never PUBLIC (CA-14).
-- - private.invitation_retention(): the 30 days, read by the job and by
--   private.invitation_expired_inviter() as the database owner. No API role.
-- - private.invitations_set_revoked_at(): trigger function, no API role (as the other
--   trigger functions of invitations, 20261022194756).
-- - private.invitation_expired_inviter(uuid): replaced with `create or replace`, privileges
--   unchanged; set again here exactly as in 20261221103557: no API role, never PUBLIC.

revoke execute on function private.purge_invitations(timestamptz) from public, anon, authenticated, service_role;
revoke execute on function private.invitation_retention() from public, anon, authenticated, service_role;
revoke execute on function private.invitations_set_revoked_at() from public, anon, authenticated, service_role;
revoke execute on function private.invitation_expired_inviter(uuid) from public, anon, authenticated, service_role;
