-- Balance, «Chi si occupa di cosa» (issue #532, DB-22: CA-21 – CA-27): answer_balance(),
-- get_balance_state(), set_balance_area_owners(), turn_off_balance(), on only with the yes
-- of every adult, who reads consents and assignments.
-- Seed ids: Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01, alone with an account at
-- the start), Sofia a1…03 (child), Giulia (Casa Bianchi, bbbbbbbb…01), Paolo b1…02. Created
-- here as database owner: the account of Laura (joins with the seed invitation, member
-- a1…02) and, later, Anna (a third adult of A who joins with an account).
begin;
create extension if not exists pgtap with schema extensions;

select plan(33);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-532-balance@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000002', 'authenticated',
   'authenticated', 'anna-532-balance@example.com', '{"full_name":"Anna Test"}', now(), now());

do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
end;
$$;

select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.balance_consents'::regclass, 'public.balance_area_owners'::regclass)),
  'RLS is enabled on balance_consents and balance_area_owners'
);
select enum_has_labels(
  'public', 'balance_area',
  array['groceries_kitchen', 'school', 'pets', 'home_bills', 'car', 'birthdays_gifts'],
  'the six areas of gm3-02'
);
-- No primary or unique key of a table of DB-22 covers both household_id and a member column:
-- the Data API would read the table as a junction between households and household_members
-- and every embed households → household_members of the app would become ambiguous (PGRST201,
-- failure of #708 on the creation of the Nest).
select is_empty(
  $$ select c.conrelid::regclass::text || '.' || c.conname
     from pg_constraint c
     where c.contype in ('p', 'u')
       and c.conrelid in ('public.todo_thanks'::regclass, 'public.challenge_participants'::regclass,
                          'public.balance_consents'::regclass, 'public.balance_area_owners'::regclass,
                          'public.household_resolutions'::regclass, 'public.wellbeing_habits'::regclass,
                          'public.challenges'::regclass)
       and exists (select 1 from pg_attribute a
                   where a.attrelid = c.conrelid and a.attnum = any (c.conkey) and a.attname = 'household_id')
       and exists (select 1 from pg_attribute a
                   where a.attrelid = c.conrelid and a.attnum = any (c.conkey) and a.attname like '%member_id') $$,
  'no key of DB-22 makes a junction between households and household_members'
);

-- ---------------------------------------------------------------------------
-- CA-25: one adult only.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.answer_balance(true) $$, 'CA-25: Marco, alone, says yes');
select results_eq(
  $$ select s.is_active, s.my_answer::text from public.get_balance_state() s $$,
  $$ values (false, 'yes') $$,
  'CA-25: is_active stays false'
);
select throws_ok($$ select public.answer_balance(null) $$, '22023', null, 'no answer, 22023');

