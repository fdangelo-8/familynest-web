-- The counter of the household and its milestones (issue #532, DB-22: CA-8 – CA-11):
-- household_tallies moved by the triggers on todos and shopping_items, the milestone
-- things_done 100, first_week_together from the job, who reads them.
-- Seed ids: Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), Giulia (Casa Bianchi,
-- bbbbbbbb…01). Seed things: «Latte» a3…01 to buy, «Detersivo piatti» a3…04 taken, «Sistemare
-- la cantina» a4…03 to do. Created here as database owner: the account of Laura (joins with
-- the seed invitation). The job gets its instant as an argument (relative to now).
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

-- The pg_cron job of DB-22 runs at minute 23 of every hour on the test database too, for every
-- household, in its own transaction: at that minute it gave Casa Bianchi (second adult joined
-- 20 days ago) its first_week_together while this file ran, and CA-10 read it. So, first, the
-- milestones are locked against every other writer until the rollback (the job waits), then
-- the first_week_together that a run of the job before this file may have committed is
-- removed (owner, rolled back): every milestone read below comes from this file.
lock table public.household_milestones in share row exclusive mode;
delete from public.household_milestones where kind = 'first_week_together';

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-532-tally@example.com', '{"full_name":"Laura Test"}', now(), now());

insert into public.todos (id, household_id, title, created_by_member_id, is_private)
values
  ('a5320000-dddd-4000-8000-000000000011', '11111111-1111-4111-8111-111111111111', 'Cosa solo mia',
   'a1000000-0000-4000-8000-000000000001', true);

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
select has_table('public', 'household_tallies', 'household_tallies exists');
select has_table('public', 'household_milestones', 'household_milestones exists');
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.household_tallies'::regclass, 'public.household_milestones'::regclass)),
  'RLS is enabled on household_tallies and household_milestones'
);
select results_eq(
  $$ select count(*)::integer from public.household_tallies t
     where t.household_id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222') $$,
  $$ values (2) $$,
  'every household has its counter (created with the household)'
);
select ok(
  exists (select 1 from cron.job j where j.jobname = 'run-gamification-jobs'
          and j.schedule = '23 * * * *'
          and j.command = 'select private.run_scheduled_gamification_jobs(now());'),
  'R9: an hourly pg_cron job runs the jobs of DB-22'
);

update public.household_tallies set things_done = 0 where household_id = '11111111-1111-4111-8111-111111111111';

-- ---------------------------------------------------------------------------
-- CA-8: up and down.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
update public.todos set done_at = now() where id = 'a4000000-0000-4000-8000-000000000003';
update public.shopping_items set checked_at = now() where id = 'a3000000-0000-4000-8000-000000000001';
select results_eq(
  $$ select t.things_done from public.household_tallies t $$,
  $$ values (2) $$,
  'CA-8: a thing to do done and a shopping thing taken: 2'
);
update public.todos set done_at = null where id = 'a4000000-0000-4000-8000-000000000003';
select results_eq(
  $$ select t.things_done from public.household_tallies t $$,
  $$ values (1) $$,
  'CA-8: the thing back to do: 1'
);
update public.todos set done_at = now() where id = 'a5320000-dddd-4000-8000-000000000011';
select results_eq(
  $$ select t.things_done from public.household_tallies t $$,
  $$ values (1) $$,
  'CA-8: a «Solo io» done does not change it'
);
reset role;

update public.household_tallies set things_done = 0 where household_id = '11111111-1111-4111-8111-111111111111';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
update public.shopping_items set checked_at = null where id = 'a3000000-0000-4000-8000-000000000004';
select results_eq(
  $$ select t.things_done from public.household_tallies t $$,
  $$ values (0) $$,
  'CA-8: never below 0'
);
-- Deleting a done thing does not move it.
reset role;
update public.household_tallies set things_done = 5 where household_id = '11111111-1111-4111-8111-111111111111';
delete from public.shopping_items where id = 'a3000000-0000-4000-8000-000000000001';
select results_eq(
  $$ select t.things_done from public.household_tallies t where t.household_id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values (5) $$,
  'deleting a taken thing (as the jobs do) does not move the counter'
);

-- ---------------------------------------------------------------------------
-- CA-9: the milestone of 100.
-- ---------------------------------------------------------------------------
update public.household_tallies set things_done = 99 where household_id = '11111111-1111-4111-8111-111111111111';
select is_empty(
  $$ select 1 from public.household_milestones m where m.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-9: at 99 there is no milestone'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
update public.shopping_items set checked_at = now() where id = 'a3000000-0000-4000-8000-000000000002';
select results_eq(
  $$ select m.kind::text, m.count_value from public.household_milestones m $$,
  $$ values ('things_done', 100) $$,
  'CA-9: the hundredth thing gives the milestone things_done 100'
);
update public.shopping_items set checked_at = null where id = 'a3000000-0000-4000-8000-000000000002';
update public.shopping_items set checked_at = now() where id = 'a3000000-0000-4000-8000-000000000002';
select results_eq(
  $$ select t.things_done from public.household_tallies t $$,
  $$ values (100) $$,
  'CA-9: down and up again: 100'
);
select results_eq(
  $$ select count(*)::integer from public.household_milestones m where m.kind = 'things_done' $$,
  $$ values (1) $$,
  'CA-9: still one milestone'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-10: first_week_together.
-- ---------------------------------------------------------------------------
do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
end;
$$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine');

select throws_ok(
  $$ select public.run_gamification_job('11111111-1111-4111-8111-111111111111', now()) $$,
  '42501', null, 'a signed-in user cannot run the job'
);

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok(
  $$ select public.run_gamification_job(null, now()) $$,
  '22023', 'the household is required', 'the job for the tests always needs one household'
);
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', now() + interval '6 days');
reset role;
select is_empty(
  $$ select 1 from public.household_milestones m where m.kind = 'first_week_together' $$,
  'CA-10: 6 days after Laura joined there is no first_week_together'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', now() + interval '8 days');
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', now() + interval '8 days 1 hour');
-- Casa Bianchi (Giulia and Paolo, joined 20 days ago) is not touched by the job of A.
reset role;
select results_eq(
  $$ select m.household_id, count(*)::integer from public.household_milestones m
     where m.kind = 'first_week_together' group by m.household_id $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid, 1) $$,
  'CA-10: the job twice gives one first_week_together, only for A'
);

-- ---------------------------------------------------------------------------
-- CA-11: household B, and no direct write.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.household_milestones m where m.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-11: Giulia reads 0 milestones of A'
);
select is_empty(
  $$ select 1 from public.household_tallies t where t.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-11: Giulia reads 0 counters of A'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select count(*)::integer from public.household_milestones $$,
  $$ values (2) $$,
  'Marco reads the two milestones of A'
);
select throws_ok(
  $$ insert into public.household_milestones (household_id, kind) values ('11111111-1111-4111-8111-111111111111', 'first_week_together') $$,
  '42501', null, 'CA-11: Marco cannot insert a milestone'
);
select throws_ok(
  $$ update public.household_tallies set things_done = 500 $$,
  '42501', null, 'CA-11: Marco cannot update the counter'
);
select throws_ok(
  $$ delete from public.household_milestones $$,
  '42501', null, 'CA-11: Marco cannot delete a milestone'
);
reset role;

select * from finish();
rollback;
