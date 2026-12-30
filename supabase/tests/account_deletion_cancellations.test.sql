-- Issue #1117 (for A19 #552): the extra data of the copy (CA-1), the sign of the return
-- (CA-2, CA-3) and its limits (30 days, the account, the other adults, anon).
-- CA-1 is served by public.get_my_proposals_export() of #516 (already on main: own
-- proposals, own votes, own answers to the preview, one call, POST only): no second function
-- with the same rules (LEZIONI: one source).
-- Seed ids: Casa D'Angelo 1111…: Marco (admin, user aaaaaaaa…01, member a1…01), Laura
-- (a1…02, account created here: aaaaaaaa…02). Casa Bianchi 2222…: Giulia (admin,
-- bbbbbbbb…01, member b1…01). Sessions 11170000-…. Proposals 11170100-…, feature in preview
-- 11170200-….
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(53);

-- ---------------------------------------------------------------------------
-- Setup (as database owner)
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
        'authenticated', 'utente-laura-1117@example.com', '{"full_name":"Laura Test"}', now(), now());

update public.household_members
set user_id = 'aaaaaaaa-0000-4000-8000-000000000002', joined_at = now() - interval '10 days'
where id = 'a1000000-0000-4000-8000-000000000002';

-- CA-1: one proposal, one vote and one answer to the preview for each of Marco, Laura
-- (same Nest) and Giulia (another Nest). Every proposal is published, so each adult could
-- vote it; each votes only the proposal of the next one.
insert into public.feature_proposals (id, author_user_id, title, body, status, published_at)
values
  ('11170100-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Proposta di Marco 1117',
   'Testo di Marco', 'new', now() - interval '3 days'),
  ('11170100-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', 'Proposta di Laura 1117',
   'Testo di Laura', 'new', now() - interval '3 days'),
  ('11170100-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000001', 'Proposta di Giulia 1117',
   'Testo di Giulia', 'new', now() - interval '3 days');

insert into public.feature_proposal_votes (proposal_id, user_id)
values
  ('11170100-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('11170100-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000002'),
  ('11170100-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001');

insert into public.preview_features (id, key, name, ends_on)
values ('11170200-0000-4000-8000-000000000001', 'prova-1117', 'Funzione 1117', current_date + 30);

insert into public.preview_feedback (household_id, member_id, feature_id, answer)
values
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   '11170200-0000-4000-8000-000000000001', 'ok'),
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002',
   '11170200-0000-4000-8000-000000000001', 'problem'),
  ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001',
   '11170200-0000-4000-8000-000000000001', 'ok');

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------
select has_table('private', 'account_deletion_cancellations', 'private.account_deletion_cancellations exists');
select columns_are(
  'private', 'account_deletion_cancellations',
  array['user_id', 'cancelled_at', 'created_at'],
  'the sign keeps only the account and when'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'private.account_deletion_cancellations'::regclass),
  'RLS is enabled on private.account_deletion_cancellations'
);
select is_empty(
  $$ select 1 from pg_policies p where p.schemaname = 'private' and p.tablename = 'account_deletion_cancellations' $$,
  'no policy: no API role reaches a row'
);
select ok(
  not has_table_privilege('anon', 'private.account_deletion_cancellations', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'private.account_deletion_cancellations', 'select, insert, update, delete')
  and not has_table_privilege('service_role', 'private.account_deletion_cancellations', 'select, insert, update, delete'),
  'no API role reads or writes the signs'
);
select ok(
  has_function_privilege('authenticated', 'public.take_my_account_deletion_cancelled()', 'execute')
  and not has_function_privilege('anon', 'public.take_my_account_deletion_cancelled()', 'execute'),
  'take_my_account_deletion_cancelled(): signed-in users only'
);
select ok(
  not has_function_privilege('anon', 'private.purge_account_deletion_cancellations(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.purge_account_deletion_cancellations(timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.purge_account_deletion_cancellations(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.auth_sessions_cancel_account_deletion()', 'execute')
  and not has_function_privilege('service_role', 'private.run_scheduled_account_jobs(timestamptz)', 'execute'),
  'the purge, the trigger and the hourly job: the database owner only'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'public.take_my_account_deletion_cancelled()'::regprocedure,
     'private.auth_sessions_cancel_account_deletion()'::regprocedure
   )),
  'security definer functions with an empty search_path'
);
select has_trigger('auth', 'sessions', 'on_auth_session_created_cancel_account_deletion', 'the trigger on auth.sessions is still there');
select has_function('public', 'get_my_proposals_export', 'CA-1: get_my_proposals_export() exists');
select ok(
  has_function_privilege('authenticated', 'public.get_my_proposals_export()', 'execute')
  and not has_function_privilege('anon', 'public.get_my_proposals_export()', 'execute'),
  'CA-1: get_my_proposals_export() is for signed-in users only'
);