-- ---------------------------------------------------------------------------
-- CA-21, CA-22: Laura joins.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine');

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.is_active, s.yes_member_ids from public.get_balance_state() s $$,
  $$ values (false, array['a1000000-0000-4000-8000-000000000001'::uuid]) $$,
  'CA-21: only Marco said yes: is_active false'
);
select throws_ok(
  $$ select public.set_balance_area_owners('school', array['a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '55000', null, 'CA-22: off, set_balance_area_owners gives 55000'
);

set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.offer_sheet, s.my_answer from public.get_balance_state() s $$,
  $$ values (true, null::public.balance_answer) $$,
  'Laura never answered: the window is offered'
);
select lives_ok($$ select public.answer_balance(true) $$, 'CA-21: Laura says yes');
select results_eq(
  $$ select s.is_active, s.offer_sheet from public.get_balance_state() s $$,
  $$ values (true, false) $$,
  'CA-21: is_active true'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.set_balance_area_owners('school', array['a1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  '22023', 'invalid member', 'CA-22: on, with Sofia, 22023'
);
select throws_ok(
  $$ select public.set_balance_area_owners('school', array['b1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '22023', 'invalid member', 'CA-22: on, with an adult of B, 22023'
);
select throws_ok(
  $$ select public.set_balance_area_owners('school', array[]::uuid[]) $$,
  '22023', null, 'CA-22: on, with an empty list, 22023'
);
select lives_ok(
  $$ select public.set_balance_area_owners('school',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'Marco gives «Scuola» to both'
);
select lives_ok(
  $$ select public.set_balance_area_owners('car', array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'Marco gives «Auto» to Laura'
);
select results_eq(
  $$ select o.area::text, count(*)::integer from public.balance_area_owners o group by o.area order by o.area $$,
  $$ values ('school', 2), ('car', 1) $$,
  'the adults read the assignments while it is on'
);
select throws_ok(
  $$ insert into public.balance_area_owners (household_id, area, member_id)
     values ('11111111-1111-4111-8111-111111111111', 'pets', 'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'no direct insert of an assignment'
);
select throws_ok(
  $$ update public.balance_consents set said_yes_at = now() $$,
  '42501', null, 'no direct update of a consent'
);

-- ---------------------------------------------------------------------------
-- CA-27: household B.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.balance_consents $$, 'CA-27: Giulia reads 0 consents of A');
select is_empty($$ select 1 from public.balance_area_owners $$, 'CA-27: Giulia reads 0 assignments of A');
select results_eq(
  $$ select s.is_active from public.get_balance_state() s $$,
  $$ values (false) $$,
  'household B is off'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-24: Anna joins with an account.
-- ---------------------------------------------------------------------------
insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at, created_at)
values ('a5320000-bbbb-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'adult', 'Anna', 'peonia',
        'a5320000-aaaa-4000-8000-000000000002', now(), now() - interval '1 day');

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.is_active from public.get_balance_state() s $$,
  $$ values (false) $$,
  'CA-24: with Anna, is_active is false'
);
select is_empty($$ select 1 from public.balance_area_owners $$, 'CA-24: Marco reads 0 assignments');
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.answer_balance(true) $$, 'CA-24: Anna says yes');
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select count(*)::integer from public.balance_area_owners $$,
  $$ values (3) $$,
  'CA-24: after the yes of Anna, Marco reads the assignments again'
);

-- ---------------------------------------------------------------------------
-- CA-23: Laura turns it off.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.turn_off_balance() $$, 'CA-23: Laura turns it off');
select results_eq(
  $$ select s.is_active from public.get_balance_state() s $$,
  $$ values (false) $$,
  'CA-23: is_active is false'
);
reset role;
select is_empty(
  $$ select 1 from public.balance_consents c
     where c.household_id = '11111111-1111-4111-8111-111111111111' and c.said_yes_at is not null $$,
  'CA-23: no said_yes_at in A'
);
select is_empty(
  $$ select 1 from public.balance_area_owners o where o.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-23: 0 assignments in A'
);

-- ---------------------------------------------------------------------------
-- CA-26: «Non ora».
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.answer_balance(false);
reset role;
update public.balance_consents c set not_now_at = now() - interval '3 days'
where c.member_id = 'a1000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.offer_sheet, s.my_answer::text from public.get_balance_state() s $$,
  $$ values (false, 'not_now') $$,
  'CA-26: a «Non ora» of 3 days ago: offer_sheet false'
);
reset role;
update public.balance_consents c set not_now_at = now() - interval '8 days'
where c.member_id = 'a1000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.offer_sheet from public.get_balance_state() s $$,
  $$ values (true) $$,
  'CA-26: after 8 days, true'
);
select public.answer_balance(false);
reset role;
update public.balance_consents c set not_now_at = now() - interval '8 days'
where c.member_id = 'a1000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.offer_sheet from public.get_balance_state() s $$,
  $$ values (false) $$,
  'CA-26: after a second «Non ora», false even after 8 days'
);
reset role;

select * from finish();
rollback;
