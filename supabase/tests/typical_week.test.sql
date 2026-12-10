-- «Metti in calendario» (issue #520, DB-10, R10, for page B10 #391, mn1-29): the series of
-- the typical week (CA-28 … CA-31), the children without calendar (CA-32), the activities
-- continued from the previous school year (CA-33), the review of June (CA-34) and the
-- isolation between households.
-- Seed ids: A = Casa D'Angelo 11…, Marco (user aaaaaaaa…01, member a1…01), Laura a1…02
-- (she accepts her invitation here: user aaaaaaaa…02), Sofia a1…03 and Tommaso a1…04
-- (children); B = Casa Bianchi 22…, Giulia (user bbbbbbbb…01, b1…01), Leo b1…03 (child).
-- «Y» is the school year after the next one, so that Y − 1 and Y are both in the future
-- (LEZIONI). The official calendars are inserted by the database owner (the administrative
-- role). Names and dates are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(32);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.y', (private.school_year_of((now() at time zone 'Europe/Rome')::date) + 2)::text, true);
select set_config('test.y_start', make_date(current_setting('test.y')::integer, 9, 14)::text, true);
select set_config('test.y_end', make_date(current_setting('test.y')::integer + 1, 6, 10)::text, true);
select set_config('test.prev_start', make_date(current_setting('test.y')::integer - 1, 9, 13)::text, true);
select set_config('test.prev_end', make_date(current_setting('test.y')::integer, 6, 9)::text, true);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-520t@example.com', '{"full_name":"Laura Test"}', now(), now());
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
  ('lombardia', current_setting('test.y')::smallint - 1, current_setting('test.prev_start')::date,
   current_setting('test.prev_end')::date, 'https://www.regione.example/lombardia-prima'),
  ('lombardia', current_setting('test.y')::smallint, current_setting('test.y_start')::date,
   current_setting('test.y_end')::date, 'https://www.regione.example/lombardia');

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_child_school_region(
       array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[], 'lombardia'),
     public.save_child_school_week('a1000000-0000-4000-8000-000000000003', '{1,2,3,4,5}', '08:30', '16:30', null),
     public.save_child_school_week('a1000000-0000-4000-8000-000000000004', '{1,2,3,4,5}', '08:30', '16:30', null) $$,
  'Sofia and Tommaso go to school in Lombardia, lun–ven 8:30–16:30'
);
select lives_ok(
  $$ insert into public.places (name, category) values ('Scuola', 'school') $$,
  'Marco adds the place «Scuola»'
);
select lives_ok(
  $$ select public.save_school_rides(
       (select jsonb_agg(jsonb_build_object(
          'weekday', d, 'leg', 'escort',
          'member_id', case when d in (1, 3, 5) then 'a1000000-0000-4000-8000-000000000002'
                            else 'a1000000-0000-4000-8000-000000000001' end))
        from generate_series(1, 5) d)
       || (select jsonb_agg(jsonb_build_object(
          'weekday', d, 'leg', 'pickup', 'member_id', 'a1000000-0000-4000-8000-000000000001',
          'alternate_member_id', 'a1000000-0000-4000-8000-000000000002'))
        from generate_series(1, 5) d)) $$,
  'Laura takes them lun-mer-ven and Marco mar-gio; Marco and Laura pick them up in alternate weeks'
);

