-- Things of every day done in turns (issue #515, DB-6), review of PR #758:
-- 1. the administrative key (service_role) writes public.recurring_todos: the check constraint
--    recurring_todos_weekdays_valid runs private.is_weekday_set() as service_role;
-- 2. a day «Per giorno della settimana» without a person (its person left the household) is
--    «Chi è libero»: with a time, its reminder goes to every adult with an account (answer 91);
-- 3. the entry point of pg_cron, private.run_scheduled_recurring_todos_jobs(): the checks older
--    than 7 days are deleted only at 3:00 of Rome (winter and summer time), never at 2:00 or
--    3:05 of Rome, nor at 3:00 UTC.
-- Seed ids: A = Casa D'Angelo 11…, Marco (user aaaaaaaa…01, member a1…01), Biscotto a1…05 (pet);
-- B = Casa Bianchi 22…, Giulia (admin, user bbbbbbbb…01, member b1…01), Paolo (user
-- bbbbbbbb…02, member b1…02), Leo b1…03 (child), Anna b1…04 (adult without an account).
-- D = today in Rome: the things saved by an adult are made now, so the reminder runs on D. The
-- job of 3:00 runs at explicit instants in the future (January and July 2027: LEZIONI, never a
-- past day); its checks are prepared by the database owner, as no RPC writes a day other than
-- today. Names are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

select set_config('test.d', ((now() at time zone 'Europe/Rome')::date)::text, true);
select set_config('test.dow', extract(isodow from current_setting('test.d')::date)::text, true);
select set_config('test.not_dow', ((extract(isodow from current_setting('test.d')::date)::integer % 7) + 1)::text, true);

-- ---------------------------------------------------------------------------
-- 1. Writes with the administrative key
-- ---------------------------------------------------------------------------
select ok(
  has_function_privilege('service_role', 'private.is_weekday_set(smallint[])', 'execute')
  and not has_function_privilege('authenticated', 'private.is_weekday_set(smallint[])', 'execute')
  and not has_function_privilege('anon', 'private.is_weekday_set(smallint[])', 'execute'),
  'private.is_weekday_set: service_role can run it (check constraint), anon and authenticated cannot'
);

set local role service_role;
select lives_ok(
  $$ insert into public.recurring_todos (id, household_id, title, repeat, weekdays, rotation, starts_on)
     values ('c5152000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Cosa di prova',
             'weekdays', '{1,3,5}', 'weekday', current_date) $$,
  'service_role inserts a thing of every day (as the fixtures of the pages)'
);
select lives_ok(
  $$ insert into public.recurring_todo_members (household_id, todo_id, member_id, weekday)
     values ('11111111-1111-4111-8111-111111111111', 'c5152000-0000-4000-8000-000000000001',
             'a1000000-0000-4000-8000-000000000001', 1) $$,
  'service_role inserts a person of the thing'
);
select lives_ok(
  $$ update public.recurring_todos set weekdays = '{1,2}' where id = 'c5152000-0000-4000-8000-000000000001' $$,
  'service_role updates the days of the thing'
);
select throws_ok(
  $$ insert into public.recurring_todos (household_id, title, repeat, weekdays, rotation, starts_on)
     values ('11111111-1111-4111-8111-111111111111', 'Giorni sbagliati', 'weekdays', '{3,1}', 'anyone', current_date) $$,
  '23514', null,
  '... and the constraint still runs for service_role: days not sorted give 23514'
);
reset role;
select results_eq(
  $$ select title, weekdays from public.recurring_todos where id = 'c5152000-0000-4000-8000-000000000001' $$,
  $$ values ('Cosa di prova', '{1,2}'::smallint[]) $$,
  'the row written by service_role is there'
);
delete from public.recurring_todos where id = 'c5152000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- 2. «Per giorno della settimana»: a day without a person reminds every adult
-- ---------------------------------------------------------------------------
-- Giulia: today Anna (an adult without an account), another day Leo, in the evening, with the
-- reminder.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select set_config('test.bins', public.save_recurring_todo(
  null, 'Bidoni', null, 'weekdays',
  array[current_setting('test.dow')::smallint, current_setting('test.not_dow')::smallint], 'evening', null, 'weekday',
  array(
    select case
      when d = current_setting('test.dow')::integer then 'b1000000-0000-4000-8000-000000000004'::uuid
      when d = current_setting('test.not_dow')::integer then 'b1000000-0000-4000-8000-000000000003'::uuid
    end
    from generate_series(1, 7) as d
    order by d
  ),
  true, 'c5152000-0000-4000-8000-000000000010'
)::text, true);
reset role;

select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + time '19:05') at time zone 'Europe/Rome', '22222222-2222-4222-8222-222222222222'),
  0,
  'today is the turn of Anna, an adult without an account: nobody is reminded'
);