-- ---------------------------------------------------------------------------
-- CA-1: only the caller's own proposals, votes and answers (two adults, two Nests)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select array_agg(p ->> 'title' order by p ->> 'title')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'proposals') p
   where p ->> 'title' like '%1117'),
  array['Proposta di Marco 1117'],
  'CA-1: Marco gets only his own proposal'
);
select is(
  (select array_agg(v ->> 'title' order by v ->> 'title')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'votes') v
   where v ->> 'title' like '%1117'),
  array['Proposta di Laura 1117'],
  'CA-1: Marco gets only his own vote (on the proposal of Laura)'
);
select is(
  (select array_agg(a ->> 'answer' order by a ->> 'answer')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'preview_answers') a
   where a ->> 'name' = 'Funzione 1117'),
  array['ok'],
  'CA-1: Marco gets only his own answer to the preview'
);
select ok(
  (select position('Testo di Laura' in t) = 0 and position('Testo di Giulia' in t) = 0
          and position('Proposta di Giulia 1117' in t) = 0
          and position('aaaaaaaa-0000-4000-8000-000000000002' in t) = 0
          and position('bbbbbbbb-0000-4000-8000-000000000001' in t) = 0
          and position('problem' in t) = 0
   from (select public.get_my_proposals_export()::text as t) x),
  'CA-1: nothing of Laura or Giulia (texts, accounts, answers), only the title of the proposal Marco voted'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  (select array_agg(p ->> 'title' order by p ->> 'title')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'proposals') p
   where p ->> 'title' like '%1117'),
  array['Proposta di Laura 1117'],
  'CA-1: Laura (same Nest) gets only her own proposal, not the one of Marco'
);
select is(
  (select array_agg(v ->> 'title' order by v ->> 'title')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'votes') v
   where v ->> 'title' like '%1117'),
  array['Proposta di Giulia 1117'],
  'CA-1: Laura gets only her own vote'
);
select is(
  (select array_agg(a ->> 'answer' order by a ->> 'answer')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'preview_answers') a
   where a ->> 'name' = 'Funzione 1117'),
  array['problem'],
  'CA-1: Laura gets only her own answer, not the one of Marco'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select array_agg(p ->> 'title' order by p ->> 'title')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'proposals') p
   where p ->> 'title' like '%1117'),
  array['Proposta di Giulia 1117'],
  'CA-1: Giulia (another Nest) gets only her own proposal'
);
select is(
  (select array_agg(v ->> 'title' order by v ->> 'title')
   from jsonb_array_elements(public.get_my_proposals_export() -> 'votes') v
   where v ->> 'title' like '%1117'),
  array['Proposta di Marco 1117'],
  'CA-1: Giulia gets only her own vote'
);
select is(
  (select count(*)::integer
   from jsonb_array_elements(public.get_my_proposals_export() -> 'preview_answers') a
   where a ->> 'name' = 'Funzione 1117'),
  1,
  'CA-1: Giulia gets only her own answer, none of Nest A'
);
select throws_ok(
  $$ select 1 from public.feature_proposals $$, '42501', null,
  'CA-1: the tables stay closed to authenticated'
);

set local request.method to 'GET';
select throws_ok($$ select public.get_my_proposals_export() $$, 'P0001', 'use POST', 'CA-1: GET is refused');
set local request.method to 'POST';

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select public.get_my_proposals_export() $$, '42501', null, 'CA-1: anon gets nothing');

-- ---------------------------------------------------------------------------
-- CA-2: a sign-in during the 14 days leaves the sign; true once, then false
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.take_my_account_deletion_cancelled() $$, '42501', null, 'anon cannot take a sign'
);
select throws_ok(
  $$ select 1 from private.account_deletion_cancellations $$, '42501', null, 'anon cannot reach the table'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  public.request_account_deletion(false),
  (now() at time zone 'Europe/Rome')::date + 14,
  'Marco asks to delete the account'
);
select is(public.take_my_account_deletion_cancelled(), false, 'during the request there is no sign');

reset role;
insert into auth.sessions (id, user_id, created_at, updated_at)
values ('11170000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', now(), now());
select is_empty(
  $$ select 1 from private.account_deletion_requests r where r.user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'CA-2: the sign-in took the request away (rule of #513)'
);
select results_eq(
  $$ select c.user_id, c.cancelled_at from private.account_deletion_cancellations c $$,
  $$ values ('aaaaaaaa-0000-4000-8000-000000000001'::uuid, now()) $$,
  'CA-2: and left one sign, for Marco only, with the instant of the sign-in'
);

-- Nobody else takes the sign of Marco.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select is(public.take_my_account_deletion_cancelled(), false, 'Laura (same Nest, now organiser) gets false');
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.take_my_account_deletion_cancelled(), false, 'Giulia (another Nest) gets false');
select throws_ok(
  $$ select 1 from private.account_deletion_cancellations $$, '42501', null, 'Giulia cannot reach the table'
);

