-- Limit of the attempts of «Collega iCloud» (issue #1227, richiesta-db of #36, spec
-- 36-calendari-icloud.md §7): the value 'icloud' of calendar_provider,
-- public.calendar_link_attempts, public.begin_icloud_link_attempt(),
-- public.end_icloud_link_attempt(), private.purge_calendar_link_attempts() and its pg_cron
-- job. Limit per adult: 5 attempts in the last 15 minutes.
-- Seed: A = Marco (Casa D'Angelo, member a1…01; Laura a1…02 is an adult without account),
-- B = Giulia (Casa Bianchi, member b1…01), B2 = Paolo (Casa Bianchi, member b1…02),
-- C = Chiara (no household).
-- pgTAP runs in one session, so two calls really in parallel cannot be shown here: the
-- serialisation is checked through the advisory lock held by the transaction (as in
-- link_request_attempts.test.sql). Every check runs inside one transaction, so now() is the
-- same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(111);

-- The error of a statement as the caller receives it: code, message, detail and hint.
-- '{}' when the statement works. Created in pg_temp: gone with the session.
create function pg_temp.error_of(p_sql text)
returns jsonb
language plpgsql
as $$
declare
  v_state text;
  v_message text;
  v_detail text;
  v_hint text;
begin
  execute p_sql;
  return '{}'::jsonb;
exception when others then
  get stacked diagnostics
    v_state = returned_sqlstate,
    v_message = message_text,
    v_detail = pg_exception_detail,
    v_hint = pg_exception_hint;
  return jsonb_build_object(
    'state', v_state, 'message', v_message,
    'detail', coalesce(v_detail, ''), 'hint', coalesce(v_hint, '')
  );
end;
$$;

-- A bigint advisory lock shows in pg_locks as classid (high 32 bits), objid (low 32 bits)
-- and objsubid 1.
create function pg_temp.holds_attempts_lock(p_member_id uuid)
returns boolean
language sql
as $$
  select exists (
    select 1
    from pg_locks l,
         lateral (select hashtextextended('public.calendar_link_attempts:' || p_member_id::text, 0) as k) h
    where l.locktype = 'advisory'
      and l.pid = pg_backend_pid()
      and l.granted
      and l.mode = 'ExclusiveLock'
      and l.objsubid = 1
      and l.classid = ((h.k >> 32) & 4294967295)::text::oid
      and l.objid = (h.k & 4294967295)::text::oid
  );
$$;

-- ---------------------------------------------------------------------------
-- The provider iCloud
-- ---------------------------------------------------------------------------
select ok(
  'icloud' = any (enum_range(null::public.calendar_provider)::text[]),
  'calendar_provider has the value icloud'
);
select is(
  (select p.prosrc ~ '''google''' and p.prosrc !~ '''icloud'''
   from pg_proc p where p.oid = 'private.calendar_accounts_after_delete()'::regprocedure),
  true,
  'the trigger of the revocation queue still names only google'
);

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
select has_table('public', 'calendar_link_attempts', 'calendar_link_attempts exists');
select columns_are(
  'public', 'calendar_link_attempts',
  array['id', 'household_id', 'member_id', 'member_kind', 'created_at'],
  'calendar_link_attempts has only the adult, the household and the instant (no mail, no password, no provider)'
);
select results_eq(
  $$ select a.attname::text collate "default", a.atttypid::oid, a.attnotnull
     from pg_attribute a
     where a.attrelid = 'public.calendar_link_attempts'::regclass and a.attnum > 0 and not a.attisdropped
     order by a.attnum $$,
  $$ values ('id'::text, 'uuid'::regtype::oid, true),
            ('household_id', 'uuid'::regtype::oid, true),
            ('member_id', 'uuid'::regtype::oid, true),
            ('member_kind', 'public.member_kind'::regtype::oid, true),
            ('created_at', 'timestamptz'::regtype::oid, true) $$,
  'the types of the columns: uuid, the kind of the member and an instant'
);
select is_empty(
  $$ select a.attname
     from pg_attribute a
     join pg_type t on t.oid = a.atttypid
     where a.attrelid = 'public.calendar_link_attempts'::regclass and a.attnum > 0 and not a.attisdropped
       and (t.typcategory = 'S' or t.typname in ('json', 'jsonb', 'bytea', 'xml')) $$,
  'no column of text (or of any type that could hold a mail or a password)'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.calendar_link_attempts'::regclass),
  'RLS is enabled on calendar_link_attempts'
);
select is_empty(
  $$ select p.polname from pg_policy p where p.polrelid = 'public.calendar_link_attempts'::regclass $$,
  'calendar_link_attempts has no policy'
);
select has_index(
  'public', 'calendar_link_attempts', 'calendar_link_attempts_member_id_created_at_idx', array['member_id', 'created_at'],
  'the attempts are indexed by adult and instant (count of the limit, composite foreign key)'
);
select has_index(
  'public', 'calendar_link_attempts', 'calendar_link_attempts_household_id_idx', array['household_id'],
  'the foreign key towards households is indexed'
);
select has_index(
  'public', 'calendar_link_attempts', 'calendar_link_attempts_created_at_idx', array['created_at'],
  'the attempts are indexed by instant for the purge'
);
select results_eq(
  $$ select (select c.relname::text collate "default" from pg_class c
             where c.oid = k.confrelid and c.relnamespace = 'public'::regnamespace),
            k.confdeltype::text collate "default",
            (select array_agg(a.attname::text collate "default" order by u.ord)
             from unnest(k.conkey) with ordinality u (attnum, ord)
             join pg_attribute a on a.attrelid = k.conrelid and a.attnum = u.attnum)
     from pg_constraint k
     where k.conrelid = 'public.calendar_link_attempts'::regclass and k.contype = 'f'
     order by 1 $$,
  $$ values ('household_members'::text, 'c'::text, array['member_id', 'household_id', 'member_kind']),
            ('households', 'c', array['household_id']) $$,
  'composite foreign key towards household_members (id, household_id, kind) and towards households, both on delete cascade'
);
select throws_ok(
  $$ insert into public.calendar_link_attempts (household_id, member_id, member_kind)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000003', 'child') $$,
  '23514', null,
  'an attempt never belongs to a child'
);
select throws_ok(
  $$ insert into public.calendar_link_attempts (household_id, member_id)
     values ('22222222-2222-4222-8222-222222222222', 'a1000000-0000-4000-8000-000000000001') $$,
  '23503', null,
  'an attempt never points to an adult of another household'
);

-- ---------------------------------------------------------------------------
-- Privileges and schedule
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select r.role || ' ' || p.privilege
     from (values ('anon'), ('authenticated')) r (role),
          (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) p (privilege)
     where has_table_privilege(r.role, 'public.calendar_link_attempts', p.privilege) $$,
  'anon and authenticated have no privilege on calendar_link_attempts'
);
select is_empty(
  $$ select r.role || ' ' || p.privilege
     from (values ('anon'), ('authenticated')) r (role),
          (values ('select'), ('insert'), ('update'), ('references')) p (privilege)
     where has_any_column_privilege(r.role, 'public.calendar_link_attempts', p.privilege) $$,
  'anon and authenticated have no column privilege on calendar_link_attempts'
);
select ok(
  has_table_privilege('service_role', 'public.calendar_link_attempts', 'select')
  and has_table_privilege('service_role', 'public.calendar_link_attempts', 'update')
  and has_table_privilege('service_role', 'public.calendar_link_attempts', 'delete'),
  'the administrative key reads, moves and deletes the attempts (page tests: #36 CA-12, CA-14, CA-26)'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'] and p.provolatile = 'v')
   from pg_proc p
   where p.oid in ('public.begin_icloud_link_attempt(uuid)'::regprocedure,
                   'public.end_icloud_link_attempt(uuid, uuid, text)'::regprocedure)),
  'begin and end are volatile, security definer with an empty search_path'
);
select is(
  (select p.proargnames from pg_proc p where p.oid = 'public.begin_icloud_link_attempt(uuid)'::regprocedure),
  array['p_user_id', 'attempt_id', 'allowed', 'retry_after']::text[],
  'begin_icloud_link_attempt(p_user_id) returns attempt_id, allowed, retry_after'
);
select function_returns(
  'public', 'end_icloud_link_attempt', array['uuid', 'uuid', 'text'], 'void',
  'end_icloud_link_attempt returns nothing'
);
select is_empty(
  $$ select r.role || ' ' || f.fn
     from (values ('anon'), ('authenticated'), ('public')) r (role),
          (values ('public.begin_icloud_link_attempt(uuid)'), ('public.end_icloud_link_attempt(uuid, uuid, text)')) f (fn)
     where has_function_privilege(r.role, f.fn, 'execute') $$,
  'anon, authenticated and PUBLIC cannot execute begin and end'
);
select ok(
  has_function_privilege('service_role', 'public.begin_icloud_link_attempt(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.end_icloud_link_attempt(uuid, uuid, text)', 'execute'),
  'service_role executes begin and end'
);
select ok(
  (select p.proacl is not null and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)
   from pg_proc p where p.oid = 'public.begin_icloud_link_attempt(uuid)'::regprocedure)
  and (select p.proacl is not null and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)
   from pg_proc p where p.oid = 'public.end_icloud_link_attempt(uuid, uuid, text)'::regprocedure),
  'PUBLIC has no privilege on begin and end'
);
select is_empty(
  $$ select r.role
     from (values ('anon'), ('authenticated'), ('service_role'), ('public')) r (role)
     where has_function_privilege(r.role, 'private.purge_calendar_link_attempts(timestamptz)', 'execute') $$,
  'no API role, not even the administrative key, can run the purge'
);
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.purge_calendar_link_attempts(timestamptz)'::regprocedure),
  'the purge runs as its caller with an empty search_path'
);
select results_eq(
  $$ select j.schedule, j.command, j.active from cron.job j where j.jobname = 'purge-calendar-link-attempts' $$,
  $$ values ('*/15 * * * *'::text, 'select private.purge_calendar_link_attempts(now());'::text, true) $$,
  'pg_cron runs the purge every 15 minutes'
);

