-- The school flags of an event across later edits (issue #520, DB-10, R8; review of PR #727,
-- points 1 and 2). It documents two behaviours on purpose:
-- 1. update_event() has the two flags false by default (R8): a caller that does not send
--    them turns «Fino a: Fine della scuola» and «Salta i giorni senza scuola» off. The page
--    that edits a «Scuola» series must send the current flags (A2 #535, B10 #391).
-- 2. recurrence_until is rewritten when an official year is INSERTED (R2). A correction of
--    the official dates goes through a new insert (delete the year, insert it again): the
--    events «Fino a: Fine della scuola» then follow the new last day of school. The test
--    does not assert what an UPDATE of ends_on does (not specified by R2).
-- Seed ids: A = Casa D'Angelo 11…, Marco (user aaaaaaaa…01, member a1…01), Sofia a1…03
-- (child); B = Casa Bianchi 22…, Giulia (user bbbbbbbb…01).
-- «Y» is the next school year and «W» a Wednesday of October of Y (LEZIONI: dates in the
-- future). The official calendar is inserted by the database owner (the administrative
-- role). Names and dates are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

select set_config('test.y', (private.school_year_of((now() at time zone 'Europe/Rome')::date) + 1)::text, true);
select set_config('test.w', (
  select (d + ((3 - extract(isodow from d)::integer + 7) % 7))::text
  from (select make_date(current_setting('test.y')::integer, 10, 5) as d) s
), true);
create function pg_temp.at_w(p_days integer, p_time time)
returns timestamptz
language sql
stable
as $$
  select ((current_setting('test.w')::date + p_days) + p_time) at time zone 'Europe/Rome';
$$;
grant execute on function pg_temp.at_w(integer, time) to authenticated;

insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
values ('lombardia', current_setting('test.y')::smallint, make_date(current_setting('test.y')::integer, 9, 14),
        make_date(current_setting('test.y')::integer + 1, 6, 10), 'https://www.regione.example/lombardia');

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000003']::uuid[], 'lombardia') $$,
  'Sofia goes to school in Lombardia'
);
select lives_ok(
  $$ select set_config('test.swim', public.create_event(
       p_title => 'Nuoto', p_starts_at => pg_temp.at_w(0, '17:00'), p_ends_at => pg_temp.at_w(0, '18:00'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[],
       p_recurrence => 'weekly', p_recurrence_weekdays => '{3}',
       p_until_school_end => true, p_skip_school_days_off => true)::text, true) $$,
  'Marco creates «Nuoto» of Sofia with both flags'
);
select lives_ok(
  $$ select public.save_school_closure(
       null, array['a1000000-0000-4000-8000-000000000003']::uuid[], current_setting('test.w')::date,
       current_setting('test.w')::date, 'all_day', null, 'Sciopero') $$,
  'Marco saves «Scuola chiusa» of Sofia on Wednesday W'
);
select is_empty(
  $$ select 1 from public.list_calendar_events(pg_temp.at_w(0, '00:00'), pg_temp.at_w(1, '00:00')) l
     where l.id = current_setting('test.swim')::uuid $$,
  'with the flag on, «Nuoto» is not on W'
);

-- ---------------------------------------------------------------------------
-- Point 2: update_event() without the flags turns them off (R8 default false)
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.update_event(
       current_setting('test.swim')::uuid, null, 'Nuoto', pg_temp.at_w(0, '17:00'), pg_temp.at_w(0, '18:00'),
       'household', array['a1000000-0000-4000-8000-000000000003']::uuid[],
       null, null, 'weekly', '{3}', null, null) $$,
  'update_event called without the flags'
);
select results_eq(
  $$ select e.recurrence_until_school_end, e.skip_school_days_off, e.recurrence_until
     from public.events e where e.id = current_setting('test.swim')::uuid $$,
  $$ values (false, false, null::date) $$,
  'R8: both flags are now off and the end is the one sent (null): nothing is kept silently'
);
select results_eq(
  $$ select l.starts_at from public.list_calendar_events(pg_temp.at_w(0, '00:00'), pg_temp.at_w(1, '00:00')) l
     where l.id = current_setting('test.swim')::uuid $$,
  $$ values (pg_temp.at_w(0, '17:00')) $$,
  'R8: with «Salta i giorni senza scuola» off, «Nuoto» is back on the day of the closure'
);
select lives_ok(
  $$ select public.update_event(
       current_setting('test.swim')::uuid, null, 'Nuoto', pg_temp.at_w(0, '17:00'), pg_temp.at_w(0, '18:00'),
       'household', array['a1000000-0000-4000-8000-000000000003']::uuid[],
       null, null, 'weekly', '{3}', null, null,
       p_until_school_end => true, p_skip_school_days_off => true) $$,
  'update_event sending the current flags keeps them'
);
select results_eq(
  $$ select e.recurrence_until_school_end, e.skip_school_days_off, e.recurrence_until
     from public.events e where e.id = current_setting('test.swim')::uuid $$,
  $$ values (true, true, make_date(current_setting('test.y')::integer + 1, 6, 10)) $$,
  'both flags are on again, with the end of the school'
);
reset role;

-- ---------------------------------------------------------------------------
-- Point 1: a corrected official year, inserted again, moves the end
-- ---------------------------------------------------------------------------
delete from public.school_calendar_years y
where y.household_id is null and y.region = 'lombardia' and y.school_year = current_setting('test.y')::smallint;
select results_eq(
  $$ select e.recurrence_until from public.events e where e.id = current_setting('test.swim')::uuid $$,
  $$ values (make_date(current_setting('test.y')::integer + 1, 6, 10)) $$,
  'the official year deleted: the end already written stays until a calendar is inserted'
);
insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
values ('lombardia', current_setting('test.y')::smallint, make_date(current_setting('test.y')::integer, 9, 14),
        make_date(current_setting('test.y')::integer + 1, 6, 6), 'https://www.regione.example/lombardia');
select results_eq(
  $$ select e.recurrence_until from public.events e where e.id = current_setting('test.swim')::uuid $$,
  $$ values (make_date(current_setting('test.y')::integer + 1, 6, 6)) $$,
  'the corrected year inserted again: «Fino a: Fine della scuola» follows the new last day'
);

-- Casa Bianchi: its events never change (isolation in this flow).
select is_empty(
  $$ select 1 from public.events e where e.household_id = '22222222-2222-4222-8222-222222222222'
     and e.recurrence_until_school_end $$,
  'Casa Bianchi has no event with «Fino a: Fine della scuola»'
);
set local role anon;
select throws_ok(
  $$ select 1 from public.school_calendar_years $$,
  '42501', null, 'anon cannot read the school years'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.events e where e.id = current_setting('test.swim')::uuid $$,
  'Giulia (Casa Bianchi) does not see «Nuoto» of Casa D''Angelo'
);
reset role;

select * from finish();
rollback;