-- ---------------------------------------------------------------------------
-- CA-28: four series «Ogni due settimane»
-- ---------------------------------------------------------------------------
select is(
  public.apply_typical_week(current_setting('test.y')::integer),
  4,
  'CA-28: apply_typical_week(Y) creates 4 series'
);
select results_eq(
  $$ select e.recurrence::text, e.recurrence_weekdays, e.escort_member_id, e.pickup_member_id
     from public.events e where e.typical_week_year = current_setting('test.y')::smallint
     order by e.recurrence_weekdays, e.starts_at $$,
  $$ values ('biweekly', '{1,3,5}'::smallint[], 'a1000000-0000-4000-8000-000000000002'::uuid,
             'a1000000-0000-4000-8000-000000000001'::uuid),
            ('biweekly', '{1,3,5}'::smallint[], 'a1000000-0000-4000-8000-000000000002'::uuid,
             'a1000000-0000-4000-8000-000000000002'::uuid),
            ('biweekly', '{2,4}'::smallint[], 'a1000000-0000-4000-8000-000000000001'::uuid,
             'a1000000-0000-4000-8000-000000000001'::uuid),
            ('biweekly', '{2,4}'::smallint[], 'a1000000-0000-4000-8000-000000000001'::uuid,
             'a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-28: «Ogni due settimane», with the rides of the plan'
);
select is_empty(
  $$ select 1 from public.events e
     where e.typical_week_year = current_setting('test.y')::smallint
       and not (
         e.title = 'Scuola' and e.visibility = 'household' and e.recurrence_until_school_end and e.skip_school_days_off
         and e.place_id is not null and e.location = 'Scuola'
         and (e.starts_at at time zone 'Europe/Rome')::time = '08:30' and (e.ends_at at time zone 'Europe/Rome')::time = '16:30'
         and (e.starts_at at time zone 'Europe/Rome')::date >= current_setting('test.y_start')::date
         and e.recurrence_until = current_setting('test.y_end')::date
         and (select array_agg(em.member_id order by em.member_id) from public.event_members em where em.event_id = e.id)
             = array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[]
       ) $$,
  'CA-28: every series is «Scuola» with Sofia and Tommaso, at «Scuola», both flags on, from the first day of school'
);
select is_empty(
  $$ select 1 from public.events e
     where e.typical_week_year = current_setting('test.y')::smallint
       and (e.pickup_member_id = 'a1000000-0000-4000-8000-000000000001') <> (
         (((e.starts_at at time zone 'Europe/Rome')::date - (extract(isodow from e.starts_at at time zone 'Europe/Rome')::integer - 1))
          - (current_setting('test.y_start')::date - (extract(isodow from current_setting('test.y_start')::date)::integer - 1))) / 7 % 2 = 0
       ) $$,
  'CA-28: Marco picks them up in the week of the first day of school, Laura in the week after'
);
select results_eq(
  $$ select r.school_year::integer, r.applied_by_member_id from public.typical_week_runs r $$,
  $$ values (current_setting('test.y')::integer, 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'R10: one run of Marco for Y'
);

-- ---------------------------------------------------------------------------
-- CA-29, CA-30, CA-31: different hours, a day without rides, applied again
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000004', '{1,2,3,4,5}', '08:30', '16:30',
       '[{"weekday": 4, "starts_at": "08:30", "ends_at": "13:00"}]'::jsonb) $$,
  'CA-29: Tommaso on Thursday until 13:00'
);
select lives_ok(
  $$ select public.save_school_rides(
       (select jsonb_agg(jsonb_build_object('weekday', d, 'leg', 'escort', 'member_id', 'a1000000-0000-4000-8000-000000000001'))
        from generate_series(1, 5) d where d <> 3)) $$,
  'CA-30: Marco takes them every day but Wednesday; nobody picks them up'
);
select is(
  public.apply_typical_week(current_setting('test.y')::integer),
  4,
  'CA-31: applied again before the first day of school'
);
select results_eq(
  $$ select e.recurrence::text, e.recurrence_weekdays,
            (select array_agg(em.member_id order by em.member_id) from public.event_members em where em.event_id = e.id),
            (e.ends_at at time zone 'Europe/Rome')::time
     from public.events e where e.typical_week_year = current_setting('test.y')::smallint
     order by e.recurrence_weekdays, 3 $$,
  $$ values ('weekly', '{1,2,5}'::smallint[],
             array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[], '16:30'::time),
            ('weekly', '{3}'::smallint[],
             array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[], '16:30'::time),
            ('weekly', '{4}'::smallint[], array['a1000000-0000-4000-8000-000000000003']::uuid[], '16:30'::time),
            ('weekly', '{4}'::smallint[], array['a1000000-0000-4000-8000-000000000004']::uuid[], '13:00'::time) $$,
  'CA-29: on Thursday Tommaso is in a series different from Sofia; CA-31: no double of the first run'
);
select results_eq(
  $$ select e.escort_member_id, e.escort_undecided, e.pickup_member_id, e.pickup_undecided
     from public.events e
     where e.typical_week_year = current_setting('test.y')::smallint and e.recurrence_weekdays = '{3}' $$,
  $$ values (null::uuid, true, null::uuid, true) $$,
  'CA-30: the day without anybody gives a series «Da decidere» both ways'
);
select results_eq(
  $$ select count(*)::integer from public.typical_week_runs $$,
  $$ values (1) $$,
  'CA-31: one row in typical_week_runs'
);

-- ---------------------------------------------------------------------------
-- CA-32: a child with hours without calendar
-- ---------------------------------------------------------------------------
select set_config('test.events_before', (select count(*)::text from public.events), true);
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000004']::uuid[], 'molise') $$,
  'Tommaso moves to Molise, which has no calendar'
);
select throws_ok(
  $$ select public.apply_typical_week(current_setting('test.y')::integer) $$,
  '55000', 'a child has no school calendar for this year',
  'CA-32: apply_typical_week gives 55000'
);
select is(
  (select count(*)::text from public.events),
  current_setting('test.events_before'),
  'CA-32: no event changed nor was created'
);
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000004']::uuid[], 'lombardia') $$,
  'Tommaso back in Lombardia'
);

