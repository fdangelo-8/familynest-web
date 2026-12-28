-- Limit of the requests of «Mandami un link nuovo», per IP of the client (issue #1096,
-- requirement in #1087, CA-10 … CA-13): private.link_request_attempts,
-- private.link_request_hmac_key, private.link_request_key_hash(),
-- public.consume_link_request_slot(), private.purge_link_request_attempts() and its pg_cron
-- job. Limit per key: 5 requests in the last 10 minutes.
-- A = Marco (Casa D'Angelo), B = Giulia (Casa Bianchi), seed accounts.
-- IPs of documentation only (203.0.113.x, 198.51.100.x, 2001:db8::/32).
begin;
create extension if not exists pgtap with schema extensions;

select plan(79);

-- ---------------------------------------------------------------------------
-- Schema, privileges, schedule
-- ---------------------------------------------------------------------------
select has_table('private', 'link_request_attempts', 'link_request_attempts exists in private');
select has_table('private', 'link_request_hmac_key', 'link_request_hmac_key exists in private');
select hasnt_table('public', 'link_request_attempts', 'no link_request_attempts in the exposed schema');
select columns_are(
  'private', 'link_request_attempts', array['id', 'key_hash', 'created_at'],
  'link_request_attempts has only the fingerprint and the instant (no IP column)'
);
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('private.link_request_attempts'::regclass, 'private.link_request_hmac_key'::regclass))
  and not exists (
    select 1 from pg_policy p
    where p.polrelid in ('private.link_request_attempts'::regclass, 'private.link_request_hmac_key'::regclass)
  ),
  'RLS is enabled on both tables, with no policy'
);
select has_index(
  'private', 'link_request_attempts', 'link_request_attempts_key_hash_created_at_idx', array['key_hash', 'created_at'],
  'the requests are indexed by key and instant'
);
select has_index(
  'private', 'link_request_attempts', 'link_request_attempts_created_at_idx', array['created_at'],
  'the requests are indexed by instant for the purge'
);
select is_empty(
  $$ select r.role || ' ' || t.tbl || ' ' || p.privilege
     from (values ('anon'), ('authenticated'), ('service_role')) r (role),
          (values ('private.link_request_attempts'), ('private.link_request_hmac_key')) t (tbl),
          (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) p (privilege)
     where has_table_privilege(r.role, t.tbl, p.privilege) $$,
  'no API role has any privilege on the two tables'
);
select is_empty(
  $$ select r.role || ' ' || t.tbl || ' ' || p.privilege
     from (values ('anon'), ('authenticated'), ('service_role')) r (role),
          (values ('private.link_request_attempts'), ('private.link_request_hmac_key')) t (tbl),
          (values ('select'), ('insert'), ('update'), ('references')) p (privilege)
     where has_any_column_privilege(r.role, t.tbl, p.privilege) $$,
  'no API role has any column privilege on the two tables'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.consume_link_request_slot(text)'::regprocedure),
  'consume_link_request_slot is security definer with an empty search_path'
);
select ok(
  has_function_privilege('service_role', 'public.consume_link_request_slot(text)', 'execute')
  and not has_function_privilege('anon', 'public.consume_link_request_slot(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.consume_link_request_slot(text)', 'execute')
  and not has_function_privilege('public', 'public.consume_link_request_slot(text)', 'execute'),
  'only service_role can execute consume_link_request_slot'
);
select is_empty(
  $$ select r.role || ' ' || f.fn
     from (values ('anon'), ('authenticated'), ('service_role'), ('public')) r (role),
          (values ('private.link_request_key_hash(text)'), ('private.purge_link_request_attempts(timestamptz)')) f (fn)
     where has_function_privilege(r.role, f.fn, 'execute') $$,
  'no API role, not even the administrative key, can compute a fingerprint or run the purge'
);
select ok(
  (select bool_and(not p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in ('private.link_request_key_hash(text)'::regprocedure,
                   'private.purge_link_request_attempts(timestamptz)'::regprocedure)),
  'the fingerprint and the purge run as their caller with an empty search_path'
);
select results_eq(
  $$ select j.schedule, j.command, j.active from cron.job j where j.jobname = 'purge-link-request-attempts' $$,
  $$ values ('43 * * * *'::text, 'select private.purge_link_request_attempts(now());'::text, true) $$,
  'pg_cron runs the purge every hour'
);
select results_eq(
  $$ select count(*)::integer, bool_and(octet_length(k.key) = 32) from private.link_request_hmac_key k $$,
  $$ values (1, true) $$,
  'one secret key of 32 bytes, drawn when the migration was applied'
);

-- ---------------------------------------------------------------------------
-- CA-13: anon and authenticated get «permission denied» on the table, the key and the
-- function (no user of any household sees or adds rows of the limit)
-- ---------------------------------------------------------------------------
set local request.method to 'POST';

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select public.consume_link_request_slot('203.0.113.1') $$,
  '42501', null,
  'CA-13: anon cannot execute the function'
);
select throws_ok(
  $$ select 1 from private.link_request_attempts $$,
  '42501', null,
  'CA-13: anon cannot read the table'
);
select throws_ok(
  $$ insert into private.link_request_attempts (key_hash) values (extensions.gen_random_bytes(32)) $$,
  '42501', null,
  'CA-13: anon cannot write the table'
);
select throws_ok(
  $$ update private.link_request_attempts set created_at = now() - interval '1 day' $$,
  '42501', null,
  'CA-13: anon cannot change the table'
);
select throws_ok(
  $$ delete from private.link_request_attempts $$,
  '42501', null,
  'CA-13: anon cannot delete from the table'
);
select throws_ok(
  $$ select 1 from private.link_request_hmac_key $$,
  '42501', null,
  'CA-13: anon cannot read the key'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.consume_link_request_slot('203.0.113.1') $$,
  '42501', null,
  'CA-13: A (Casa D''Angelo) cannot execute the function'
);
select throws_ok(
  $$ select 1 from private.link_request_attempts $$,
  '42501', null,
  'CA-13: A cannot read the table'
);
select throws_ok(
  $$ insert into private.link_request_attempts (key_hash) values (extensions.gen_random_bytes(32)) $$,
  '42501', null,
  'CA-13: A cannot write the table'
);
select throws_ok(
  $$ update private.link_request_attempts set created_at = now() - interval '1 day' $$,
  '42501', null,
  'CA-13: A cannot move requests out of the window'
);
select throws_ok(
  $$ delete from private.link_request_attempts $$,
  '42501', null,
  'CA-13: A cannot delete from the table'
);
select throws_ok(
  $$ select 1 from private.link_request_hmac_key $$,
  '42501', null,
  'CA-13: A cannot read the key'
);
select throws_ok(
  $$ select private.link_request_key_hash('203.0.113.1') $$,
  '42501', null,
  'CA-13: A cannot compute a fingerprint'
);
select throws_ok(
  $$ select private.purge_link_request_attempts(now()) $$,
  '42501', null,
  'CA-13: A cannot run the purge'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.consume_link_request_slot('203.0.113.1') $$,
  '42501', null,
  'CA-13: B (Casa Bianchi) cannot execute the function'
);
select throws_ok(
  $$ select 1 from private.link_request_attempts $$,
  '42501', null,
  'CA-13: B cannot read the table'
);
select throws_ok(
  $$ insert into private.link_request_attempts (key_hash) values (extensions.gen_random_bytes(32)) $$,
  '42501', null,
  'CA-13: B cannot write the table'
);
select throws_ok(
  $$ delete from private.link_request_attempts $$,
  '42501', null,
  'CA-13: B cannot delete from the table'
);

