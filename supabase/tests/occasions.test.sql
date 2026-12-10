-- Occasions, birthdays and their notifications (issue #521, DB-11 «Compleanni e ricorrenze»,
-- for page B9 #387): schema and privileges (CA-18, CA-30), save_occasion() (CA-1 … CA-8,
-- CA-20, CA-32), the members who leave (CA-9, CA-10, CA-28), list_occasions() (CA-11 …
-- CA-16), isolation in both directions also with the administrator of the other household
-- (CA-17), no direct writes (CA-19), the job of 9:00 and «Dopo» (CA-21 … CA-26), the tile
-- of Oggi (CA-27), the household deleted (CA-29), nothing in search, calendars and events
-- (CA-31).
-- Seed ids: A = Casa D'Angelo 11…, Marco (admin, user aaaaaaaa…01, member a1…01), Laura
-- a1…02 (adult; she accepts her invitation here: user aaaaaaaa…02), Sofia a1…03 and
-- Tommaso a1…04 (children), Biscotto a1…05 (pet); B = Casa Bianchi 22…, Giulia (admin,
-- user bbbbbbbb…01, member b1…01), Paolo (not admin, bbbbbbbb…02, b1…02), Leo b1…03
-- (child, born 2019-09-05); C = Chiara (no household, cccccccc…01).
-- As in the issue: Sofia is born on 2017-05-14 and Tommaso has no birth date (set here by the
-- database owner). CA-28 uses a third adult with an account, Davide (user aaaaaaaa…03,
-- member a1…06), because Laura has already left the household in CA-9.
-- «D» is today in Rome (LEZIONI: dates relative to now(), never a fixed past day); the jobs
-- run at explicit instants at 9:00 of Rome. Names and dates are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(176);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.d', ((now() at time zone 'Europe/Rome')::date)::text, true);

update public.household_members set birth_date = '2017-05-14' where id = 'a1000000-0000-4000-8000-000000000003';
update public.household_members set birth_date = null where id = 'a1000000-0000-4000-8000-000000000004';

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-521@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000003', 'authenticated',
   'authenticated', 'utente-davide-521@example.com', '{"full_name":"Davide Test"}', now(), now());

-- Laura accepts her invitation (an adult with an account of Casa D'Angelo).
select set_config('test.token', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select is(
  public.accept_invitation_with_color(current_setting('test.token'), 'glicine'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'Laura joins Casa D''Angelo with her account'
);
reset role;

-- Davide, a third adult with an account (joined after the creation of his row, LEZIONI).
insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at, created_at)
values ('a1000000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', 'adult', 'Davide',
        'lampone', 'aaaaaaaa-0000-4000-8000-000000000003', now() + interval '1 second', now());

select set_config('test.outbox', (select count(*)::text from public.calendar_outbox), true);
select set_config('test.events', (select count(*)::text from public.events), true);

-- ---------------------------------------------------------------------------
-- Schema (CA-30) and privileges (CA-18)
-- ---------------------------------------------------------------------------
select has_table('public', 'occasions', 'occasions exists');
select has_table('public', 'occasion_members', 'occasion_members exists');
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.occasions'::regclass, 'public.occasion_members'::regclass)),
  'RLS enabled on occasions and occasion_members'
);
select is(
  enum_range(null::public.occasion_kind)::text[],
  array['birthday', 'anniversary', 'name_day', 'other'],
  'R1: occasion_kind has exactly the four kinds, in order'
);
select columns_are(
  'public', 'occasions',
  array['id', 'household_id', 'kind', 'title', 'day', 'month', 'year', 'remind_week_before', 'remind_same_day',
        'created_by_member_id', 'created_at', 'updated_at'],
  'CA-30: occasions has exactly the planned columns'
);
select columns_are(
  'public', 'occasion_members',
  array['occasion_id', 'member_id', 'household_id', 'occasion_kind', 'member_kind', 'created_at'],
  'CA-30: occasion_members has exactly the planned columns'
);
select is_empty(
  $$ select c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in ('occasions', 'occasion_members')
       and c.column_name ~* '(note|contact|phone|email|mail|address|place|photo|image|avatar|birth|surname|age)' $$,
  'CA-30: no column of note, contact, address, photo, surname, age or birth date'
);
select is(
  (select p.proargnames from pg_proc p where p.oid = 'public.list_occasions(date, date)'::regprocedure),
  array['p_from', 'p_to', 'source', 'occasion_id', 'child_member_id', 'kind', 'title', 'member_ids', 'occurs_on',
        'age', 'years', 'remind_week_before', 'remind_same_day']::text[],
  'CA-30: list_occasions returns no birth_date (nor any year of birth)'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""']) from pg_proc p
   where p.oid in ('public.save_occasion(uuid, public.occasion_kind, text, integer, integer, integer, uuid[], boolean, boolean)'::regprocedure,
                   'public.list_occasions(date, date)'::regprocedure,
                   'public.snooze_child_birthday_alert(uuid)'::regprocedure)),
  'the three functions are security definer with an empty search_path'
);
select ok(
  (select p.provolatile = 's' from pg_proc p where p.oid = 'public.list_occasions(date, date)'::regprocedure),
  'list_occasions never writes (stable)'
);
select ok(
  not has_function_privilege('anon', 'public.save_occasion(uuid, public.occasion_kind, text, integer, integer, integer, uuid[], boolean, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.list_occasions(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.snooze_child_birthday_alert(uuid)', 'execute'),
  'CA-18: anon executes none of the new functions'
);
select ok(
  has_function_privilege('authenticated', 'public.save_occasion(uuid, public.occasion_kind, text, integer, integer, integer, uuid[], boolean, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.list_occasions(date, date)', 'execute')
  and has_function_privilege('authenticated', 'public.snooze_child_birthday_alert(uuid)', 'execute'),
  'the signed-in adults execute them'
);
select ok(
  not has_function_privilege('authenticated', 'private.occasion_rows(uuid, date, date)', 'execute')
  and not has_function_privilege('service_role', 'private.occasion_rows(uuid, date, date)', 'execute')
  and not has_function_privilege('authenticated', 'private.notifications_birthdays(timestamptz, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.occasion_members_after_delete()', 'execute'),
  'the helpers, the trigger and the job are for the owner only'
);
select ok(
  not has_table_privilege('anon', 'public.occasions', 'select')
  and not has_table_privilege('anon', 'public.occasion_members', 'select')
  and not has_table_privilege('authenticated', 'public.occasions', 'insert')
  and not has_table_privilege('authenticated', 'public.occasions', 'update')
  and not has_table_privilege('authenticated', 'public.occasion_members', 'insert')
  and not has_table_privilege('authenticated', 'public.occasion_members', 'update')
  and not has_table_privilege('authenticated', 'public.occasion_members', 'delete')
  and has_table_privilege('authenticated', 'public.occasions', 'delete'),
  'R4: anon has no privilege; the adults read, delete occasions and write nothing directly'
);

