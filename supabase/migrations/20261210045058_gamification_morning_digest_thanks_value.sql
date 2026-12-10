-- Issue #532 (DB-22 «Gamification», R2): the line «grazie» of the morning digest. Only the
-- value here, in a migration of its own (`alter type ... add value` is never in the same
-- migration that uses it). The switch digest_thanks already exists (DB-2, #511, on by
-- default); private.morning_digest() gives the line from the functions migration of DB-22.

alter type public.morning_digest_line add value if not exists 'thanks';