-- ---------------------------------------------------------------------------
-- #36 CA-17: anon, A and B get «permission denied» on the table and the functions. B never
-- reads, moves or deletes the attempts of A, A never reads its own.
-- ---------------------------------------------------------------------------
insert into public.calendar_link_attempts (household_id, member_id)
values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001');

set local request.method to 'POST';

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.calendar_link_attempts $$, '42501', null, 'anon cannot read the attempts');
select throws_ok(
  $$ insert into public.calendar_link_attempts (household_id, member_id)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'anon cannot add an attempt'
);
select throws_ok(
  $$ update public.calendar_link_attempts set created_at = now() - interval '1 day' $$,
  '42501', null, 'anon cannot move an attempt'
);
select throws_ok($$ delete from public.calendar_link_attempts $$, '42501', null, 'anon cannot delete an attempt');
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') $$,
  '42501', null, 'anon cannot execute begin'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'linked') $$,
  '42501', null, 'anon cannot execute end'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$ select 1 from public.calendar_link_attempts $$, '42501', null, 'A cannot read even its own attempts');
select throws_ok(
  $$ select a.created_at from public.calendar_link_attempts a $$,
  '42501', null, 'A cannot read a single column of the attempts'
);
select throws_ok(
  $$ insert into public.calendar_link_attempts (household_id, member_id)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'A cannot add an attempt'
);
select throws_ok(
  $$ update public.calendar_link_attempts set created_at = now() - interval '16 minutes' $$,
  '42501', null, 'A cannot move its attempts out of the window'
);
select throws_ok($$ delete from public.calendar_link_attempts $$, '42501', null, 'A cannot reset its attempts');
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') $$,
  '42501', null, 'A cannot execute begin'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'linked') $$,
  '42501', null, 'A cannot execute end'
);
select throws_ok(
  $$ select private.purge_calendar_link_attempts(now()) $$,
  '42501', null, 'A cannot run the purge'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$ select 1 from public.calendar_link_attempts $$, '42501', null, 'B (Casa Bianchi) cannot read the attempts of A');
