-- Synchronisation of the linked calendars suspended during the deletion of the account
-- (issue #1244, CA-4 of #1117, A19 #552 §10 point 4): while an adult has a row in
-- private.account_deletion_requests, list_calendar_accounts_to_sync() leaves out the
-- accounts of that adult and every function of the service refuses to write them (55000);
-- once the request is cancelled («Annulla» or a new sign-in) they come back at the next run.
-- Only the administrative key lists the accounts: anon and the adults of Nest A and Nest B
-- never do.
-- Seed ids: Marco (Nest A, Casa D'Angelo: user aaaaaaaa…01, member a1…01); Giulia and Paolo
-- (Nest B, Casa Bianchi: users bbbbbbbb…01 and bbbbbbbb…02, members b1…01 and b1…02).
-- Paolo has the fake Google account e1…01 (credentials
-- 'v1:seed.placeholder.not.a.credential.00000000', synchronised 1 hour ago) with the
-- calendars e2…01 (switched on) and e2…02. The test adds, as the owner:
--   e1244…01  Marco, fake Google, synchronised 2 hours ago, with the calendar e1244…11;
--   e1244…02  Marco, real Outlook, synchronised 2 hours ago;
--   e1244…03  Giulia, fake Google, never synchronised (same Nest as Paolo, no request).
-- Dates are relative to now(): nothing depends on the day the test runs.
begin;
create extension if not exists pgtap with schema extensions;

select plan(60);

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

-- ---------------------------------------------------------------------------
-- Fixtures (owner)
-- ---------------------------------------------------------------------------
insert into public.calendar_accounts (
  id, household_id, member_id, provider, provider_account_id, email, is_fake, credentials_ciphertext,
  connected_at, last_synced_at
)
values
  ('e1244000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'google', 'fake-test-marco', 'marco.finto@example.test', true,
   'v1:test.placeholder.not.a.credential.marco0001', now() - interval '5 days', now() - interval '2 hours'),
  ('e1244000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'outlook', 'real-test-marco', 'marco.vero@example.test', false,
   'v1:test.placeholder.not.a.credential.marco0002', now() - interval '5 days', now() - interval '2 hours'),
  ('e1244000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'google', 'fake-test-giulia', 'giulia.finta@example.test', true,
   'v1:test.placeholder.not.a.credential.giulia001', now() - interval '5 days', null);

insert into public.external_calendars (
  id, household_id, member_id, account_id, provider_calendar_id, name, is_primary, is_read_only, is_enabled
)
values
  ('e1244000-0000-4000-8000-000000000011', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'e1244000-0000-4000-8000-000000000001', 'fake-marco-personale',
   'Personale', true, false, true);

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------
select has_function(
  'public', 'list_calendar_accounts_to_sync',
  array['uuid', 'uuid', 'boolean', 'timestamp with time zone', 'integer'],
  'list_calendar_accounts_to_sync exists'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p
   where p.oid = 'public.list_calendar_accounts_to_sync(uuid, uuid, boolean, timestamptz, integer)'::regprocedure),
  'list_calendar_accounts_to_sync: security definer with an empty search_path'
);
select ok(
  has_function_privilege('service_role', 'public.list_calendar_accounts_to_sync(uuid, uuid, boolean, timestamptz, integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.list_calendar_accounts_to_sync(uuid, uuid, boolean, timestamptz, integer)', 'execute')
  and not has_function_privilege('anon', 'public.list_calendar_accounts_to_sync(uuid, uuid, boolean, timestamptz, integer)', 'execute'),
  'list_calendar_accounts_to_sync: only service_role executes it'
);
select ok(
  (select p.proacl is not null
          and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)
   from pg_proc p
   where p.oid = 'public.list_calendar_accounts_to_sync(uuid, uuid, boolean, timestamptz, integer)'::regprocedure),
  'list_calendar_accounts_to_sync: PUBLIC has no privilege on it'
);
select ok(
  (select bool_and(
     not has_function_privilege('anon', f.oid, 'execute')
     and not has_function_privilege('authenticated', f.oid, 'execute')
     and not has_function_privilege('service_role', f.oid, 'execute')
     and not exists (select 1 from pg_proc p, aclexplode(p.proacl) a where p.oid = f.oid and a.grantee = 0))
   from (values
     ('private.calendar_sync_suspended(uuid)'::regprocedure),
     ('private.calendar_account_sync_suspended(uuid)'::regprocedure),
     ('private.external_calendar_sync_suspended(uuid)'::regprocedure)
   ) as f (oid)),
  'the rule: the database owner only'
);
select hasnt_function(
  'private', 'add_calendar_sync_guard', array['regprocedure', 'text'],
  'the temporary tool of the migration is gone'
);

