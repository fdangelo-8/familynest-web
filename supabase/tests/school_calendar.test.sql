-- School calendar of the regions, region of the children, closures, school week and rides
-- (issue #520, DB-10 «Calendario scolastico e settimana tipo», for page B10 #391): schema and
-- privileges (CA-17, CA-36), set_child_school_region() (CA-1, CA-2, CA-3), the calendars of
-- the regions (CA-4 … CA-10), list_school_days_off() (CA-10 … CA-13), «Scuola chiusa»
-- (CA-13 … CA-15), isolation in both directions also with the administrator of the other
-- household (CA-16), no direct writes (CA-17), «A scuola» (CA-18, CA-19), «Li porta / Li
-- riprende», the deletions (CA-35) and «use POST» (CA-37).
-- Seed ids: A = Casa D'Angelo 11…, Marco (admin, user aaaaaaaa…01, member a1…01), Laura
-- a1…02 (adult; she accepts her invitation here: user aaaaaaaa…02), Sofia a1…03 and
-- Tommaso a1…04 (children; Sofia has a profile, Tommaso none), Biscotto a1…05 (pet);
-- B = Casa Bianchi 22…, Giulia (admin, user bbbbbbbb…01, member b1…01), Paolo (bbbbbbbb…02,
-- b1…02), Leo b1…03 (child).
-- «Y» is the next school year (LEZIONI: dates in the future, never a fixed past day): the
-- official calendars are inserted here by the database owner (the administrative role), as
-- a migration of a school year would do. Names and dates are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(148);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.y', (private.school_year_of((now() at time zone 'Europe/Rome')::date) + 1)::text, true);
select set_config('test.y_start', make_date(current_setting('test.y')::integer, 9, 14)::text, true);
select set_config('test.y_end', make_date(current_setting('test.y')::integer + 1, 6, 10)::text, true);
select set_config('test.xmas_from', make_date(current_setting('test.y')::integer, 12, 23)::text, true);
select set_config('test.xmas_to', make_date(current_setting('test.y')::integer + 1, 1, 6)::text, true);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-520@example.com', '{"full_name":"Laura Test"}', now(), now());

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

-- ---------------------------------------------------------------------------
-- Schema (CA-36) and privileges (CA-17)
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.school_calendar_years'::regclass, 'public.school_calendar_periods'::regclass,
                   'public.child_school_day_times'::regclass, 'public.school_closures'::regclass,
                   'public.school_closure_members'::regclass, 'public.school_rides'::regclass,
                   'public.typical_week_runs'::regclass)),
  'RLS enabled on the seven new tables'
);
select is(
  enum_range(null::public.school_region)::text[],
  array['abruzzo', 'basilicata', 'calabria', 'campania', 'emilia_romagna', 'friuli_venezia_giulia', 'lazio',
        'liguria', 'lombardia', 'marche', 'molise', 'piemonte', 'puglia', 'sardegna', 'sicilia', 'toscana',
        'bolzano', 'trento', 'umbria', 'valle_d_aosta', 'veneto'],
  'R1: school_region has the 19 regions and the provinces of Bolzano and Trento'
);
select is(
  enum_range(null::public.school_closure_kind)::text[],
  array['all_day', 'leaves_early', 'enters_late'],
  'R5: school_closure_kind has exactly the three kinds'
);
select columns_are(
  'public', 'school_calendar_years',
  array['id', 'household_id', 'region', 'school_year', 'starts_on', 'ends_on', 'source_url', 'created_at'],
  'school_calendar_years has exactly the planned columns'
);
select columns_are(
  'public', 'school_calendar_periods',
  array['id', 'year_id', 'household_id', 'name', 'starts_on', 'ends_on', 'created_at'],
  'school_calendar_periods has exactly the planned columns'
);
select columns_are(
  'public', 'child_school_day_times',
  array['id', 'household_id', 'member_id', 'member_kind', 'weekday', 'starts_at', 'ends_at', 'created_at'],
  'child_school_day_times has exactly the planned columns'
);
select columns_are(
  'public', 'school_closures',
  array['id', 'household_id', 'starts_on', 'ends_on', 'kind', 'at_time', 'reason', 'created_by_member_id',
        'created_at', 'updated_at'],
  'school_closures has exactly the planned columns'
);
select columns_are(
  'public', 'school_closure_members',
  array['id', 'closure_id', 'member_id', 'household_id', 'member_kind', 'created_at'],
  'school_closure_members has exactly the planned columns'
);
select columns_are(
  'public', 'school_rides',
  array['id', 'household_id', 'weekday', 'leg', 'member_id', 'alternate_member_id', 'undecided', 'created_at'],
  'school_rides has exactly the planned columns'
);
select columns_are(
  'public', 'typical_week_runs',
  array['id', 'household_id', 'school_year', 'applied_at', 'applied_by_member_id', 'created_at'],
  'typical_week_runs has exactly the planned columns'
);
select is_empty(
  $$ select c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in ('school_calendar_years', 'school_calendar_periods', 'child_school_day_times',
                            'school_closures', 'school_closure_members', 'school_rides', 'typical_week_runs')
       and c.column_name ~* '(address|street|city|zip|lat|lon|lng|coord|position|location|school_name|institute|istituto|health|allerg|doctor|pediatr|medic|diagnos|vaccin)' $$,
  'CA-36: no address, coordinates, name of the institute or health data in the new tables'
);
select is_empty(
  $$ select x.t from unnest(array['school_calendar_years', 'school_calendar_periods', 'child_school_day_times',
                                  'school_closures', 'school_closure_members', 'school_rides',
                                  'typical_week_runs']) as x (t)
     where has_table_privilege('anon', 'public.' || x.t, 'select')
        or has_table_privilege('anon', 'public.' || x.t, 'insert')
        or has_table_privilege('anon', 'public.' || x.t, 'update')
        or has_table_privilege('anon', 'public.' || x.t, 'delete') $$,
  'anon has no privilege on the new tables'
);
select is_empty(
  $$ select x.t from unnest(array['school_calendar_years', 'school_calendar_periods', 'child_school_day_times',
                                  'school_closures', 'school_closure_members', 'school_rides',
                                  'typical_week_runs']) as x (t)
     where not has_table_privilege('authenticated', 'public.' || x.t, 'select')
        or has_table_privilege('authenticated', 'public.' || x.t, 'insert')
        or has_table_privilege('authenticated', 'public.' || x.t, 'update')
        or (has_table_privilege('authenticated', 'public.' || x.t, 'delete') <> (x.t = 'school_closures')) $$,
  'signed-in users read the new tables and write none of them, except «Elimina» of a closure'
);
select ok(
  not has_column_privilege('authenticated', 'public.child_profiles', 'school_region', 'insert')
  and not has_column_privilege('authenticated', 'public.child_profiles', 'school_region', 'update')
  and has_column_privilege('authenticated', 'public.child_profiles', 'school_region', 'select'),
  'R3: the region is read with the profile and written only by set_child_school_region()'
);
select ok(
  has_column_privilege('authenticated', 'public.events', 'skip_school_days_off', 'update')
  and has_column_privilege('authenticated', 'public.events', 'recurrence_until_school_end', 'update')
  and not has_column_privilege('authenticated', 'public.events', 'skip_school_days_off', 'insert')
  and not has_column_privilege('authenticated', 'public.events', 'recurrence_until_school_end', 'insert')
  and not has_column_privilege('authenticated', 'public.events', 'typical_week_year', 'update')
  and not has_column_privilege('authenticated', 'public.events', 'copied_from_event_id', 'update')
  and not has_column_privilege('authenticated', 'public.events', 'typical_week_year', 'insert')
  and not has_column_privilege('authenticated', 'public.events', 'copied_from_event_id', 'insert'),
  'R8: the flags are changed by the app after the members; the typical week only by the database'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.oid in (
       'public.set_child_school_region(uuid[], public.school_region)'::regprocedure,
       'public.save_child_school_week(uuid, smallint[], time, time, jsonb)'::regprocedure,
       'public.save_manual_school_year(public.school_region, integer, date, date, jsonb)'::regprocedure,
       'public.delete_manual_school_year(public.school_region, integer)'::regprocedure,
       'public.save_school_closure(uuid, uuid[], date, date, public.school_closure_kind, time, text)'::regprocedure,
       'public.save_school_rides(jsonb)'::regprocedure,
       'public.list_school_days_off(date, date)'::regprocedure,
       'public.apply_typical_week(integer, uuid[])'::regprocedure
     )
     and (has_function_privilege('anon', p.oid, 'execute')
          or not has_function_privilege('authenticated', p.oid, 'execute')
          or not p.prosecdef
          or not (p.proconfig @> array['search_path=""'])) $$,
  'the new RPC: security definer with an empty search_path, for signed-in users only'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private'
       and p.proname in ('school_year_of', 'effective_school_year_id', 'school_day_off', 'refresh_school_end_until',
                         'notifications_school_year', 'school_calendar_periods_before_write',
                         'school_calendar_years_before_update', 'school_calendar_years_after_insert',
                         'child_profiles_after_write', 'school_closure_members_after_delete',
                         'events_school_flags', 'event_members_school_flags')
       and (has_function_privilege('anon', p.oid, 'execute')
            or has_function_privilege('authenticated', p.oid, 'execute')
            or has_function_privilege('service_role', p.oid, 'execute')) $$,
  'the private helpers and triggers are not executable by the API roles'
);