select throws_ok(
  $$ insert into public.calendar_link_attempts (household_id, member_id)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'B cannot add an attempt for A'
);
select throws_ok(
  $$ insert into public.calendar_link_attempts (household_id, member_id)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'B cannot add an attempt for itself'
);
select throws_ok(
  $$ update public.calendar_link_attempts set created_at = now() - interval '16 minutes'
     where member_id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'B cannot move the attempts of A'
);
select throws_ok(
  $$ delete from public.calendar_link_attempts where member_id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'B cannot delete the attempts of A'
);
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') $$,
  '42501', null, 'B cannot spend an attempt of A'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'linked') $$,
  '42501', null, 'B cannot reset the attempts of A'
);

reset role;
select is(
  (select count(*)::integer from public.calendar_link_attempts a
   where a.member_id = 'a1000000-0000-4000-8000-000000000001'),
  1,
  'the refused statements changed nothing: A still has its one attempt'
);

-- ---------------------------------------------------------------------------
-- Only POST through the Data API, refused before recording
-- ---------------------------------------------------------------------------
delete from public.calendar_link_attempts;

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
set local request.method to 'GET';
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') $$,
  'P0001', 'use POST', 'begin: GET is refused'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'linked') $$,
  'P0001', 'use POST', 'end: GET is refused'
);
set local request.method to 'HEAD';
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') $$,
  'P0001', 'use POST', 'begin: HEAD is refused'
);
set local request.method to 'PATCH';
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') $$,
  'P0001', 'use POST', 'begin: PATCH is refused'
);
set local request.method to 'DELETE';
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'linked') $$,
  'P0001', 'use POST', 'end: DELETE is refused'
);
set local request.method to 'POST';