-- The six functions of the service: the block is there, and they keep their rules.
create temporary table guarded (oid regprocedure) on commit drop;
insert into guarded values
  ('public.save_calendar_account(uuid,public.calendar_provider,text,text,text,boolean)'::regprocedure),
  ('public.save_external_calendars(uuid,jsonb)'::regprocedure),
  ('public.sync_external_calendar_events(uuid,jsonb,boolean,text,timestamp with time zone)'::regprocedure),
  ('public.record_calendar_sync_result(uuid,public.calendar_sync_outcome,timestamp with time zone)'::regprocedure),
  ('public.mark_external_calendar_failing(uuid,timestamp with time zone)'::regprocedure),
  ('public.update_calendar_account_credentials(uuid,text,text)'::regprocedure);
select is(
  (select count(*)::integer
   from guarded g join pg_proc p on p.oid = g.oid
   where strpos(p.prosrc, 'calendar sync suspended') > 0
     and strpos(p.prosrc, 'private.raise_without_detail') > 0),
  6,
  'the six functions of the service have the block, and keep the errors without detail of #706'
);
select ok(
  (select bool_and(
     p.prosecdef and p.proconfig @> array['search_path=""']
     and has_function_privilege('service_role', p.oid, 'execute')
     and not has_function_privilege('authenticated', p.oid, 'execute')
     and not has_function_privilege('anon', p.oid, 'execute'))
   from guarded g join pg_proc p on p.oid = g.oid),
  'the six functions: still security definer, empty search_path, service_role only'
);

-- ---------------------------------------------------------------------------
-- Nobody but the administrative key: anon, an adult of Nest A, an adult of Nest B
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select * from public.list_calendar_accounts_to_sync() $$,
  '42501', null,
  'anon cannot list the accounts'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select * from public.list_calendar_accounts_to_sync(p_user_id => 'aaaaaaaa-0000-4000-8000-000000000001') $$,
  '42501', null,
  'Marco (Nest A) cannot list even his own accounts'
);
select throws_ok(
  $$ select * from public.list_calendar_accounts_to_sync(p_user_id => 'bbbbbbbb-0000-4000-8000-000000000002') $$,
  '42501', null,
  'Marco (Nest A) cannot list the accounts of Nest B'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select * from public.list_calendar_accounts_to_sync(p_user_id => 'aaaaaaaa-0000-4000-8000-000000000001') $$,
  '42501', null,
  'Paolo (Nest B) cannot list the accounts of Nest A'
);
select throws_ok(
  $$ select public.record_calendar_sync_result('e1244000-0000-4000-8000-000000000001', 'ok') $$,
  '42501', null,
  'Paolo (Nest B) cannot write the synchronisation of an account of Nest A'
);
reset role;

-- ---------------------------------------------------------------------------
-- The administrative key, no request
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';

