-- «Fino a: Fine della scuola» and «Salta i giorni senza scuola» on the events (issue #520,
-- DB-10, R8, for «Nuovo impegno» A2 #535 and page B10 #391): the end written by the database
-- (CA-20, CA-21), the conditions of the flags (CA-22), the occurrences of the days without
-- school (CA-23 … CA-26), the calls of today (CA-27), the split of a series, the masked
-- rows and the children who leave an event.
-- Seed ids: A = Casa D'Angelo 11…, Marco (user aaaaaaaa…01, member a1…01), Laura a1…02
-- (she accepts her invitation here: user aaaaaaaa…02), Sofia a1…03 and Tommaso a1…04
-- (children); B = Casa Bianchi 22…, Giulia (user bbbbbbbb…01, b1…01), Paolo (bbbbbbbb…02,
-- b1…02, calendar «Personale» e2…01 of the fake provider), Leo b1…03 (child).
-- «Y» is the next school year and «W» a Wednesday of October of Y (LEZIONI: dates in the
-- future). The official calendars are inserted by the database owner (the administrative
-- role). Names and dates are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(54);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.y', (private.school_year_of((now() at time zone 'Europe/Rome')::date) + 1)::text, true);
select set_config('test.w', (
  select (d + ((3 - extract(isodow from d)::integer + 7) % 7))::text
  from (select make_date(current_setting('test.y')::integer, 10, 5) as d) s
), true);
-- Instants of Rome on the day W.
create function pg_temp.at_w(p_days integer, p_time time)
returns timestamptz
language sql
stable
as $$
  select ((current_setting('test.w')::date + p_days) + p_time) at time zone 'Europe/Rome';
$$;
grant execute on function pg_temp.at_w(integer, time) to authenticated;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-520e@example.com', '{"full_name":"Laura Test"}', now(), now());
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

insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
values
  ('lombardia', current_setting('test.y')::smallint, make_date(current_setting('test.y')::integer, 9, 14),
   make_date(current_setting('test.y')::integer + 1, 6, 10), 'https://www.regione.example/lombardia'),
  ('veneto', current_setting('test.y')::smallint, make_date(current_setting('test.y')::integer, 9, 13),
   make_date(current_setting('test.y')::integer + 1, 6, 12), 'https://www.regione.example/veneto');

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000003']::uuid[], 'lombardia'),
            public.set_child_school_region(array['a1000000-0000-4000-8000-000000000004']::uuid[], 'veneto') $$,
  'Sofia goes to school in Lombardia, Tommaso in Veneto'
);
select lives_ok(
  $$ insert into public.places (name, category) values ('Piscina', 'sport') $$,
  'Marco adds the place «Piscina»'
);
select set_config('test.pool', (select p.id::text from public.places p where p.name = 'Piscina'), true);

