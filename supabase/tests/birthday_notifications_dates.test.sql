-- Notifications of birthdays and occasions after a change of day, and «Dopo» too late
-- (issue #716, DB-11b, requirement #715):
-- - RDB-1 (CA-17, CA-18): an occasion moved with save_occasion() or a birth date corrected
--   hides the notifications of the old day from the list (select policy), from the bell
--   (count_unread_notifications()) and from a push (private.notification_is_visible(), read
--   by private.push_content()); the day put back makes them visible again. Isolation: Casa
--   Bianchi never reads them; anon reads nothing.
-- - RDB-2 (CA-11, CA-13): snooze_child_birthday_alert() gives 55000 with 23 days left and
--   writes nothing; with 24 days left it works and the job of 23 days before sends the alert
--   again.
-- Seed ids: A = Casa D'Angelo 11…, Marco (user aaaaaaaa…01, member a1…01, the only adult
-- with an account of A), Sofia a1…03 and Tommaso a1…04 (children); B = Casa Bianchi 22…,
-- Giulia (user bbbbbbbb…01, member b1…01).
-- «D» is today in Rome (LEZIONI: dates relative to now(), never a fixed past day); the jobs
-- run at explicit instants at 9:00 of Rome, prepared with service_role (as in CA of #715).
-- Birth dates are set by the database owner, always in the past (2012 and 2016 are leap
-- years, so 29 February is always a valid day). Names and dates are invented.
begin;
create extension if not exists pgtap with schema extensions;

select plan(55);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.d', ((now() at time zone 'Europe/Rome')::date)::text, true);

-- Only the notifications made here; the children have a birth date only where a section
-- sets it, so no other birthday falls on the days of the jobs.
delete from public.notifications;
update public.household_members set birth_date = null
where id in ('a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004');

-- The birth date of a child on the day and month of a day relative to D, in a leap year.
create function pg_temp.birth_on(p_year integer, p_day date)
returns date
language sql
immutable
set search_path = ''
as $$
  select make_date(p_year, extract(month from p_day)::integer, extract(day from p_day)::integer);
$$;

-- An instant at 9:00 of Rome, p_days after D.
create function pg_temp.nine_at(p_days integer)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select ((current_setting('test.d')::date + p_days) + time '09:00') at time zone 'Europe/Rome';
$$;

-- ---------------------------------------------------------------------------
-- Catalog: the functions created again keep their form and their privileges
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""']) from pg_proc p
   where p.oid in ('private.notification_is_visible(uuid)'::regprocedure,
                   'public.snooze_child_birthday_alert(uuid)'::regprocedure)),
  'notification_is_visible and snooze_child_birthday_alert stay security definer with an empty search_path'
);
select ok(
  (select p.prosrc ~ 'when integrity_constraint_violation then\s+perform private\.raise_without_detail\(sqlstate, sqlerrm\)'
   from pg_proc p where p.oid = 'public.snooze_child_birthday_alert(uuid)'::regprocedure),
  'snooze_child_birthday_alert keeps the block of the errors of class 23 without detail'
);
select ok(
  (select p.provolatile = 's' from pg_proc p where p.oid = 'private.notification_is_visible(uuid)'::regprocedure),
  'notification_is_visible never writes (stable)'
);
select ok(
  has_function_privilege('authenticated', 'private.notification_is_visible(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.notification_is_visible(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.snooze_child_birthday_alert(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.snooze_child_birthday_alert(uuid)', 'execute'),
  'privileges as before: authenticated executes both, anon neither'
);

-- ---------------------------------------------------------------------------
-- RDB-1, CA-17: an occasion moved
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select set_config('test.anna', public.save_occasion(
       p_kind => 'birthday', p_title => 'Nonna Anna',
       p_day => extract(day from current_setting('test.d')::date + 7)::integer,
       p_month => extract(month from current_setting('test.d')::date + 7)::integer)::text, true) $$,
  'Marco saves the birthday of «Nonna Anna» on D + 7'
);
reset role;