reset role;
select is((select count(*)::integer from public.calendar_link_attempts), 0, 'the refused calls recorded nothing');

-- ---------------------------------------------------------------------------
-- Errors
-- ---------------------------------------------------------------------------
set local role service_role;
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt(null) $$,
  '22023', 'invalid user', 'begin without a user: 22023'
);
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt('cccccccc-0000-4000-8000-000000000001') $$,
  'P0002', 'member not found', 'begin for a user without a household (C): P0002'
);
select throws_ok(
  $$ select * from public.begin_icloud_link_attempt('dddddddd-0000-4000-8000-0000000000ff') $$,
  'P0002', 'member not found', 'begin for a user that does not exist: P0002'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt(null, gen_random_uuid(), 'linked') $$,
  '22023', 'invalid user', 'end without a user: 22023'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', null, 'refused') $$,
  '22023', 'invalid attempt', 'end without an attempt: 22023'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), null) $$,
  '22023', 'invalid outcome', 'end without an outcome: 22023'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'ok') $$,
  '22023', 'invalid outcome', 'end with an outcome other than refused, unavailable, linked: 22023'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001', gen_random_uuid(), 'Linked') $$,
  '22023', 'invalid outcome', 'the outcome is exact (no other case)'
);
select throws_ok(
  $$ select public.end_icloud_link_attempt('cccccccc-0000-4000-8000-000000000001', gen_random_uuid(), 'linked') $$,
  'P0002', 'member not found', 'end for a user without a household (C): P0002'
);
reset role;
select is(
  pg_temp.error_of($$ select * from public.begin_icloud_link_attempt('cccccccc-0000-4000-8000-000000000001') $$)
    - 'state' - 'message',
  '{"detail": "", "hint": ""}'::jsonb,
  'the errors carry no detail and no hint'
);

-- ---------------------------------------------------------------------------
-- 6 calls of begin in a row → 5 allowed, the sixth refused with retry_after.
-- The argument names g.i so that the function is called again for every row (a call that
-- does not depend on the row would be evaluated once).
-- ---------------------------------------------------------------------------
set local role service_role;
select is(
  (select count(distinct s.attempt_id)::integer
   from generate_series(1, 5) g (i),
        lateral public.begin_icloud_link_attempt(case when g.i > 0 then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid end) s
   where s.allowed and s.retry_after is null),
  5,
  'the first 5 attempts of A are allowed, each with its own id and no retry_after'
);
select results_eq(
  $$ select s.attempt_id, s.allowed, s.retry_after
     from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') s $$,
  $$ values (null::uuid, false, now() + interval '15 minutes') $$,
  'the 6th attempt is refused, with no id, retry_after = the fifth most recent attempt + 15 minutes'
);

reset role;
select ok(
  pg_temp.holds_attempts_lock('a1000000-0000-4000-8000-000000000001'),
  'the attempts of A are serialised by the transaction advisory lock of A'
);
select ok(
  not pg_temp.holds_attempts_lock('b1000000-0000-4000-8000-000000000001'),
  'no lock is taken for an adult who made no attempt'
);