-- ---------------------------------------------------------------------------
-- CA-1 … CA-8: save_occasion
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';

-- CA-1
select lives_ok(
  $$ select set_config('test.zia', public.save_occasion(
       p_kind => 'birthday', p_title => '  Zia   Carla ', p_day => 17, p_month => 12)::text, true) $$,
  'CA-1: Marco saves the birthday of «Zia Carla» on 17/12, without members'
);
select results_eq(
  $$ select o.kind::text, o.title, o.day, o.month, o.year, o.remind_week_before, o.remind_same_day,
            o.created_by_member_id, o.household_id
     from public.occasions o where o.id = current_setting('test.zia')::uuid $$,
  $$ values ('birthday', 'Zia Carla', 17::smallint, 12::smallint, null::smallint, true, true,
             'a1000000-0000-4000-8000-000000000001'::uuid, '11111111-1111-4111-8111-111111111111'::uuid) $$,
  'CA-1: the row exists, title normalised, no year, both reminders on, author and household of Marco'
);
select is_empty(
  $$ select 1 from public.occasion_members om where om.occasion_id = current_setting('test.zia')::uuid $$,
  'CA-1: it has no members'
);

-- CA-2
select throws_ok(
  $$ select public.save_occasion(p_kind => 'anniversary', p_title => 'Nonni Rossi', p_day => 3, p_month => 6,
                                 p_year => 1960) $$,
  '22023', 'invalid year',
  'CA-2: a year without members is refused'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'birthday', p_title => 'Nonno Piero', p_day => 3, p_month => 6,
                                 p_year => 1960) $$,
  '22023', 'invalid year',
  'CA-2: a birthday of someone outside the household never has a year'
);
select is_empty(
  $$ select 1 from public.occasions o where o.title in ('Nonni Rossi', 'Nonno Piero') $$,
  'CA-2: nothing saved'
);

-- CA-3
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_day => 3, p_month => 6) $$,
  '22023', 'an occasion without members needs a title',
  'CA-3: no members and no title'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => '   ', p_day => 3, p_month => 6,
                                 p_member_ids => array['a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '22023', 'invalid title',
  'CA-3: a title of only spaces'
);
select throws_ok(
  format($$ select public.save_occasion(p_kind => 'other', p_title => %L, p_day => 3, p_month => 6) $$, repeat('a', 61)),
  '22023', 'invalid title',
  'CA-3: a title of 61 characters'
);
select lives_ok(
  format($$ select public.save_occasion(p_kind => 'other', p_title => %L, p_day => 3, p_month => 6) $$, repeat('b', 60)),
  'a title of 60 characters is accepted'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Trenta febbraio', p_day => 30, p_month => 2) $$,
  '22023', 'invalid day or month', 'CA-3: 30/02'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Trentuno aprile', p_day => 31, p_month => 4) $$,
  '22023', 'invalid day or month', 'CA-3: 31/04'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Mese tredici', p_day => 1, p_month => 13) $$,
  '22023', 'invalid day or month', 'CA-3: month 13'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Giorno zero', p_day => 0, p_month => 1) $$,
  '22023', 'invalid day or month', 'day 0'
);
select throws_ok(
  $$ select public.save_occasion(p_title => 'Senza tipo', p_day => 1, p_month => 1) $$,
  '22023', null, 'the kind is required'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Senza avviso', p_day => 1, p_month => 1,
                                 p_remind_same_day => null) $$,
  '22023', null, 'a reminder cannot be null'
);
select lives_ok(
  $$ select set_config('test.leap', public.save_occasion(
       p_kind => 'birthday', p_title => 'Nonno Bisestile', p_day => 29, p_month => 2)::text, true) $$,
  'CA-3: 29/02 is accepted'
);

-- CA-4: the anniversary of Marco and Laura, on the day D, 12 years ago.
select lives_ok(
  $$ select set_config('test.ann', public.save_occasion(
       p_kind => 'anniversary', p_title => null,
       p_day => extract(day from current_setting('test.d')::date)::integer,
       p_month => extract(month from current_setting('test.d')::date)::integer,
       p_year => extract(year from current_setting('test.d')::date)::integer - 12,
       p_member_ids => array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[])::text, true) $$,
  'CA-4: Marco saves the anniversary with Laura, year = this year − 12'
);
select results_eq(
  $$ select l.source, l.kind::text, l.title, l.member_ids, l.occurs_on, l.age, l.years
     from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.occasion_id = current_setting('test.ann')::uuid $$,
  $$ values ('occasion', 'anniversary', null::text,
             array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[],
             current_setting('test.d')::date, null::smallint, 12::smallint) $$,
  'CA-4: list_occasions gives it with years 12, members in the order of the household, no age'
);