-- The administrative key only executes the function: no direct access to the rows or the key.
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok(
  $$ select 1 from private.link_request_attempts $$,
  '42501', null,
  'the administrative key cannot read the table'
);
select throws_ok(
  $$ insert into private.link_request_attempts (key_hash) values (extensions.gen_random_bytes(32)) $$,
  '42501', null,
  'the administrative key cannot write the table'
);
select throws_ok(
  $$ select 1 from private.link_request_hmac_key $$,
  '42501', null,
  'the administrative key cannot read the key'
);
select throws_ok(
  $$ select private.link_request_key_hash('203.0.113.1') $$,
  '42501', null,
  'the administrative key cannot compute a fingerprint'
);
select throws_ok(
  $$ select private.purge_link_request_attempts(now()) $$,
  '42501', null,
  'the administrative key cannot run the purge'
);

-- ---------------------------------------------------------------------------
-- Only POST through the Data API, refused before recording
-- ---------------------------------------------------------------------------
set local request.method to 'GET';
select throws_ok($$ select public.consume_link_request_slot('203.0.113.1') $$, 'P0001', 'use POST', 'GET is refused');
set local request.method to 'HEAD';
select throws_ok($$ select public.consume_link_request_slot('203.0.113.1') $$, 'P0001', 'use POST', 'HEAD is refused');
set local request.method to 'PUT';
select throws_ok($$ select public.consume_link_request_slot('203.0.113.1') $$, 'P0001', 'use POST', 'PUT is refused');
set local request.method to 'PATCH';
select throws_ok($$ select public.consume_link_request_slot('203.0.113.1') $$, 'P0001', 'use POST', 'PATCH is refused');
set local request.method to 'DELETE';
select throws_ok($$ select public.consume_link_request_slot('203.0.113.1') $$, 'P0001', 'use POST', 'DELETE is refused');
set local request.method to 'POST';

