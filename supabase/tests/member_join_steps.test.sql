-- «Per cominciare · 3 passi» of who joins with an invitation (issue #514, DB-5: CA-16 –
-- CA-21, and the member_join_steps part of CA-22, CA-24, CA-25): the row born in
-- accept_invitation_with_color(), the calendar step written by the database,
-- complete_join_step() and get_my_join_steps(); everything goes with the member.
-- Seed ids: A = Marco (Casa D'Angelo, admin and creator, user aaaaaaaa…01, member a1…01),
-- B = Giulia (Casa Bianchi, bbbbbbbb…01), B2 = Paolo (Casa Bianchi, already in), C = Chiara
-- (no household, cccccccc…01). Laura (a1…02) joins here with the seed invitation, with a
-- test account created as database owner. The calendar account of Laura is written as
-- database owner (in the app the synchronisation service writes it). The 24 hours are
-- checked by moving completed_at back, as database owner, relative to now().
begin;
create extension if not exists pgtap with schema extensions;

select plan(37);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5140000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-514-steps@example.com', '{"full_name":"Laura Test"}', now(), now());

do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
select has_table('public', 'member_join_steps', 'member_join_steps exists');
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.member_join_steps'::regclass),
  'RLS is enabled on member_join_steps'
);
select columns_are(
  'public', 'member_join_steps',
  array['id', 'household_id', 'member_id', 'calendar_at', 'notifications_at', 'week_at', 'completed_at',
        'created_at', 'updated_at'],
  'member_join_steps has exactly the planned columns'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.complete_join_step(public.join_step)'::regprocedure)
  and (select not p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.get_my_join_steps()'::regprocedure),
  'complete_join_step is security definer, get_my_join_steps runs as the caller; both with an empty search_path'
);
select is_empty(
  $$ select 1 from public.member_join_steps $$,
  'rule 6 (question 6): no list for the adults who were already in'
);

-- ---------------------------------------------------------------------------
-- CA-16: Laura joins with the invitation; Marco, who created the house, has no list.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine') $$,
  'CA-16: Laura accepts the invitation'
);
select results_eq(
  $$ select s.calendar_done, s.notifications_done, s.week_done, s.completed_at from public.get_my_join_steps() s $$,
  $$ values (false, false, false, null::timestamptz) $$,
  'CA-16: Laura gets one row with the three steps not done'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.get_my_join_steps() $$, 'CA-16: Marco, who created the house, gets 0 rows');

-- CA-20: Marco without a list.
select lives_ok(
  $$ select public.complete_join_step('week') $$,
  'CA-20: Marco completes «week» without a list: no error'
);
select is_empty($$ select 1 from public.get_my_join_steps() $$, 'CA-20: still no list for Marco');

-- CA-24: Marco, administrator, reads 0 rows of Laura.
select is_empty(
  $$ select 1 from public.member_join_steps s where s.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-24: Marco, administrator, reads 0 rows of Laura'
);

-- Who creates a household gets no list either (complete_starter_list is theirs).
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.create_household('Casa Neri', 'single', 'Chiara', 'salvia') $$,
  'Chiara creates a household'
);
select is_empty($$ select 1 from public.get_my_join_steps() $$, 'who creates a household gets no list');

reset role;
select results_eq(
  $$ select s.member_id from public.member_join_steps s $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-20: the only list is the one of Laura (nothing written for Marco nor Chiara)'
);

-- ---------------------------------------------------------------------------
-- CA-18: complete_join_step('notifications') twice keeps the first time; 'calendar' 22023.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';

select lives_ok($$ select public.complete_join_step('notifications') $$, 'CA-18: Laura chooses her notifications');
select results_eq(
  $$ select s.calendar_done, s.notifications_done, s.week_done from public.get_my_join_steps() s $$,
  $$ values (false, true, false) $$,
  'CA-18: notifications done'
);

reset role;
-- The first time was an hour ago.
update public.member_join_steps s
set notifications_at = now() - interval '1 hour'
where s.member_id = 'a1000000-0000-4000-8000-000000000002';

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.complete_join_step('notifications') $$, 'CA-18: a second time gives no error');
select results_eq(
  $$ select s.notifications_at = now() - interval '1 hour' from public.member_join_steps s $$,
  $$ values (true) $$,
  'CA-18: the time stays the one of the first call'
);
select throws_ok(
  $$ select public.complete_join_step('calendar') $$,
  '22023', null, 'CA-18: «calendar» is not completed from the page'
);
select throws_ok(
  $$ select public.complete_join_step(null) $$,
  '22023', null, 'a null step'
);

