-- Issue #884, second part: the job consentless_accounts with nothing to do (CA-15), its
-- privileges (CA-17), an instant in the future (CA-18), an account that fails (CA-14), the
-- lock and the check again on the locked row (CA-21), and the limit of 200 per run (CA-13).
-- CA-1 – CA-12, CA-16, CA-19 and CA-20 are in consentless_accounts_purge.test.sql.
-- Accounts of this test: K1, K2 (f8860000…01, 02), X1, X2 (f8860000…11, 12) and 250 accounts
-- f8850000…000001 – 000250, all confirmed, without consents and without Nest. The seed
-- accounts are younger than 7 days or have the consents: never candidates.
-- The times are relative to now(): never a fixed date (LEZIONI).
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

-- An account with a Google identity and a profile (trigger), created p_age ago, confirmed.
create function pg_temp.new_account(p_id uuid, p_age interval)
returns void
language plpgsql
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, email_confirmed_at, last_sign_in_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated',
    'conto-' || p_id || '@example.com', now() - p_age, now() - p_age,
    '{"provider":"google","providers":["google"]}', '{}'::jsonb, now() - p_age, now() - p_age, '', '', '', ''
  );
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), p_id::text, p_id, jsonb_build_object('sub', p_id::text), 'google',
          now() - p_age, now() - p_age);
end;
$$;

-- ---------------------------------------------------------------------------
-- CA-15: nothing to do
-- ---------------------------------------------------------------------------
select set_config('test.users', (select count(*) from auth.users)::text, true);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(public.run_account_job('consentless_accounts', now()), 0, 'CA-15: without candidates the job returns 0');
reset role;
select is((select count(*) from auth.users)::text, current_setting('test.users'), 'CA-15: auth.users does not change');

-- ---------------------------------------------------------------------------
-- CA-17: privileges
-- ---------------------------------------------------------------------------
select pg_temp.new_account('f8860000-0000-4000-8000-000000000001', interval '9 days');
select pg_temp.new_account('f8860000-0000-4000-8000-000000000002', interval '8 days');
insert into public.consent_records (user_id, kind, granted, source, created_at)
values ('f8860000-0000-4000-8000-000000000001', 'product_news_email', true, 'signup', now() - interval '9 days');