-- ---------------------------------------------------------------------------
-- CA-1 … CA-3: the region of the children
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_child_school_region(
       array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[], 'lombardia') $$,
  'CA-1: Marco sets «Lombardia» for Sofia and Tommaso'
);
select results_eq(
  $$ select p.member_id, p.school_region::text from public.child_profiles p
     where p.member_id in ('a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004')
     order by p.member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000003'::uuid, 'lombardia'),
            ('a1000000-0000-4000-8000-000000000004'::uuid, 'lombardia') $$,
  'CA-1: both have the region; Tommaso, without a profile, now has a row'
);
select results_eq(
  $$ select p.school_name, p.school_starts_at from public.child_profiles p
     where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('scuola Manzoni', '08:15'::time) $$,
  'CA-1: the rest of the profile of Sofia does not change'
);
select throws_ok(
  $$ select public.set_child_school_region(
       array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000005']::uuid[], 'veneto') $$,
  '22023', 'invalid children', 'CA-2: Biscotto (a pet) is refused'
);
select throws_ok(
  $$ select public.set_child_school_region(
       array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000002']::uuid[], 'veneto') $$,
  '22023', 'invalid children', 'CA-2: an adult is refused'
);
select throws_ok(
  $$ select public.set_child_school_region(
       array['a1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000003']::uuid[], 'veneto') $$,
  '22023', 'invalid children', 'CA-2: a child of Casa Bianchi is refused'
);
select throws_ok(
  $$ select public.set_child_school_region('{}'::uuid[], 'veneto') $$,
  '22023', 'invalid children', 'an empty list is refused'
);
select results_eq(
  $$ select count(*)::integer from public.child_profiles p where p.school_region = 'lombardia' $$,
  $$ values (2) $$,
  'CA-2: no region changed'
);
select lives_ok(
  $$ select public.save_child_profile('a1000000-0000-4000-8000-000000000003', 'Sofia', 'salvia', '[]'::jsonb) $$,
  'CA-3: Marco saves the profile of Sofia without school nor sizes'
);
select results_eq(
  $$ select p.school_region::text, p.school_name, p.school_starts_at, p.shoe_size from public.child_profiles p
     where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('lombardia', null::text, null::time, null::text) $$,
  'CA-3: the row stays with its region, school and sizes emptied'
);
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000004']::uuid[], null) $$,
  'null removes the region of Tommaso'
);
select is_empty(
  $$ select 1 from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  'the empty profile of Tommaso without region is deleted'
);
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000004']::uuid[], 'lombardia') $$,
  'Marco sets «Lombardia» for Tommaso again'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-11, CA-12: list_school_days_off() without calendars and with a period not valid
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.list_school_days_off(current_setting('test.y_start')::date - 30,
                                               current_setting('test.y_start')::date + 300) $$,
  'CA-11: Leo has no region and no closure: 0 rows, no error'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.list_school_days_off(current_setting('test.y_start')::date,
                                               current_setting('test.y_end')::date) $$,
  'R6: a region without calendar gives no row (no date is made up)'
);
select throws_ok(
  $$ select 1 from public.list_school_days_off(current_setting('test.y_start')::date,
                                               current_setting('test.y_start')::date + 400) $$,
  '22023', 'invalid period', 'CA-12: a period of 401 days is refused'
);
select lives_ok(
  $$ select 1 from public.list_school_days_off(current_setting('test.y_start')::date,
                                               current_setting('test.y_start')::date + 399) $$,
  'a period of 400 days is allowed'
);
select throws_ok(
  $$ select 1 from public.list_school_days_off(null, current_setting('test.y_start')::date) $$,
  '22023', 'invalid period', 'CA-12: a null start is refused'
);
select throws_ok(
  $$ select 1 from public.list_school_days_off(current_setting('test.y_start')::date, null) $$,
  '22023', 'invalid period', 'CA-12: a null end is refused'
);
select throws_ok(
  $$ select 1 from public.list_school_days_off(current_setting('test.y_start')::date,
                                               current_setting('test.y_start')::date - 1) $$,
  '22023', 'invalid period', 'CA-12: an inverted period is refused'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-7: a manual year while there is no official one
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select set_config('test.manual_a', public.save_manual_school_year(
       'lombardia', current_setting('test.y')::integer, current_setting('test.y_start')::date,
       current_setting('test.y_end')::date,
       jsonb_build_array(
         jsonb_build_object('name', '  Vacanze   di Natale ', 'starts_on', current_setting('test.xmas_from'),
                            'ends_on', current_setting('test.xmas_to')),
         jsonb_build_object('name', 'Carnevale', 'starts_on', make_date(current_setting('test.y')::integer + 1, 2, 15)::text,
                            'ends_on', make_date(current_setting('test.y')::integer + 1, 2, 16)::text)
       ))::text, true) $$,
  'CA-7: Marco writes the dates of Lombardia by hand, with two periods'
);
select results_eq(
  $$ select l.source, l.name, l.starts_on, l.member_ids
     from public.list_school_days_off(current_setting('test.xmas_from')::date - 5,
                                      make_date(current_setting('test.y')::integer + 1, 2, 28)) l
     order by l.starts_on $$,
  $$ values ('manual', 'Vacanze di Natale', current_setting('test.xmas_from')::date,
             array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[]),
            ('manual', 'Carnevale', make_date(current_setting('test.y')::integer + 1, 2, 15),
             array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[]) $$,
  'CA-7: list_school_days_off of A gives both periods as «manual», for Sofia and Tommaso (name normalised)'
);
select results_eq(
  $$ select l.source, l.starts_on, l.ends_on
     from public.list_school_days_off(current_setting('test.y_start')::date - 3, current_setting('test.y_start')::date + 3) l $$,
  $$ values ('year_start', current_setting('test.y_start')::date, current_setting('test.y_start')::date) $$,
  'the first day of lessons comes as «year_start»'
);
select throws_ok(
  $$ select public.save_manual_school_year('veneto', current_setting('test.y')::integer,
       current_setting('test.y_start')::date, current_setting('test.y_end')::date,
       (select jsonb_agg(jsonb_build_object('name', 'Giorno ' || g, 'starts_on', current_setting('test.xmas_from'),
                                            'ends_on', current_setting('test.xmas_from')))
        from generate_series(1, 31) g)) $$,
  '22023', 'invalid periods', 'more than 30 periods are refused'
);
select throws_ok(
  $$ select public.save_manual_school_year('veneto', current_setting('test.y')::integer,
       current_setting('test.y_start')::date, current_setting('test.y_end')::date,
       jsonb_build_array(jsonb_build_object('name', 'Fuori', 'starts_on', current_setting('test.y_start'),
                                            'ends_on', (current_setting('test.y_end')::date + 1)::text))) $$,
  '22023', 'invalid periods', 'a period outside the days of lessons is refused'
);
select throws_ok(
  $$ select public.save_manual_school_year('veneto', current_setting('test.y')::integer,
       current_setting('test.y_end')::date, current_setting('test.y_start')::date, '[]'::jsonb) $$,
  '22023', 'invalid school year', 'a year that ends before it starts is refused'
);
select lives_ok(
  $$ select public.save_manual_school_year('veneto', current_setting('test.y')::integer,
       current_setting('test.y_start')::date, current_setting('test.y_end')::date, null) $$,
  'Marco writes a manual year of Veneto too'
);
select lives_ok(
  $$ select public.delete_manual_school_year('veneto', current_setting('test.y')::integer) $$,
  'and deletes it'
);
reset role;

