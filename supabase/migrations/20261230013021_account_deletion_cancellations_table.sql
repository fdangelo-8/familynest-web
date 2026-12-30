-- Issue #1117 (for A19 #552, opinion C3 of legale-privacy): the sign of the return.
--
-- When a new sign-in takes a deletion request away (trigger on auth.sessions, #513), the
-- person must be told once: «Hai annullato l'eliminazione del tuo account.». The trigger
-- leaves a sign here; take_my_account_deletion_cancelled() gives it once and deletes it
-- (functions migration).
--
-- private.account_deletion_cancellations: one row per account at most.
-- - user_id: the account (on delete cascade: the sign goes with the account);
-- - cancelled_at: when the sign-in took the request away. The sign counts for 30 days at
--   most: take_my_account_deletion_cancelled() ignores an older one and the hourly job of
--   the account deletes it.
-- Nothing else: no household, no session, no IP, no user agent, no date of the request.
-- Personal to the account, not to the household (as private.account_deletion_requests):
-- no household_id. The other adults of the household, administrators included, never read
-- it. Nothing about children.
--
-- RLS is enabled here, in the same migration that creates the table, with no policy: no API
-- role reads or writes it (the "private" schema is not exposed by the Data API; privileges
-- revoked below and checked again in the grants migration). Only the functions of the
-- database use it.

create table private.account_deletion_cancellations (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cancelled_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- The purge after 30 days (hourly job). The primary key indexes the foreign key.
create index account_deletion_cancellations_cancelled_at_idx
  on private.account_deletion_cancellations (cancelled_at);

alter table private.account_deletion_cancellations enable row level security;

revoke all on table private.account_deletion_cancellations from public, anon, authenticated, service_role;