select ok(
  not has_function_privilege('anon', 'private.purge_accounts_without_consents(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.purge_accounts_without_consents(timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.purge_accounts_without_consents(timestamptz)', 'execute')
  and not has_function_privilege('anon', 'private.account_without_consents_is_due(uuid, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.account_without_consents_is_due(uuid, timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.account_without_consents_is_due(uuid, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'private.run_scheduled_account_jobs(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.run_scheduled_account_jobs(timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.run_scheduled_account_jobs(timestamptz)', 'execute'),
  'CA-17: the purge, its rule and the hourly job: the database owner only'
);
select ok(
  not has_function_privilege('anon', 'public.run_account_job(public.account_job, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.run_account_job(public.account_job, timestamptz)', 'execute')
  and has_function_privilege('service_role', 'public.run_account_job(public.account_job, timestamptz)', 'execute')
  and (select p.prosecdef and p.proconfig @> array['search_path=""']
       from pg_proc p where p.oid = 'public.run_account_job(public.account_job, timestamptz)'::regprocedure),
  'CA-17: run_account_job() keeps its grants (service_role only), security definer with an empty search_path'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select public.run_account_job('consentless_accounts') $$, '42501', null,
  'CA-17: anon cannot run the job');
select throws_ok($$ select private.purge_accounts_without_consents(now()) $$, '42501', null,
  'CA-17: anon cannot run the purge');
set local role authenticated;
set local request.jwt.claims to '{"sub":"f8860000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$ select public.run_account_job('consentless_accounts') $$, '42501', null,
  'CA-17: authenticated (even the candidate itself) cannot run the job');
select throws_ok($$ select private.purge_accounts_without_consents(now()) $$, '42501', null,
  'CA-17: authenticated cannot run the purge');
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok($$ select private.purge_accounts_without_consents(now()) $$, '42501', null,
  'CA-17: service_role cannot run the purge directly');

-- ---------------------------------------------------------------------------
-- CA-18: never an instant in the future
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.run_account_job('consentless_accounts', now() + interval '1 hour') $$,
  '22023', 'the instant cannot be in the future', 'CA-18: one hour ahead gives 22023'
);
reset role;
select is(
  (select count(*)::integer from auth.users u
   where u.id in ('f8860000-0000-4000-8000-000000000001', 'f8860000-0000-4000-8000-000000000002')),
  2,
  'CA-17, CA-18: the refused calls deleted nobody'
);
select throws_ok($$ select private.purge_accounts_without_consents(null) $$, '22023', null,
  'a null instant gives 22023');

-- ---------------------------------------------------------------------------
-- CA-14: the deletion of K1 fails, K2 goes on
-- ---------------------------------------------------------------------------
create function pg_temp.fail_for_k1()
returns trigger
language plpgsql
as $$
begin
  if old.id = 'f8860000-0000-4000-8000-000000000001' then
    raise exception 'forced by the test' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger fail_for_k1
  before delete on public.profiles
  for each row execute function pg_temp.fail_for_k1();

delete from private.account_job_runs;
select is(private.run_scheduled_account_jobs(now()), 1, 'CA-14: the hourly job counts the one account not deleted');
select is_empty(
  $$ select 1 from auth.users u where u.id = 'f8860000-0000-4000-8000-000000000002' $$,
  'CA-14: the error on K1 does not stop K2: K2 is deleted'
);
select results_eq(
  $$ select (select count(*)::integer from auth.users u where u.id = 'f8860000-0000-4000-8000-000000000001'),
            (select count(*)::integer from auth.identities i where i.user_id = 'f8860000-0000-4000-8000-000000000001'),
            (select count(*)::integer from public.profiles p where p.id = 'f8860000-0000-4000-8000-000000000001'),
            (select count(*)::integer from public.consent_records c where c.user_id = 'f8860000-0000-4000-8000-000000000001') $$,
  $$ values (1, 1, 1, 1) $$,
  'CA-14: K1 stays with all its rows (account, identity, profile, consent)'
);
select results_eq(
  $$ select r.errors >= 1 from private.account_job_runs r $$,
  $$ values (true) $$,
  'CA-14: the record of the run has at least one error'
);
select is_empty(
  $$ select w[1]
     from pg_proc p, regexp_matches(p.prosrc, 'raise\s+warning\s+([^;]*);', 'gi') w
     where p.oid = 'private.purge_accounts_without_consents(timestamptz)'::regprocedure
       and w[1] !~ '^''[^''%]*\(SQLSTATE %\)'',\s*sqlstate$' $$,
  'CA-14: the warnings of the purge carry only the name of the step and the SQLSTATE'
);
select ok(
  (select count(*) >= 1
   from pg_proc p, regexp_matches(p.prosrc, 'raise\s+warning\s+''account job consentless_accounts[^'']*\(SQLSTATE %\)'',\s*sqlstate;', 'g') w
   where p.oid = 'private.purge_accounts_without_consents(timestamptz)'::regprocedure)
  and (select strpos(p.prosrc, 'raise warning ''account job consentless_accounts failed (SQLSTATE %)'', sqlstate;') > 0
       and p.prosrc !~* 'sqlerrm|message_text|pg_exception_detail|pg_exception_context'
       from pg_proc p where p.oid = 'private.run_scheduled_account_jobs(timestamptz)'::regprocedure),
  'CA-14: the step consentless_accounts warns with its name and the SQLSTATE, never the message'
);

-- The next run, without the forced error, deletes K1.
drop trigger fail_for_k1 on public.profiles;
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(public.run_account_job('consentless_accounts', now()), 1, 'CA-14: the next run deletes K1');
reset role;
select is_empty(
  $$ select 1 from auth.users u where u.id = 'f8860000-0000-4000-8000-000000000001'
     union all select 1 from public.consent_records c where c.user_id = 'f8860000-0000-4000-8000-000000000001' $$,
  'CA-14: K1 is gone with its consent'
);

-- ---------------------------------------------------------------------------
-- CA-21: the lock, and the rule checked again on the locked row
-- ---------------------------------------------------------------------------
-- A row locked by another transaction cannot be made inside one pgTAP session (a session
-- never waits for its own locks): the clause is checked in the source. The check again on
-- the locked row is shown with X2, which accepts the required consents while the job is
-- deleting X1 (a trigger of this test writes them during the deletion of X1).
select ok(
  (select p.prosrc ~* 'order\s+by\s+u\.created_at,\s*u\.id\s+limit\s+200\s+for\s+update\s+of\s+u\s+skip\s+locked'
   from pg_proc p where p.oid = 'private.purge_accounts_without_consents(timestamptz)'::regprocedure),
  'CA-21: the rows are locked oldest first, at most 200, skipping the ones locked by another transaction'
);

select pg_temp.new_account('f8860000-0000-4000-8000-000000000011', interval '9 days');
select pg_temp.new_account('f8860000-0000-4000-8000-000000000012', interval '8 days');

create function pg_temp.x2_accepts()
returns trigger
language plpgsql
as $$
begin
  if old.id = 'f8860000-0000-4000-8000-000000000011' then
    insert into public.consent_records (user_id, kind, granted, source)
    values ('f8860000-0000-4000-8000-000000000012', 'terms_and_privacy', true, 'signup'),
           ('f8860000-0000-4000-8000-000000000012', 'adult', true, 'signup');
  end if;
  return old;
end;
$$;
create trigger x2_accepts
  after delete on public.profiles
  for each row execute function pg_temp.x2_accepts();

delete from private.account_job_runs;
select is(private.run_scheduled_account_jobs(now()), 0, 'CA-21: the job does not fail');
drop trigger x2_accepts on public.profiles;
select is_empty(
  $$ select 1 from auth.users u where u.id = 'f8860000-0000-4000-8000-000000000011' $$,
  'CA-21: X1 is deleted'
);
select results_eq(
  $$ select (select count(*)::integer from auth.users u where u.id = 'f8860000-0000-4000-8000-000000000012'),
            (select count(*)::integer from public.consent_records c where c.user_id = 'f8860000-0000-4000-8000-000000000012') $$,
  $$ values (1, 2) $$,
  'CA-21: X2, which gave the consents while the job was running, is not deleted'
);
select results_eq(
  $$ select r.errors from private.account_job_runs r $$,
  $$ values (0) $$,
  'CA-21: the run is recorded without errors'
);

-- ---------------------------------------------------------------------------
-- CA-13: at most 200 per run, the oldest first
-- ---------------------------------------------------------------------------
-- Account n was created 8 days and n minutes ago: the higher n, the older.
select pg_temp.new_account(('f8850000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, interval '8 days' + n * interval '1 minute')
from generate_series(1, 250) n;
select is(
  (select count(*)::integer from auth.users u where u.id::text like 'f8850000-%'),
  250,
  'CA-13: 250 candidates'
);

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(public.run_account_job('consentless_accounts', now()), 200, 'CA-13: the first run deletes 200 accounts');
reset role;
select results_eq(
  $$ select count(*)::integer, min(right(u.id::text, 12)::integer), max(right(u.id::text, 12)::integer)
     from auth.users u where u.id::text like 'f8850000-%' $$,
  $$ values (50, 1, 50) $$,
  'CA-13: the 200 oldest are gone, the 50 newest stay'
);

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(public.run_account_job('consentless_accounts', now()), 50, 'CA-13: the second run deletes the other 50');
reset role;
select is_empty(
  $$ select 1 from auth.users u where u.id::text like 'f8850000-%'
     union all select 1 from public.profiles p where p.id::text like 'f8850000-%' $$,
  'CA-13: after the second run no candidate is left'
);

select * from finish();
rollback;