-- Casa Bianchi: Leo in Lazio, with a manual year (it must never be seen by A).
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_child_school_region(array['b1000000-0000-4000-8000-000000000003']::uuid[], 'lazio') $$,
  'Giulia sets «Lazio» for Leo'
);
select lives_ok(
  $$ select set_config('test.manual_b', public.save_manual_school_year(
       'lazio', current_setting('test.y')::integer, current_setting('test.y_start')::date,
       current_setting('test.y_end')::date,
       jsonb_build_array(jsonb_build_object('name', 'Vacanze di Natale', 'starts_on', current_setting('test.xmas_from'),
                                            'ends_on', current_setting('test.xmas_to'))))::text, true) $$,
  'Giulia writes the dates of Lazio by hand'
);
select is_empty(
  $$ select 1 from public.list_school_days_off(current_setting('test.xmas_from')::date - 5,
                                               make_date(current_setting('test.y')::integer + 1, 2, 28)) l
     where 'a1000000-0000-4000-8000-000000000003'::uuid = any (l.member_ids)
        or l.period_id in (select p.id from public.school_calendar_periods p
                           where p.year_id = current_setting('test.manual_a')::uuid) $$,
  'CA-7: list_school_days_off of B does not give the periods of A'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-9: the official year arrives
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_notification_preference('school_calendar', false) $$,
  'CA-9: Laura switches «Calendario scolastico» off'
);
reset role;

