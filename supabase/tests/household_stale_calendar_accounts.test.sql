-- household_stale_calendar_accounts() (issue #1122, from #1113 R1 and «Dati e dipendenze»):
-- the linked accounts of the household that are stuck ('temporary_error' or 'reconnect'),
-- with at least one calendar switched on that the caller may see; account_id only for the
-- caller's own accounts; never the email.
-- Seed: A = Marco (Casa D'Angelo, the only adult with an account there), B = Giulia (Casa
-- Bianchi, created first), B2 = Paolo (Casa Bianchi) with the fake Google account
-- e1…0001 (active) and the calendars «Personale» (on, busy) and «Festività in Italia» (off,
-- busy), C = Chiara (no household).
-- The other accounts and calendars are created here, as database owner. Dates are relative
-- to now(): every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(41);

-- ---------------------------------------------------------------------------
-- The function, its result columns and its privileges.
-- ---------------------------------------------------------------------------
select has_function('public', 'household_stale_calendar_accounts', 'household_stale_calendar_accounts() exists');
select results_eq(
  $$ select p.proargnames::text[] collate "default", p.proallargtypes::regtype[]::text[] collate "default",
            p.proargmodes::text[] collate "default", p.proretset
     from pg_proc p where p.oid = 'public.household_stale_calendar_accounts()'::regprocedure $$,
  $$ values (array['account_id', 'member_id', 'provider', 'status', 'last_synced_at']::text[],
             array['uuid', 'uuid', 'calendar_provider', 'calendar_account_status', 'timestamp with time zone']::text[],
             array['t', 't', 't', 't', 't']::text[], true) $$,
  'exactly five result columns: account, member, service, status, last synchronisation (never the email)'
);
select ok(
  (select p.prosecdef and p.provolatile = 's' and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.household_stale_calendar_accounts()'::regprocedure),
  'household_stale_calendar_accounts is stable, security definer, with an empty search_path'
);
select ok(
  has_function_privilege('authenticated', 'public.household_stale_calendar_accounts()', 'execute')
    and not has_function_privilege('anon', 'public.household_stale_calendar_accounts()', 'execute')
    and not has_function_privilege('service_role', 'public.household_stale_calendar_accounts()', 'execute')
    and not has_function_privilege('public', 'public.household_stale_calendar_accounts()', 'execute'),
  'only authenticated can execute household_stale_calendar_accounts'
);
select ok(
  not has_function_privilege('anon', 'private.linked_calendar_visible_to_caller(public.event_visibility, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'private.linked_calendar_visible_to_caller(public.event_visibility, uuid)', 'execute')
    and not has_function_privilege('service_role', 'private.linked_calendar_visible_to_caller(public.event_visibility, uuid)', 'execute'),
  'the visibility rule is for the database owner only'
);
-- One rule in two functions (lesson): both read it from the helper.
select is(
  (select count(*)::integer from pg_proc p
   where p.oid in ('public.household_stale_calendar_accounts()'::regprocedure,
                   'public.household_member_calendars()'::regprocedure)
     and strpos(p.prosrc, 'private.linked_calendar_visible_to_caller(c.visibility, m.user_id)') > 0
     and strpos(p.prosrc, '''private''') = 0),
  2,
  'household_stale_calendar_accounts and household_member_calendars share the one visibility rule'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select * from public.household_stale_calendar_accounts() $$,
  '42501', null, 'anon cannot call it'
);

-- ---------------------------------------------------------------------------
-- Every account active (seed): no row.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Giulia: the account of Paolo is active, no row'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Paolo: his own account is active, no row'
);

-- ---------------------------------------------------------------------------
-- The account of Paolo «in ritardo», last synchronised 2 hours ago.
-- ---------------------------------------------------------------------------
reset role;
update public.calendar_accounts
set status = 'temporary_error', failing_since = now() - interval '1 hour', last_synced_at = now() - interval '2 hours'
where id = 'e1000000-0000-4000-8000-000000000001';

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.member_id, s.provider::text, s.status::text, s.last_synced_at
     from public.household_stale_calendar_accounts() s $$,
  $$ values (null::uuid, 'b1000000-0000-4000-8000-000000000002'::uuid, 'google', 'temporary_error',
             now() - interval '2 hours') $$,
  'Giulia sees the account of Paolo in temporary_error, without its id'
);
select ok(
  (select coalesce(string_agg(row_to_json(s)::text, ''), '') from public.household_stale_calendar_accounts() s)
    !~ '(paolo\.finto@example\.test|e1000000-0000-4000-8000-000000000001|fake-seed-paolo|Personale)',
  'Giulia gets neither the email, nor the id, nor the id at the provider, nor the name of the calendar'
);
select is_empty(
  $$ select 1 from public.calendar_accounts a where a.member_id = 'b1000000-0000-4000-8000-000000000002' $$,
  'Giulia still reads no account of Paolo directly'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.member_id, s.provider::text, s.status::text, s.last_synced_at
     from public.household_stale_calendar_accounts() s $$,
  $$ values ('e1000000-0000-4000-8000-000000000001'::uuid, 'b1000000-0000-4000-8000-000000000002'::uuid,
             'google', 'temporary_error', now() - interval '2 hours') $$,
  'Paolo sees his own account in temporary_error, with its id'
);

-- Nest A, no household, no user: nothing of Casa Bianchi.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Marco (Nest A) gets no row of Casa Bianchi'
);
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Chiara (no household) gets no row'
);
set local request.jwt.claims to '{"role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'without a user in the session: no row'
);