set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', pg_temp.nine_at(0)) $$,
  'the job of 9:00 runs at D'
);
reset role;
select set_config('test.anna_n', (select n.id::text from public.notifications n
  where n.occasion_id = current_setting('test.anna')::uuid
    and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'), true);
select results_eq(
  $$ select n.kind::text, n.days_before, n.occasion_date from public.notifications n
     where n.id = current_setting('test.anna_n')::uuid $$,
  $$ values ('occasion_reminder', 7::smallint, current_setting('test.d')::date + 7) $$,
  'Marco has the reminder of 7 days about «Nonna Anna»'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select n.id from public.notifications n where n.occasion_id = current_setting('test.anna')::uuid $$,
  $$ values (current_setting('test.anna_n')::uuid) $$,
  'Marco reads the reminder'
);
select is(public.count_unread_notifications(), 1, 'the bell of Marco counts it');

-- A change that keeps the day keeps the reminder.
select lives_ok(
  $$ select public.save_occasion(
       p_occasion_id => current_setting('test.anna')::uuid, p_kind => 'birthday', p_title => 'Nonna Anna Rossi',
       p_day => extract(day from current_setting('test.d')::date + 7)::integer,
       p_month => extract(month from current_setting('test.d')::date + 7)::integer) $$,
  'Marco changes only the title'
);
select is(
  (select count(*)::integer from public.notifications n where n.occasion_id = current_setting('test.anna')::uuid),
  1,
  'same day: the reminder is still visible'
);
select is(public.count_unread_notifications(), 1, 'same day: the bell still counts it');

-- CA-17: moved to D + 10.
select lives_ok(
  $$ select public.save_occasion(
       p_occasion_id => current_setting('test.anna')::uuid, p_kind => 'birthday', p_title => 'Nonna Anna Rossi',
       p_day => extract(day from current_setting('test.d')::date + 10)::integer,
       p_month => extract(month from current_setting('test.d')::date + 10)::integer) $$,
  'CA-17: Marco moves «Nonna Anna» to D + 10'
);
select is_empty(
  $$ select 1 from public.notifications n where n.occasion_id = current_setting('test.anna')::uuid $$,
  'CA-17: the reminder of the old day is no longer in the list'
);
select is(public.count_unread_notifications(), 0, 'CA-17: the bell counts nothing');
reset role;
-- The push service has no signed-in user (as private.push_content() runs).
select set_config('request.jwt.claims', '', true);
select is(
  private.notification_is_visible(current_setting('test.anna_n')::uuid),
  false,
  'CA-17: no push either (the function read by push_content)'
);
select isnt_empty(
  $$ select 1 from public.notifications n where n.id = current_setting('test.anna_n')::uuid $$,
  'the row stays (it goes with the purge of the notifications)'
);

-- The day put back: visible again (accepted in #715).
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.save_occasion(
       p_occasion_id => current_setting('test.anna')::uuid, p_kind => 'birthday', p_title => 'Nonna Anna Rossi',
       p_day => extract(day from current_setting('test.d')::date + 7)::integer,
       p_month => extract(month from current_setting('test.d')::date + 7)::integer) $$,
  'Marco puts «Nonna Anna» back on D + 7'
);
select results_eq(
  $$ select n.id from public.notifications n where n.occasion_id = current_setting('test.anna')::uuid $$,
  $$ values (current_setting('test.anna_n')::uuid) $$,
  'the day put back: the reminder is visible again'
);
select is(public.count_unread_notifications(), 1, 'the day put back: the bell counts it again');
reset role;
select set_config('request.jwt.claims', '', true);
select is(
  private.notification_is_visible(current_setting('test.anna_n')::uuid),
  true,
  'the day put back: the push can carry it again'
);

-- Isolation: Casa Bianchi never reads it, anon reads nothing.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.notifications n where n.id = current_setting('test.anna_n')::uuid $$,
  'Giulia (Casa Bianchi) does not read the reminder of Marco'
);
select is(public.count_unread_notifications(), 0, 'the bell of Giulia counts nothing');
reset role;
set local role anon;
select throws_ok(
  $$ select 1 from public.notifications $$,
  '42501', null,
  'anon reads no notification'
);
select throws_ok(
  $$ select public.count_unread_notifications() $$,
  '42501', null,
  'anon has no bell'
);
reset role;

-- ---------------------------------------------------------------------------
-- RDB-1, CA-18: a birth date corrected
-- ---------------------------------------------------------------------------
delete from public.occasions where id = current_setting('test.anna')::uuid;
delete from public.notifications;
update public.household_members set birth_date = pg_temp.birth_on(2016, current_setting('test.d')::date + 30)
where id = 'a1000000-0000-4000-8000-000000000004';
update public.household_members set birth_date = pg_temp.birth_on(2016, current_setting('test.d')::date + 7)
where id = 'a1000000-0000-4000-8000-000000000003';

set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', pg_temp.nine_at(0)) $$,
  'the job of 9:00 runs at D (Tommaso on D + 30, Sofia on D + 7)'
);
reset role;
select set_config('test.tommaso_n', (select n.id::text from public.notifications n
  where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000004'
    and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'), true);
select set_config('test.sofia_n', (select n.id::text from public.notifications n
  where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003'
    and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'), true);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select n.id, n.kind::text, n.days_before from public.notifications n order by n.days_before desc $$,
  $$ values (current_setting('test.tommaso_n')::uuid, 'child_birthday_soon', 30::smallint),
            (current_setting('test.sofia_n')::uuid, 'occasion_reminder', 7::smallint) $$,
  'Marco reads the alert of 30 days about Tommaso and the reminder of 7 days about Sofia'
);
select is(public.count_unread_notifications(), 2, 'the bell of Marco counts both');
reset role;

-- CA-18: the birth date of Tommaso moves to another day.
update public.household_members set birth_date = pg_temp.birth_on(2016, current_setting('test.d')::date + 31)
where id = 'a1000000-0000-4000-8000-000000000004';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select n.id from public.notifications n $$,
  $$ values (current_setting('test.sofia_n')::uuid) $$,
  'CA-18: the alert of child_birthday_soon of the old day is no longer in the list'
);
select is(public.count_unread_notifications(), 1, 'CA-18: the bell no longer counts it');
reset role;
select set_config('request.jwt.claims', '', true);
select is(
  private.notification_is_visible(current_setting('test.sofia_n')::uuid),
  true,
  'the push can still carry the reminder about Sofia'
);
select is(
  private.notification_is_visible(current_setting('test.tommaso_n')::uuid),
  false,
  'CA-18: no push of the old day either'
);

-- Only the year of birth of Sofia changes: same day, the reminder stays.
update public.household_members set birth_date = pg_temp.birth_on(2012, current_setting('test.d')::date + 7)
where id = 'a1000000-0000-4000-8000-000000000003';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select n.id from public.notifications n $$,
  $$ values (current_setting('test.sofia_n')::uuid) $$,
  'only the year changes: the reminder about Sofia is still visible'
);
reset role;

-- CA-18 for an occasion_reminder of a child: the birth date of Sofia moves to another day.
update public.household_members set birth_date = pg_temp.birth_on(2012, current_setting('test.d')::date + 8)
where id = 'a1000000-0000-4000-8000-000000000003';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.notifications n $$,
  'CA-18: the reminder of 7 days about Sofia of the old day is no longer in the list'
);
select is(public.count_unread_notifications(), 0, 'CA-18: the bell counts nothing');
reset role;