reset role;
select is(
  (select count(*)::integer from private.link_request_attempts),
  0,
  'the refused calls recorded nothing'
);

-- ---------------------------------------------------------------------------
-- CA-10: 6 calls in a row from the same IP → 5 «ammessa», then «oltre il limite»;
-- 5 rows for that key
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(
  (select count(*)::integer
   from (select public.consume_link_request_slot('203.0.113.10') as allowed from generate_series(1, 5)) s
   where s.allowed),
  5,
  'CA-10: the first 5 requests of 203.0.113.10 are allowed'
);
select is(public.consume_link_request_slot('203.0.113.10'), false, 'CA-10: the 6th request is over the limit');

reset role;
select is(
  (select count(*)::integer from private.link_request_attempts a
   where a.key_hash = private.link_request_key_hash('203.0.113.10')),
  5,
  'CA-10: the table has 5 rows for that key (the 6th is not recorded)'
);
select is(
  (select count(*)::integer from private.link_request_attempts),
  5,
  'CA-10: and no other row'
);
-- A bigint advisory lock shows in pg_locks as classid (high 32 bits), objid (low 32 bits)
-- and objsubid 1.
create function pg_temp.holds_link_request_lock(p_client_ip text)
returns boolean
language sql
as $$
  select exists (
    select 1
    from pg_locks l,
         lateral (select hashtextextended(
           'private.link_request_attempts:' || encode(private.link_request_key_hash(p_client_ip), 'hex'), 0
         ) as k) h
    where l.locktype = 'advisory'
      and l.pid = pg_backend_pid()
      and l.granted
      and l.mode = 'ExclusiveLock'
      and l.objsubid = 1
      and l.classid = ((h.k >> 32) & 4294967295)::text::oid
      and l.objid = (h.k & 4294967295)::text::oid
  );
$$;
select ok(
  pg_temp.holds_link_request_lock('203.0.113.10'),
  'the requests of 203.0.113.10 are serialised by the transaction advisory lock of its own key'
);
select ok(
  not pg_temp.holds_link_request_lock('203.0.113.99'),
  'no lock is taken for a key that made no request'
);

set local role service_role;
select is(public.consume_link_request_slot('198.51.100.20'), true,
  'another IP (198.51.100.20) is not affected by the limit of 203.0.113.10');
select is(public.consume_link_request_slot('203.0.113.10'), false,
  '203.0.113.10 stays over the limit');