reset role;
select results_eq(
  $$ select a.household_id, a.member_id, a.member_kind::text, count(*)::integer
     from public.calendar_link_attempts a group by 1, 2, 3 $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid, 'adult'::text, 5) $$,
  'the table has 5 rows, all of A in its household (the 6th is not recorded)'
);

-- Requests in parallel: 8 calls never record more than 5 attempts.
delete from public.calendar_link_attempts;
set local role service_role;
select results_eq(
  $$ select count(*) filter (where s.allowed)::integer, count(*) filter (where not s.allowed)::integer
     from generate_series(1, 8) g (i),
          lateral public.begin_icloud_link_attempt(case when g.i > 0 then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid end) s $$,
  $$ values (5, 3) $$,
  '8 calls: 5 allowed and 3 refused'
);
reset role;
select is(
  (select count(*)::integer from public.calendar_link_attempts),
  5,
  '8 calls: at most 5 rows'
);

-- The limit is per adult: another adult of another household, and another adult of the same
-- household, are not affected.
set local role service_role;
select is(
  (select s.allowed from public.begin_icloud_link_attempt('bbbbbbbb-0000-4000-8000-000000000001') s),
  true,
  'B (another household) is not affected by the limit of A'
);
select is(
  (select s.allowed from public.begin_icloud_link_attempt('bbbbbbbb-0000-4000-8000-000000000002') s),
  true,
  'B2 (same household as B) is not affected by the attempt of B'
);
select is(
  (select s.allowed from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') s),
  false,
  'A stays over the limit'
);

-- ---------------------------------------------------------------------------
-- The sliding window and retry_after with attempts at different instants
-- ---------------------------------------------------------------------------
reset role;
delete from public.calendar_link_attempts;
insert into public.calendar_link_attempts (household_id, member_id, created_at)
select '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', t
from (values (now() - interval '20 minutes'), (now() - interval '14 minutes'), (now() - interval '10 minutes'),
             (now() - interval '8 minutes'), (now() - interval '5 minutes'), (now() - interval '1 minute')) v (t);

set local role service_role;
select results_eq(
  $$ select s.attempt_id, s.allowed, s.retry_after
     from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') s $$,
  $$ values (null::uuid, false, now() + interval '1 minute') $$,
  '5 attempts in the last 15 minutes: refused, retry_after = the attempt of 14 minutes ago + 15 minutes'
);

reset role;
select results_eq(
  $$ select a.created_at from public.calendar_link_attempts a order by a.created_at $$,
  $$ values (now() - interval '14 minutes'), (now() - interval '10 minutes'), (now() - interval '8 minutes'),
            (now() - interval '5 minutes'), (now() - interval '1 minute') $$,
  'begin deleted the attempt of 20 minutes ago (it no longer counts) and kept the other 5'
);

-- The edge of the window: an attempt of exactly 15 minutes ago no longer counts.
update public.calendar_link_attempts a
set created_at = now() - interval '15 minutes'
where a.created_at = now() - interval '14 minutes';

set local role service_role;
select is(
  (select s.allowed from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') s),
  true,
  'an attempt of exactly 15 minutes ago no longer counts'
);

-- #36 CA-12: the administrative key moves the attempts 16 minutes back, and A may try again.
reset role;
delete from public.calendar_link_attempts;
set local role service_role;
select is(
  (select count(*)::integer
   from generate_series(1, 5) g (i),
        lateral public.begin_icloud_link_attempt(case when g.i > 0 then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid end) s
   where s.allowed),
  5,
  'CA-12: A spends its 5 attempts'
);
update public.calendar_link_attempts a
set created_at = a.created_at - interval '16 minutes'
where a.member_id = 'a1000000-0000-4000-8000-000000000001';
select is(
  (select s.allowed from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') s),
  true,
  'CA-12: after the administrative key moved them 16 minutes back, A may try again'
);
select is(
  (select count(*)::integer from public.calendar_link_attempts a
   where a.member_id = 'a1000000-0000-4000-8000-000000000001'),
  1,
  'CA-12: the moved attempts are deleted, only the new one stays'
);

-- ---------------------------------------------------------------------------
-- end: refused counts, unavailable does not, linked resets
-- ---------------------------------------------------------------------------
reset role;
delete from public.calendar_link_attempts;

set local role service_role;
do $$
declare
  v_row record;
begin
  for i in 1..5 loop
    select * into v_row from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001');
    perform set_config('test.attempt_' || i, v_row.attempt_id::text, true);
  end loop;
  select * into v_row from public.begin_icloud_link_attempt('bbbbbbbb-0000-4000-8000-000000000001');
  perform set_config('test.attempt_b', v_row.attempt_id::text, true);
end;
$$;

select lives_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001',
       current_setting('test.attempt_1')::uuid, 'refused') $$,
  'end refused works'
);
select is(
  (select count(*)::integer from public.calendar_link_attempts a
   where a.member_id = 'a1000000-0000-4000-8000-000000000001'),
  5,
  'refused: the attempt stays and counts'
);
select lives_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001',
       current_setting('test.attempt_5')::uuid, 'unavailable') $$,
  'end unavailable works'
);
select results_eq(
  $$ select count(*)::integer, count(*) filter (where a.id = current_setting('test.attempt_5')::uuid)::integer
     from public.calendar_link_attempts a
     where a.member_id = 'a1000000-0000-4000-8000-000000000001' $$,
  $$ values (4, 0) $$,
  'unavailable: that attempt is deleted, the other 4 stay'
);
select is(
  (select s.allowed from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') s),
  true,
  'unavailable does not count: with 4 attempts left, a 5th is allowed'
);
select is(
  (select s.allowed from public.begin_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001') s),
  false,
  'and then the limit applies again'
);

-- An attempt of another adult is never touched.
select lives_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001',
       current_setting('test.attempt_b')::uuid, 'unavailable') $$,
  'end unavailable with the attempt of B, called for A, does not fail'
);
select is(
  (select count(*)::integer from public.calendar_link_attempts a where a.id = current_setting('test.attempt_b')::uuid),
  1,
  'the attempt of B is still there'
);
select lives_ok(
  $$ select public.end_icloud_link_attempt('bbbbbbbb-0000-4000-8000-000000000001',
       current_setting('test.attempt_2')::uuid, 'unavailable') $$,
  'end unavailable with the attempt of A, called for B, does not fail'
);
select is(
  (select count(*)::integer from public.calendar_link_attempts a where a.id = current_setting('test.attempt_2')::uuid),
  1,
  'the attempt of A is still there'
);