-- CA-5
select throws_ok(
  $$ select public.save_occasion(p_kind => 'name_day', p_day => 9, p_month => 3, p_year => 2010,
                                 p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  '22023', 'invalid year', 'CA-5: a name day with a year'
);
select throws_ok(
  format($$ select public.save_occasion(p_kind => 'anniversary', p_day => 9, p_month => 3, p_year => %s,
                                        p_member_ids => array['a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
         extract(year from current_setting('test.d')::date)::integer + 1),
  '22023', 'invalid year', 'CA-5: an anniversary in a year after the current one'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'anniversary', p_day => 9, p_month => 3, p_year => 1899,
                                 p_member_ids => array['a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '22023', 'invalid year', 'a year before 1900'
);

-- CA-6
select set_config('test.count_a', (select count(*)::text from public.occasions), true);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'birthday', p_day => 14, p_month => 5,
                                 p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  '22023', 'the birthday of a child comes from the profile', 'CA-6: a birthday of Sofia'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Festa di Biscotto', p_day => 1, p_month => 8,
                                 p_member_ids => array['a1000000-0000-4000-8000-000000000005']::uuid[]) $$,
  '22023', 'invalid members', 'CA-6: an occasion of Biscotto (a pet)'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'name_day', p_day => 1, p_month => 8,
                                 p_member_ids => array['b1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '22023', 'invalid members', 'CA-6: an occasion of Giulia (an adult of Casa Bianchi)'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'name_day', p_day => 1, p_month => 8,
                                 p_member_ids => array[gen_random_uuid()]::uuid[]) $$,
  '22023', 'invalid members', 'a member that does not exist: the same answer'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'name_day', p_day => 1, p_month => 8,
                                 p_member_ids => array['a1000000-0000-4000-8000-000000000001', null]::uuid[]) $$,
  '22023', 'invalid members', 'a null member'
);
select is(
  (select count(*)::text from public.occasions),
  current_setting('test.count_a'),
  'CA-6: no row saved'
);

-- CA-7
select lives_ok(
  $$ select set_config('test.sofia_nd', public.save_occasion(
       p_kind => 'name_day', p_day => 2, p_month => 6,
       p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[])::text, true) $$,
  'CA-7: a name day of Sofia is saved'
);

-- CA-8: the birthday of Laura on the day D.
select lives_ok(
  $$ select set_config('test.laura_bd', public.save_occasion(
       p_kind => 'birthday',
       p_day => extract(day from current_setting('test.d')::date)::integer,
       p_month => extract(month from current_setting('test.d')::date)::integer,
       p_member_ids => array['a1000000-0000-4000-8000-000000000002']::uuid[])::text, true) $$,
  'the birthday of Laura (day D, only day and month)'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'birthday', p_title => 'Ancora Laura', p_day => 1, p_month => 1,
                                 p_member_ids => array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '23505', null, 'CA-8: a second birthday of Laura'
);
select throws_ok(
  $$ select public.save_occasion(p_kind => 'birthday', p_day => 1, p_month => 1,
                                 p_member_ids => array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000006']::uuid[]) $$,
  '22023', 'a birthday has at most one member', 'a birthday of two adults'
);

-- Changing an occasion: the members are replaced, the occasion stays (also when every member
-- changes and it has no title: the trigger waits for the new members).
select lives_ok(
  $$ select set_config('test.swap', public.save_occasion(
       p_kind => 'name_day', p_day => 20, p_month => 7,
       p_member_ids => array['a1000000-0000-4000-8000-000000000002']::uuid[])::text, true) $$,
  'a name day of Laura without title'
);
select is(
  public.save_occasion(
    p_occasion_id => current_setting('test.swap')::uuid, p_kind => 'birthday',
    p_day => extract(day from current_setting('test.d')::date + 50)::integer,
    p_month => extract(month from current_setting('test.d')::date + 50)::integer,
    p_member_ids => array['a1000000-0000-4000-8000-000000000001']::uuid[]),
  current_setting('test.swap')::uuid,
  'it becomes the birthday of Marco: same id'
);
select results_eq(
  $$ select o.kind::text, o.title, om.member_id, om.occasion_kind::text
     from public.occasions o join public.occasion_members om on om.occasion_id = o.id
     where o.id = current_setting('test.swap')::uuid $$,
  $$ values ('birthday', null::text, 'a1000000-0000-4000-8000-000000000001'::uuid, 'birthday') $$,
  'the occasion still exists, with Marco only'
);
select throws_ok(
  $$ select public.save_occasion(p_occasion_id => current_setting('test.swap')::uuid, p_kind => 'birthday',
                                 p_day => 1, p_month => 1, p_member_ids => '{}'::uuid[]) $$,
  '22023', 'an occasion without members needs a title',
  'a change that would leave it without members and title is refused'
);
select ok(
  exists (select 1 from public.occasions o where o.id = current_setting('test.swap')::uuid),
  'the refused change kept the occasion'
);

-- ---------------------------------------------------------------------------
-- CA-11 … CA-16: list_occasions
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select set_config('test.anna', public.save_occasion(
       p_kind => 'birthday', p_title => 'Nonna Anna', p_day => 11, p_month => 11)::text, true) $$,
  'the birthday of «Nonna Anna», without members'
);

-- CA-11
select results_eq(
  $$ select l.source, l.occasion_id, l.kind::text, l.title, l.member_ids,
            l.age = extract(year from l.occurs_on)::integer - 2017, l.years,
            extract(month from l.occurs_on)::integer, extract(day from l.occurs_on)::integer
     from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.child_member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('child_birthday', null::uuid, 'birthday', 'Sofia', array['a1000000-0000-4000-8000-000000000003']::uuid[],
             true, null::smallint, 5, 14) $$,
  'CA-11: one row for the birthday of Sofia, age = year of the row − 2017'
);
select is_empty(
  $$ select 1 from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.child_member_id in ('a1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000005',
                                 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002')
        or (l.source = 'child_birthday' and l.child_member_id <> 'a1000000-0000-4000-8000-000000000003') $$,
  'CA-11: no row for Tommaso (no date), Biscotto (pet) or the adults'
);
select is_empty(
  $$ select 1 from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.source = 'occasion' and l.age is not null $$,
  'CA-11: age only for the birthdays of the children'
);

-- CA-12
select results_eq(
  $$ select l.title, l.age, l.years
     from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.occasion_id = current_setting('test.anna')::uuid $$,
  $$ values ('Nonna Anna', null::smallint, null::smallint) $$,
  'CA-12: the birthday of Nonna Anna has neither age nor years'
);

-- CA-13: a year that is not a leap year, and a leap year, both in the future.
select set_config('test.common_year', (
  select min(y)::text from generate_series(extract(year from current_setting('test.d')::date)::integer + 1,
                                           extract(year from current_setting('test.d')::date)::integer + 4) y
  where not (y % 4 = 0 and (y % 100 <> 0 or y % 400 = 0))), true);
select set_config('test.leap_year', (
  select min(y)::text from generate_series(extract(year from current_setting('test.d')::date)::integer + 1,
                                           extract(year from current_setting('test.d')::date)::integer + 8) y
  where y % 4 = 0 and (y % 100 <> 0 or y % 400 = 0)), true);
select results_eq(
  $$ select l.occurs_on
     from public.list_occasions(make_date(current_setting('test.common_year')::integer, 1, 1),
                                make_date(current_setting('test.common_year')::integer, 12, 31)) l
     where l.occasion_id = current_setting('test.leap')::uuid $$,
  $$ values (make_date(current_setting('test.common_year')::integer, 2, 28)) $$,
  'CA-13: in a year that is not a leap year, 29/02 falls on 28/02'
);
select results_eq(
  $$ select l.occurs_on
     from public.list_occasions(make_date(current_setting('test.leap_year')::integer, 1, 1),
                                make_date(current_setting('test.leap_year')::integer, 12, 31)) l
     where l.occasion_id = current_setting('test.leap')::uuid $$,
  $$ values (make_date(current_setting('test.leap_year')::integer, 2, 29)) $$,
  'in a leap year it falls on 29/02'
);

-- CA-14
select lives_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Tre giorni',
       p_day => extract(day from current_setting('test.d')::date + 3)::integer,
       p_month => extract(month from current_setting('test.d')::date + 3)::integer),
            public.save_occasion(p_kind => 'other', p_title => 'Venti giorni',
       p_day => extract(day from current_setting('test.d')::date + 20)::integer,
       p_month => extract(month from current_setting('test.d')::date + 20)::integer),
            set_config('test.five_ago', public.save_occasion(p_kind => 'other', p_title => 'Cinque giorni fa',
       p_day => extract(day from current_setting('test.d')::date - 5)::integer,
       p_month => extract(month from current_setting('test.d')::date - 5)::integer)::text, true) $$,
  'occasions on D + 3, D + 20 and D − 5'
);
select results_eq(
  $$ select l.title
     from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.title in ('Tre giorni', 'Venti giorni') $$,
  $$ values ('Tre giorni'), ('Venti giorni') $$,
  'CA-14: D + 3 comes before D + 20'
);
select ok(
  (select bool_and(x.previous is null or x.occurs_on >= x.previous) and count(*) > 5 from (
     select o.occurs_on, lag(o.occurs_on) over (order by o.n) as previous
     from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364)
       with ordinality as o (source, occasion_id, child_member_id, kind, title, member_ids, occurs_on, age, years,
                             remind_week_before, remind_same_day, n)) x),
  'CA-14: every row comes in the order of occurs_on'
);
select results_eq(
  $$ select l.occurs_on
     from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.occasion_id = current_setting('test.five_ago')::uuid $$,
  -- One year later (29/02 + 1 year is 28/02, the same rule).
  $$ select (current_setting('test.d')::date - 5 + interval '1 year')::date $$,
  'CA-14: the occasion of D − 5 comes once, the next year'
);