-- ---------------------------------------------------------------------------
-- An account of Marco (Nest A) «da ricollegare», never synchronised.
-- ---------------------------------------------------------------------------
reset role;
insert into public.calendar_accounts (
  id, household_id, member_id, provider, provider_account_id, email, is_fake, credentials_ciphertext,
  status, failing_since, last_synced_at, connected_at
)
values ('e1000000-0000-4000-8000-000000001122', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'outlook', 'fake-marco-1122', 'marco.finto@example.test', true,
        'v1:test.placeholder.not.a.credential.001122', 'reconnect', now() - interval '3 days', null,
        now() - interval '7 days');
insert into public.external_calendars (
  id, household_id, member_id, account_id, provider_calendar_id, name, is_enabled, visibility
)
values ('e2000000-0000-4000-8000-000000001122', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000001122', 'fake-casa-1122',
        'Casa', true, 'household');

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.member_id, s.provider::text, s.status::text, s.last_synced_at
     from public.household_stale_calendar_accounts() s $$,
  $$ values ('e1000000-0000-4000-8000-000000001122'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid,
             'outlook', 'reconnect', null::timestamptz) $$,
  'Marco sees only his own account in reconnect, never synchronised; nothing of Nest B'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.member_id from public.household_stale_calendar_accounts() s $$,
  $$ values ('b1000000-0000-4000-8000-000000000002'::uuid) $$,
  'Giulia (Nest B) still gets only the account of Paolo, nothing of Nest A'
);
select ok(
  (select coalesce(string_agg(row_to_json(s)::text, ''), '') from public.household_stale_calendar_accounts() s)
    !~ '(marco\.finto@example\.test|e1000000-0000-4000-8000-000000001122|a1000000-0000-4000-8000-000000000001)',
  'Giulia gets nothing of the account of Marco'
);

-- Writes across the households and towards another adult: 0 rows.
select lives_ok(
  $$ delete from public.calendar_accounts where id = 'e1000000-0000-4000-8000-000000001122' $$,
  'Giulia (Nest B) deletes the account of Marco (Nest A): no error, no row'
);
select lives_ok(
  $$ delete from public.calendar_accounts where id = 'e1000000-0000-4000-8000-000000000001' $$,
  'Giulia deletes the account of Paolo (same Nest, another adult): no error, no row'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ delete from public.calendar_accounts where id = 'e1000000-0000-4000-8000-000000000001' $$,
  'Marco (Nest A) deletes the account of Paolo (Nest B): no error, no row'
);
reset role;
select is(
  (select count(*)::integer from public.calendar_accounts
   where id in ('e1000000-0000-4000-8000-000000001122', 'e1000000-0000-4000-8000-000000000001')),
  2,
  'both accounts are still there after the deletes of the others'
);

