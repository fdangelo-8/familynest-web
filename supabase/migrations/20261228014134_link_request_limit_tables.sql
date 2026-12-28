-- Issue #1096 (richiesta-db of #1087, part A): limit of the requests of «Mandami un link
-- nuovo» (POST /accesso/link-scaduto/richiesta), counted per IP of the client.
--
-- 1. private.link_request_attempts: one row per counted request, with only the keyed
--    fingerprint of the IP and the instant. Rows older than 10 minutes are useless and are
--    deleted by public.consume_link_request_slot() and, at least once a day, by the pg_cron
--    job (schedule_link_request_attempts_purge migration).
-- 2. private.link_request_hmac_key: the secret key of the fingerprint, one row. It is drawn
--    at random by the database when the link_request_limit_key migration is applied: it is
--    never written in any file of the repository.
--
-- Both tables are in the private schema, which the Data API does not expose. RLS is enabled
-- with no policy, and no API role (anon, authenticated, service_role) has any privilege on
-- them: only the owner (postgres) reads and writes them, through the functions.
--
-- Stored personal data (privacy skill): the IP is personal data, used only for this limit
-- (legitimate interest in the security of the service, #1087). Never stored in clear: only
-- HMAC-SHA256(key, IP), which cannot be reversed or recomputed without the key. No account,
-- no address, no household (the request arrives before any sign-in: justified exception to
-- the household_id rule, #1087), nothing about children.

-- ===========================================================================
-- 1. private.link_request_attempts
-- ===========================================================================
-- key_hash: HMAC-SHA256 of the IP of the client (or of the common key «unknown»), computed
-- only by private.link_request_key_hash().
create table private.link_request_attempts (
  id uuid primary key default gen_random_uuid(),
  key_hash bytea not null,
  created_at timestamptz not null default now(),

  -- HMAC-SHA256: 32 bytes.
  constraint link_request_attempts_key_hash_length check (octet_length(key_hash) = 32)
);

-- The count of the limit (the rows of one key in the last 10 minutes) and its cleaning.
create index link_request_attempts_key_hash_created_at_idx
  on private.link_request_attempts (key_hash, created_at);
-- The daily purge (rows older than 10 minutes, of every key).
create index link_request_attempts_created_at_idx
  on private.link_request_attempts (created_at);

alter table private.link_request_attempts enable row level security;

revoke all on table private.link_request_attempts from public, anon, authenticated, service_role;

-- ===========================================================================
-- 2. private.link_request_hmac_key
-- ===========================================================================
-- At most one row (singleton: id is always true). key: 32 random bytes.
create table private.link_request_hmac_key (
  id boolean primary key default true,
  key bytea not null,
  created_at timestamptz not null default now(),

  constraint link_request_hmac_key_singleton check (id),
  constraint link_request_hmac_key_length check (octet_length(key) = 32)
);

alter table private.link_request_hmac_key enable row level security;

revoke all on table private.link_request_hmac_key from public, anon, authenticated, service_role;
