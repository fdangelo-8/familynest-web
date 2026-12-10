-- Privacy of DB-22 (issue #532: CA-35 – CA-38): nothing for anon, the deletion of an account
-- takes away the personal rows and leaves the rows of the household, no member in the rows
-- of the household and no count in the rows of a person, only POST for the writers.
-- Seed ids: Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01). Created here as database
-- owner: the accounts of Laura (joins with the seed invitation, member a1…02) and Anna (a
-- third adult of A with an account), and the rows of DB-22 that involve Laura.
begin;
create extension if not exists pgtap with schema extensions;

select plan(43);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-532-privacy@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000002', 'authenticated',
   'authenticated', 'anna-532-privacy@example.com', '{"full_name":"Anna Test"}', now(), now());

insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at, created_at)
values ('a5320000-bbbb-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'adult', 'Anna', 'peonia',
        'a5320000-aaaa-4000-8000-000000000002', now() - interval '2 days', now() - interval '3 days');

do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
end;
$$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine');
reset role;

-- ---------------------------------------------------------------------------
-- CA-35: anon.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.todo_thanks $$, '42501', null, 'CA-35: anon, todo_thanks');
select throws_ok($$ select 1 from public.household_tallies $$, '42501', null, 'CA-35: anon, household_tallies');
select throws_ok($$ select 1 from public.household_milestones $$, '42501', null, 'CA-35: anon, household_milestones');
select throws_ok($$ select 1 from public.challenges $$, '42501', null, 'CA-35: anon, challenges');
select throws_ok($$ select 1 from public.challenge_participants $$, '42501', null, 'CA-35: anon, challenge_participants');
select throws_ok($$ select 1 from public.challenge_step_requests $$, '42501', null, 'CA-35: anon, challenge_step_requests');
select throws_ok($$ select 1 from public.balance_consents $$, '42501', null, 'CA-35: anon, balance_consents');
select throws_ok($$ select 1 from public.balance_area_owners $$, '42501', null, 'CA-35: anon, balance_area_owners');
select throws_ok($$ select 1 from public.household_resolutions $$, '42501', null, 'CA-35: anon, household_resolutions');
select throws_ok($$ select 1 from public.wellbeing_habits $$, '42501', null, 'CA-35: anon, wellbeing_habits');
select throws_ok($$ select public.give_thanks(gen_random_uuid()) $$, '42501', null, 'CA-35: anon, give_thanks');
select throws_ok($$ select public.dismiss_thanks(gen_random_uuid()) $$, '42501', null, 'CA-35: anon, dismiss_thanks');
select throws_ok(
  $$ select public.propose_challenge('x', 'x', null, current_date, null, null) $$,
  '42501', null, 'CA-35: anon, propose_challenge'
);
select throws_ok($$ select public.respond_challenge(gen_random_uuid(), true) $$, '42501', null, 'CA-35: anon, respond_challenge');
select throws_ok(
  $$ select public.record_challenge_step(gen_random_uuid(), gen_random_uuid()) $$,
  '42501', null, 'CA-35: anon, record_challenge_step'
);
select throws_ok(
  $$ select public.dismiss_today_card('milestone', p_milestone_id => gen_random_uuid()) $$,
  '42501', null, 'CA-35: anon, dismiss_today_card (new signature)'
);
select throws_ok($$ select public.answer_balance(true) $$, '42501', null, 'CA-35: anon, answer_balance');
select throws_ok($$ select * from public.get_balance_state() $$, '42501', null, 'CA-35: anon, get_balance_state');
select throws_ok(
  $$ select public.set_balance_area_owners('car', array[gen_random_uuid()]) $$,
  '42501', null, 'CA-35: anon, set_balance_area_owners'
);
select throws_ok($$ select public.turn_off_balance() $$, '42501', null, 'CA-35: anon, turn_off_balance');
select throws_ok(
  $$ select public.save_household_resolutions(2026::smallint, null, array['x']) $$,
  '42501', null, 'CA-35: anon, save_household_resolutions'
);
select throws_ok(
  $$ select public.run_gamification_job('11111111-1111-4111-8111-111111111111', now()) $$,
  '42501', null, 'CA-35: anon, run_gamification_job'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-37: no member in the rows of the household, no count in the rows of a person.
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in ('household_tallies', 'household_milestones', 'challenge_step_requests')
       and c.column_name ~* 'member|user|giver|recipient|person' $$,
  'CA-37: household_tallies, household_milestones and challenge_step_requests have no column about a member'
);
select is_empty(
  $$ select tc.table_name
     from information_schema.table_constraints tc
     join information_schema.constraint_column_usage u
       on u.constraint_name = tc.constraint_name and u.constraint_schema = tc.constraint_schema
     where tc.constraint_type = 'FOREIGN KEY'
       and tc.table_schema = 'public'
       and tc.table_name in ('household_tallies', 'household_milestones', 'challenge_step_requests')
       and u.table_name in ('household_members', 'users') $$,
  'CA-37: and no foreign key towards household_members'
);
select is_empty(
  $$ select c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in ('challenge_participants', 'todo_thanks', 'balance_area_owners')
       and (c.column_name ~* 'count|total|points|score|streak' or c.data_type in ('integer', 'smallint', 'bigint', 'numeric')) $$,
  'CA-37: challenge_participants, todo_thanks and balance_area_owners have no count column'
);