-- ---------------------------------------------------------------------------
-- CA-33: «Calcio» of Tommaso continued from the previous school year
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select set_config('test.football', public.create_event(
       p_title => 'Calcio',
       p_starts_at => ((current_setting('test.prev_start')::date + 17 + time '17:00') at time zone 'Europe/Rome'),
       p_ends_at => ((current_setting('test.prev_start')::date + 17 + time '18:30') at time zone 'Europe/Rome'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000004']::uuid[],
       p_recurrence => 'weekly',
       p_recurrence_weekdays => array[extract(isodow from current_setting('test.prev_start')::date + 17)]::smallint[],
       p_until_school_end => true)::text, true) $$,
  'Marco creates «Calcio» of Tommaso in the previous school year, «Fino a: Fine della scuola»'
);
select results_eq(
  $$ select e.recurrence_until from public.events e where e.id = current_setting('test.football')::uuid $$,
  $$ values (current_setting('test.prev_end')::date) $$,
  'it ends with the previous school year'
);
select is(
  public.apply_typical_week(current_setting('test.y')::integer, array[current_setting('test.football')::uuid]),
  5,
  'CA-33: apply_typical_week(Y) with «Calcio»: the four series and the continued one'
);
select results_eq(
  $$ select e.title, (e.starts_at at time zone 'Europe/Rome')::time, e.ends_at - e.starts_at,
            extract(isodow from e.starts_at at time zone 'Europe/Rome')::integer
              = extract(isodow from current_setting('test.prev_start')::date + 17)::integer,
            (e.starts_at at time zone 'Europe/Rome')::date >= current_setting('test.y_start')::date
              and (e.starts_at at time zone 'Europe/Rome')::date < current_setting('test.y_start')::date + 7,
            e.recurrence_until, e.recurrence_until_school_end,
            (select array_agg(em.member_id) from public.event_members em where em.event_id = e.id)
     from public.events e where e.copied_from_event_id = current_setting('test.football')::uuid $$,
  $$ values ('Calcio', '17:00'::time, interval '1 hour 30 minutes', true, true, current_setting('test.y_end')::date, true,
             array['a1000000-0000-4000-8000-000000000004']::uuid[]) $$,
  'CA-33: a new equal series from the first day of its rule in Y, with copied_from_event_id'
);
select throws_ok(
  $$ select public.apply_typical_week(current_setting('test.y')::integer, array[current_setting('test.football')::uuid]) $$,
  '23505', null, 'CA-33: passed again, 23505'
);
reset role;
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility)
values ('b5200000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
        'b1000000-0000-4000-8000-000000000001', 'Piscina di Leo',
        (current_setting('test.prev_start')::date + 3 + time '17:00') at time zone 'Europe/Rome',
        (current_setting('test.prev_start')::date + 3 + time '18:00') at time zone 'Europe/Rome', 'household');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.apply_typical_week(current_setting('test.y')::integer,
       array['b5200000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', 'invalid events', 'CA-33: an id of Casa Bianchi gives 22023'
);
select throws_ok(
  $$ select public.apply_typical_week(current_setting('test.y')::integer,
       array[(select e.id from public.events e where e.typical_week_year = current_setting('test.y')::smallint limit 1)]) $$,
  '22023', 'invalid events', 'an event that is not «Fino a: Fine della scuola» of Y − 1 gives 22023'
);
reset role;

-- ---------------------------------------------------------------------------
-- Isolation: Casa Bianchi
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.typical_week_runs r where r.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'Giulia reads no run of A'
);
select is(
  public.apply_typical_week(current_setting('test.y')::integer),
  0,
  'Giulia applies the typical week of B: Leo has no hours, nothing created'
);
reset role;
select is_empty(
  $$ select 1 from public.events e where e.household_id = '11111111-1111-4111-8111-111111111111'
       and e.typical_week_year is not null and e.title <> 'Scuola' $$,
  'Casa D''Angelo did not change'
);

-- ---------------------------------------------------------------------------
-- CA-34: the review of June, once
-- ---------------------------------------------------------------------------
select is(
  public.run_notification_job('school_year', '11111111-1111-4111-8111-111111111111',
    (current_setting('test.y_end')::date + 1 + time '09:00') at time zone 'Europe/Rome'),
  2,
  'CA-34: the day after the last day of school, one typical_week_review per adult with an account'
);
select is(
  public.run_notification_job('school_year', '11111111-1111-4111-8111-111111111111',
    (current_setting('test.y_end')::date + 1 + time '09:00') at time zone 'Europe/Rome'),
  0,
  'CA-34: the job again creates nothing'
);
select results_eq(
  $$ select n.recipient_member_id, n.school_year::integer from public.notifications n
     where n.kind = 'typical_week_review' order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, current_setting('test.y')::integer),
            ('a1000000-0000-4000-8000-000000000002'::uuid, current_setting('test.y')::integer) $$,
  'CA-34: Marco and Laura, for Y'
);

select * from finish();
rollback;