select lives_ok(
  $$ insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
     values ('lombardia', current_setting('test.y')::smallint, current_setting('test.y_start')::date,
             current_setting('test.y_end')::date, 'https://www.regione.example/calendario-scolastico') $$,
  'CA-9: the administrator inserts the official year of Lombardia'
);
select set_config('test.official', (
  select y.id::text from public.school_calendar_years y
  where y.region = 'lombardia' and y.school_year = current_setting('test.y')::smallint and y.household_id is null
), true);
insert into public.school_calendar_periods (year_id, name, starts_on, ends_on)
values (current_setting('test.official')::uuid, 'Vacanze di Natale', current_setting('test.xmas_from')::date,
        current_setting('test.xmas_to')::date);
select is_empty(
  $$ select 1 from public.school_calendar_years y where y.id = current_setting('test.manual_a')::uuid $$,
  'CA-9: the manual year of A no longer exists'
);
select is_empty(
  $$ select 1 from public.school_calendar_periods p where p.year_id = current_setting('test.manual_a')::uuid $$,
  'CA-9: nor its periods'
);
select results_eq(
  $$ select n.recipient_member_id, n.school_region::text, n.school_year::integer from public.notifications n
     where n.kind = 'school_calendar_published' order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'lombardia', current_setting('test.y')::integer) $$,
  'CA-9: Marco has one school_calendar_published; Laura (switched off) and Casa Bianchi (Lazio) none'
);
select isnt_empty(
  $$ select 1 from public.school_calendar_years y where y.id = current_setting('test.manual_b')::uuid $$,
  'the manual year of Lazio of B stays'
);
select throws_ok(
  $$ insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
     values ('lombardia', current_setting('test.y')::smallint, current_setting('test.y_start')::date,
             current_setting('test.y_end')::date, 'https://www.regione.example/altro') $$,
  '23505', null, 'a second official year of the same region and school year is refused'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'school_calendar_published'),
  1,
  'Marco reads his notification'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-8: no manual year while the official one exists
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.save_manual_school_year('lombardia', current_setting('test.y')::integer,
       current_setting('test.y_start')::date, current_setting('test.y_end')::date, '[]'::jsonb) $$,
  '55000', 'the official calendar of this year exists',
  'CA-8: save_manual_school_year of Lombardia Y gives 55000'
);

-- ---------------------------------------------------------------------------
-- CA-10: the periods of the official year
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select l.source, l.name, l.starts_on, l.ends_on, l.member_ids
     from public.list_school_days_off(make_date(current_setting('test.y')::integer, 12, 1),
                                      make_date(current_setting('test.y')::integer + 1, 1, 31)) l $$,
  $$ values ('official', 'Vacanze di Natale', current_setting('test.xmas_from')::date,
             current_setting('test.xmas_to')::date,
             array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[]) $$,
  'CA-10: «Vacanze di Natale» comes once, as «official», with Sofia and Tommaso'
);