-- ---------------------------------------------------------------------------
-- CA-11: a row of the same key of 11 minutes ago and 4 recent ones → «ammessa», and the row
-- of 11 minutes ago is gone
-- ---------------------------------------------------------------------------
reset role;
delete from private.link_request_attempts;
insert into private.link_request_attempts (key_hash, created_at)
select private.link_request_key_hash('203.0.113.11'), t
from (values (now() - interval '11 minutes'), (now() - interval '9 minutes'), (now() - interval '5 minutes'),
             (now() - interval '1 minute'), (now())) v (t);

set local role service_role;
select is(public.consume_link_request_slot('203.0.113.11'), true,
  'CA-11: with 4 recent rows and one of 11 minutes ago the request is allowed');

reset role;
select is(
  (select count(*)::integer from private.link_request_attempts a
   where a.key_hash = private.link_request_key_hash('203.0.113.11')
     and a.created_at = now() - interval '11 minutes'),
  0,
  'CA-11: after the call the row of 11 minutes ago is gone'
);
select is(
  (select count(*)::integer from private.link_request_attempts a
   where a.key_hash = private.link_request_key_hash('203.0.113.11')),
  5,
  'CA-11: the 4 recent rows stay, plus the new one'
);

set local role service_role;
select is(public.consume_link_request_slot('203.0.113.11'), false,
  'CA-11: 5 rows in the last 10 minutes refuse the next one');

-- The edge of the window: a row of exactly 10 minutes ago no longer counts.
reset role;
update private.link_request_attempts a
set created_at = now() - interval '10 minutes'
where a.id = (
  select b.id from private.link_request_attempts b
  where b.key_hash = private.link_request_key_hash('203.0.113.11')
  order by b.created_at, b.id
  limit 1
);

set local role service_role;
select is(public.consume_link_request_slot('203.0.113.11'), true,
  'a row of exactly 10 minutes ago no longer counts');

-- ---------------------------------------------------------------------------
-- CA-12: the IP 203.0.113.7 appears in no column of the table
-- ---------------------------------------------------------------------------
reset role;
delete from private.link_request_attempts;

set local role service_role;
select is(public.consume_link_request_slot('203.0.113.7'), true, 'CA-12: a request of 203.0.113.7 is recorded');

reset role;
select is((select count(*)::integer from private.link_request_attempts), 1, 'CA-12: one row');
select is_empty(
  $$ select a.id
     from private.link_request_attempts a
     where a::text like '%203.0.113.7%'
        or a.id::text like '%203.0.113.7%'
        or a.key_hash::text like '%203.0.113.7%'
        or encode(a.key_hash, 'escape') like '%203.0.113.7%'
        or a.created_at::text like '%203.0.113.7%' $$,
  'CA-12: 203.0.113.7 appears in no column, read as text'
);
select ok(
  (select a.key_hash <> extensions.digest('203.0.113.7', 'sha256')
      and a.key_hash <> extensions.digest('ip4:203.0.113.7', 'sha256')
      and a.key_hash <> extensions.hmac('ip4:203.0.113.7', '', 'sha256')
   from private.link_request_attempts a),
  'CA-12: the fingerprint is not a plain hash of the IP: it needs the secret key'
);
select is(
  (select a.key_hash from private.link_request_attempts a),
  (select extensions.hmac(convert_to('ip4:203.0.113.7', 'UTF8'), k.key, 'sha256') from private.link_request_hmac_key k),
  'CA-12: the fingerprint is the HMAC-SHA256 of the IP with the secret key'
);

