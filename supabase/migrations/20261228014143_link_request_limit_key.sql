-- Issue #1096 (richiesta-db of #1087, part A): the secret key of the fingerprint of the IP.
-- 32 random bytes drawn by the database (pgcrypto) when this migration is applied, on every
-- database on its own: the key is never written in a file, a log or the repository (which
-- is public). Only the owner of the tables (postgres) can read it; the functions use it,
-- and never return it. Idempotent: an existing key is kept.

insert into private.link_request_hmac_key (id, key)
values (true, extensions.gen_random_bytes(32))
on conflict (id) do nothing;
