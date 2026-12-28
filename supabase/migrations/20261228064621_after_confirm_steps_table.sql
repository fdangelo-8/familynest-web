-- Issue #1105 (richiesta-db of A20 #553, CA-S14b): the step after the confirmation of the
-- address, kept on the server.
--
-- private.after_confirm_steps: at most one row per account, only while the step is open.
-- No row = 'none'. Every existing account starts with no row, so with the step off: this
-- migration writes no data.
--
-- The table is in the private schema, which the Data API does not expose. RLS is enabled
-- with no policy, and no API role (anon, authenticated, service_role) has any privilege on
-- it: only the owner (postgres) reads and writes it, through the trigger on auth.users and
-- the RPCs of the functions migration, always on the account of the verified session.
--
-- Stored personal data (privacy skill): none beyond the id of the account and two
-- instants. No address, no name, no household (the step comes before any Nest: justified
-- exception to the household_id rule, as private.account_deletion_requests). The row goes
-- with the account (on delete cascade).

create table private.after_confirm_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  step public.after_confirm_step not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- One open step per account; the unique index is also the index of the foreign key.
  constraint after_confirm_steps_user_id_key unique (user_id),
  -- 'none' is never stored: it is the absence of a row.
  constraint after_confirm_steps_step_open check (step in ('password', 'consents'))
);

alter table private.after_confirm_steps enable row level security;

revoke all on table private.after_confirm_steps from public, anon, authenticated, service_role;