-- CA-15
select throws_ok(
  $$ select * from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date - 1) $$,
  '22023', 'invalid period', 'CA-15: p_to before p_from'
);
select throws_ok(
  $$ select * from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 400) $$,
  '22023', 'invalid period', 'CA-15: a period of 401 days'
);
select lives_ok(
  $$ select * from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 399) $$,
  'a period of 400 days is accepted'
);
select throws_ok(
  $$ select * from public.list_occasions(null, current_setting('test.d')::date) $$,
  '22023', 'invalid period', 'CA-15: p_from null'
);
select throws_ok(
  $$ select * from public.list_occasions(current_setting('test.d')::date, null) $$,
  '22023', 'invalid period', 'CA-15: p_to null'
);

-- CA-16: Chiara creates a household, empty.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) $$,
  'a signed-in user without household gets no row'
);
select lives_ok(
  $$ select public.create_household('Casa Neri', 'single', 'Chiara', 'pomodoro') $$,
  'Chiara creates «Casa Neri»'
);
select is_empty(
  $$ select * from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) $$,
  'CA-16: a household without occasions and without children: 0 rows, no error'
);

-- ---------------------------------------------------------------------------
-- CA-17: isolation in both directions
-- ---------------------------------------------------------------------------
-- Laura (not the administrator) reads every occasion of Marco.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select o.title from public.occasions o where o.id = current_setting('test.zia')::uuid $$,
  $$ values ('Zia Carla') $$,
  'CA-1: Laura reads «Zia Carla»'
);
select isnt_empty(
  $$ select 1 from public.occasion_members om where om.occasion_id = current_setting('test.ann')::uuid $$,
  'Laura reads the members of the occasions of her household'
);

-- Giulia, administrator of Casa Bianchi, towards Casa D'Angelo.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.occasions o where o.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-17: Giulia reads 0 occasions of A'
);
select is_empty(
  $$ select 1 from public.occasion_members om where om.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-17: Giulia reads 0 members of occasions of A'
);
select is_empty(
  $$ select 1 from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.child_member_id::text like 'a1000000%'
        or l.occasion_id in (current_setting('test.zia')::uuid, current_setting('test.ann')::uuid,
                             current_setting('test.anna')::uuid)
        or l.title in ('Sofia', 'Zia Carla', 'Nonna Anna') $$,
  'CA-17: list_occasions gives Giulia nothing of A, not even the birthday of Sofia'
);
select results_eq(
  $$ select l.source, l.title from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l $$,
  $$ values ('child_birthday', 'Leo') $$,
  'Giulia gets only the birthday of Leo'
);
select throws_ok(
  $$ select public.save_occasion(p_occasion_id => current_setting('test.zia')::uuid, p_kind => 'birthday',
                                 p_title => 'Presa', p_day => 1, p_month => 1) $$,
  '42501', null, 'CA-17: save_occasion with the id of an occasion of A: 42501'
);
select throws_ok(
  $$ select public.save_occasion(p_occasion_id => gen_random_uuid(), p_kind => 'birthday',
                                 p_title => 'Nessuno', p_day => 1, p_month => 1) $$,
  '42501', null, 'an id that does not exist: the same answer'
);
select is_empty(
  $$ delete from public.occasions o where o.id = current_setting('test.zia')::uuid returning o.id $$,
  'CA-17: delete … returning of an occasion of A: 0 rows'
);
select lives_ok(
  $$ select set_config('test.bruno', public.save_occasion(
       p_kind => 'name_day', p_title => 'Zio Bruno', p_day => 6, p_month => 10)::text, true) $$,
  'Giulia saves «Zio Bruno» in Casa Bianchi'
);
-- Paolo (not the administrator) reads it.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select o.title from public.occasions o $$,
  $$ values ('Zio Bruno') $$,
  'Paolo reads the occasions of Casa Bianchi, and only those'
);
-- Marco, administrator of Casa D'Angelo, towards Casa Bianchi.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.occasions o where o.household_id = '22222222-2222-4222-8222-222222222222' $$,
  'CA-17 (A → B): Marco reads 0 occasions of B'
);
select is_empty(
  $$ select 1 from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 364) l
     where l.child_member_id = 'b1000000-0000-4000-8000-000000000003' or l.title in ('Leo', 'Zio Bruno') $$,
  'CA-17 (A → B): list_occasions gives Marco nothing of B, not even the birthday of Leo'
);
select throws_ok(
  $$ select public.save_occasion(p_occasion_id => current_setting('test.bruno')::uuid, p_kind => 'name_day',
                                 p_title => 'Preso', p_day => 1, p_month => 1) $$,
  '42501', null, 'CA-17 (A → B): save_occasion with the id of an occasion of B: 42501'
);
select is_empty(
  $$ delete from public.occasions o where o.id = current_setting('test.bruno')::uuid returning o.id $$,
  'CA-17 (A → B): delete … returning of an occasion of B: 0 rows'
);
reset role;
select is(
  (select o.title from public.occasions o where o.id = current_setting('test.bruno')::uuid),
  'Zio Bruno',
  'CA-17: «Zio Bruno» is unchanged'
);
select is(
  (select o.title from public.occasions o where o.id = current_setting('test.zia')::uuid),
  'Zia Carla',
  'CA-17: «Zia Carla» is unchanged'
);

