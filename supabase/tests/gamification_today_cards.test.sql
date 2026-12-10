-- The cards of DB-22 in Oggi (issue #532, DB-22: CA-34, CA-39): dismiss_today_card() with
-- p_milestone_id and p_challenge_id, the widened today_card_dismissals_card_fields, and the
-- daily job of DB-5 that now deletes the rows of the new cards after 45 days. The tests of
-- DB-5 (today_card_dismissals.test.sql) keep checking the five cards of DB-5.
-- Seed ids: Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), Giulia (Casa Bianchi,
-- bbbbbbbb…01, member b1…01). Created here as database owner: the account of Laura (joins
-- with the seed invitation), milestones and challenges of both households. 6 December 2027
-- is a Monday; the job gets its instant as an argument.
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-532-cards@example.com', '{"full_name":"Laura Test"}', now(), now());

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

insert into public.household_milestones (id, household_id, kind, count_value)
values
  ('a5320000-9999-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'things_done', 100),
  ('b5320000-9999-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'things_done', 100);
insert into public.household_milestones (id, household_id, kind)
values ('a5320000-9999-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'first_week_together');

insert into public.challenges (id, household_id, title, icon, ends_on, status, ended_at)
values
  ('a5320000-8888-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Sfida di A', 'star',
   '2027-12-12', 'succeeded', now()),
  ('b5320000-8888-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Sfida di B', 'star',
   '2027-12-12', 'active', null);

select columns_are(
  'public', 'today_card_dismissals',
  array['id', 'household_id', 'member_id', 'card', 'day', 'subject_member_id', 'event_id', 'other_event_id', 'created_at',
        'milestone_id', 'challenge_id'],
  'R9: today_card_dismissals has milestone_id and challenge_id, no free text'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.dismiss_today_card(public.today_card, date, uuid, uuid, uuid, uuid, uuid)'::regprocedure),
  'R9: the new dismiss_today_card is security definer with an empty search_path'
);
select hasnt_function(
  'public', 'dismiss_today_card', array['today_card', 'date', 'uuid', 'uuid', 'uuid'],
  'R9: the signature of DB-5 was replaced, no ambiguous overload'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- CA-34: milestone.
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.dismiss_today_card('milestone', p_milestone_id => 'a5320000-9999-4000-8000-000000000001') $$,
  'CA-34: Marco closes a milestone of A'
);
select lives_ok(
  $$ select public.dismiss_today_card('milestone', p_milestone_id => 'a5320000-9999-4000-8000-000000000001') $$,
  'CA-34: closing it again gives no error'
);
select results_eq(
  $$ select count(*)::integer from public.today_card_dismissals d where d.card = 'milestone' $$,
  $$ values (1) $$,
  'CA-34: one row only'
);
select throws_ok(
  $$ select public.dismiss_today_card('milestone', p_milestone_id => 'b5320000-9999-4000-8000-000000000001') $$,
  '22023', 'invalid milestone', 'CA-34: a milestone of B gives 22023'
);
select throws_ok(
  $$ select public.dismiss_today_card('milestone', p_milestone_id => 'a5320000-9999-4000-8000-000000000099') $$,
  '22023', 'invalid milestone', 'the same for a milestone that does not exist'
);
select throws_ok(
  $$ select public.dismiss_today_card('milestone') $$,
  '22023', 'invalid fields for this card', 'milestone without a milestone'
);
select throws_ok(
  $$ select public.dismiss_today_card('welcome', p_milestone_id => 'a5320000-9999-4000-8000-000000000001') $$,
  '22023', 'invalid fields for this card', 'a card of DB-5 with a milestone'
);

-- free_together, challenge_active, challenge_end, resolutions_january.
select throws_ok(
  $$ select public.dismiss_today_card('free_together', p_day => '2027-12-07') $$,
  '22023', 'invalid day', 'CA-34: free_together on a day that is not Monday gives 22023'
);
select lives_ok(
  $$ select public.dismiss_today_card('free_together', p_day => '2027-12-06') $$,
  'free_together on a Monday'
);
select lives_ok(
  $$ select public.dismiss_today_card('challenge_active', p_day => '2027-12-06',
       p_challenge_id => 'a5320000-8888-4000-8000-000000000001') $$,
  'challenge_active with a challenge of A on a Monday'
);
select throws_ok(
  $$ select public.dismiss_today_card('challenge_active', p_day => '2027-12-08',
       p_challenge_id => 'a5320000-8888-4000-8000-000000000001') $$,
  '22023', 'invalid day', 'challenge_active not on a Monday'
);
select lives_ok(
  $$ select public.dismiss_today_card('challenge_end', p_challenge_id => 'a5320000-8888-4000-8000-000000000001') $$,
  'challenge_end with a challenge of A'
);
select throws_ok(
  $$ select public.dismiss_today_card('challenge_end', p_challenge_id => 'b5320000-8888-4000-8000-000000000001') $$,
  '22023', 'invalid challenge', 'challenge_end with a challenge of B'
);
select lives_ok(
  $$ select public.dismiss_today_card('resolutions_january', p_day => '2028-01-01') $$,
  'resolutions_january on 1 January'
);
select throws_ok(
  $$ select public.dismiss_today_card('resolutions_january', p_day => '2028-01-02') $$,
  '22023', 'invalid day', 'resolutions_january on another day'
);

-- Laura and Giulia read 0 rows of Marco.
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.today_card_dismissals $$, 'CA-34: Laura reads 0 rows of Marco');
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.today_card_dismissals $$, 'CA-34: Giulia reads 0 rows of Marco');
select throws_ok(
  $$ select public.dismiss_today_card('milestone', p_milestone_id => 'a5320000-9999-4000-8000-000000000001') $$,
  '22023', 'invalid milestone', 'Giulia cannot close a milestone of A'
);
reset role;

-- The row goes with its milestone (only with the household, in practice) and challenge.
delete from public.challenges where id = 'a5320000-8888-4000-8000-000000000001';
select is_empty(
  $$ select 1 from public.today_card_dismissals d where d.challenge_id is not null $$,
  'the rows of a challenge go with it'
);

-- ---------------------------------------------------------------------------
-- CA-39: the daily job of DB-5.
-- ---------------------------------------------------------------------------
delete from public.today_card_dismissals;
insert into public.today_card_dismissals (id, household_id, member_id, card, milestone_id, created_at)
values
  ('a5320000-7777-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'milestone', 'a5320000-9999-4000-8000-000000000001', '2027-12-20 12:00+01'::timestamptz - interval '46 days'),
  ('a5320000-7777-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'milestone', 'a5320000-9999-4000-8000-000000000002', '2027-12-20 12:00+01'::timestamptz - interval '10 days');
insert into public.today_card_dismissals (id, household_id, member_id, card, created_at)
values ('a5320000-7777-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
        'welcome', '2027-12-20 12:00+01'::timestamptz - interval '100 days');

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(
  public.run_today_job('11111111-1111-4111-8111-111111111111', '2027-12-20 12:00+01'),
  1,
  'CA-39: run_today_job deletes one row'
);
reset role;
select results_eq(
  $$ select d.id from public.today_card_dismissals d order by d.id $$,
  $$ values ('a5320000-7777-4000-8000-000000000002'::uuid), ('a5320000-7777-4000-8000-000000000003'::uuid) $$,
  'CA-39: the milestone of 10 days and the welcome stay, the one of 46 days goes'
);

select * from finish();
rollback;