-- The birth date of Tommaso put back: the alert is visible again.
update public.household_members set birth_date = pg_temp.birth_on(2016, current_setting('test.d')::date + 30)
where id = 'a1000000-0000-4000-8000-000000000004';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select n.id from public.notifications n $$,
  $$ values (current_setting('test.tommaso_n')::uuid) $$,
  'the birth date put back: the alert about Tommaso is visible again'
);
select is(public.count_unread_notifications(), 1, 'the bell counts it again');
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.notifications n where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  'Giulia (Casa Bianchi) does not read the alert about Tommaso'
);
reset role;

-- 29 February: the birthday falls on 28 February in the years that are not leap years (the
-- notification written here by the database owner, as the job would on that day). Checked
-- as the push service, without a signed-in user.
delete from public.notifications;
select set_config('request.jwt.claims', '', true);
update public.household_members set birth_date = '2016-02-29' where id = 'a1000000-0000-4000-8000-000000000004';
select set_config('test.feb28', (
  select min(make_date(y, 2, 28))::text
  from generate_series(extract(year from current_setting('test.d')::date)::integer,
                       extract(year from current_setting('test.d')::date)::integer + 8) y
  where not (y % 4 = 0 and (y % 100 <> 0 or y % 400 = 0))
    and make_date(y, 2, 28) > current_setting('test.d')::date), true);
