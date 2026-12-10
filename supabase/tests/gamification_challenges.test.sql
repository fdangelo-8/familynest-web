-- The challenges of the household (issue #532, DB-22: CA-12 – CA-20): propose_challenge(),
-- respond_challenge(), record_challenge_step(), the job that closes them, who reads them.
-- Seed ids: Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), Sofia a1…03 (child),
-- Giulia (Casa Bianchi, bbbbbbbb…01, member b1…01), Paolo b1…02. Created here as database
-- owner: the accounts of Laura (joins with the seed invitation, member a1…02) and Anna (a
-- third adult of A with an account). Days are relative to today in Europe/Rome.
begin;
create extension if not exists pgtap with schema extensions;

select plan(50);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-532-challenges@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000002', 'authenticated',
   'authenticated', 'anna-532-challenges@example.com', '{"full_name":"Anna Test"}', now(), now());

insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at, created_at)
values ('a5320000-bbbb-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'adult', 'Anna', 'peonia',
        'a5320000-aaaa-4000-8000-000000000002', now() - interval '2 days', now() - interval '3 days');

do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.today', ((now() at time zone 'Europe/Rome')::date)::text, true);
end;
$$;

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine');
reset role;

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.challenges'::regclass, 'public.challenge_participants'::regclass,
                   'public.challenge_step_requests'::regclass)),
  'RLS is enabled on challenges, challenge_participants and challenge_step_requests'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""']) from pg_proc p
   where p.oid in ('public.propose_challenge(text, text, text, date, smallint, uuid[])'::regprocedure,
                   'public.respond_challenge(uuid, boolean)'::regprocedure,
                   'public.record_challenge_step(uuid, uuid)'::regprocedure,
                   'public.run_gamification_job(uuid, timestamptz)'::regprocedure)),
  'the challenge functions are security definer with an empty search_path'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- CA-13, CA-14: refused proposals, nothing written.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.propose_challenge('Una settimana senza tv', 'tv_off', null,
       current_setting('test.today')::date + 7, 3::smallint, array['a1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  '22023', 'invalid member', 'CA-13: with Sofia (a child), 22023'
);
select throws_ok(
  $$ select public.propose_challenge('Una settimana senza tv', 'tv_off', null,
       current_setting('test.today')::date + 7, 3::smallint, array['b1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', 'invalid member', 'CA-13: with an adult of household B, 22023'
);
select throws_ok(
  $$ select public.propose_challenge('Una settimana senza tv', 'tv_off', null,
       current_setting('test.today')::date - 1, 3::smallint, array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', null, 'CA-14: ending yesterday, 22023'
);
select throws_ok(
  $$ select public.propose_challenge('Una settimana senza tv', 'tv_off', null,
       current_setting('test.today')::date + 63, 3::smallint, array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', null, 'CA-14: ending after today + 62, 22023'
);
select throws_ok(
  $$ select public.propose_challenge('   ', 'tv_off', null,
       current_setting('test.today')::date + 7, 3::smallint, array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', null, 'CA-14: an empty title, 22023'
);
select throws_ok(
  $$ select public.propose_challenge(repeat('a', 81), 'tv_off', null,
       current_setting('test.today')::date + 7, 3::smallint, array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', null, 'CA-14: a title of 81 characters, 22023'
);
select throws_ok(
  $$ select public.propose_challenge('Una settimana senza tv', 'TV!', null,
       current_setting('test.today')::date + 7, 3::smallint, null) $$,
  '22023', 'invalid icon', 'an icon not in the format, 22023'
);
select throws_ok(
  $$ select public.propose_challenge('Una settimana senza tv', 'tv_off', null,
       current_setting('test.today')::date + 7, 32::smallint, null) $$,
  '22023', null, 'a goal of 32, 22023'
);
select is_empty($$ select 1 from public.challenges $$, 'CA-13, CA-14: no challenge was written');

-- ---------------------------------------------------------------------------
-- CA-12: Marco proposes a challenge with Laura (and Anna).
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select set_config('test.challenge_id', public.propose_challenge('  Una   settimana senza tv ', 'tv_off', 'no_tv_week',
       current_setting('test.today')::date + 7, 3::smallint,
       array['a1000000-0000-4000-8000-000000000002', 'a5320000-bbbb-4000-8000-000000000003',
             'a1000000-0000-4000-8000-000000000001']::uuid[])::text, true) $$,
  'CA-12: Marco proposes a challenge of 3 with Laura and Anna'
);
select results_eq(
  $$ select c.status::text, c.title, c.progress_count::integer, c.proposed_by_member_id from public.challenges c $$,
  $$ values ('active', 'Una settimana senza tv'::text, 0, 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-12: the challenge is active, with the title normalised'
);
select results_eq(
  $$ select p.member_id, p.response::text from public.challenge_participants p order by p.response, p.member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 'pending'),
            ('a5320000-bbbb-4000-8000-000000000003'::uuid, 'pending'),
            ('a1000000-0000-4000-8000-000000000001'::uuid, 'accepted') $$,
  'CA-12: Marco accepted, Laura and Anna pending'
);

-- ---------------------------------------------------------------------------
-- CA-15: a second challenge.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.propose_challenge('Cena senza telefoni', 'phone_off', null,
       current_setting('test.today')::date + 7, null, null) $$,
  '55000', null, 'CA-15: Laura cannot propose another one while one is in progress'
);

-- ---------------------------------------------------------------------------
-- CA-16: Laura says no, then yes.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.respond_challenge(current_setting('test.challenge_id')::uuid, null) $$,
  '22023', null, 'no answer, 22023'
);
select lives_ok(
  $$ select public.respond_challenge(current_setting('test.challenge_id')::uuid, false) $$,
  'CA-16: Laura says no'
);
reset role;
select is_empty(
  $$ select 1 from public.challenge_participants p where p.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-16: her row does not exist'
);
select results_eq(
  $$ select count(*)::integer from public.challenge_participants $$,
  $$ values (2) $$,
  'CA-16: nothing records the refusal (only Marco and Anna are left)'
);
-- Asked again (as owner), she says yes.
insert into public.challenge_participants (challenge_id, member_id, household_id)
values (current_setting('test.challenge_id')::uuid, 'a1000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111');
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.respond_challenge(current_setting('test.challenge_id')::uuid, true) $$,
  'CA-16: Laura says yes'
);
select results_eq(
  $$ select p.response::text from public.challenge_participants p where p.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  $$ values ('accepted') $$,
  'CA-16: Laura is accepted'
);
select throws_ok(
  $$ select public.respond_challenge(current_setting('test.challenge_id')::uuid, true) $$,
  '55000', null, 'answering again gives 55000'
);
-- Anna says no: she does not take part.
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.respond_challenge(current_setting('test.challenge_id')::uuid, false) $$,
  'Anna says no'
);

-- ---------------------------------------------------------------------------
-- CA-17: steps.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.record_challenge_step(current_setting('test.challenge_id')::uuid) $$,
  '42501', null, 'CA-17: Anna, who does not take part, gets 42501'
);
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select is(
  public.record_challenge_step(current_setting('test.challenge_id')::uuid),
  1::smallint,
  'CA-17: Laura does one: 1'
);
select isnt(
  (select c.last_step_at from public.challenges c),
  null,
  'CA-17: last_step_at is set'
);
select is(
  public.record_challenge_step(current_setting('test.challenge_id')::uuid, 'a5320000-cccc-4000-8000-000000000001'),
  2::smallint,
  'CA-17: with a client_request_id: 2'
);
select is(
  public.record_challenge_step(current_setting('test.challenge_id')::uuid, 'a5320000-cccc-4000-8000-000000000001'),
  2::smallint,
  'CA-17: the same client_request_id again: still 2'
);
select results_eq(
  $$ select c.progress_count::integer from public.challenges c $$,
  $$ values (2) $$,
  'CA-17: progress_count counted the queued step once'
);

-- ---------------------------------------------------------------------------
-- CA-18: the third step.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  public.record_challenge_step(current_setting('test.challenge_id')::uuid),
  3::smallint,
  'CA-18: Marco does the third'
);
select results_eq(
  $$ select c.status::text, c.ended_at is not null from public.challenges c $$,
  $$ values ('succeeded', true) $$,
  'CA-18: the challenge succeeded, with ended_at'
);
select throws_ok(
  $$ select public.record_challenge_step(current_setting('test.challenge_id')::uuid) $$,
  '55000', null, 'CA-18: one step more gives 55000'
);
-- The queue on the phone sends again a step already counted, after the success (as DB-24).
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select is(
  public.record_challenge_step(current_setting('test.challenge_id')::uuid, 'a5320000-cccc-4000-8000-000000000001'),
  3::smallint,
  'CA-17, CA-18: a client_request_id already counted, sent again after the success, gives the saved count 3'
);
select throws_ok(
  $$ select public.record_challenge_step(current_setting('test.challenge_id')::uuid, 'a5320000-cccc-4000-8000-000000000002') $$,
  '55000', null, 'a new client_request_id after the success gives 55000'
);
reset role;
select results_eq(
  $$ select c.progress_count::integer, c.status::text, (select count(*)::integer from public.challenge_step_requests r
       where r.challenge_id = c.id) from public.challenges c where c.id = current_setting('test.challenge_id')::uuid $$,
  $$ values (3, 'succeeded', 1) $$,
  'the retry wrote nothing'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select public.record_challenge_step(current_setting('test.challenge_id')::uuid, 'a5320000-cccc-4000-8000-000000000001') $$,
  '42501', null, 'the saved count is never given to who does not take part (Anna)'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- CA-20: household B, no direct write.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.challenges (household_id, title, icon, ends_on)
     values ('11111111-1111-4111-8111-111111111111', 'Diretta', 'x', current_setting('test.today')::date) $$,
  '42501', null, 'Marco cannot insert a challenge directly'
);
select throws_ok(
  $$ update public.challenges set progress_count = 30 $$,
  '42501', null, 'Marco cannot update a challenge directly'
);
select throws_ok(
  $$ delete from public.challenge_participants $$,
  '42501', null, 'Marco cannot delete a participant directly'
);
select throws_ok(
  $$ select 1 from public.challenge_step_requests $$,
  '42501', null, 'nobody reads challenge_step_requests'
);