-- ---------------------------------------------------------------------------
-- CA-20: «Fino a: Fine della scuola»
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select set_config('test.swim', public.create_event(
       p_title => 'Nuoto', p_starts_at => pg_temp.at_w(0, '17:00'), p_ends_at => pg_temp.at_w(0, '18:00'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[],
       p_escort_member_id => 'a1000000-0000-4000-8000-000000000001', p_recurrence => 'weekly',
       p_recurrence_weekdays => '{3}', p_recurrence_until => current_setting('test.w')::date + 7,
       p_reminder_minutes_before => 60, p_remind_rides => true, p_place_id => current_setting('test.pool')::uuid,
       p_until_school_end => true, p_skip_school_days_off => true)::text, true) $$,
  'Marco creates «Nuoto» of Sofia on Wednesdays, «Fino a: Fine della scuola», «Salta i giorni senza scuola»'
);
select results_eq(
  $$ select e.recurrence_until, e.recurrence_until_school_end, e.skip_school_days_off
     from public.events e where e.id = current_setting('test.swim')::uuid $$,
  $$ values (make_date(current_setting('test.y')::integer + 1, 6, 10), true, true) $$,
  'CA-20: recurrence_until is the last day of school of Lombardia (the date sent is ignored)'
);
select lives_ok(
  $$ select set_config('test.english', public.create_event(
       p_title => 'Inglese', p_starts_at => pg_temp.at_w(0, '15:00'), p_ends_at => pg_temp.at_w(0, '16:00'),
       p_visibility => 'household',
       p_member_ids => array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[],
       p_recurrence => 'weekly', p_recurrence_weekdays => '{3}',
       p_until_school_end => true, p_skip_school_days_off => true)::text, true) $$,
  'Marco creates «Inglese» of Sofia and Tommaso'
);
select results_eq(
  $$ select e.recurrence_until from public.events e where e.id = current_setting('test.english')::uuid $$,
  $$ values (make_date(current_setting('test.y')::integer + 1, 6, 12)) $$,
  'CA-20: with children in two regions, the latest last day (Veneto)'
);
select results_eq(
  $$ select g.recurrence_until_school_end, g.skip_school_days_off
     from public.get_event_occurrence(current_setting('test.swim')::uuid, current_setting('test.w')::date) g $$,
  $$ values (true, true) $$,
  'get_event_occurrence returns both flags'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-21: without calendar the end stays empty until the calendar arrives
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_child_school_region(array['b1000000-0000-4000-8000-000000000003']::uuid[], 'puglia') $$,
  'Giulia sets «Puglia» for Leo'
);
select lives_ok(
  $$ select set_config('test.football', public.create_event(
       p_title => 'Calcio', p_starts_at => pg_temp.at_w(1, '17:00'), p_ends_at => pg_temp.at_w(1, '18:00'),
       p_visibility => 'household', p_member_ids => array['b1000000-0000-4000-8000-000000000003']::uuid[],
       p_recurrence => 'weekly', p_recurrence_weekdays => '{4}', p_until_school_end => true)::text, true) $$,
  'Giulia creates «Calcio» of Leo «Fino a: Fine della scuola»'
);
select results_eq(
  $$ select e.recurrence_until, e.recurrence_until_school_end from public.events e
     where e.id = current_setting('test.football')::uuid $$,
  $$ values (null::date, true) $$,
  'CA-21: without a calendar of Puglia recurrence_until is null'
);
reset role;
insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
values ('puglia', current_setting('test.y')::smallint, make_date(current_setting('test.y')::integer, 9, 15),
        make_date(current_setting('test.y')::integer + 1, 6, 8), 'https://www.regione.example/puglia');
select results_eq(
  $$ select e.recurrence_until from public.events e where e.id = current_setting('test.football')::uuid $$,
  $$ values (make_date(current_setting('test.y')::integer + 1, 6, 8)) $$,
  'CA-21: the official calendar inserted, recurrence_until becomes its last day'
);

-- ---------------------------------------------------------------------------
-- CA-22: the conditions of the flags
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.create_event(
       p_title => 'Palestra', p_starts_at => pg_temp.at_w(0, '19:00'), p_ends_at => pg_temp.at_w(0, '20:00'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000001']::uuid[],
       p_recurrence => 'weekly', p_recurrence_weekdays => '{3}', p_skip_school_days_off => true) $$,
  '23514', 'the school flags need a child among the members',
  'CA-22: a flag on an event without children is refused'
);
select throws_ok(
  $$ select public.create_event(
       p_title => 'Gita', p_starts_at => pg_temp.at_w(0, '09:00'), p_ends_at => pg_temp.at_w(0, '17:00'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[],
       p_until_school_end => true) $$,
  '23514', 'the school flags need a repetition',
  'CA-22: a flag on an event without repetition is refused'
);
select is_empty(
  $$ select 1 from public.events e where e.title in ('Palestra', 'Gita') $$,
  'CA-22: nothing was saved'
);
select throws_ok(
  $$ update public.events set recurrence = 'none', recurrence_weekdays = null, recurrence_until = null
     where id = current_setting('test.english')::uuid $$,
  '23514', null,
  'CA-22: an event with a flag cannot lose its repetition'
);
reset role;
-- An imported event of Paolo with Leo (prepared by the owner, as the sync would do).
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence,
                           recurrence_weekdays)
values ('b5200000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
        'b1000000-0000-4000-8000-000000000002', 'Dal calendario', pg_temp.at_w(0, '10:00'), pg_temp.at_w(0, '11:00'),
        'household', 'weekly', '{3}');
insert into public.event_members (event_id, member_id, household_id)
values ('b5200000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000003',
        '22222222-2222-4222-8222-222222222222');
insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
values ('22222222-2222-4222-8222-222222222222', 'b5200000-0000-4000-8000-000000000001',
        'e2000000-0000-4000-8000-000000000001', 'imported', 'fake-520-imported');
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ update public.events set skip_school_days_off = true where id = 'b5200000-0000-4000-8000-000000000001' $$,
  '23514', 'an imported event has no school flags',
  'CA-22: a flag on an imported event is refused, also to its author'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-23: a closure «Tutto il giorno» of Sofia on Wednesday W
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select l.starts_at from public.list_calendar_events(pg_temp.at_w(0, '00:00'), pg_temp.at_w(1, '00:00')) l
     where l.id = current_setting('test.swim')::uuid $$,
  $$ values (pg_temp.at_w(0, '17:00')) $$,
  'before the closure «Nuoto» is on Wednesday W'
);
select lives_ok(
  $$ select set_config('test.closure_sofia', public.save_school_closure(
       null, array['a1000000-0000-4000-8000-000000000003']::uuid[], current_setting('test.w')::date,
       current_setting('test.w')::date, 'all_day', null, 'Sciopero')::text, true) $$,
  'Marco saves «Scuola chiusa» of Sofia on Wednesday W'
);
select is_empty(
  $$ select 1 from public.list_calendar_events(pg_temp.at_w(0, '00:00'), pg_temp.at_w(1, '00:00')) l
     where l.id = current_setting('test.swim')::uuid $$,
  'CA-23: in list_calendar_events «Nuoto» is not on that day'
);
select results_eq(
  $$ select l.starts_at from public.list_calendar_events(pg_temp.at_w(0, '00:00'), pg_temp.at_w(8, '00:00')) l
     where l.id = current_setting('test.swim')::uuid $$,
  $$ values (pg_temp.at_w(7, '17:00')) $$,
  'CA-23: the next Wednesday is there'
);
select is_empty(
  $$ select 1 from public.get_event_occurrence(current_setting('test.swim')::uuid, current_setting('test.w')::date) $$,
  'the occurrence of W does not exist in the detail either'
);
select is_empty(
  $$ select 1 from public.event_exceptions x where x.event_id = current_setting('test.swim')::uuid $$,
  'nothing is written in event_exceptions'
);

-- ---------------------------------------------------------------------------
-- CA-24: the occurrence goes only when every child of the event has no school
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select l.starts_at from public.list_calendar_events(pg_temp.at_w(0, '00:00'), pg_temp.at_w(1, '00:00')) l
     where l.id = current_setting('test.english')::uuid $$,
  $$ values (pg_temp.at_w(0, '15:00')) $$,
  'CA-24: «Inglese» of Sofia and Tommaso stays with the closure of Sofia only'
);
select lives_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000004']::uuid[],
       current_setting('test.w')::date, current_setting('test.w')::date, 'all_day', null, null) $$,
  'Marco saves «Scuola chiusa» of Tommaso on W too'
);
select is_empty(
  $$ select 1 from public.list_calendar_events(pg_temp.at_w(0, '00:00'), pg_temp.at_w(1, '00:00')) l
     where l.id = current_setting('test.english')::uuid $$,
  'CA-24: with the closures of both, «Inglese» is not on W'
);

-- ---------------------------------------------------------------------------
-- CA-25: «Esce prima» skips nothing
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.w')::date + 7, current_setting('test.w')::date + 7, 'leaves_early', '12:00', null) $$,
  'Marco saves «Esce prima» of Sofia on W + 7'
);
select results_eq(
  $$ select l.starts_at from public.list_calendar_events(pg_temp.at_w(7, '00:00'), pg_temp.at_w(8, '00:00')) l
     where l.id = current_setting('test.swim')::uuid $$,
  $$ values (pg_temp.at_w(7, '17:00')) $$,
  'CA-25: «Nuoto» stays on W + 7'
);

