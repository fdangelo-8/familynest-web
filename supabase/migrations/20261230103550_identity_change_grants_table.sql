-- Issue #1161 (point 1): server-side protection for changes to the identities of the account.
--
-- private.identity_change_grants: a short, single-use permission to add (link) or remove
-- (unlink) one identity of the account. At most one row per account and action: a new
-- permission replaces the previous one. A row is written only by
-- public.allow_identity_change() (functions migration), always for the account of the
-- verified session, and is deleted by the triggers on auth.identities when it is used, or
-- by the purge when it expires.
--
-- - link: the provider that may be added ('google' or 'apple'); identity_id is null.
-- - unlink: the id of the identity of the account that may be removed; provider is null.
--
-- The table is in the private schema, which the Data API does not expose. RLS is enabled
-- with no policy, and no API role (anon, authenticated, service_role) has any privilege on
-- it: only the owner (postgres) reads and writes it, through the functions migration.
--
-- Stored personal data (privacy skill): none beyond the id of the account, the name of a
-- provider or the id of one of its identities, and two instants. No address, no household
-- (the identities belong to the account, not to a Nest: justified exception to the
-- household_id rule, as private.after_confirm_steps). The row goes with the account
-- (on delete cascade) and lives at most a few minutes.

create table private.identity_change_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  provider text,
  identity_id uuid,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),

  -- One permission per account and action; the unique index is also the index of the
  -- foreign key (leading column user_id).
  constraint identity_change_grants_user_id_action_key unique (user_id, action),
  constraint identity_change_grants_action_check check (action in ('link', 'unlink')),
  constraint identity_change_grants_target_check check (
    (action = 'link' and provider in ('google', 'apple') and identity_id is null)
    or (action = 'unlink' and provider is null and identity_id is not null)
  )
);

-- The purge of the expired permissions.
create index identity_change_grants_expires_at_idx
  on private.identity_change_grants (expires_at);

alter table private.identity_change_grants enable row level security;

revoke all on table private.identity_change_grants from public, anon, authenticated, service_role;