-- #36 CA-14: a link that worked deletes every attempt of the adult, and only theirs.
select lives_ok(
  $$ select public.end_icloud_link_attempt('aaaaaaaa-0000-4000-8000-000000000001',
       current_setting('test.attempt_2')::uuid, 'linked') $$,
  'end linked works'
);
select is(
  (select count(*)::integer from public.calendar_link_attempts a
   where a.member_id = 'a1000000-0000-4000-8000-000000000001'),
  0,
  'CA-14: linked deletes every attempt of A'
);
select is(
  (select count(*)::integer from public.calendar_link_attempts a
   where a.member_id = 'b1000000-0000-4000-8000-000000000001'),
  1,
  'CA-14: linked for A keeps the attempts of B'
);
select is(
  (select count(*)::integer
   from generate_series(1, 5) g (i),
        lateral public.begin_icloud_link_attempt(case when g.i > 0 then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid end) s
   where s.allowed),
  5,
  'after linked, A has 5 attempts again'
);

reset role;
select ok(
  pg_temp.holds_attempts_lock('b1000000-0000-4000-8000-000000000001'),
  'begin for B took the advisory lock of B'
);

-- ---------------------------------------------------------------------------
-- Purge of the attempts older than 15 minutes
-- ---------------------------------------------------------------------------
reset role;
delete from public.calendar_link_attempts;
insert into public.calendar_link_attempts (household_id, member_id, created_at)
values
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', now() - interval '2 hours'),
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', now() - interval '16 minutes'),
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', now() - interval '15 minutes'),
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', now() - interval '14 minutes'),
  ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001', now() - interval '29 minutes'),
  ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001', now());

select is(private.purge_calendar_link_attempts(now()), 4,
  'the purge deletes the 4 attempts of 15 minutes ago or older, of every adult');
select results_eq(
  $$ select a.created_at from public.calendar_link_attempts a order by a.created_at $$,
  $$ values (now() - interval '14 minutes'), (now()) $$,
  'the purge keeps the attempts younger than 15 minutes'
);