-- ---------------------------------------------------------------------------
-- CA-26: a skipped occurrence is nowhere
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select 1 from public.find_event_conflicts(pg_temp.at_w(0, '17:00'), pg_temp.at_w(0, '18:00'),
       array['a1000000-0000-4000-8000-000000000003']::uuid[], null, null, null) c
     where c.event_id = current_setting('test.swim')::uuid $$,
  'CA-26: not in find_event_conflicts'
);
select lives_ok(
  $$ select set_config('test.party', public.create_event(
       p_title => 'Festa', p_starts_at => pg_temp.at_w(0, '17:30'), p_ends_at => pg_temp.at_w(0, '18:30'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[])::text, true) $$,
  'Marco creates «Festa» of Sofia on W at the time of «Nuoto»'
);
select is_empty(
  $$ select 1 from public.list_event_overlaps(pg_temp.at_w(0, '00:00'), pg_temp.at_w(1, '00:00')) o
     where o.event_id = current_setting('test.swim')::uuid $$,
  'CA-26: not in list_event_overlaps'
);
select results_eq(
  $$ select p.next_starts_at from public.list_place_events(current_setting('test.pool')::uuid) p
     where p.event_id = current_setting('test.swim')::uuid $$,
  $$ values (pg_temp.at_w(7, '17:00')) $$,
  'CA-26: list_place_events gives the next occurrence that exists'
);
reset role;
select is(
  public.run_notification_job('event_reminders', '11111111-1111-4111-8111-111111111111', pg_temp.at_w(0, '16:00')),
  0,
  'CA-26: no reminder for the skipped occurrence'
);
select is(
  public.run_notification_job('ride_reminders', '11111111-1111-4111-8111-111111111111', pg_temp.at_w(0, '16:00')),
  0,
  'CA-26: no ride reminder for the skipped occurrence'
);
select cmp_ok(
  public.run_notification_job('event_reminders', '11111111-1111-4111-8111-111111111111', pg_temp.at_w(7, '16:00')),
  '>=', 1,
  'the reminder of the next Wednesday is created'
);

-- ---------------------------------------------------------------------------
-- CA-23: the closure taken away, the occurrence comes back
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ delete from public.school_closures where id = current_setting('test.closure_sofia')::uuid $$,
  'Marco deletes the closure of Sofia'
);
select results_eq(
  $$ select l.starts_at from public.list_calendar_events(pg_temp.at_w(0, '00:00'), pg_temp.at_w(1, '00:00')) l
     where l.id = current_setting('test.swim')::uuid $$,
  $$ values (pg_temp.at_w(0, '17:00')) $$,
  'CA-23: «Nuoto» is back on W'
);

-- ---------------------------------------------------------------------------
-- R6 (b): the days after the last day of school
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select set_config('test.summer', public.create_event(
       p_title => 'Centro estivo', p_starts_at => ((make_date(current_setting('test.y')::integer + 1, 6, 1) + time '09:00') at time zone 'Europe/Rome'),
       p_ends_at => ((make_date(current_setting('test.y')::integer + 1, 6, 1) + time '12:00') at time zone 'Europe/Rome'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[],
       p_recurrence => 'daily', p_skip_school_days_off => true)::text, true) $$,
  'Marco creates a daily event of Sofia from 1 June, «Salta i giorni senza scuola»'
);
select results_eq(
  $$ select max((l.starts_at at time zone 'Europe/Rome')::date)
     from public.list_calendar_events((make_date(current_setting('test.y')::integer + 1, 6, 1) + time '00:00') at time zone 'Europe/Rome',
                                      (make_date(current_setting('test.y')::integer + 1, 6, 20) + time '00:00') at time zone 'Europe/Rome') l
     where l.id = current_setting('test.summer')::uuid $$,
  $$ values (make_date(current_setting('test.y')::integer + 1, 6, 10)) $$,
  'R6: after the last day of school of Lombardia there is no occurrence'
);

-- ---------------------------------------------------------------------------
-- The split of a series keeps the flags
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.update_event(
       p_event_id => current_setting('test.swim')::uuid, p_day => current_setting('test.w')::date + 14,
       p_title => 'Nuoto', p_starts_at => pg_temp.at_w(14, '17:30'), p_ends_at => pg_temp.at_w(14, '18:30'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[],
       p_location => null, p_escort_member_id => 'a1000000-0000-4000-8000-000000000001',
       p_recurrence => 'weekly', p_recurrence_weekdays => '{3}', p_recurrence_until => null, p_notes => null,
       p_place_id => current_setting('test.pool')::uuid, p_until_school_end => true, p_skip_school_days_off => true) $$,
  '«Salva tutti i prossimi» from W + 14 at 17:30'
);
select results_eq(
  $$ select e.recurrence_until, e.recurrence_until_school_end, e.skip_school_days_off
     from public.events e where e.title = 'Nuoto' order by e.starts_at $$,
  $$ values (current_setting('test.w')::date + 13, false, true),
            (make_date(current_setting('test.y')::integer + 1, 6, 10), true, true) $$,
  'the old part ends the day before; the new one keeps both flags and the end of the school'
);