-- A new challenge for the job, with Laura pending (CA-19, first case).
select lives_ok(
  $$ select set_config('test.challenge_2', public.propose_challenge('Dieci minuti di lettura', 'book', null,
       current_setting('test.today')::date + 1, 3::smallint,
       array['a1000000-0000-4000-8000-000000000002']::uuid[])::text, true) $$,
  'after the success, a new challenge can be proposed'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.challenges $$, 'CA-20: Giulia reads 0 challenges of A');
select is_empty($$ select 1 from public.challenge_participants $$, 'CA-20: Giulia reads 0 participants of A');
select throws_ok(
  $$ select public.respond_challenge(current_setting('test.challenge_2')::uuid, true) $$,
  '42501', null, 'CA-20: Giulia cannot answer a challenge of A'
);
select throws_ok(
  $$ select public.record_challenge_step(current_setting('test.challenge_2')::uuid) $$,
  '42501', null, 'CA-20: Giulia cannot do a step of a challenge of A'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-19: the job.
-- ---------------------------------------------------------------------------
update public.challenges c set ends_on = current_setting('test.today')::date - 1
where c.id = current_setting('test.challenge_2')::uuid;
update public.challenges c set progress_count = 1
where c.id = current_setting('test.challenge_2')::uuid;

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', now());
reset role;
select results_eq(
  $$ select c.status::text, c.ended_at is not null from public.challenges c where c.id = current_setting('test.challenge_2')::uuid $$,
  $$ values ('ended', true) $$,
  'CA-19: finished yesterday at 1 of 3: ended'
);
select is_empty(
  $$ select 1 from public.challenge_participants p
     where p.challenge_id = current_setting('test.challenge_2')::uuid and p.response = 'pending' $$,
  'CA-19: no pending left'
);

-- Second case: a challenge with the goal reached when the end day is past.
insert into public.challenges (id, household_id, title, icon, ends_on, target_count, progress_count)
values ('a5320000-eeee-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'Senza goal', 'star',
        current_setting('test.today')::date - 1, null, 1);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', now());
reset role;
select results_eq(
  $$ select c.status::text from public.challenges c where c.id = 'a5320000-eeee-4000-8000-000000000003' $$,
  $$ values ('succeeded') $$,
  'CA-19: with the goal reached (no target and one step), succeeded'
);

-- anon.
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.challenges $$, '42501', null, 'anon cannot read challenges');
select throws_ok(
  $$ select public.record_challenge_step('a5320000-eeee-4000-8000-000000000003') $$,
  '42501', null, 'anon cannot call record_challenge_step'
);
reset role;

select * from finish();
rollback;