insert into public.calendar_link_attempts (household_id, member_id, created_at)
values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', now() - interval '1 day');
-- The command of the pg_cron job, run as the database owner like the job.
select lives_ok(
  (select j.command from cron.job j where j.jobname = 'purge-calendar-link-attempts'),
  'the scheduled purge runs'
);
select results_eq(
  $$ select count(*)::integer, count(*) filter (where a.created_at <= now() - interval '15 minutes')::integer
     from public.calendar_link_attempts a $$,
  $$ values (2, 0) $$,
  'the scheduled purge deletes the old attempts and keeps the recent ones'
);
select throws_ok(
  $$ select private.purge_calendar_link_attempts(null) $$,
  '22004', null,
  'the reference time is required'
);

-- ---------------------------------------------------------------------------
-- An iCloud account: saved like the others, deleted without the revocation queue (#36
-- CA-25)
-- ---------------------------------------------------------------------------
do $$
begin
  perform set_config(
    'test.revocations_before',
    (select count(*)::text from public.calendar_credential_revocations),
    true
  );
end;
$$;

set local role service_role;
select results_eq(
  $$ select s.is_new from public.save_calendar_account(
       'aaaaaaaa-0000-4000-8000-000000000001', 'icloud', '/123456789/principal/', 'u.apple@example.test',
       'v1:test.placeholder.not.a.credential.icloud01', true) s $$,
  $$ values (true) $$,
  'save_calendar_account saves an iCloud account'
);
select results_eq(
  $$ select s.is_new from public.save_calendar_account(
       'aaaaaaaa-0000-4000-8000-000000000001', 'icloud', '/123456789/principal/', 'u.apple@example.test',
       'v1:test.placeholder.not.a.credential.icloud02', true) s $$,
  $$ values (false) $$,
  'the same Apple account linked again updates its row (no duplicate)'
);

reset role;
select results_eq(
  $$ select a.provider::text, a.email, a.credentials_ciphertext, count(*) over ()::integer
     from public.calendar_accounts a
     where a.member_id = 'a1000000-0000-4000-8000-000000000001' and a.provider = 'icloud' $$,
  $$ values ('icloud'::text, 'u.apple@example.test'::text, 'v1:test.placeholder.not.a.credential.icloud02'::text, 1) $$,
  'one iCloud account for A, with the new credentials'
);

-- «Scollega» with the session of A.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ delete from public.calendar_accounts a where a.provider = 'icloud' $$,
  'A unlinks its iCloud account'
);

reset role;
select is_empty(
  $$ select 1 from public.calendar_accounts a
     where a.member_id = 'a1000000-0000-4000-8000-000000000001' and a.provider = 'icloud' $$,
  'the iCloud account of A is gone'
);
select is(
  (select count(*)::integer from public.calendar_credential_revocations),
  current_setting('test.revocations_before')::integer,
  'nothing goes to the revocation queue for iCloud: the credentials are gone with the account'
);
select is_empty(
  $$ select 1 from public.calendar_credential_revocations r where r.provider = 'icloud' $$,
  'no iCloud row in the revocation queue'
);

-- ---------------------------------------------------------------------------
-- #36 CA-26: the attempts go with the adult and with the household
-- ---------------------------------------------------------------------------
delete from public.calendar_link_attempts;
insert into public.calendar_link_attempts (household_id, member_id)
values
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001'),
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002'),
  ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001'),
  ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000002');

-- B2 (Paolo) deletes the account: his attempts go, those of B stay.
delete from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000002';
select results_eq(
  $$ select a.member_id from public.calendar_link_attempts a
     where a.household_id = '22222222-2222-4222-8222-222222222222' $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-26: deleting the account of B2 deletes his attempts and keeps those of B'
);

-- A deletes the account: the attempts of A go, those of Laura (same household) stay.
delete from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is_empty(
  $$ select 1 from public.calendar_link_attempts a where a.member_id = 'a1000000-0000-4000-8000-000000000001' $$,
  'CA-26: deleting the account of A deletes the attempts of A'
);

-- The household is deleted: every attempt in it goes.
delete from public.households where id = '11111111-1111-4111-8111-111111111111';
select is_empty(
  $$ select 1 from public.calendar_link_attempts a where a.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-26: deleting the household deletes every attempt in it'
);
select is(
  (select count(*)::integer from public.calendar_link_attempts),
  1,
  'only the attempt of B is left'
);

select * from finish();
rollback;