select results_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_is_fake => true) a
     where a.id in ('e1000000-0000-4000-8000-000000000001', 'e1244000-0000-4000-8000-000000000001',
                    'e1244000-0000-4000-8000-000000000002', 'e1244000-0000-4000-8000-000000000003') $$,
  $$ values ('e1244000-0000-4000-8000-000000000003'::uuid), ('e1244000-0000-4000-8000-000000000001'::uuid),
            ('e1000000-0000-4000-8000-000000000001'::uuid) $$,
  'the job (fake accounts): every account, never synchronised first, then the oldest'
);
select results_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_is_fake => false) a
     where a.id in ('e1000000-0000-4000-8000-000000000001', 'e1244000-0000-4000-8000-000000000001',
                    'e1244000-0000-4000-8000-000000000002', 'e1244000-0000-4000-8000-000000000003') $$,
  $$ values ('e1244000-0000-4000-8000-000000000002'::uuid) $$,
  'the job (real accounts): only the real ones'
);
select results_eq(
  $$ select a.id, a.provider::text, a.is_fake, a.status::text, a.credentials_ciphertext
     from public.list_calendar_accounts_to_sync(p_account_id => 'e1000000-0000-4000-8000-000000000001') a $$,
  $$ values ('e1000000-0000-4000-8000-000000000001'::uuid, 'google'::text, true, 'active'::text,
             'v1:seed.placeholder.not.a.credential.00000000'::text) $$,
  'one account: the columns the service needs'
);
select set_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_user_id => 'aaaaaaaa-0000-4000-8000-000000000001') a $$,
  $$ values ('e1244000-0000-4000-8000-000000000001'::uuid), ('e1244000-0000-4000-8000-000000000002'::uuid) $$,
  'the accounts of Marco (Nest A): his own, none of Nest B'
);
select set_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_user_id => 'bbbbbbbb-0000-4000-8000-000000000002') a $$,
  $$ values ('e1000000-0000-4000-8000-000000000001'::uuid) $$,
  'the accounts of Paolo (Nest B): his own, not those of Giulia nor of Nest A'
);
select is_empty(
  $$ select 1 from public.list_calendar_accounts_to_sync(
       p_user_id => 'aaaaaaaa-0000-4000-8000-000000000001', p_synced_before => now() - interval '3 hours') $$,
  'synchronised after the limit: not due'
);
select set_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(
       p_user_id => 'bbbbbbbb-0000-4000-8000-000000000001', p_synced_before => now() - interval '3 hours') a $$,
  $$ values ('e1244000-0000-4000-8000-000000000003'::uuid) $$,
  'never synchronised: always due'
);
select is(
  (select count(*)::integer from public.list_calendar_accounts_to_sync(p_is_fake => true, p_limit => 1)),
  1,
  'p_limit: at most that many rows'
);
select throws_ok(
  $$ select * from public.list_calendar_accounts_to_sync(p_limit => 0) $$,
  '22023', 'invalid filters',
  'a limit below 1: 22023'
);
select throws_ok(
  $$ select * from public.list_calendar_accounts_to_sync(p_limit => 501) $$,
  '22023', 'invalid filters',
  'a limit above 500: 22023'
);
select throws_ok(
  $$ select * from public.list_calendar_accounts_to_sync(p_synced_before => 'infinity') $$,
  '22023', 'invalid filters',
  'an instant that is not finite: 22023'
);
set local request.method to 'GET';
select throws_ok(
  $$ select * from public.list_calendar_accounts_to_sync() $$,
  'P0001', 'use POST',
  'only POST through the Data API'
);
set local request.method to 'POST';

-- ---------------------------------------------------------------------------
-- Paolo asks to delete his account (CA-1: skipped)
-- ---------------------------------------------------------------------------
reset role;
insert into private.account_deletion_requests (user_id, household_id, delete_on, deletes_household)
values ('bbbbbbbb-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
        (now() at time zone 'Europe/Rome')::date + 14, false);

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';

select results_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_is_fake => true) a
     where a.id in ('e1000000-0000-4000-8000-000000000001', 'e1244000-0000-4000-8000-000000000001',
                    'e1244000-0000-4000-8000-000000000002', 'e1244000-0000-4000-8000-000000000003') $$,
  $$ values ('e1244000-0000-4000-8000-000000000003'::uuid), ('e1244000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-1: the job skips the account of Paolo; Giulia (same Nest) and Marco (Nest A) stay'
);
select is_empty(
  $$ select 1 from public.list_calendar_accounts_to_sync(p_user_id => 'bbbbbbbb-0000-4000-8000-000000000002') $$,
  'CA-1: /calendari-collegati/sincronizza finds no account for Paolo'
);
select is_empty(
  $$ select 1 from public.list_calendar_accounts_to_sync(p_account_id => 'e1000000-0000-4000-8000-000000000001') $$,
  'CA-1: the account of Paolo alone is not given either'
);
select set_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_user_id => 'aaaaaaaa-0000-4000-8000-000000000001') a $$,
  $$ values ('e1244000-0000-4000-8000-000000000001'::uuid), ('e1244000-0000-4000-8000-000000000002'::uuid) $$,
  'the request of Paolo (Nest B) does not touch Marco (Nest A)'
);