-- ---------------------------------------------------------------------------
-- The key of the count
-- ---------------------------------------------------------------------------
select is(
  (select count(distinct private.link_request_key_hash(v.ip))::integer
   from (values (null::text), (''), ('   '), (repeat('1', 65)), ('not-an-ip'), ('203.0.113.0/24'),
                ('2001:db8::/64'), ('unknown')) v (ip)),
  1,
  'null, empty, longer than 64 characters, malformed or with a netmask: one common key'
);
select isnt(
  private.link_request_key_hash(null),
  private.link_request_key_hash('203.0.113.7'),
  'the common key is not the key of a real IP'
);
select is(
  private.link_request_key_hash(' 203.0.113.7 '),
  private.link_request_key_hash('203.0.113.7'),
  'spaces around the IP do not change the key'
);
select is(
  private.link_request_key_hash('::ffff:203.0.113.7'),
  private.link_request_key_hash('203.0.113.7'),
  'an IPv4 written as IPv6 counts as that IPv4'
);
select isnt(
  private.link_request_key_hash('203.0.113.8'),
  private.link_request_key_hash('203.0.113.7'),
  'two IPv4 addresses have two keys'
);
select is(
  private.link_request_key_hash('2001:db8:1:2:ffff::9'),
  private.link_request_key_hash('2001:0db8:0001:0002::1'),
  'two IPv6 addresses of the same /64 share the key'
);
select isnt(
  private.link_request_key_hash('2001:db8:1:3::1'),
  private.link_request_key_hash('2001:db8:1:2::1'),
  'two IPv6 networks /64 have two keys'
);

set local role service_role;
select is(
  (select count(*)::integer
   from (select public.consume_link_request_slot(v.ip) as allowed
         from (values (null::text), (''), (repeat('1', 65)), ('not-an-ip'), ('203.0.113.0/24')) v (ip)) s
   where s.allowed),
  5,
  'the first 5 requests without a valid IP are allowed'
);
select is(public.consume_link_request_slot('garbage'), false,
  'the 6th request without a valid IP is over the limit (common key)');
select is(public.consume_link_request_slot('203.0.113.7'), true,
  'a valid IP is not affected by the common key');

-- ---------------------------------------------------------------------------
-- Purge of the requests older than 10 minutes
-- ---------------------------------------------------------------------------
reset role;
delete from private.link_request_attempts;
insert into private.link_request_attempts (key_hash, created_at)
values
  (private.link_request_key_hash('203.0.113.20'), now() - interval '25 hours'),
  (private.link_request_key_hash('203.0.113.20'), now() - interval '11 minutes'),
  (private.link_request_key_hash('203.0.113.20'), now() - interval '10 minutes'),
  (private.link_request_key_hash('203.0.113.20'), now() - interval '9 minutes'),
  (private.link_request_key_hash('198.51.100.21'), now() - interval '2 hours'),
  (private.link_request_key_hash('198.51.100.21'), now());

select is(private.purge_link_request_attempts(now()), 4,
  'the purge deletes the 4 requests of 10 minutes ago or older, of every key');
select results_eq(
  $$ select a.created_at from private.link_request_attempts a order by a.created_at $$,
  $$ values (now() - interval '9 minutes'), (now()) $$,
  'the purge keeps the requests younger than 10 minutes'
);

insert into private.link_request_attempts (key_hash, created_at)
values (private.link_request_key_hash('203.0.113.20'), now() - interval '2 days');
-- The command of the pg_cron job, run as the database owner like the job.
select lives_ok(
  (select j.command from cron.job j where j.jobname = 'purge-link-request-attempts'),
  'the scheduled purge runs'
);
select results_eq(
  $$ select count(*)::integer, count(*) filter (where a.created_at <= now() - interval '10 minutes')::integer
     from private.link_request_attempts a $$,
  $$ values (2, 0) $$,
  'the scheduled purge deletes the old requests and keeps the recent ones'
);
select throws_ok(
  $$ select private.purge_link_request_attempts(null) $$,
  '22004', null,
  'the reference time is required'
);

-- ---------------------------------------------------------------------------
-- Without the key the function fails (the server sends no mail) and records nothing
-- ---------------------------------------------------------------------------
delete from private.link_request_attempts;
delete from private.link_request_hmac_key;

set local role service_role;
select throws_ok(
  $$ select public.consume_link_request_slot('203.0.113.30') $$,
  '55000', 'the key of the link request limit is missing',
  'without the key the function raises an error, without the IP in the message'
);

reset role;
select is((select count(*)::integer from private.link_request_attempts), 0,
  'without the key nothing is recorded');

select * from finish();
rollback;
