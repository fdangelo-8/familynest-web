-- Issue #942: revoked_at is set exactly on the revoked invitations (trigger
-- invitations_set_revoked_at, backfill of the previous migration). Like
-- invitations_accepted_at_iff_accepted. The table is small (a few rows per household):
-- the check is added and validated at once.

alter table public.invitations
  add constraint invitations_revoked_at_iff_revoked check ((status = 'revoked') = (revoked_at is not null));