-- ---------------------------------------------------------------------------
-- CA-18: anon
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.occasions $$, '42501', null, 'CA-18: anon cannot read occasions');
select throws_ok($$ select 1 from public.occasion_members $$, '42501', null, 'CA-18: anon cannot read occasion_members');
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Anonimo', p_day => 1, p_month => 1) $$,
  '42501', null, 'CA-18: anon cannot call save_occasion'
);
select throws_ok(
  $$ select * from public.list_occasions(current_setting('test.d')::date, current_setting('test.d')::date + 10) $$,
  '42501', null, 'CA-18: anon cannot call list_occasions'
);
select throws_ok(
  $$ select public.snooze_child_birthday_alert(gen_random_uuid()) $$,
  '42501', null, 'CA-18: anon cannot call snooze_child_birthday_alert'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-19: no direct write; «Elimina»
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ insert into public.occasions (kind, title, day, month) values ('other', 'Diretta', 1, 1) $$,
  '42501', null, 'CA-19: no direct insert into occasions'
);
select throws_ok(
  $$ update public.occasions set title = 'Cambiata' where id = current_setting('test.zia')::uuid $$,
  '42501', null, 'CA-19: no direct update of occasions'
);
select throws_ok(
  $$ insert into public.occasion_members (occasion_id, member_id, household_id, occasion_kind, member_kind)
     values (current_setting('test.zia')::uuid, 'a1000000-0000-4000-8000-000000000001',
             '11111111-1111-4111-8111-111111111111', 'birthday', 'adult') $$,
  '42501', null, 'CA-19: no direct insert into occasion_members'
);
select throws_ok(
  $$ update public.occasion_members set member_kind = 'adult' $$,
  '42501', null, 'CA-19: no direct update of occasion_members'
);
select throws_ok(
  $$ delete from public.occasion_members $$,
  '42501', null, 'no direct delete of occasion_members (they change with save_occasion)'
);
select lives_ok(
  $$ select set_config('test.del', public.save_occasion(
       p_kind => 'other', p_title => 'Da eliminare', p_day => 5, p_month => 5,
       p_member_ids => array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003']::uuid[])::text, true) $$,
  'an occasion with two members'
);
select results_eq(
  $$ delete from public.occasions o where o.id = current_setting('test.del')::uuid returning o.title $$,
  $$ values ('Da eliminare') $$,
  'CA-19: Marco deletes it'
);
reset role;
select is_empty(
  $$ select 1 from public.occasion_members om where om.occasion_id = current_setting('test.del')::uuid $$,
  'CA-19: its members are gone with it'
);

-- The rules hold for every role (the database owner here).
select throws_ok(
  $$ insert into public.occasion_members (occasion_id, member_id, household_id, occasion_kind, member_kind)
     values (current_setting('test.zia')::uuid, 'a1000000-0000-4000-8000-000000000005',
             '11111111-1111-4111-8111-111111111111', 'birthday', 'pet') $$,
  '23514', null, 'every role: never a pet'
);
select throws_ok(
  $$ insert into public.occasion_members (occasion_id, member_id, household_id, occasion_kind, member_kind)
     values (current_setting('test.zia')::uuid, 'a1000000-0000-4000-8000-000000000003',
             '11111111-1111-4111-8111-111111111111', 'birthday', 'child') $$,
  '23514', null, 'every role: never a birthday of a child'
);
select throws_ok(
  $$ insert into public.occasion_members (occasion_id, member_id, household_id, occasion_kind, member_kind)
     values (current_setting('test.zia')::uuid, 'a1000000-0000-4000-8000-000000000002',
             '11111111-1111-4111-8111-111111111111', 'birthday', 'adult') $$,
  '23505', null, 'every role: never a second birthday of the same adult'
);
select throws_ok(
  $$ insert into public.occasion_members (occasion_id, member_id, household_id, occasion_kind, member_kind)
     values (current_setting('test.zia')::uuid, 'b1000000-0000-4000-8000-000000000001',
             '11111111-1111-4111-8111-111111111111', 'birthday', 'adult') $$,
  '23503', null, 'every role: never a member of another household'
);
select throws_ok(
  $$ update public.occasions set year = 2000 where id = current_setting('test.zia')::uuid $$,
  '23514', null, 'every role: a year only for an anniversary'
);

-- #706: an error of class 23 inside save_occasion() reaches the caller without detail (no
-- title in it). A forced constraint, removed right after.
create function pg_temp.error_of(p_sql text)
returns jsonb
language plpgsql
as $$
declare
  v_state text;
  v_message text;
  v_detail text;
begin
  execute p_sql;
  return '{}'::jsonb;
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_message = message_text, v_detail = pg_exception_detail;
  return jsonb_build_object('state', v_state, 'message', v_message, 'detail', coalesce(v_detail, ''));
end;
$$;
alter table public.occasions add constraint t521_forced check (false) not valid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.e706', pg_temp.error_of(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Zia Ermenegilda', p_day => 2, p_month => 2) $$)::text, true);
reset role;
alter table public.occasions drop constraint t521_forced;
select is(
  current_setting('test.e706')::jsonb - 'message',
  '{"state": "23514", "detail": ""}'::jsonb,
  '#706: a forced constraint in save_occasion gives 23514 without detail'
);
select ok(
  strpos(current_setting('test.e706'), 'Ermenegilda') = 0,
  '#706: the title never appears in the error'
);

-- ---------------------------------------------------------------------------
-- CA-20: 300 occasions per household
-- ---------------------------------------------------------------------------
insert into public.occasions (household_id, kind, title, day, month, remind_week_before, remind_same_day)
select '11111111-1111-4111-8111-111111111111', 'other', 'Riempitivo ' || g, 1, 1, false, false
from generate_series(1, 300 - (select count(*)::integer from public.occasions o
                               where o.household_id = '11111111-1111-4111-8111-111111111111')) g;
select is(
  (select count(*)::integer from public.occasions o where o.household_id = '11111111-1111-4111-8111-111111111111'),
  300,
  'CA-20: Casa D''Angelo has 300 occasions'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Una di troppo', p_day => 1, p_month => 2) $$,
  'FN013', 'occasion limit reached', 'CA-20: the 301st occasion: FN013'
);
select lives_ok(
  $$ select public.save_occasion(p_occasion_id => current_setting('test.anna')::uuid, p_kind => 'birthday',
                                 p_title => 'Nonna Anna', p_day => 11, p_month => 11) $$,
  'a change is still allowed at the limit'
);
reset role;
select is(
  (select count(*)::integer from public.occasions o where o.household_id = '11111111-1111-4111-8111-111111111111'),
  300,
  'CA-20: still 300'
);
delete from public.occasions o where o.title like 'Riempitivo %';