-- Nothing of Paolo is written, whatever function the service calls.
select throws_ok(
  $$ select public.save_external_calendars('e1000000-0000-4000-8000-000000000001', '[]'::jsonb) $$,
  '55000', 'calendar sync suspended',
  'CA-1: save_external_calendars refuses the account of Paolo'
);
select throws_ok(
  $$ select * from public.sync_external_calendar_events('e2000000-0000-4000-8000-000000000001', '[]'::jsonb, true) $$,
  '55000', 'calendar sync suspended',
  'CA-1: sync_external_calendar_events refuses a calendar of Paolo'
);
select throws_ok(
  $$ select public.record_calendar_sync_result('e1000000-0000-4000-8000-000000000001', 'ok') $$,
  '55000', 'calendar sync suspended',
  'CA-1: record_calendar_sync_result refuses the account of Paolo'
);
select throws_ok(
  $$ select public.mark_external_calendar_failing('e2000000-0000-4000-8000-000000000001') $$,
  '55000', 'calendar sync suspended',
  'CA-1: mark_external_calendar_failing refuses a calendar of Paolo'
);
select throws_ok(
  $$ select public.update_calendar_account_credentials(
       'e1000000-0000-4000-8000-000000000001',
       'v1:seed.placeholder.not.a.credential.00000000',
       'v1:test.placeholder.not.a.credential.renewed01') $$,
  '55000', 'calendar sync suspended',
  'CA-1: update_calendar_account_credentials refuses the account of Paolo'
);
select throws_ok(
  $$ select * from public.save_calendar_account(
       'bbbbbbbb-0000-4000-8000-000000000002', 'google', 'fake-seed-paolo', 'paolo.nuovo@example.test',
       'v1:test.placeholder.not.a.credential.relinked1', true) $$,
  '55000', 'calendar sync suspended',
  'CA-1: save_calendar_account refuses a link for Paolo'
);
select is(
  pg_temp.error_of($$ select public.record_calendar_sync_result('e1000000-0000-4000-8000-000000000001', 'ok') $$),
  '{"state": "55000", "message": "calendar sync suspended", "detail": "", "hint": ""}'::jsonb,
  'the refusal carries no detail and no hint'
);
set local request.method to 'GET';
select throws_ok(
  $$ select public.record_calendar_sync_result('e1000000-0000-4000-8000-000000000001', 'ok') $$,
  'P0001', 'use POST',
  'a method other than POST is refused before anything is read'
);
set local request.method to 'POST';
select throws_ok(
  $$ select public.record_calendar_sync_result(null, 'ok') $$,
  '22023', 'invalid result',
  'a null id: the usual 22023'
);

reset role;
select results_eq(
  $$ select a.email, a.status::text, a.credentials_ciphertext, a.last_synced_at < now() - interval '59 minutes'
     from public.calendar_accounts a where a.id = 'e1000000-0000-4000-8000-000000000001' $$,
  $$ values ('paolo.finto@example.test'::text, 'active'::text,
             'v1:seed.placeholder.not.a.credential.00000000'::text, true) $$,
  'CA-1: the account of Paolo did not change (mail, state, credentials, last synchronisation)'
);
select results_eq(
  $$ select c.id, c.failing_since, c.last_synced_at < now() - interval '59 minutes'
     from public.external_calendars c
     where c.account_id = 'e1000000-0000-4000-8000-000000000001' order by c.id $$,
  $$ values ('e2000000-0000-4000-8000-000000000001'::uuid, null::timestamptz, true),
            ('e2000000-0000-4000-8000-000000000002'::uuid, null::timestamptz, null::boolean) $$,
  'CA-1: the calendars of Paolo did not change'
);

-- The others still synchronise.
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(
  public.save_external_calendars('e1244000-0000-4000-8000-000000000001',
    '[{"id": "fake-marco-personale", "name": "Personale", "is_primary": true, "is_read_only": false}]'::jsonb),
  1,
  'Marco (Nest A): save_external_calendars works'
);
select lives_ok(
  $$ select * from public.sync_external_calendar_events('e1244000-0000-4000-8000-000000000011', '[]'::jsonb, true) $$,
  'Marco (Nest A): sync_external_calendar_events works'
);
select lives_ok(
  $$ select public.record_calendar_sync_result('e1244000-0000-4000-8000-000000000001', 'ok') $$,
  'Marco (Nest A): record_calendar_sync_result works'
);
select lives_ok(
  $$ select public.record_calendar_sync_result('e1244000-0000-4000-8000-000000000003', 'temporary_error') $$,
  'Giulia (same Nest as Paolo, no request): record_calendar_sync_result works'
);
select is(
  public.update_calendar_account_credentials(
    'e1244000-0000-4000-8000-000000000002',
    'v1:test.placeholder.not.a.credential.marco0002',
    'v1:test.placeholder.not.a.credential.marco0003'),
  true,
  'Marco (Nest A): update_calendar_account_credentials works'
);
reset role;
select results_eq(
  $$ select a.id, a.status::text, a.last_synced_at = now()
     from public.calendar_accounts a
     where a.id in ('e1244000-0000-4000-8000-000000000001', 'e1244000-0000-4000-8000-000000000003')
     order by a.id $$,
  $$ values ('e1244000-0000-4000-8000-000000000001'::uuid, 'active'::text, true),
            ('e1244000-0000-4000-8000-000000000003'::uuid, 'temporary_error'::text, null::boolean) $$,
  'the results of Marco and Giulia are written'
);