-- ---------------------------------------------------------------------------
-- CA-4, CA-5: who reads the calendars; nobody writes the official ones
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select y.household_id, y.region::text from public.school_calendar_years y order by y.region $$,
  $$ values (null::uuid, 'lombardia') $$,
  'CA-4: Marco reads the official year, never the manual year of B'
);
select is_empty(
  $$ select 1 from public.school_calendar_periods p where p.year_id = current_setting('test.manual_b')::uuid $$,
  'CA-4: Marco reads no period of B'
);
select throws_ok(
  $$ insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
     values ('veneto', current_setting('test.y')::smallint, current_setting('test.y_start')::date,
             current_setting('test.y_end')::date, 'https://www.regione.example/veneto') $$,
  '42501', null, 'CA-5: Marco cannot insert an official year'
);
select throws_ok(
  $$ update public.school_calendar_years set ends_on = ends_on - 1 where household_id is null $$,
  '42501', null, 'CA-5: nor change it'
);
select throws_ok(
  $$ delete from public.school_calendar_years where household_id is null $$,
  '42501', null, 'CA-5: nor delete it'
);
select throws_ok(
  $$ insert into public.school_calendar_periods (year_id, name, starts_on, ends_on)
     values (current_setting('test.official')::uuid, 'Ponte', current_setting('test.y_start')::date + 10,
             current_setting('test.y_start')::date + 10) $$,
  '42501', null, 'CA-5: nor add a period'
);
select throws_ok(
  $$ delete from public.school_calendar_periods where household_id is null $$,
  '42501', null, 'CA-5: nor delete a period'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select y.household_id, y.region::text from public.school_calendar_years y order by y.region $$,
  $$ values ('22222222-2222-4222-8222-222222222222'::uuid, 'lazio'), (null::uuid, 'lombardia') $$,
  'CA-4: Giulia reads the official year and her own manual year'
);
select results_eq(
  $$ select count(*)::integer from public.school_calendar_periods p $$,
  $$ values (2) $$,
  'CA-4: Giulia reads the official period and her own'
);
reset role;
select results_eq(
  $$ select y.ends_on, (select count(*)::integer from public.school_calendar_periods p where p.year_id = y.id)
     from public.school_calendar_years y where y.id = current_setting('test.official')::uuid $$,
  $$ values (current_setting('test.y_end')::date, 1) $$,
  'CA-5: the official year did not change'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select 1 from public.school_calendar_years $$,
  '42501', null, 'CA-4: anon gets a permission error on the years'
);
select throws_ok(
  $$ select 1 from public.school_calendar_periods $$,
  '42501', null, 'CA-4: and on the periods'
);
select throws_ok(
  $$ select 1 from public.list_school_days_off(current_setting('test.y_start')::date, current_setting('test.y_end')::date) $$,
  '42501', null, 'anon cannot call list_school_days_off'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-6: an official year not valid is refused also to the administrator
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
     values ('veneto', current_setting('test.y')::smallint, current_setting('test.y_end')::date,
             current_setting('test.y_start')::date, 'https://www.regione.example/veneto') $$,
  '23514', null, 'CA-6: ends_on before starts_on is refused'
);
select throws_ok(
  $$ insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
     values ('veneto', current_setting('test.y')::smallint, current_setting('test.y_start')::date,
             current_setting('test.y_start')::date, 'https://www.regione.example/veneto') $$,
  '23514', null, 'CA-6: ends_on equal to starts_on is refused'
);
select throws_ok(
  $$ insert into public.school_calendar_years (region, school_year, starts_on, ends_on)
     values ('veneto', current_setting('test.y')::smallint, current_setting('test.y_start')::date,
             current_setting('test.y_end')::date) $$,
  '23514', null, 'CA-6: an official year without source_url is refused'
);
select throws_ok(
  $$ insert into public.school_calendar_periods (year_id, name, starts_on, ends_on)
     values (current_setting('test.official')::uuid, 'Fuori', current_setting('test.y_end')::date,
             current_setting('test.y_end')::date + 1) $$,
  '23514', 'a period is outside its school year', 'CA-6: a period outside the year is refused'
);
select throws_ok(
  $$ update public.school_calendar_years set ends_on = current_setting('test.xmas_from')::date
     where id = current_setting('test.official')::uuid $$,
  '23514', 'a period is outside its school year', 'a year never shrinks around its periods'
);