-- ---------------------------------------------------------------------------
-- «Personale» private: invisible to Giulia, visible to Paolo.
-- ---------------------------------------------------------------------------
update public.external_calendars set visibility = 'private' where id = 'e2000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Giulia: the only calendar switched on of Paolo is private, no row'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.status::text from public.household_stale_calendar_accounts() s $$,
  $$ values ('e1000000-0000-4000-8000-000000000001'::uuid, 'temporary_error') $$,
  'Paolo: his own account counts also with only a private calendar switched on'
);

-- «Festività in Italia» (busy) switched on as well: Giulia sees the account again.
reset role;
update public.external_calendars set is_enabled = true where id = 'e2000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.member_id from public.household_stale_calendar_accounts() s $$,
  $$ values (null::uuid, 'b1000000-0000-4000-8000-000000000002'::uuid) $$,
  'Giulia: one calendar switched on that is not private is enough, one row per account'
);

-- ---------------------------------------------------------------------------
-- Every calendar switched off: no row, not even for Paolo.
-- ---------------------------------------------------------------------------
reset role;
update public.external_calendars set is_enabled = false
where id in ('e2000000-0000-4000-8000-000000000001', 'e2000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Paolo: an account without calendars switched on does not count'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Giulia: an account without calendars switched on does not count'
);

-- ---------------------------------------------------------------------------
-- Account active with a calendar that does not synchronise and an old last_synced_at.
-- ---------------------------------------------------------------------------
reset role;
update public.external_calendars
set is_enabled = true, visibility = 'busy', failing_since = now() - interval '1 day'
where id = 'e2000000-0000-4000-8000-000000000001';
update public.calendar_accounts
set status = 'active', failing_since = null, last_synced_at = now() - interval '3 days'
where id = 'e1000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Paolo: an active account does not count, even with a failing calendar and an old synchronisation'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_stale_calendar_accounts() $$,
  'Giulia: the active account of Paolo does not count'
);

-- ---------------------------------------------------------------------------
-- Order: Paolo in reconnect; Giulia with two accounts of her own: Outlook connected 5 days
-- ago (reconnect, only a private calendar on) and Google connected 1 day ago
-- (temporary_error, a busy calendar on).
-- ---------------------------------------------------------------------------
reset role;
update public.calendar_accounts
set status = 'reconnect', failing_since = now() - interval '2 days', last_synced_at = now() - interval '2 days'
where id = 'e1000000-0000-4000-8000-000000000001';
insert into public.calendar_accounts (
  id, household_id, member_id, provider, provider_account_id, email, is_fake, credentials_ciphertext,
  status, failing_since, last_synced_at, connected_at
)
values
  ('e1000000-0000-4000-8000-000000001123', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'google', 'fake-giulia-1123', 'giulia.finta@example.test', true,
   'v1:test.placeholder.not.a.credential.001123', 'temporary_error', now() - interval '30 minutes',
   now() - interval '1 hour', now() - interval '1 day'),
  ('e1000000-0000-4000-8000-000000001124', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'outlook', 'fake-giulia-1124', 'giulia.lavoro@example.test', true,
   'v1:test.placeholder.not.a.credential.001124', 'reconnect', now() - interval '4 days',
   null, now() - interval '5 days');