insert into public.notifications (id, household_id, recipient_member_id, kind, birthday_member_id, occasion_date, days_before)
values ('ad716000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'child_birthday_soon', 'a1000000-0000-4000-8000-000000000004',
        current_setting('test.feb28')::date, 30);
select is(
  private.notification_is_visible('ad716000-0000-4000-8000-000000000001'),
  true,
  'born on 29 February: the alert of 28 February of a year that is not a leap year is visible'
);

-- Never the day of birth itself (as private.occasion_rows(): never an age of 0).
update public.household_members set birth_date = current_setting('test.d')::date - 1
where id = 'a1000000-0000-4000-8000-000000000004';
insert into public.notifications (id, household_id, recipient_member_id, kind, birthday_member_id, occasion_date, days_before)
values ('ad716000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'occasion_reminder', 'a1000000-0000-4000-8000-000000000004',
        current_setting('test.d')::date - 1, 0),
       ('ad716000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'occasion_reminder', 'a1000000-0000-4000-8000-000000000004',
        private.occasion_date(extract(year from current_setting('test.d')::date - 1)::integer + 1,
                              extract(month from current_setting('test.d')::date - 1)::integer,
                              extract(day from current_setting('test.d')::date - 1)::integer), 0);
select is(
  private.notification_is_visible('ad716000-0000-4000-8000-000000000002'),
  false,
  'a reminder on the day of birth itself is never visible'
);
select is(
  private.notification_is_visible('ad716000-0000-4000-8000-000000000003'),
  true,
  'the reminder of the first birthday is visible'
);

-- The same rule for the alert child_birthday_soon (the birth date of Tommaso is D - 1).
insert into public.notifications (id, household_id, recipient_member_id, kind, birthday_member_id, occasion_date, days_before)
values ('ad716000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'child_birthday_soon', 'a1000000-0000-4000-8000-000000000004',
        current_setting('test.d')::date - 1, 23),
       ('ad716000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'child_birthday_soon', 'a1000000-0000-4000-8000-000000000004',
        private.occasion_date(extract(year from current_setting('test.d')::date - 1)::integer + 1,
                              extract(month from current_setting('test.d')::date - 1)::integer,
                              extract(day from current_setting('test.d')::date - 1)::integer), 23);
select is(
  private.notification_is_visible('ad716000-0000-4000-8000-000000000005'),
  false,
  'an alert child_birthday_soon on the day of birth itself is never visible'
);
select is(
  private.notification_is_visible('ad716000-0000-4000-8000-000000000006'),
  true,
  'the alert child_birthday_soon of the first birthday is visible'
);

-- ---------------------------------------------------------------------------
-- RDB-2, CA-11 and CA-13: «Dopo» too late
-- ---------------------------------------------------------------------------
delete from public.notifications;
update public.household_members set birth_date = null where id = 'a1000000-0000-4000-8000-000000000003';
update public.household_members set birth_date = pg_temp.birth_on(2016, current_setting('test.d')::date + 23)
where id = 'a1000000-0000-4000-8000-000000000004';