-- ---------------------------------------------------------------------------
-- CA-13, CA-14: «Scuola chiusa»
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select set_config('test.closure', public.save_school_closure(
       null, array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[],
       make_date(current_setting('test.y')::integer, 11, 23), make_date(current_setting('test.y')::integer, 11, 24),
       'all_day', null, 'La scuola è seggio elettorale')::text, true) $$,
  'CA-13: Marco saves «Scuola chiusa» on 23 and 24 November for Sofia and Tommaso'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select c.starts_on, c.ends_on, c.kind::text, c.at_time, c.reason, c.created_by_member_id
     from public.school_closures c where c.id = current_setting('test.closure')::uuid $$,
  $$ values (make_date(current_setting('test.y')::integer, 11, 23), make_date(current_setting('test.y')::integer, 11, 24),
             'all_day', null::time, 'La scuola è seggio elettorale', 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-13: Laura reads the same closure'
);
select results_eq(
  $$ select l.source, l.closure_id, l.name, l.member_ids, l.closure_kind::text
     from public.list_school_days_off(make_date(current_setting('test.y')::integer, 11, 1),
                                      make_date(current_setting('test.y')::integer, 11, 30)) l $$,
  $$ values ('closure', current_setting('test.closure')::uuid, 'La scuola è seggio elettorale',
             array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004']::uuid[], 'all_day') $$,
  'CA-13: it comes as «closure» in list_school_days_off'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.save_school_closure(null, '{}'::uuid[], current_setting('test.y_start')::date + 20,
       current_setting('test.y_start')::date + 20, 'all_day', null, null) $$,
  '22023', 'invalid children', 'CA-14: a closure without children is refused'
);
select throws_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000005']::uuid[],
       current_setting('test.y_start')::date + 20, current_setting('test.y_start')::date + 20, 'all_day', null, null) $$,
  '22023', 'invalid children', 'CA-14: Biscotto is refused'
);
select throws_ok(
  $$ select public.save_school_closure(null, array['b1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.y_start')::date + 20, current_setting('test.y_start')::date + 20, 'all_day', null, null) $$,
  '22023', 'invalid children', 'CA-14: a child of Casa Bianchi is refused'
);
select throws_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.y_start')::date + 21, current_setting('test.y_start')::date + 20, 'all_day', null, null) $$,
  '22023', 'invalid days', 'CA-14: an inverted closure is refused'
);
select throws_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.y_start')::date + 20, current_setting('test.y_start')::date + 51, 'all_day', null, null) $$,
  '22023', 'invalid days', 'CA-14: a closure of 32 days is refused'
);
select lives_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.y_start')::date + 20, current_setting('test.y_start')::date + 50, 'all_day', null, null) $$,
  'a closure of 31 days is allowed'
);
select throws_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.y_start')::date + 60, current_setting('test.y_start')::date + 60, 'leaves_early', null, null) $$,
  '22023', 'invalid time', 'CA-14: «Esce prima» without a time is refused'
);
select throws_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.y_start')::date + 60, current_setting('test.y_start')::date + 60, 'all_day', '12:00', null) $$,
  '22023', 'invalid time', 'CA-14: «Tutto il giorno» with a time is refused'
);
select throws_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.y_start')::date + 60, current_setting('test.y_start')::date + 60, 'all_day', null,
       repeat('a', 61)) $$,
  '22023', 'invalid reason', 'CA-14: a reason of 61 characters is refused'
);
select results_eq(
  $$ select count(*)::integer from public.school_closures $$,
  $$ values (2) $$,
  'CA-14: nothing more was saved'
);
select lives_ok(
  $$ select public.save_school_closure(current_setting('test.closure')::uuid,
       array['a1000000-0000-4000-8000-000000000004']::uuid[],
       make_date(current_setting('test.y')::integer, 11, 23), make_date(current_setting('test.y')::integer, 11, 23),
       'leaves_early', '12:30', '   ') $$,
  'Marco changes the closure: only Tommaso, «Esce prima» at 12:30, no reason'
);
select results_eq(
  $$ select c.kind::text, c.at_time, c.reason, (select array_agg(cm.member_id) from public.school_closure_members cm
                                                where cm.closure_id = c.id)
     from public.school_closures c where c.id = current_setting('test.closure')::uuid $$,
  $$ values ('leaves_early', '12:30'::time, null::text, array['a1000000-0000-4000-8000-000000000004']::uuid[]) $$,
  'the closure has its new values and children'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-18, CA-19: «A scuola» with «Un giorno ha un orario diverso»
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000003', '{1,2,3,4,5}', '08:30', '16:30',
       '[{"weekday": 3, "starts_at": "08:30", "ends_at": "13:00"}]'::jsonb) $$,
  'CA-18: Sofia lun–ven 8:30–16:30, Wednesday 8:30–13:00'
);
select results_eq(
  $$ select t.weekday::integer, t.starts_at, t.ends_at from public.child_school_day_times t
     where t.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values (3, '08:30'::time, '13:00'::time) $$,
  'CA-18: one row in child_school_day_times'
);
select results_eq(
  $$ select p.school_days, p.school_starts_at, p.school_ends_at, p.school_region::text from public.child_profiles p
     where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('{1,2,3,4,5}'::smallint[], '08:30'::time, '16:30'::time, 'lombardia') $$,
  'CA-18: the days and the hours are in the profile, the region stays'
);
select lives_ok(
  $$ update public.child_profiles set school_days = '{1,2,4,5}'
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'CA-18: Wednesday is taken away from school_days'
);
select is_empty(
  $$ select 1 from public.child_school_day_times t where t.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'CA-18: the row of Wednesday no longer exists'
);
select throws_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000003', '{1,2,3,4,5}', '08:30', '16:30',
       '[{"weekday": 6, "starts_at": "08:30", "ends_at": "12:00"}]'::jsonb) $$,
  '22023', 'invalid different hours', 'CA-19: a different day outside school_days is refused'
);
select throws_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000003', '{1,2,3,4,5}', '08:30', '16:30',
       '[{"weekday": 3, "starts_at": "13:00", "ends_at": "13:00"}]'::jsonb) $$,
  '22023', 'invalid different hours', 'CA-19: a different end not after its start is refused'
);
select throws_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000003', '{1,2,3,4,5}', '16:30', '08:30', null) $$,
  '22023', 'invalid hours', 'CA-19: hours with the end before the start are refused'
);
select throws_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000003', '{1,2,3,4,5}', null, null, null) $$,
  '22023', 'invalid hours', 'days without hours are refused'
);
select lives_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000004', '{1,2,3,4,5}', '08:00', '16:00',
       '[{"weekday": 4, "starts_at": "08:00", "ends_at": "13:00"}]'::jsonb) $$,
  'Tommaso lun–ven 8:00–16:00, Thursday until 13:00'
);
select lives_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000004', '{}', null, null, null) $$,
  'the week of Tommaso is removed'
);
select results_eq(
  $$ select p.school_days, p.school_starts_at, (select count(*)::integer from public.child_school_day_times t
                                                  where t.member_id = p.member_id)
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  $$ values ('{}'::smallint[], null::time, 0) $$,
  'without days and hours the different hours go too; the row stays with the region'
);
reset role;