-- ---------------------------------------------------------------------------
-- CA-38: only POST, checked before reading anything.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('request.method', 'GET', true);
select throws_ok($$ select public.give_thanks(gen_random_uuid()) $$, 'P0001', 'use POST', 'CA-38: give_thanks');
select throws_ok($$ select public.dismiss_thanks(gen_random_uuid()) $$, 'P0001', 'use POST', 'CA-38: dismiss_thanks');
select throws_ok(
  $$ select public.propose_challenge('x', 'x', null, current_date, null, null) $$,
  'P0001', 'use POST', 'CA-38: propose_challenge'
);
select throws_ok($$ select public.respond_challenge(gen_random_uuid(), true) $$, 'P0001', 'use POST', 'CA-38: respond_challenge');
select throws_ok($$ select public.record_challenge_step(gen_random_uuid()) $$, 'P0001', 'use POST', 'CA-38: record_challenge_step');
select throws_ok($$ select public.answer_balance(true) $$, 'P0001', 'use POST', 'CA-38: answer_balance');
select throws_ok(
  $$ select public.set_balance_area_owners('car', array[gen_random_uuid()]) $$,
  'P0001', 'use POST', 'CA-38: set_balance_area_owners'
);
select throws_ok($$ select public.turn_off_balance() $$, 'P0001', 'use POST', 'CA-38: turn_off_balance');
select throws_ok(
  $$ select public.save_household_resolutions(2026::smallint, null, array['x']) $$,
  'P0001', 'use POST', 'CA-38: save_household_resolutions'
);
select throws_ok(
  $$ select public.dismiss_today_card('welcome') $$,
  'P0001', 'use POST', 'CA-38: dismiss_today_card (new signature)'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok(
  $$ select public.run_gamification_job('11111111-1111-4111-8111-111111111111', now()) $$,
  'P0001', 'use POST', 'CA-38: run_gamification_job'
);
select set_config('request.method', '', true);
reset role;

-- ---------------------------------------------------------------------------
-- CA-36: Laura deletes her account.
-- ---------------------------------------------------------------------------
insert into public.todos (id, household_id, title, created_by_member_id, is_private, done_at, done_by_member_id)
values
  ('a5320000-dddd-4000-8000-000000000021', '11111111-1111-4111-8111-111111111111', 'Fatto da Laura',
   'a1000000-0000-4000-8000-000000000001', false, now() - interval '1 hour', 'a1000000-0000-4000-8000-000000000002'),
  ('a5320000-dddd-4000-8000-000000000022', '11111111-1111-4111-8111-111111111111', 'Fatto da Marco',
   'a1000000-0000-4000-8000-000000000001', false, now() - interval '1 hour', 'a1000000-0000-4000-8000-000000000001');
insert into public.todo_thanks (household_id, todo_id, giver_member_id, recipient_member_id)
values
  ('11111111-1111-4111-8111-111111111111', 'a5320000-dddd-4000-8000-000000000021',
   'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002'),
  ('11111111-1111-4111-8111-111111111111', 'a5320000-dddd-4000-8000-000000000022',
   'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001');
insert into public.challenges (id, household_id, title, icon, ends_on, proposed_by_member_id)
values ('a5320000-8888-4000-8000-000000000021', '11111111-1111-4111-8111-111111111111', 'Sfida', 'star',
        (now() at time zone 'Europe/Rome')::date + 5, 'a1000000-0000-4000-8000-000000000002');
insert into public.challenge_participants (challenge_id, member_id, household_id, response)
values
  ('a5320000-8888-4000-8000-000000000021', 'a1000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'accepted'),
  ('a5320000-8888-4000-8000-000000000021', 'a1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'accepted');
insert into public.balance_consents (household_id, member_id, said_yes_at)
values
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', now()),
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', now());
insert into public.balance_area_owners (household_id, area, member_id)
values
  ('11111111-1111-4111-8111-111111111111', 'car', 'a1000000-0000-4000-8000-000000000002'),
  ('11111111-1111-4111-8111-111111111111', 'car', 'a1000000-0000-4000-8000-000000000001');
insert into public.household_milestones (id, household_id, kind)
values ('a5320000-9999-4000-8000-000000000021', '11111111-1111-4111-8111-111111111111', 'first_week_together');
insert into public.today_card_dismissals (household_id, member_id, card, milestone_id)
values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', 'milestone',
        'a5320000-9999-4000-8000-000000000021');
insert into public.household_resolutions (household_id, year, position, title, created_by_member_id)
values ('11111111-1111-4111-8111-111111111111', 2027, 1, 'Proposito di Laura', 'a1000000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.delete_own_account(false) $$,
  'CA-36: Laura deletes her account'
);
reset role;

select is_empty(
  $$ select 1 from public.todo_thanks t
     where t.giver_member_id = 'a1000000-0000-4000-8000-000000000002'
        or t.recipient_member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-36: her thanks given and received do not exist'
);
select is_empty(
  $$ select 1 from public.challenge_participants p where p.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-36: her participations do not exist'
);
select is_empty(
  $$ select 1 from public.balance_consents c where c.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-36: her consent does not exist'
);
select is_empty(
  $$ select 1 from public.balance_area_owners o where o.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-36: her assignments do not exist'
);
select is_empty(
  $$ select 1 from public.today_card_dismissals d where d.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-36: her closed cards do not exist'
);
select results_eq(
  $$ select
       (select count(*)::integer from public.household_milestones m where m.id = 'a5320000-9999-4000-8000-000000000021'),
       (select count(*)::integer from public.household_resolutions r
        where r.title = 'Proposito di Laura' and r.created_by_member_id is null),
       (select count(*)::integer from public.challenges c
        where c.id = 'a5320000-8888-4000-8000-000000000021' and c.proposed_by_member_id is null),
       (select count(*)::integer from public.challenge_participants p
        where p.challenge_id = 'a5320000-8888-4000-8000-000000000021') $$,
  $$ values (1, 1, 1, 1) $$,
  'CA-36: milestones, resolutions and challenges of A stay (without her), with Marco still in the challenge'
);

select * from finish();
rollback;