-- The request stays after its delete_on until the job deletes the account: still skipped.
update private.account_deletion_requests
set delete_on = (now() at time zone 'Europe/Rome')::date - 1
where user_id = 'bbbbbbbb-0000-4000-8000-000000000002';
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is_empty(
  $$ select 1 from public.list_calendar_accounts_to_sync(p_user_id => 'bbbbbbbb-0000-4000-8000-000000000002') $$,
  'after delete_on, before the job: still skipped'
);
select throws_ok(
  $$ select public.save_external_calendars('e1000000-0000-4000-8000-000000000001', '[]'::jsonb) $$,
  '55000', 'calendar sync suspended',
  'after delete_on, before the job: still not written'
);
reset role;
update private.account_deletion_requests
set delete_on = (now() at time zone 'Europe/Rome')::date + 14
where user_id = 'bbbbbbbb-0000-4000-8000-000000000002';

-- ---------------------------------------------------------------------------
-- Paolo cancels with «Annulla» (CA-2: it starts again)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.cancel_account_deletion() $$, 'Paolo cancels the request');
reset role;
select is_empty(
  $$ select 1 from private.account_deletion_requests r where r.user_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  'the request is gone'
);

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select set_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_user_id => 'bbbbbbbb-0000-4000-8000-000000000002') a $$,
  $$ values ('e1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-2: the account of Paolo is listed again'
);
select is(
  (select count(*)::integer
   from public.list_calendar_accounts_to_sync(p_is_fake => true) a
   where a.id = 'e1000000-0000-4000-8000-000000000001'),
  1,
  'CA-2: the job takes it again'
);
select is(
  public.save_external_calendars('e1000000-0000-4000-8000-000000000001',
    '[{"id": "fake-personale", "name": "Personale", "is_primary": true, "is_read_only": false},
      {"id": "fake-festivita", "name": "Festività in Italia", "is_primary": false, "is_read_only": true}]'::jsonb),
  2,
  'CA-2: save_external_calendars works again'
);
select lives_ok(
  $$ select * from public.sync_external_calendar_events('e2000000-0000-4000-8000-000000000001', '[]'::jsonb, true) $$,
  'CA-2: sync_external_calendar_events works again'
);
select lives_ok(
  $$ select public.record_calendar_sync_result('e1000000-0000-4000-8000-000000000001', 'ok') $$,
  'CA-2: record_calendar_sync_result works again'
);
reset role;
select is(
  (select a.last_synced_at from public.calendar_accounts a where a.id = 'e1000000-0000-4000-8000-000000000001'),
  now(),
  'CA-2: the synchronisation of Paolo is written'
);

-- ---------------------------------------------------------------------------
-- A new request, cancelled by a new sign-in (CA-2, the other way to come back)
-- ---------------------------------------------------------------------------
insert into private.account_deletion_requests (user_id, household_id, delete_on, deletes_household)
values ('bbbbbbbb-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
        (now() at time zone 'Europe/Rome')::date + 14, false);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is_empty(
  $$ select 1 from public.list_calendar_accounts_to_sync(p_user_id => 'bbbbbbbb-0000-4000-8000-000000000002') $$,
  'a new request: skipped again'
);
reset role;
insert into auth.sessions (id, user_id, created_at, updated_at)
values ('12440000-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002', now(), now());
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select set_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_user_id => 'bbbbbbbb-0000-4000-8000-000000000002') a $$,
  $$ values ('e1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-2: after a new sign-in the account of Paolo is listed again'
);
select lives_ok(
  $$ select public.mark_external_calendar_failing('e2000000-0000-4000-8000-000000000001') $$,
  'CA-2: after a new sign-in mark_external_calendar_failing works again'
);

-- «Ricollega» excluded as before.
reset role;
update public.calendar_accounts
set status = 'reconnect', failing_since = now()
where id = 'e1244000-0000-4000-8000-000000000002';
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select set_eq(
  $$ select a.id from public.list_calendar_accounts_to_sync(p_user_id => 'aaaaaaaa-0000-4000-8000-000000000001') a $$,
  $$ values ('e1244000-0000-4000-8000-000000000001'::uuid) $$,
  'an account waiting for «Ricollega» is not listed'
);
reset role;

select * from finish();
rollback;