-- ---------------------------------------------------------------------------
-- «Scuola: Li porta / Li riprende»
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.save_school_rides(jsonb_build_array(
       jsonb_build_object('weekday', 1, 'leg', 'escort', 'member_id', 'a1000000-0000-4000-8000-000000000002'),
       jsonb_build_object('weekday', 1, 'leg', 'pickup', 'member_id', 'a1000000-0000-4000-8000-000000000001',
                          'alternate_member_id', 'a1000000-0000-4000-8000-000000000002'),
       jsonb_build_object('weekday', 2, 'leg', 'escort', 'undecided', true))) $$,
  'Marco saves the plan of the rides'
);
select results_eq(
  $$ select r.weekday::integer, r.leg::text, r.member_id, r.alternate_member_id, r.undecided
     from public.school_rides r order by r.weekday, r.leg $$,
  $$ values (1, 'escort', 'a1000000-0000-4000-8000-000000000002'::uuid, null::uuid, false),
            (1, 'pickup', 'a1000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000002'::uuid, false),
            (2, 'escort', null::uuid, null::uuid, true) $$,
  'the plan is saved as sent'
);
select throws_ok(
  $$ select public.save_school_rides(jsonb_build_array(
       jsonb_build_object('weekday', 1, 'leg', 'escort', 'member_id', 'a1000000-0000-4000-8000-000000000002',
                          'undecided', true))) $$,
  '22023', 'invalid rides', 'a person and «Da decidere» together are refused'
);
select throws_ok(
  $$ select public.save_school_rides(jsonb_build_array(
       jsonb_build_object('weekday', 1, 'leg', 'escort', 'member_id', 'a1000000-0000-4000-8000-000000000003'))) $$,
  '22023', 'invalid rides', 'a child is refused'
);
select throws_ok(
  $$ select public.save_school_rides(jsonb_build_array(
       jsonb_build_object('weekday', 1, 'leg', 'escort', 'member_id', 'b1000000-0000-4000-8000-000000000001'))) $$,
  '22023', 'invalid rides', 'an adult of Casa Bianchi is refused'
);
select throws_ok(
  $$ select public.save_school_rides(jsonb_build_array(
       jsonb_build_object('weekday', 1, 'leg', 'escort'), jsonb_build_object('weekday', 1, 'leg', 'escort'))) $$,
  '22023', 'invalid rides', 'the same day and leg twice is refused'
);
select throws_ok(
  $$ select public.save_school_rides(jsonb_build_array(
       jsonb_build_object('weekday', 8, 'leg', 'escort'))) $$,
  '22023', 'invalid rides', 'a day of the week not valid is refused'
);
select results_eq(
  $$ select count(*)::integer from public.school_rides $$,
  $$ values (3) $$,
  'the refused plans changed nothing'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-16: Casa Bianchi never reads nor changes the rows of A
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.school_closures c where c.household_id = '11111111-1111-4111-8111-111111111111'
     union all
     select 1 from public.school_closure_members cm where cm.household_id = '11111111-1111-4111-8111-111111111111'
     union all
     select 1 from public.child_school_day_times t where t.household_id = '11111111-1111-4111-8111-111111111111'
     union all
     select 1 from public.school_rides r where r.household_id = '11111111-1111-4111-8111-111111111111'
     union all
     select 1 from public.child_profiles p where p.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-16: Giulia (administrator of B) reads 0 rows of A'
);
select is_empty(
  $$ with d as (delete from public.school_closures c where c.id = current_setting('test.closure')::uuid returning 1)
     select * from d $$,
  'CA-16: deleting the closure of A deletes 0 rows'
);
select throws_ok(
  $$ update public.school_closures set reason = 'x' where id = current_setting('test.closure')::uuid $$,
  '42501', null, 'CA-16: changing it is refused'
);
select throws_ok(
  $$ select public.save_school_closure(current_setting('test.closure')::uuid,
       array['b1000000-0000-4000-8000-000000000003']::uuid[],
       make_date(current_setting('test.y')::integer, 11, 23), make_date(current_setting('test.y')::integer, 11, 23),
       'all_day', null, null) $$,
  '42501', null, 'CA-16: save_school_closure with the closure of A gives 42501'
);
select throws_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000003']::uuid[], 'lazio') $$,
  '22023', 'invalid children', 'CA-16: set_child_school_region with a child of A gives 22023'
);
select throws_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000003', '{1}', '08:00', '12:00', null) $$,
  '42501', null, 'CA-16: save_child_school_week with a child of A gives 42501'
);
reset role;
select results_eq(
  $$ select c.reason, c.kind::text from public.school_closures c where c.id = current_setting('test.closure')::uuid $$,
  $$ values (null::text, 'leaves_early') $$,
  'CA-16: the closure of A did not change'
);
select results_eq(
  $$ select p.school_region::text, p.school_days from public.child_profiles p
     where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('lombardia', '{1,2,4,5}'::smallint[]) $$,
  'CA-16: the profile of Sofia did not change'
);
-- And the other way round: Marco never sees nor changes the rows of B.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.child_profiles p where p.household_id = '22222222-2222-4222-8222-222222222222'
     union all
     select 1 from public.school_calendar_years y where y.household_id = '22222222-2222-4222-8222-222222222222' $$,
  'CA-16: Marco reads 0 rows of B'
);
select throws_ok(
  $$ select public.save_school_rides(jsonb_build_array(
       jsonb_build_object('weekday', 1, 'leg', 'escort', 'member_id', 'b1000000-0000-4000-8000-000000000002'))) $$,
  '22023', 'invalid rides', 'CA-16: save_school_rides with an adult of B gives 22023'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-17: no direct insert or update; the delete of a closure works with its children
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ insert into public.school_closures (starts_on, ends_on, kind)
     values (current_setting('test.y_start')::date, current_setting('test.y_start')::date, 'all_day') $$,
  '42501', null, 'CA-17: no direct insert into school_closures'
);
select throws_ok(
  $$ update public.school_closures set reason = 'x' $$,
  '42501', null, 'CA-17: no direct update of school_closures'
);
select throws_ok(
  $$ insert into public.school_closure_members (closure_id, member_id, household_id)
     values (current_setting('test.closure')::uuid, 'a1000000-0000-4000-8000-000000000003',
             '11111111-1111-4111-8111-111111111111') $$,
  '42501', null, 'CA-17: no direct insert into school_closure_members'
);
select throws_ok(
  $$ insert into public.child_school_day_times (member_id, weekday, starts_at, ends_at)
     values ('a1000000-0000-4000-8000-000000000003', 1, '08:00', '12:00') $$,
  '42501', null, 'CA-17: no direct insert into child_school_day_times'
);
select throws_ok(
  $$ insert into public.school_rides (weekday, leg) values (3, 'escort') $$,
  '42501', null, 'CA-17: no direct insert into school_rides'
);
select throws_ok(
  $$ update public.school_rides set undecided = false $$,
  '42501', null, 'CA-17: no direct update of school_rides'
);
select throws_ok(
  $$ insert into public.typical_week_runs (household_id, school_year)
     values ('11111111-1111-4111-8111-111111111111', current_setting('test.y')::smallint) $$,
  '42501', null, 'CA-17: no direct insert into typical_week_runs'
);
select throws_ok(
  $$ update public.child_profiles set school_region = 'veneto'
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  '42501', null, 'CA-17: the region is not changed directly'
);
select results_eq(
  $$ with d as (delete from public.school_closures c where c.id = current_setting('test.closure')::uuid returning c.id)
     select count(*)::integer from d $$,
  $$ values (1) $$,
  'CA-17: Marco deletes the closure of A'
);
reset role;
select is_empty(
  $$ select 1 from public.school_closure_members cm where cm.closure_id = current_setting('test.closure')::uuid $$,
  'CA-17: its children went with it'
);