-- ---------------------------------------------------------------------------
-- CA-32: only POST for the writers
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'GET';
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Con GET', p_day => 1, p_month => 2) $$,
  'P0001', 'use POST', 'CA-32: save_occasion refuses GET'
);
select throws_ok(
  $$ select public.snooze_child_birthday_alert(gen_random_uuid()) $$,
  'P0001', 'use POST', 'CA-32: snooze_child_birthday_alert refuses GET'
);
set local request.method to 'HEAD';
select throws_ok(
  $$ select public.save_occasion(p_kind => 'other', p_title => 'Con HEAD', p_day => 1, p_month => 2) $$,
  'P0001', 'use POST', 'save_occasion refuses HEAD'
);
select throws_ok(
  $$ select public.snooze_child_birthday_alert(gen_random_uuid()) $$,
  'P0001', 'use POST', 'snooze_child_birthday_alert refuses HEAD'
);
set local request.method to 'POST';
reset role;
select is_empty(
  $$ select 1 from public.occasions o where o.title in ('Con GET', 'Con HEAD') $$,
  'CA-32: nothing saved'
);

-- ---------------------------------------------------------------------------
-- CA-31: no event, no search result, nothing for the linked calendars
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.search_household('Zia Carla') s $$,
  'CA-31: search_household does not find «Zia Carla»'
);
select is_empty(
  $$ select 1 from public.search_household('Nonna') s $$,
  'CA-31: search_household does not find «Nonna Anna»'
);
reset role;
select is(
  (select count(*)::text from public.calendar_outbox),
  current_setting('test.outbox'),
  'CA-31: nothing queued for the linked calendars'
);
select is(
  (select count(*)::text from public.events),
  current_setting('test.events'),
  'CA-31: no new row in events'
);

-- ---------------------------------------------------------------------------
-- CA-21 … CA-26: the job of 9:00
-- ---------------------------------------------------------------------------
delete from public.notifications;
select set_config('test.at_d', (((current_setting('test.d')::date) + time '09:00') at time zone 'Europe/Rome')::text, true);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select set_config('test.anna7', public.save_occasion(
       p_kind => 'birthday', p_title => 'Nonna Anna di Laura',
       p_day => extract(day from current_setting('test.d')::date + 7)::integer,
       p_month => extract(month from current_setting('test.d')::date + 7)::integer)::text, true),
            set_config('test.quiet7', public.save_occasion(
       p_kind => 'other', p_title => 'Senza avviso',
       p_day => extract(day from current_setting('test.d')::date + 7)::integer,
       p_month => extract(month from current_setting('test.d')::date + 7)::integer,
       p_remind_week_before => false)::text, true) $$,
  'two occasions on D + 7, one without «Avvisami una settimana prima»'
);
reset role;

-- CA-21
set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', current_setting('test.at_d')::timestamptz),
            public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', current_setting('test.at_d')::timestamptz) $$,
  'CA-21: the job runs twice at D, 9:00'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id, n.kind::text, n.days_before, n.occasion_date
     from public.notifications n where n.occasion_id = current_setting('test.anna7')::uuid
     order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'occasion_reminder', 7::smallint, current_setting('test.d')::date + 7),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 'occasion_reminder', 7::smallint, current_setting('test.d')::date + 7),
            ('a1000000-0000-4000-8000-000000000006'::uuid, 'occasion_reminder', 7::smallint, current_setting('test.d')::date + 7) $$,
  'CA-21: one occasion_reminder of 7 days for each adult with an account (Marco, Laura, Davide), not two'
);
select is_empty(
  $$ select 1 from public.notifications n where n.occasion_id = current_setting('test.quiet7')::uuid $$,
  'CA-21: without «Avvisami una settimana prima», none'
);
select results_eq(
  $$ select n.recipient_member_id, n.days_before
     from public.notifications n where n.occasion_id = current_setting('test.ann')::uuid
     order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 0::smallint),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 0::smallint),
            ('a1000000-0000-4000-8000-000000000006'::uuid, 0::smallint) $$,
  'the anniversary of Marco and Laura (day D): everybody is told the day itself, also Marco and Laura'
);

-- CA-23: the birthday of Laura, day D.
select results_eq(
  $$ select n.recipient_member_id, n.kind::text, n.days_before
     from public.notifications n where n.occasion_id = current_setting('test.laura_bd')::uuid
     order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'occasion_reminder', 0::smallint),
            ('a1000000-0000-4000-8000-000000000006'::uuid, 'occasion_reminder', 0::smallint) $$,
  'CA-23: Marco (and Davide) are told on the birthday of Laura; Laura is not'
);

-- CA-22: Laura switches «Compleanni» off.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_notification_preference('birthdays', false) $$,
  'CA-22: Laura switches «Compleanni» off'
);
select is(
  (select g.birthdays from public.get_notification_preferences() g),
  false,
  'get_notification_preferences gives the switch'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select g.birthdays from public.get_notification_preferences() g),
  true,
  'Marco never chose: «Compleanni» on'
);
select lives_ok(
  $$ select set_config('test.max', public.save_occasion(
       p_kind => 'birthday', p_title => 'Cugino Max',
       p_day => extract(day from current_setting('test.d')::date + 7)::integer,
       p_month => extract(month from current_setting('test.d')::date + 7)::integer)::text, true) $$,
  'the birthday of «Cugino Max» on D + 7'
);
reset role;
set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', current_setting('test.at_d')::timestamptz) $$,
  'the job runs again'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id from public.notifications n where n.occasion_id = current_setting('test.max')::uuid
     order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid), ('a1000000-0000-4000-8000-000000000006'::uuid) $$,
  'CA-22: Marco is told, Laura is not'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_notification_preference('birthdays', true) $$,
  'Laura switches «Compleanni» on again'
);
reset role;

-- CA-24: the birthday of Sofia (14/05), the first one more than 30 days after D.
select set_config('test.sofia_day', (
  select min(private.occasion_date(y, 5, 14))::text
  from generate_series(extract(year from current_setting('test.d')::date)::integer,
                       extract(year from current_setting('test.d')::date)::integer + 2) y
  where private.occasion_date(y, 5, 14) > current_setting('test.d')::date + 30), true);
