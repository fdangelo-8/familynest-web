-- Issue #942 (CA-6): the invitations already revoked before this change have no
-- revoked_at. For them the revocation is the last change of the row: revoked_at takes its
-- updated_at (the value before this statement; SET reads the old row). The trigger
-- invitations_set_updated_at moves updated_at to now() on these rows: no page reads a
-- revoked invitation, so nothing visible changes, and the clock of R2 is revoked_at.
-- After this migration every revoked row has revoked_at; the next migration adds the check.

update public.invitations i
set revoked_at = i.updated_at
where i.status = 'revoked'
  and i.revoked_at is null;