-- Anna leaves the household: today has no person.
delete from public.household_members where id = 'b1000000-0000-4000-8000-000000000004';
select results_eq(
  $$ select t.rotation::text, array(select m.member_id from public.recurring_todo_members m where m.todo_id = t.id)
     from public.recurring_todos t where t.id = current_setting('test.bins')::uuid $$,
  $$ values ('weekday', array['b1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  'the thing stays «Per giorno della settimana», only Leo is left'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select member_id from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date)
     where todo_id = current_setting('test.bins')::uuid $$,
  $$ values (null::uuid) $$,
  'the page reads today without a person («Chi è libero»)'
);
reset role;
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + time '19:05') at time zone 'Europe/Rome', '22222222-2222-4222-8222-222222222222'),
  2,
  'answer 91: the day without a person reminds every adult with an account'
);
select results_eq(
  $$ select recipient_member_id, occurrence_date from public.notifications
     where kind = 'recurring_todo_turn' and recurring_todo_id = current_setting('test.bins')::uuid
     order by recipient_member_id $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, current_setting('test.d')::date),
            ('b1000000-0000-4000-8000-000000000002'::uuid, current_setting('test.d')::date) $$,
  '... Giulia and Paolo, once each, for today'
);
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + time '19:10') at time zone 'Europe/Rome', '22222222-2222-4222-8222-222222222222'),
  0,
  '... and not again at 19:10'
);
select is(
  (select count(*)::integer from public.notifications where kind = 'recurring_todo_turn'
   and household_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'nobody of Casa D''Angelo is reminded of a thing of Casa Bianchi'
);

-- ---------------------------------------------------------------------------
-- 3. The entry point of pg_cron and the hour of 3:00 of Rome
-- ---------------------------------------------------------------------------
-- A thing in each household and, for each, a check 7 days before the job: on 12/01/2027
-- (winter time, Rome = UTC+1) and 12/07/2027 (summer time, Rome = UTC+2) the purge would delete
-- them, so only the hour decides.
insert into public.recurring_todos (id, household_id, title, repeat, weekdays, rotation, starts_on)
values
  ('c5152000-0000-4000-8000-000000000021', '11111111-1111-4111-8111-111111111111', 'Cosa A', 'daily',
   '{1,2,3,4,5,6,7}', 'anyone', current_date),
  ('c5152000-0000-4000-8000-000000000022', '22222222-2222-4222-8222-222222222222', 'Cosa B', 'daily',
   '{1,2,3,4,5,6,7}', 'anyone', current_date);
insert into public.recurring_todo_checks (household_id, todo_id, done_on, done_by_member_id, done_at)
values
  ('11111111-1111-4111-8111-111111111111', 'c5152000-0000-4000-8000-000000000021', date '2027-01-05',
   'a1000000-0000-4000-8000-000000000001', timestamptz '2027-01-05 19:10 Europe/Rome'),
  ('22222222-2222-4222-8222-222222222222', 'c5152000-0000-4000-8000-000000000022', date '2027-01-05',
   'b1000000-0000-4000-8000-000000000001', timestamptz '2027-01-05 19:10 Europe/Rome'),
  ('11111111-1111-4111-8111-111111111111', 'c5152000-0000-4000-8000-000000000021', date '2027-07-05',
   'a1000000-0000-4000-8000-000000000001', timestamptz '2027-07-05 19:10 Europe/Rome'),
  ('22222222-2222-4222-8222-222222222222', 'c5152000-0000-4000-8000-000000000022', date '2027-07-05',
   'b1000000-0000-4000-8000-000000000001', timestamptz '2027-07-05 19:10 Europe/Rome');

-- Winter time.
select private.run_scheduled_recurring_todos_jobs(timestamptz '2027-01-12 02:00 Europe/Rome');
select is(
  (select count(*)::integer from public.recurring_todo_checks where done_on = date '2027-01-05'),
  2,
  'winter time, 02:00 of Rome: nothing deleted'
);
select private.run_scheduled_recurring_todos_jobs(timestamptz '2027-01-12 03:05 Europe/Rome');
select is(
  (select count(*)::integer from public.recurring_todo_checks where done_on = date '2027-01-05'),
  2,
  'winter time, 03:05 of Rome: nothing deleted'
);
select private.run_scheduled_recurring_todos_jobs(timestamptz '2027-01-12 03:00 UTC');
select is(
  (select count(*)::integer from public.recurring_todo_checks where done_on = date '2027-01-05'),
  2,
  'winter time, 03:00 UTC (04:00 of Rome): nothing deleted'
);
select private.run_scheduled_recurring_todos_jobs(timestamptz '2027-01-12 03:00 Europe/Rome');
select is(
  (select count(*)::integer from public.recurring_todo_checks where done_on = date '2027-01-05'),
  0,
  'winter time, 03:00 of Rome: the old checks of every household are deleted'
);

-- Summer time.
select private.run_scheduled_recurring_todos_jobs(timestamptz '2027-07-12 02:00 Europe/Rome');
select private.run_scheduled_recurring_todos_jobs(timestamptz '2027-07-12 03:05 Europe/Rome');
select is(
  (select count(*)::integer from public.recurring_todo_checks where done_on = date '2027-07-05'),
  2,
  'summer time, 02:00 and 03:05 of Rome: nothing deleted'
);
select private.run_scheduled_recurring_todos_jobs(timestamptz '2027-07-12 03:00 UTC');
select is(
  (select count(*)::integer from public.recurring_todo_checks where done_on = date '2027-07-05'),
  2,
  'summer time, 03:00 UTC (05:00 of Rome): nothing deleted'
);
select private.run_scheduled_recurring_todos_jobs(timestamptz '2027-07-12 03:00 Europe/Rome');
select is(
  (select count(*)::integer from public.recurring_todo_checks where done_on = date '2027-07-05'),
  0,
  'summer time, 03:00 of Rome (01:00 UTC): the old checks of every household are deleted'
);

select * from finish();
rollback;
