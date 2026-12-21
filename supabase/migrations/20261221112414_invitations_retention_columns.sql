-- Issue #942 (after #892): retention of the invitations. Columns and indexes only; the
-- rules are in private.purge_invitations() (invitations_retention_functions_and_triggers
-- migration), run every hour by pg_cron (schedule_invitations_purge migration).
--
-- Times of the rule (decision of 21/12 on #942, default of legale-privacy, modifiable by
-- Francesco):
-- - R1: message emptied (null) once the invitation is no longer valid (accepted, revoked or
--   expired), within 24 hours (at the next run of the job);
-- - R2: a revoked invitation is deleted 30 days after the revocation (revoked_at), with its
--   rows of private.invitation_link_requests (cascade);
-- - R3: a pending invitation expired for 30 days or more stays, lightened:
--   invited_by_member_id null, message null, token replaced by a new random one;
-- - R4: the token of an accepted invitation is replaced, within 24 hours of the acceptance;
-- - R5: the rows of private.invitation_link_requests are deleted 30 days after created_at.
-- The 30 days are written once, in private.invitation_retention().
--
-- 1. public.invitations.revoked_at: when the invitation was revoked. R2 counts its 30 days
--    from here and not from updated_at, which the job itself changes (R1) (CA-6). Set by the
--    trigger invitations_set_revoked_at (next migration); for the rows already revoked the
--    backfill migration copies updated_at; then the check invitations_revoked_at_iff_revoked
--    holds for every row. Nullable here so that the column is added without rewriting the
--    table.
-- 2. public.invitations.token_replaced: true once the job has replaced the token (R3, R4).
--    The job replaces a token only once, so a second run changes nothing (CA-13). It says
--    nothing about the person; the old token is not kept anywhere.
--
-- Privileges: no change. authenticated keeps `select` on the table (its policy shows only
-- the invitations of its own household to who organises: they can see the two new
-- columns, which carry no personal data) and its column privileges for insert (household_id,
-- member_id, message) and update (status), so it cannot write the new columns (42501).
-- service_role keeps the default privileges of Supabase on the whole table, new columns
-- included: the trigger invitations_set_revoked_at (next migration) ignores what any API
-- role, service_role included, writes in them (review of #962).

alter table public.invitations
  add column revoked_at timestamptz,
  add column token_replaced boolean not null default false;

-- R2: the revoked invitations by date of revocation.
create index invitations_revoked_at_idx
  on public.invitations (revoked_at)
  where status = 'revoked';

-- R1, R3, R4: only the rows with something still to clear (a message, or a token not yet
-- replaced). Once the job has passed, accepted and lightened rows leave the index.
create index invitations_retention_pending_work_idx
  on public.invitations (status, expires_at)
  where message is not null or not token_replaced;

-- R5: the requests for a new link by age (the existing index starts with invitation_id).
create index invitation_link_requests_created_at_idx
  on private.invitation_link_requests (created_at);