-- Only POST: a GET reads nothing and keeps the sign.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'GET';
select throws_ok($$ select public.take_my_account_deletion_cancelled() $$, 'P0001', 'use POST', 'GET is refused');
set local request.method to 'POST';
reset role;
select isnt_empty(
  $$ select 1 from private.account_deletion_cancellations c where c.user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'the sign of Marco is still there after the other adults and the GET'
);

set local role authenticated;
select is(public.take_my_account_deletion_cancelled(), true, 'CA-2: the first call of Marco gives true');
select is(public.take_my_account_deletion_cancelled(), false, 'CA-2: the second call gives false');
reset role;
select is_empty(
  $$ select 1 from private.account_deletion_cancellations $$,
  'CA-2: the sign is gone after the first call'
);

-- ---------------------------------------------------------------------------
-- CA-3: «Annulla» (cancel_account_deletion) leaves no sign
-- ---------------------------------------------------------------------------
set local role authenticated;
select lives_ok($$ select public.request_account_deletion(false) $$, 'Marco asks again');
select lives_ok($$ select public.cancel_account_deletion() $$, 'CA-3: Marco cancels with «Annulla»');
select is(public.take_my_account_deletion_cancelled(), false, 'CA-3: no sign after «Annulla»');
reset role;
insert into auth.sessions (id, user_id, created_at, updated_at)
values ('11170000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', now(), now());
select is_empty(
  $$ select 1 from private.account_deletion_cancellations $$,
  'CA-3: nor after a sign-in without a request'
);

-- ---------------------------------------------------------------------------
-- Limits of the sign
-- ---------------------------------------------------------------------------
-- After delete_on the sign-in takes nothing away (#513) and leaves no sign.
set local role authenticated;
select lives_ok($$ select public.request_account_deletion(false) $$, 'Marco asks once more');
reset role;
update private.account_deletion_requests
set delete_on = (now() at time zone 'Europe/Rome')::date - 1
where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
insert into auth.sessions (id, user_id, created_at, updated_at)
values ('11170000-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', now(), now());
select is_empty(
  $$ select 1 from private.account_deletion_cancellations $$,
  'after delete_on a sign-in leaves no sign'
);

-- A sign that cannot be written never stops the sign-in nor the cancellation.
update private.account_deletion_requests
set delete_on = (now() at time zone 'Europe/Rome')::date + 14
where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
create function pg_temp.fail_always()
returns trigger
language plpgsql
as $$
begin
  raise exception 'forced failure' using errcode = '23514';
end;
$$;
create trigger fail_always
  before insert on private.account_deletion_cancellations
  for each row execute function pg_temp.fail_always();
select lives_ok(
  $$ insert into auth.sessions (id, user_id, created_at, updated_at)
     values ('11170000-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001', now(), now()) $$,
  'a failing sign does not fail the sign-in'
);
select is_empty(
  $$ select 1 from private.account_deletion_requests r where r.user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'and the request is taken away anyway'
);
drop trigger fail_always on private.account_deletion_cancellations;

-- A sign with a new request pending gives false (and goes).
insert into private.account_deletion_cancellations (user_id, cancelled_at)
values ('aaaaaaaa-0000-4000-8000-000000000001', now() - interval '1 day');
set local role authenticated;
select lives_ok($$ select public.request_account_deletion(false) $$, 'Marco asks again, with a sign not taken yet');
select is(public.take_my_account_deletion_cancelled(), false, 'with a request pending the sign gives false');
reset role;
delete from private.account_deletion_requests where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';

-- 30 days at most: an older sign gives false; the hourly job deletes it.
insert into private.account_deletion_cancellations (user_id, cancelled_at)
values ('aaaaaaaa-0000-4000-8000-000000000001', now() - interval '30 days');
set local role authenticated;
select is(public.take_my_account_deletion_cancelled(), false, 'a sign of 30 days ago gives false');
reset role;
insert into private.account_deletion_cancellations (user_id, cancelled_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', now() - interval '30 days'),
  ('bbbbbbbb-0000-4000-8000-000000000001', now() - interval '29 days');
select is(private.run_scheduled_account_jobs(now()), 0, 'the hourly job runs without errors');
select results_eq(
  $$ select c.user_id from private.account_deletion_cancellations c $$,
  $$ values ('bbbbbbbb-0000-4000-8000-000000000001'::uuid) $$,
  'the job deleted the sign of 30 days ago and kept the one of 29 days ago'
);

-- The sign goes with the account.
select ok(private.delete_account('bbbbbbbb-0000-4000-8000-000000000001', now()), 'the account of Giulia is deleted');
select is_empty(
  $$ select 1 from private.account_deletion_cancellations $$,
  'the sign of Giulia went with her account'
);

select * from finish();
rollback;