-- ---------------------------------------------------------------------------
-- CA-27: the calls of today work and leave the flags off
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select set_config('test.today_call', public.create_event(
       'Dentista', pg_temp.at_w(2, '10:00'), pg_temp.at_w(2, '11:00'), 'household',
       array['a1000000-0000-4000-8000-000000000003']::uuid[], null, null, 'weekly', '{5}')::text, true) $$,
  'CA-27: create_event called as today'
);
select results_eq(
  $$ select e.recurrence_until_school_end, e.skip_school_days_off from public.events e
     where e.id = current_setting('test.today_call')::uuid $$,
  $$ values (false, false) $$,
  'CA-27: both flags are false'
);
select lives_ok(
  $$ select public.update_event(
       current_setting('test.english')::uuid, null, 'Inglese', pg_temp.at_w(0, '15:00'), pg_temp.at_w(0, '16:00'),
       'household', array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[],
       null, null, 'weekly', '{3}', null, null) $$,
  'CA-27: update_event called as today'
);
select results_eq(
  $$ select e.recurrence_until_school_end, e.skip_school_days_off, e.recurrence_until from public.events e
     where e.id = current_setting('test.english')::uuid $$,
  $$ values (false, false, null::date) $$,
  'CA-27: the flags are off and the end is the one sent'
);
select lives_ok(
  $$ select public.update_event(
       current_setting('test.english')::uuid, null, 'Inglese', pg_temp.at_w(0, '15:00'), pg_temp.at_w(0, '16:00'),
       'household', array['a1000000-0000-4000-8000-000000000004']::uuid[],
       null, null, 'weekly', '{3}', null, null, p_until_school_end => true) $$,
  'update_event turns «Fino a: Fine della scuola» on again, with Tommaso only'
);
select results_eq(
  $$ select e.recurrence_until_school_end, e.recurrence_until from public.events e
     where e.id = current_setting('test.english')::uuid $$,
  $$ values (true, make_date(current_setting('test.y')::integer + 1, 6, 12)) $$,
  'the end follows the children of the event'
);
select throws_ok(
  $$ select public.update_event(
       current_setting('test.english')::uuid, null, 'Inglese', pg_temp.at_w(0, '15:00'), pg_temp.at_w(0, '16:00'),
       'household', array['a1000000-0000-4000-8000-000000000001']::uuid[],
       null, null, 'weekly', '{3}', null, null, p_until_school_end => true) $$,
  '23514', 'the school flags need a child among the members',
  'CA-22: update_event with a flag and without children is refused'
);

-- ---------------------------------------------------------------------------
-- The flags on masked rows; the last child leaves the event
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select set_config('test.busy', public.create_event(
       p_title => 'Logopedia', p_starts_at => pg_temp.at_w(1, '15:00'), p_ends_at => pg_temp.at_w(1, '16:00'),
       p_visibility => 'busy', p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[],
       p_recurrence => 'weekly', p_recurrence_weekdays => '{4}', p_skip_school_days_off => true)::text, true) $$,
  'Marco creates an «Occupato» event of Sofia with «Salta i giorni senza scuola»'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select l.is_masked, l.recurrence_until_school_end, l.skip_school_days_off
     from public.list_calendar_events(pg_temp.at_w(1, '00:00'), pg_temp.at_w(2, '00:00')) l
     where l.starts_at = pg_temp.at_w(1, '15:00') $$,
  $$ values (true, null::boolean, null::boolean) $$,
  'Laura sees it masked, without the flags'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ delete from public.event_members where event_id = current_setting('test.busy')::uuid
       and member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'Marco takes Sofia away from the event'
);
select results_eq(
  $$ select e.skip_school_days_off, e.recurrence_until_school_end from public.events e
     where e.id = current_setting('test.busy')::uuid $$,
  $$ values (false, false) $$,
  'an event left without children loses both flags'
);
reset role;
select lives_ok(
  $$ delete from public.household_members where id = 'a1000000-0000-4000-8000-000000000004' $$,
  'Tommaso is removed from the household (by the owner): the cascade never fails'
);
select results_eq(
  $$ select e.recurrence_until_school_end from public.events e where e.id = current_setting('test.english')::uuid $$,
  $$ values (false) $$,
  '«Inglese», left without children, loses «Fino a: Fine della scuola»'
);

select * from finish();
rollback;