-- No direct write.
select throws_ok(
  $$ update public.member_join_steps set week_at = now() $$,
  '42501', null, 'Laura cannot update her list directly'
);
select throws_ok(
  $$ delete from public.member_join_steps $$,
  '42501', null, 'Laura cannot delete her list directly'
);
select throws_ok(
  $$ insert into public.member_join_steps (household_id, member_id)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'nobody inserts a list directly'
);

-- ---------------------------------------------------------------------------
-- CA-17: linking a calendar account marks the step; unlinking it keeps it.
-- ---------------------------------------------------------------------------
reset role;
insert into public.calendar_accounts (
  id, household_id, member_id, provider, provider_account_id, email, is_fake, credentials_ciphertext
)
values
  ('a5140000-cccc-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000002', 'google', 'fake-514-laura', 'laura.finta@example.test', true,
   'v1:test.placeholder.not.a.credential.0000000');

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.calendar_done from public.get_my_join_steps() s $$,
  $$ values (true) $$,
  'CA-17: after linking an account, calendar_done is true'
);

reset role;
delete from public.calendar_accounts a where a.id = 'a5140000-cccc-4000-8000-000000000001';

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.calendar_done, s.completed_at from public.get_my_join_steps() s $$,
  $$ values (true, null::timestamptz) $$,
  'CA-17: after unlinking it, calendar_done stays true'
);

-- ---------------------------------------------------------------------------
-- CA-19: three steps done; 23 hours later still there, 25 hours later gone.
-- ---------------------------------------------------------------------------
select lives_ok($$ select public.complete_join_step('week') $$, 'CA-19: Laura looks at the week');
select results_eq(
  $$ select s.calendar_done, s.notifications_done, s.week_done, s.completed_at = now() from public.get_my_join_steps() s $$,
  $$ values (true, true, true, true) $$,
  'CA-19: with the three steps done, completed_at is now'
);

reset role;
update public.member_join_steps s
set completed_at = now() - interval '23 hours'
where s.member_id = 'a1000000-0000-4000-8000-000000000002';

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.completed_at = now() - interval '23 hours' from public.get_my_join_steps() s $$,
  $$ values (true) $$,
  'CA-19: 23 hours later the row is there, with completed_at'
);

reset role;
update public.member_join_steps s
set completed_at = now() - interval '25 hours'
where s.member_id = 'a1000000-0000-4000-8000-000000000002';

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.get_my_join_steps() $$, 'CA-19: 25 hours later, 0 rows');

-- ---------------------------------------------------------------------------
-- CA-22: the adult of household B.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.member_join_steps $$, 'CA-22: Giulia reads no list of A');
select is_empty($$ select 1 from public.get_my_join_steps() $$, 'CA-22: get_my_join_steps gives Giulia nothing');

-- ---------------------------------------------------------------------------
-- CA-25: anon.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.member_join_steps $$, '42501', null, 'CA-25: anon cannot read member_join_steps');
select throws_ok($$ select * from public.get_my_join_steps() $$, '42501', null, 'CA-25: anon cannot call get_my_join_steps');
select throws_ok(
  $$ select public.complete_join_step('week') $$,
  '42501', null, 'CA-25: anon cannot call complete_join_step'
);

-- ---------------------------------------------------------------------------
-- CA-21: Laura leaves the house: none of her rows stays.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.set_today_layout('{day,shopping}', '{expanded,count_only}');
select public.dismiss_today_card('welcome');
select public.dismiss_today_card('morning_digest', p_day => '2027-12-02');

reset role;
select results_eq(
  $$ select (select count(*) from public.member_join_steps s where s.member_id = 'a1000000-0000-4000-8000-000000000002')::integer,
            (select count(*) from public.today_tiles t where t.member_id = 'a1000000-0000-4000-8000-000000000002')::integer,
            (select count(*) from public.today_card_dismissals d where d.member_id = 'a1000000-0000-4000-8000-000000000002')::integer $$,
  $$ values (1, 2, 2) $$,
  'before leaving, Laura has her rows in the three tables'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ delete from public.household_members where user_id = 'a5140000-aaaa-4000-8000-000000000001' returning name $$,
  $$ values ('Laura') $$,
  'CA-21: Laura leaves Casa D''Angelo'
);

reset role;
select results_eq(
  $$ select (select count(*) from public.member_join_steps s where s.member_id = 'a1000000-0000-4000-8000-000000000002')::integer,
            (select count(*) from public.today_tiles t where t.member_id = 'a1000000-0000-4000-8000-000000000002')::integer,
            (select count(*) from public.today_card_dismissals d where d.member_id = 'a1000000-0000-4000-8000-000000000002')::integer $$,
  $$ values (0, 0, 0) $$,
  'CA-21: no row of Laura stays in member_join_steps, today_tiles, today_card_dismissals'
);

select * from finish();
rollback;