insert into public.external_calendars (
  id, household_id, member_id, account_id, provider_calendar_id, name, is_enabled, visibility
)
values
  ('e2000000-0000-4000-8000-000000001123', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000001123', 'fake-lavoro-1123',
   'Lavoro', true, 'busy'),
  ('e2000000-0000-4000-8000-000000001124', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000001124', 'fake-diario-1124',
   'Diario', true, 'private'),
  ('e2000000-0000-4000-8000-000000001125', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000001124', 'fake-spento-1124',
   'Spento', false, 'household');

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.member_id, s.provider::text, s.status::text, s.last_synced_at
     from public.household_stale_calendar_accounts() s $$,
  $$ values ('e1000000-0000-4000-8000-000000001124'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid,
             'outlook', 'reconnect', null::timestamptz),
            ('e1000000-0000-4000-8000-000000001123'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid,
             'google', 'temporary_error', now() - interval '1 hour'),
            (null::uuid, 'b1000000-0000-4000-8000-000000000002'::uuid,
             'google', 'reconnect', now() - interval '2 days') $$,
  'Giulia: her own accounts first (by connected_at, also the one with only a private calendar), then Paolo''s'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.member_id, s.provider::text, s.status::text
     from public.household_stale_calendar_accounts() s $$,
  $$ values ('e1000000-0000-4000-8000-000000000001'::uuid, 'b1000000-0000-4000-8000-000000000002'::uuid,
             'google', 'reconnect'),
            (null::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 'google', 'temporary_error') $$,
  'Paolo: his own account first although Giulia came first; the Outlook of Giulia (only private) is left out'
);
select ok(
  (select coalesce(string_agg(row_to_json(s)::text, ''), '') from public.household_stale_calendar_accounts() s)
    !~ '(giulia\.finta@example\.test|giulia\.lavoro@example\.test|e1000000-0000-4000-8000-000000001123|e1000000-0000-4000-8000-000000001124|Lavoro|Diario)',
  'Paolo gets neither the emails, nor the ids, nor the calendars of Giulia'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.account_id from public.household_stale_calendar_accounts() s $$,
  $$ values ('e1000000-0000-4000-8000-000000001122'::uuid) $$,
  'Marco (Nest A) still gets only his own account'
);

-- ---------------------------------------------------------------------------
-- Paolo asks to delete his account (#1244): synchronisation suspended, not «in ritardo».
-- ---------------------------------------------------------------------------
reset role;
insert into private.account_deletion_requests (user_id, household_id, delete_on, deletes_household)
values ('bbbbbbbb-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
        (now() at time zone 'Europe/Rome')::date + 14, false);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.account_id from public.household_stale_calendar_accounts() s $$,
  $$ values ('e1000000-0000-4000-8000-000000001124'::uuid), ('e1000000-0000-4000-8000-000000001123'::uuid) $$,
  'Giulia: the account of Paolo, suspended by his deletion request, is left out'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.member_id from public.household_stale_calendar_accounts() s $$,
  $$ values (null::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid) $$,
  'Paolo: his own suspended account is left out too; Giulia''s stays'
);

-- A deletion request after its delete_on, still waiting for the job: still suspended.
reset role;
update private.account_deletion_requests
set delete_on = (now() at time zone 'Europe/Rome')::date - 1
where user_id = 'bbbbbbbb-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.household_stale_calendar_accounts() s
     where s.member_id = 'b1000000-0000-4000-8000-000000000002' $$,
  'Giulia: still nothing of Paolo while the request waits for the job'
);

-- The request goes: the account counts again.
reset role;
delete from private.account_deletion_requests where user_id = 'bbbbbbbb-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.account_id, s.member_id from public.household_stale_calendar_accounts() s $$,
  $$ values ('e1000000-0000-4000-8000-000000001124'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid),
            ('e1000000-0000-4000-8000-000000001123'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid),
            (null::uuid, 'b1000000-0000-4000-8000-000000000002'::uuid) $$,
  'Giulia: without the request the account of Paolo counts again'
);

-- ---------------------------------------------------------------------------
-- household_member_calendars() (R3 of #617) gives the same rows with the shared rule.
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select c.member_id, c.calendar_name, c.visibility::text from public.household_member_calendars() c $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, 'Lavoro', 'busy'),
            ('b1000000-0000-4000-8000-000000000001'::uuid, 'Diario', 'private'),
            ('b1000000-0000-4000-8000-000000000002'::uuid, 'Personale', 'busy') $$,
  'R3, Giulia: her own calendars switched on by service (also the private one), then Paolo''s'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select c.member_id, c.calendar_name, c.visibility::text from public.household_member_calendars() c $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, 'Lavoro', 'busy'),
            ('b1000000-0000-4000-8000-000000000002'::uuid, 'Personale', 'busy') $$,
  'R3, Paolo: «Diario» of Giulia is private and does not appear'
);

-- An adult who leaves: their accounts go with them (cascade), so they never appear.
reset role;
delete from public.household_members where id = 'b1000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.household_stale_calendar_accounts() s
     where s.member_id = 'b1000000-0000-4000-8000-000000000002' $$,
  'the accounts of an adult who left do not appear'
);

select * from finish();
rollback;