-- The alert of 30 days made a week ago: 23 days left today.
set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', pg_temp.nine_at(-7)) $$,
  'the job ran at D − 7 (Tommaso on D + 23)'
);
reset role;
select set_config('test.n23left', (select n.id::text from public.notifications n
  where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000004' and n.days_before = 30
    and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'
    and n.occasion_date = current_setting('test.d')::date + 23), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select results_eq(
  $$ select n.id from public.notifications n where n.id = current_setting('test.n23left')::uuid $$,
  $$ values (current_setting('test.n23left')::uuid) $$,
  'Marco reads the alert of 30 days with 23 days left'
);
select throws_ok(
  $$ select public.snooze_child_birthday_alert(current_setting('test.n23left')::uuid) $$,
  '55000', 'this alert cannot be put off',
  'CA-13: «Dopo» with 23 days left: 55000'
);
reset role;
select is(
  (select n.snoozed_at from public.notifications n where n.id = current_setting('test.n23left')::uuid),
  null::timestamptz,
  'CA-13: snoozed_at stays null'
);

-- The alert of 30 days made 6 days ago: 24 days left today.
update public.household_members set birth_date = pg_temp.birth_on(2016, current_setting('test.d')::date + 24)
where id = 'a1000000-0000-4000-8000-000000000004';
set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', pg_temp.nine_at(-6)) $$,
  'the job ran at D − 6 (Tommaso on D + 24)'
);
reset role;
select set_config('test.n24left', (select n.id::text from public.notifications n
  where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000004' and n.days_before = 30
    and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'
    and n.occasion_date = current_setting('test.d')::date + 24), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.snooze_child_birthday_alert(current_setting('test.n24left')::uuid) $$,
  'CA-11: «Dopo» with 24 days left works'
);
reset role;
select ok(
  (select n.snoozed_at is not null from public.notifications n where n.id = current_setting('test.n24left')::uuid),
  'snoozed_at is written'
);

-- Tomorrow, 23 days before, the job sends the alert again.
set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', pg_temp.nine_at(1)) $$,
  'the job of 9:00 runs at D + 1'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select n.kind::text, n.occasion_date, n.snoozed_at from public.notifications n
     where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000004' and n.days_before = 23 $$,
  $$ values ('child_birthday_soon', current_setting('test.d')::date + 24, null::timestamptz) $$,
  'the alert of 23 days comes back to Marco, visible'
);
reset role;

-- ---------------------------------------------------------------------------
-- RDB-1 on the push: get_push_content() / private.push_content() of an outdated alert
-- ---------------------------------------------------------------------------
-- A delivery to Marco for an alert of 30 days about Tommaso, claimed by the sending service
-- (written here by the database owner, as in occasions.test.sql). The push service has no
-- signed-in user.
delete from public.notifications;
delete from private.push_deliveries;
select set_config('request.jwt.claims', '', true);
update public.household_members set birth_date = pg_temp.birth_on(2016, current_setting('test.d')::date + 30)
where id = 'a1000000-0000-4000-8000-000000000004';
insert into public.notifications (id, household_id, recipient_member_id, kind, birthday_member_id, occasion_date, days_before)
values ('ad716000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'child_birthday_soon', 'a1000000-0000-4000-8000-000000000004',
        current_setting('test.d')::date + 30, 30);
delete from private.push_deliveries;
insert into private.push_deliveries (id, household_id, recipient_member_id, kind, notification_id, due_at, claim_token, claimed_until)
values ('ad716000-0000-4000-8000-0000000000d1', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'single', 'ad716000-0000-4000-8000-000000000007', now(),
        'ee716000-0000-4000-8000-0000000000d1', now() + interval '5 minutes');

set local role service_role;
select results_eq(
  $$ select c.kind::text, c.person_name, c.age
     from public.get_push_content('ad716000-0000-4000-8000-0000000000d1', 'ee716000-0000-4000-8000-0000000000d1') c $$,
  $$ values ('child_birthday_soon', 'Tommaso',
             (extract(year from current_setting('test.d')::date + 30)::integer - 2016)::smallint) $$,
  'push: the alert of the day in force gives the name and the age of Tommaso'
);
reset role;

-- The birth date is corrected after the alert: the push no longer carries it.
update public.household_members set birth_date = pg_temp.birth_on(2016, current_setting('test.d')::date + 31)
where id = 'a1000000-0000-4000-8000-000000000004';
set local role service_role;
select is_empty(
  $$ select 1
     from public.get_push_content('ad716000-0000-4000-8000-0000000000d1', 'ee716000-0000-4000-8000-0000000000d1') c $$,
  'push: the alert with the outdated day gives no content (no name, no age)'
);
reset role;
select is(
  (select d.outcome from private.push_deliveries d where d.id = 'ad716000-0000-4000-8000-0000000000d1'),
  'skipped',
  'push: the delivery of the outdated alert is closed as skipped'
);

select * from finish();
rollback;