select set_config('test.at30', (((current_setting('test.sofia_day')::date - 30) + time '09:00') at time zone 'Europe/Rome')::text, true);
select set_config('test.at23', (((current_setting('test.sofia_day')::date - 23) + time '09:00') at time zone 'Europe/Rome')::text, true);
select set_config('test.at7', (((current_setting('test.sofia_day')::date - 7) + time '09:00') at time zone 'Europe/Rome')::text, true);
select set_config('test.at0', (((current_setting('test.sofia_day')::date) + time '09:00') at time zone 'Europe/Rome')::text, true);
set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', current_setting('test.at30')::timestamptz) $$,
  'CA-24: the job 30 days before the birthday of Sofia'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id, n.kind::text, n.days_before, n.occasion_date, n.occasion_id
     from public.notifications n where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003'
     order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'child_birthday_soon', 30::smallint, current_setting('test.sofia_day')::date, null::uuid),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 'child_birthday_soon', 30::smallint, current_setting('test.sofia_day')::date, null::uuid),
            ('a1000000-0000-4000-8000-000000000006'::uuid, 'child_birthday_soon', 30::smallint, current_setting('test.sofia_day')::date, null::uuid) $$,
  'CA-24: Marco and Laura (and Davide) get child_birthday_soon of 30 days'
);