-- ---------------------------------------------------------------------------
-- CA-37: the RPC that write refuse every method other than POST before reading
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'GET';
select throws_ok($$ select public.set_child_school_region(null, null) $$, 'P0001', 'use POST',
  'CA-37: set_child_school_region with GET');
select throws_ok($$ select public.save_child_school_week(null) $$, 'P0001', 'use POST',
  'CA-37: save_child_school_week with GET');
select throws_ok($$ select public.save_manual_school_year(null, null, null, null) $$, 'P0001', 'use POST',
  'CA-37: save_manual_school_year with GET');
select throws_ok($$ select public.delete_manual_school_year(null, null) $$, 'P0001', 'use POST',
  'CA-37: delete_manual_school_year with GET');
select throws_ok($$ select public.save_school_closure() $$, 'P0001', 'use POST',
  'CA-37: save_school_closure with GET');
select throws_ok($$ select public.save_school_rides(null) $$, 'P0001', 'use POST',
  'CA-37: save_school_rides with GET');
select throws_ok($$ select public.apply_typical_week(null) $$, 'P0001', 'use POST',
  'CA-37: apply_typical_week with GET');
set local request.method to 'HEAD';
select throws_ok($$ select public.save_school_closure() $$, 'P0001', 'use POST',
  'CA-37: save_school_closure with HEAD');
set local request.method to 'POST';
reset role;

-- ---------------------------------------------------------------------------
-- CA-35: an adult deletes the account; the household is deleted
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(false) $$, 'CA-35: Laura deletes her account');
reset role;
select results_eq(
  $$ select r.weekday::integer, r.leg::text, r.member_id, r.alternate_member_id
     from public.school_rides r where r.household_id = '11111111-1111-4111-8111-111111111111'
     order by r.weekday, r.leg $$,
  $$ values (1, 'escort', null::uuid, null::uuid),
            (1, 'pickup', 'a1000000-0000-4000-8000-000000000001'::uuid, null::uuid),
            (2, 'escort', null::uuid, null::uuid) $$,
  'CA-35: her rides stay without person'
);
select is_empty(
  $$ select 1 from public.notifications n where n.recipient_member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-35: her notifications no longer exist'
);

-- ---------------------------------------------------------------------------
-- CA-15: at most 200 closures per household (rows prepared by the owner)
-- ---------------------------------------------------------------------------
insert into public.school_closures (household_id, starts_on, ends_on, kind)
select '11111111-1111-4111-8111-111111111111', current_setting('test.y_start')::date + g,
       current_setting('test.y_start')::date + g, 'all_day'
from generate_series(1, 200 - (select count(*)::integer from public.school_closures
                               where household_id = '11111111-1111-4111-8111-111111111111')) g;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.save_school_closure(null, array['a1000000-0000-4000-8000-000000000003']::uuid[],
       current_setting('test.y_start')::date, current_setting('test.y_start')::date, 'all_day', null, null) $$,
  'FN014', 'school closure limit reached', 'CA-15: the 201st closure gives FN014'
);
reset role;
select results_eq(
  $$ select count(*)::integer from public.school_closures where household_id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values (200) $$,
  'CA-15: 200 closures remain'
);

delete from public.households h where h.id = '11111111-1111-4111-8111-111111111111';
select is_empty(
  $$ select 1 from public.school_closures where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.school_closure_members where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.child_school_day_times where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.school_rides where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.typical_week_runs where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.school_calendar_years where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.child_profiles where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-35: Casa D''Angelo deleted → 0 rows of A'
);
select results_eq(
  $$ select count(*)::integer from public.school_calendar_years y where y.household_id is null $$,
  $$ values (1) $$,
  'CA-35: the official years stay'
);
select isnt_empty(
  $$ select 1 from public.school_calendar_years y where y.id = current_setting('test.manual_b')::uuid $$,
  'Casa Bianchi keeps its manual year'
);

select * from finish();
rollback;