-- CA-25: «Dopo».
select set_config('test.n30_marco', (select n.id::text from public.notifications n
  where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003' and n.days_before = 30
    and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'), true);
select set_config('test.n30_laura', (select n.id::text from public.notifications n
  where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003' and n.days_before = 30
    and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000002'), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select n.kind::text from public.notifications n where n.id = current_setting('test.n30_marco')::uuid $$,
  $$ values ('child_birthday_soon') $$,
  'Marco reads his alert'
);
select lives_ok(
  $$ select public.snooze_child_birthday_alert(current_setting('test.n30_marco')::uuid) $$,
  'CA-25: Marco chooses «Dopo»'
);
select throws_ok(
  $$ select public.snooze_child_birthday_alert(current_setting('test.n30_marco')::uuid) $$,
  '55000', null, 'CA-25: a second «Dopo»: 55000'
);
select throws_ok(
  $$ select public.snooze_child_birthday_alert(current_setting('test.n30_laura')::uuid) $$,
  '42501', null, 'CA-25: «Dopo» on the alert of Laura: 42501'
);
select throws_ok(
  $$ select public.snooze_child_birthday_alert(
       (select n.id from public.notifications n where n.occasion_id = current_setting('test.anna7')::uuid
          and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001')) $$,
  '55000', null, '«Dopo» on another kind: 55000'
);
reset role;
select ok(
  (select n.snoozed_at is not null from public.notifications n where n.id = current_setting('test.n30_marco')::uuid)
  and (select n.snoozed_at is null from public.notifications n where n.id = current_setting('test.n30_laura')::uuid),
  'CA-25: snoozed_at is written for Marco only'
);
set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', current_setting('test.at23')::timestamptz),
            public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', current_setting('test.at23')::timestamptz) $$,
  'CA-25: 7 days later the job runs (twice)'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id, n.kind::text, n.occasion_date, n.snoozed_at
     from public.notifications n
     where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003' and n.days_before = 23 $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'child_birthday_soon', current_setting('test.sofia_day')::date, null::timestamptz) $$,
  'CA-25: one alert of 23 days, for Marco only'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.snooze_child_birthday_alert(
       (select n.id from public.notifications n where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003'
          and n.days_before = 23)) $$,
  '55000', null, 'CA-25: the alert of 23 days cannot be put off'
);
reset role;

set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', current_setting('test.at7')::timestamptz),
            public.run_notification_job('birthdays', '11111111-1111-4111-8111-111111111111', current_setting('test.at0')::timestamptz) $$,
  'CA-24: the job 7 days before and on the birthday of Sofia'
);
reset role;
select results_eq(
  $$ select n.days_before, count(*)::integer, bool_and(n.occasion_id is null), bool_and(n.occasion_date = current_setting('test.sofia_day')::date)
     from public.notifications n
     where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003' and n.kind = 'occasion_reminder'
     group by n.days_before order by n.days_before desc $$,
  $$ values (7::smallint, 3, true, true), (0::smallint, 3, true, true) $$,
  'CA-24: 7 days before and the day itself, an occasion_reminder with birthday_member_id = Sofia for each adult'
);

-- The content of a push: name and age composed when read (a delivery to Marco, claimed by
-- the sending service, written here by the database owner).
select set_config('test.push_n', (select n.id::text from public.notifications n
  where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003' and n.days_before = 0
    and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'), true);
insert into private.push_deliveries (id, household_id, recipient_member_id, kind, notification_id, due_at, claim_token, claimed_until)
values ('ad521000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'single', current_setting('test.push_n')::uuid, now(),
        'ee521000-0000-4000-8000-000000000001', now() + interval '5 minutes');
set local role service_role;
select results_eq(
  $$ select c.kind::text, c.title, c.person_name, c.age, c.years, c.at
     from public.get_push_content('ad521000-0000-4000-8000-000000000001', 'ee521000-0000-4000-8000-000000000001') c $$,
  $$ values ('occasion_reminder', null::text, 'Sofia',
             (extract(year from current_setting('test.sofia_day')::date)::integer - 2017)::smallint, null::smallint,
             current_setting('test.sofia_day')::date::timestamp at time zone 'Europe/Rome') $$,
  'R6: the push gives the name and the age of Sofia, read from the profile'
);
reset role;
insert into public.notification_preferences (household_id, member_id, hide_content)
values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', true)
on conflict (member_id) do update set hide_content = true;
set local role service_role;
select results_eq(
  $$ select c.title, c.person_name, c.age, c.years, c.is_hidden
     from public.get_push_content('ad521000-0000-4000-8000-000000000001', 'ee521000-0000-4000-8000-000000000001') c $$,
  $$ values (null::text, null::text, null::smallint, null::smallint, true) $$,
  'R6: «Nascondi il contenuto» hides the name and the age'
);
reset role;
update public.notification_preferences set hide_content = false where member_id = 'a1000000-0000-4000-8000-000000000001';

-- CA-26: Casa Bianchi.
set local role service_role;
select lives_ok(
  $$ select public.run_notification_job('birthdays', '22222222-2222-4222-8222-222222222222', current_setting('test.at30')::timestamptz),
            public.run_notification_job('birthdays', '22222222-2222-4222-8222-222222222222', current_setting('test.at0')::timestamptz) $$,
  'the job runs for Casa Bianchi on the same days'
);
reset role;
select is_empty(
  $$ select 1 from public.notifications n
     join public.household_members r on r.id = n.recipient_member_id
     where r.household_id = '22222222-2222-4222-8222-222222222222'
       and (n.birthday_member_id::text like 'a1000000%'
            or n.occasion_id in (select o.id from public.occasions o where o.household_id = '11111111-1111-4111-8111-111111111111')) $$,
  'CA-26: no notification of an adult of B is about an occasion or a child of A'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.notifications n
     where n.kind in ('occasion_reminder', 'child_birthday_soon')
       and (n.household_id <> '22222222-2222-4222-8222-222222222222'
            or n.birthday_member_id::text like 'a1000000%') $$,
  'CA-26: Giulia reads no notification about A'
);
reset role;

-- The pg_cron job: the birthdays of every household in the first minutes of 9:00 of Rome,
-- never at another hour. «Zio Bruno» (Casa Bianchi) is on 6 October.
select set_config('test.bruno_day', (
  select min(make_date(y, 10, 6))::text
  from generate_series(extract(year from current_setting('test.d')::date)::integer,
                       extract(year from current_setting('test.d')::date)::integer + 1) y
  where make_date(y, 10, 6) > current_setting('test.d')::date), true);
select lives_ok(
  $$ select private.run_scheduled_notification_jobs(
       ((current_setting('test.bruno_day')::date + time '10:01') at time zone 'Europe/Rome')) $$,
  'the scheduled job at 10:01'
);
select is_empty(
  $$ select 1 from public.notifications n where n.occasion_id = current_setting('test.bruno')::uuid $$,
  'at 10:01 no birthday job runs'
);
select lives_ok(
  $$ select private.run_scheduled_notification_jobs(
       ((current_setting('test.bruno_day')::date + time '09:01') at time zone 'Europe/Rome')) $$,
  'the scheduled job at 9:01'
);
select results_eq(
  $$ select n.recipient_member_id, n.days_before from public.notifications n
     where n.occasion_id = current_setting('test.bruno')::uuid order by n.recipient_member_id $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, 0::smallint),
            ('b1000000-0000-4000-8000-000000000002'::uuid, 0::smallint) $$,
  'at 9:01 Giulia and Paolo are told about «Zio Bruno» the day itself'
);

-- ---------------------------------------------------------------------------
-- CA-27: the tile of Oggi
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select l.tile::text, l.enabled, l.position from public.get_today_layout() l $$,
  $$ values ('day', true, 1::smallint), ('my_things', true, 2::smallint), ('shopping', true, 3::smallint),
            ('deadlines', true, 4::smallint), ('pets', false, null::smallint), ('birthdays', false, null::smallint) $$,
  'CA-27: Marco never saved a layout: birthdays is off, after pets'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-9: Laura leaves the household
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select set_config('test.nozze', public.save_occasion(
       p_kind => 'anniversary', p_title => 'Nozze dei nonni di Laura', p_day => 8, p_month => 9, p_year => 1990,
       p_member_ids => array['a1000000-0000-4000-8000-000000000002']::uuid[])::text, true) $$,
  'Laura saves an anniversary with a title and a year, about herself'
);
select results_eq(
  $$ delete from public.household_members m where m.user_id = 'aaaaaaaa-0000-4000-8000-000000000002' returning m.name $$,
  $$ values ('Laura') $$,
  'CA-9: Laura leaves Casa D''Angelo'
);
reset role;
select results_eq(
  $$ select o.title, o.year, o.created_by_member_id from public.occasions o where o.id = current_setting('test.nozze')::uuid $$,
  $$ values ('Nozze dei nonni di Laura', null::smallint, null::uuid) $$,
  'CA-9: the anniversary with a title stays, without year and without author'
);
select is_empty(
  $$ select 1 from public.occasions o where o.id = current_setting('test.laura_bd')::uuid $$,
  'CA-9: the birthday of Laura without title no longer exists'
);
select results_eq(
  $$ select o.year, array_agg(om.member_id)
     from public.occasions o join public.occasion_members om on om.occasion_id = o.id
     where o.id = current_setting('test.ann')::uuid group by o.year $$,
  $$ values ((extract(year from current_setting('test.d')::date)::integer - 12)::smallint,
             array['a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'the anniversary with Marco keeps its year: Marco still lives in the household'
);
select is_empty(
  $$ select 1 from public.notifications n where n.recipient_member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'the notifications of Laura are gone with her'
);

-- ---------------------------------------------------------------------------
-- CA-10: Sofia is removed from the household
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ delete from public.household_members m where m.id = 'a1000000-0000-4000-8000-000000000003' returning m.name $$,
  $$ values ('Sofia') $$,
  'CA-10: Marco removes Sofia'
);
reset role;
select is_empty(
  $$ select 1 from public.occasions o where o.id = current_setting('test.sofia_nd')::uuid $$,
  'CA-10: the name day of Sofia without title no longer exists'
);
select is_empty(
  $$ select 1 from public.notifications n where n.birthday_member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'the notifications about the birthday of Sofia are gone'
);

-- ---------------------------------------------------------------------------
-- CA-28: Davide deletes his account
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select set_config('test.davide_bd', public.save_occasion(
       p_kind => 'birthday', p_day => 4, p_month => 4,
       p_member_ids => array['a1000000-0000-4000-8000-000000000006']::uuid[])::text, true) $$,
  'Marco saves the birthday of Davide, without title'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}';
select lives_ok(
  $$ select set_config('test.davide_own', public.save_occasion(
       p_kind => 'other', p_title => 'Cena con gli amici', p_day => 12, p_month => 3)::text, true) $$,
  'Davide saves an occasion with a title'
);
reset role;
select isnt_empty(
  $$ select 1 from public.notifications n where n.recipient_member_id = 'a1000000-0000-4000-8000-000000000006' $$,
  'Davide has notifications'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(false) $$, 'CA-28: Davide deletes his account');
reset role;
select is_empty(
  $$ select 1 from public.occasions o where o.id = current_setting('test.davide_bd')::uuid $$,
  'CA-28: his birthday without title no longer exists'
);
select is_empty(
  $$ select 1 from public.notifications n where n.recipient_member_id = 'a1000000-0000-4000-8000-000000000006' $$,
  'CA-28: his notifications no longer exist'
);
select results_eq(
  $$ select o.title, o.created_by_member_id from public.occasions o where o.id = current_setting('test.davide_own')::uuid $$,
  $$ values ('Cena con gli amici', null::uuid) $$,
  'CA-28: the occasion with a title he created stays, without author'
);

-- ---------------------------------------------------------------------------
-- CA-29: the household is deleted
-- ---------------------------------------------------------------------------
delete from public.households h where h.id = '11111111-1111-4111-8111-111111111111';
select is_empty(
  $$ select 1 from public.occasions o where o.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-29: 0 occasions of A'
);
select is_empty(
  $$ select 1 from public.occasion_members om where om.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-29: 0 members of occasions of A'
);
select results_eq(
  $$ select o.title from public.occasions o where o.household_id = '22222222-2222-4222-8222-222222222222' $$,
  $$ values ('Zio Bruno') $$,
  'Casa Bianchi keeps its occasion'
);

select * from finish();
rollback;
