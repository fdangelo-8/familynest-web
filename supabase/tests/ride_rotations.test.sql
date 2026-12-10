-- Turns of who takes and who picks up (issue #522, DB-12 «Turni», page B8 #388): schema and
-- privileges, «A turno» and the other two modes (set_event_ride, preview_ride_rotation), the
-- change for one time (set_occurrence_ride, reset_occurrence_ride, ride_assigned), the
-- readers with the effective values (calendar, occurrence, rows of a member, reminders,
-- morning digest, list_rides), the triggers on the events and on the members, the engine by
-- formula, the isolation in both directions, anon and «use POST».
-- Seed ids: A = Casa D'Angelo 11…, Marco (admin, user aaaaaaaa…01, member a1…01), Laura a1…02
-- (adult; she accepts her invitation here: user aaaaaaaa…02), Sofia a1…03 (child), Biscotto
-- a1…05 (pet); added here by the owner: Nonna Anna a1…0a (adult without account) and four
-- adults without account a1…0b–0e (the household is then full: 10 members). B = Casa
-- Bianchi 22…, Giulia (admin, user bbbbbbbb…01, member b1…01), Paolo b1…02 (calendar
-- «Personale» e2…01 of the fake provider), Leo b1…03 (child).
-- «Nuoto Sofia»: every Wednesday 17:00–18:30, «Tutto il Nest», place «Piscina» with 20
-- minutes of travel, Sofia; M1, M2, … are the Wednesdays from tomorrow on. Every date is
-- relative to now() (LEZIONI: never a fixed past day); the jobs run with an explicit instant.
-- The events, the members and the starting states are prepared by the database owner (the
-- administrative role), as said next to each one; every action under test goes through the
-- session of the adult. Names are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(240);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.d', ((now() at time zone 'Europe/Rome')::date)::text, true);
-- M1: the first Wednesday from tomorrow on. F1: the first Friday from tomorrow on.
select set_config(
  'test.m1',
  (current_setting('test.d')::date + 1
   + ((3 - extract(isodow from current_setting('test.d')::date + 1)::integer + 7) % 7))::text,
  true
);
select set_config(
  'test.f1',
  (current_setting('test.d')::date + 1
   + ((5 - extract(isodow from current_setting('test.d')::date + 1)::integer + 7) % 7))::text,
  true
);

create function pg_temp.m(p_k integer)
returns date
language sql
stable
as $$ select current_setting('test.m1')::date + 7 * (p_k - 1) $$;

create function pg_temp.at(p_day date, p_time time)
returns timestamptz
language sql
stable
as $$ select (p_day + p_time) at time zone 'Europe/Rome' $$;

-- The escort (or pickup) of the next occurrences of an event, as list_event_rides gives them.
create function pg_temp.people(p_event_id uuid, p_from date, p_count integer, p_leg public.ride_leg)
returns uuid[]
language sql
as $$
  select array_agg(r.member_id order by r.occurrence_date)
  from public.list_event_rides(p_event_id, p_from, p_count) r
  where r.leg = p_leg
$$;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-522@example.com', '{"full_name":"Laura Test"}', now(), now());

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

-- Nonna Anna and four more adults without account (prepared by the owner).
insert into public.household_members (id, household_id, kind, name, color)
values
  ('a1000000-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111', 'adult', 'Nonna Anna', 'lampone'),
  ('a1000000-0000-4000-8000-00000000000b', '11111111-1111-4111-8111-111111111111', 'adult', 'Zio Piero', 'ceruleo'),
  ('a1000000-0000-4000-8000-00000000000c', '11111111-1111-4111-8111-111111111111', 'adult', 'Zia Rita', 'peonia'),
  ('a1000000-0000-4000-8000-00000000000d', '11111111-1111-4111-8111-111111111111', 'adult', 'Nonno Gino', 'basilico'),
  ('a1000000-0000-4000-8000-00000000000e', '11111111-1111-4111-8111-111111111111', 'adult', 'Tata Bea', 'cannella');

-- The place «Piscina», 20 minutes by car (prepared by the owner).
insert into public.places (id, household_id, name, category, travel_minutes, travel_mode)
values ('d1220000-0000-4000-8000-000000000099', '11111111-1111-4111-8111-111111111111', 'Piscina', 'sport', 20, 'car');

-- Events (prepared by the owner).
insert into public.events (
  id, household_id, author_member_id, title, location, place_id, starts_at, ends_at, visibility, recurrence,
  recurrence_weekdays, escort_member_id, remind_rides
)
values
  -- Nuoto Sofia: «Lo porta» Marco («Sempre la stessa persona») before the rotation.
  ('d1220000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Nuoto Sofia', 'Piscina', 'd1220000-0000-4000-8000-000000000099',
   pg_temp.at(pg_temp.m(1), '17:00'), pg_temp.at(pg_temp.m(1), '18:30'), 'household', 'weekly', '{3}',
   'a1000000-0000-4000-8000-000000000001', true),
  -- Colloquio: once, in the week of M1, nobody takes or picks up.
  ('d1220000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Colloquio', null, null,
   pg_temp.at(pg_temp.m(1), '07:00'), pg_temp.at(pg_temp.m(1), '07:30'), 'household', 'none', null, null, false),
  ('d1220000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Judo', null, null,
   pg_temp.at(pg_temp.m(1), '15:00'), pg_temp.at(pg_temp.m(1), '16:00'), 'household', 'weekly', '{3}', null, false),
  ('d1220000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Calcio', null, null,
   pg_temp.at(pg_temp.m(1), '10:00'), pg_temp.at(pg_temp.m(1), '11:00'), 'household', 'weekly', '{3}', null, false),
  ('d1220000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Inglese', null, null,
   pg_temp.at(current_setting('test.f1')::date, '16:00'), pg_temp.at(current_setting('test.f1')::date, '17:00'),
   'household', 'weekly', '{5}', null, false),
  ('d1220000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Musica', null, null,
   pg_temp.at(pg_temp.m(1), '12:00'), pg_temp.at(pg_temp.m(1), '13:00'), 'household', 'weekly', '{3}', null, false),
  ('d1220000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Pianoforte', null, null,
   pg_temp.at(pg_temp.m(1), '13:00'), pg_temp.at(pg_temp.m(1), '14:00'), 'household', 'weekly', '{3}', null, false),
  -- Laura's «Solo io», every Wednesday.
  ('d1220000-0000-4000-8000-000000000008', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000002', 'Visita', null, null,
   pg_temp.at(pg_temp.m(1), '09:00'), pg_temp.at(pg_temp.m(1), '09:30'), 'private', 'weekly', '{3}', null, false),
  -- Laura's «Occupato», once, she takes.
  ('d1220000-0000-4000-8000-000000000009', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000002', 'Appuntamento', null, null,
   pg_temp.at(pg_temp.m(1), '08:00'), pg_temp.at(pg_temp.m(1), '08:30'), 'busy', 'none', null,
   'a1000000-0000-4000-8000-000000000002', false),
  -- Casa Bianchi: an event imported from Paolo's calendar and one sent to it.
  ('b1220000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000002', 'Dal calendario', null, null,
   pg_temp.at(pg_temp.m(1), '10:00'), pg_temp.at(pg_temp.m(1), '11:00'), 'household', 'weekly', '{3}', null, false),
  ('b1220000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'Piscina Leo', null, null,
   pg_temp.at(pg_temp.m(1), '17:00'), pg_temp.at(pg_temp.m(1), '18:00'), 'household', 'weekly', '{3}', null, false);

insert into public.event_members (event_id, member_id, household_id)
values
  ('d1220000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111'),
  ('b1220000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222');

insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
values
  ('22222222-2222-4222-8222-222222222222', 'b1220000-0000-4000-8000-000000000001',
   'e2000000-0000-4000-8000-000000000001', 'imported', 'fake-522-imported'),
  ('22222222-2222-4222-8222-222222222222', 'b1220000-0000-4000-8000-000000000002',
   'e2000000-0000-4000-8000-000000000001', 'sent', 'fake-522-sent');

-- ---------------------------------------------------------------------------
-- Schema and privileges (CA-30, CA-34)
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.event_ride_rotations'::regclass, 'public.event_ride_rotation_members'::regclass)),
  'RLS enabled on the two new tables'
);
select is(
  enum_range(null::public.ride_mode)::text[],
  array['same_person', 'rotation', 'each_time'],
  'R1: ride_mode has exactly the three modes'
);
select columns_are(
  'public', 'event_ride_rotations',
  array['id', 'event_id', 'household_id', 'leg', 'starts_on', 'updated_by_member_id', 'created_at', 'updated_at'],
  'R2: event_ride_rotations has exactly the planned columns'
);
select columns_are(
  'public', 'event_ride_rotation_members',
  array['id', 'event_id', 'leg', 'household_id', 'position', 'member_id', 'created_at'],
  'R2: event_ride_rotation_members has exactly the planned columns'
);
select is_empty(
  $$ select c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in ('event_ride_rotations', 'event_ride_rotation_members')
       and (
         c.data_type in ('text', 'character varying', 'json', 'jsonb')
         or c.column_name ~* '(title|name|note|place|location|address|coordinat|health|medical|allerg|photo|birth)'
       ) $$,
  'CA-34: no free text, place, address or health column in the tables of DB-12'
);
select col_default_is(
  'public', 'event_exceptions', 'escort_from_series', 'false',
  'R4: existing rows of event_exceptions keep their values (escort_from_series false)'
);
select col_default_is(
  'public', 'event_exceptions', 'pickup_from_series', 'false',
  'R4: existing rows of event_exceptions keep their values (pickup_from_series false)'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'public.set_event_ride(uuid, public.ride_leg, public.ride_mode, uuid[])'::regprocedure,
     'public.preview_ride_rotation(uuid, public.ride_leg, uuid[], integer)'::regprocedure,
     'public.set_occurrence_ride(uuid, date, public.ride_leg, uuid, boolean)'::regprocedure,
     'public.reset_occurrence_ride(uuid, date, public.ride_leg)'::regprocedure,
     'public.list_event_rides(uuid, date, integer)'::regprocedure,
     'public.list_rides(date, date)'::regprocedure
   )),
  'the six RPC are security definer with an empty search_path'
);
select ok(
  (select bool_and(p.proconfig @> array['search_path=""'])
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private'
     and p.proname in ('rotation_turn', 'recurrence_days_between', 'ride_rotation_index', 'event_series_ride',
                       'event_ride_on', 'first_occurrence_on_or_after', 'next_occurrence_days', 'rotation_starts_on',
                       'is_ride_rotation_member', 'ride_people_checked', 'ride_event_checked', 'ride_day_checked',
                       'event_exception_only_rides', 'events_ride_rotations_before_update',
                       'events_ride_rotations_after_update', 'household_members_leave_rotations',
                       'events_ride_after_rotation_reset', 'events_ride_copy_after_rotation',
                       'events_copy_ride_rotations')),
  'every new helper has an empty search_path'
);
select ok(
  not has_function_privilege('anon', 'public.set_event_ride(uuid, public.ride_leg, public.ride_mode, uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.preview_ride_rotation(uuid, public.ride_leg, uuid[], integer)', 'execute')
  and not has_function_privilege('anon', 'public.set_occurrence_ride(uuid, date, public.ride_leg, uuid, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.reset_occurrence_ride(uuid, date, public.ride_leg)', 'execute')
  and not has_function_privilege('anon', 'public.list_event_rides(uuid, date, integer)', 'execute')
  and not has_function_privilege('anon', 'public.list_rides(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.get_event_occurrence(uuid, date)', 'execute')
  and has_function_privilege('authenticated', 'public.set_event_ride(uuid, public.ride_leg, public.ride_mode, uuid[])', 'execute')
  and has_function_privilege('authenticated', 'public.list_rides(date, date)', 'execute')
  and has_function_privilege('authenticated', 'public.get_event_occurrence(uuid, date)', 'execute'),
  'CA-30: anon executes none of the new functions; the adults do'
);
select ok(
  not has_function_privilege('authenticated', 'private.household_members_leave_rotations()', 'execute')
  and not has_function_privilege('authenticated', 'private.ride_event_checked(uuid, uuid, public.ride_leg, uuid[])', 'execute')
  and not has_function_privilege('authenticated', 'private.next_occurrence_days(uuid, date, integer)', 'execute')
  and not has_function_privilege('anon', 'private.event_ride_on(uuid, date, public.ride_leg)', 'execute')
  and not has_function_privilege('anon', 'private.rotation_turn(uuid[], integer)', 'execute'),
  'the helpers and the triggers: the owner only (the engine also for the adults, read only)'
);
select ok(
  not has_table_privilege('anon', 'public.event_ride_rotations', 'select')
  and not has_table_privilege('anon', 'public.event_ride_rotation_members', 'select')
  and not has_table_privilege('authenticated', 'public.event_ride_rotations', 'insert')
  and not has_table_privilege('authenticated', 'public.event_ride_rotations', 'update')
  and not has_table_privilege('authenticated', 'public.event_ride_rotations', 'delete')
  and not has_table_privilege('authenticated', 'public.event_ride_rotation_members', 'insert')
  and not has_table_privilege('authenticated', 'public.event_ride_rotation_members', 'update')
  and not has_table_privilege('authenticated', 'public.event_ride_rotation_members', 'delete'),
  'CA-30: anon has no privilege; the adults only read'
);

-- ---------------------------------------------------------------------------
-- CA-2, CA-1: «A turno» [Laura, Marco] on «Lo porta»
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';

select results_eq(
  $$ select occurrence_date, member_id from public.preview_ride_rotation(
       'd1220000-0000-4000-8000-000000000001', 'escort',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[], 4) $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(2), 'a1000000-0000-4000-8000-000000000001'::uuid),
            (pg_temp.m(3), 'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(4), 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-2: the preview gives Laura, Marco, Laura, Marco on M1–M4'
);
select is(
  (select count(*)::integer from public.event_ride_rotations),
  0,
  'CA-2: the preview writes nothing'
);
select is(
  (select e.escort_member_id from public.events e where e.id = 'd1220000-0000-4000-8000-000000000001'),
  'a1000000-0000-4000-8000-000000000001'::uuid,
  'CA-2: «Lo porta» is still Marco after the preview'
);
select throws_ok(
  $$ select * from public.preview_ride_rotation('d1220000-0000-4000-8000-000000000001', 'escort',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[], 9) $$,
  '22023', null,
  'the preview gives from 1 to 8 occurrences'
);

select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'CA-1: Marco saves «A turno» Laura, Marco on «Lo porta»'
);
select results_eq(
  $$ select occurrence_date, member_id, mode, is_once, turn_member_id
     from public.list_event_rides('d1220000-0000-4000-8000-000000000001', current_setting('test.d')::date, 4)
     where leg = 'escort' $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-000000000002'::uuid, 'rotation'::public.ride_mode, false,
             'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(2), 'a1000000-0000-4000-8000-000000000001'::uuid, 'rotation'::public.ride_mode, false,
             'a1000000-0000-4000-8000-000000000001'::uuid),
            (pg_temp.m(3), 'a1000000-0000-4000-8000-000000000002'::uuid, 'rotation'::public.ride_mode, false,
             'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(4), 'a1000000-0000-4000-8000-000000000001'::uuid, 'rotation'::public.ride_mode, false,
             'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-1: list_event_rides gives Laura, Marco, Laura, Marco on M1–M4, mode rotation'
);
select is(
  (select e.escort_member_id from public.events e where e.id = 'd1220000-0000-4000-8000-000000000001'),
  null::uuid,
  'CA-1: events.escort_member_id is null with the rotation'
);
select results_eq(
  $$ select r.starts_on, r.updated_by_member_id from public.event_ride_rotations r
     where r.event_id = 'd1220000-0000-4000-8000-000000000001' and r.leg = 'escort' $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'R3: the rotation counts from the first occurrence from today on, saved by Marco'
);
select results_eq(
  $$ select m.position, m.member_id from public.event_ride_rotation_members m
     where m.event_id = 'd1220000-0000-4000-8000-000000000001' order by m.position $$,
  $$ values (0::smallint, 'a1000000-0000-4000-8000-000000000002'::uuid),
            (1::smallint, 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'R2: the people in the chosen order'
);

-- ---------------------------------------------------------------------------
-- CA-22: the readers say the same person
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select (c.starts_at at time zone 'Europe/Rome')::date, c.escort_member_id
     from public.list_calendar_events(pg_temp.at(pg_temp.m(1), '00:00'), pg_temp.at(pg_temp.m(3), '00:00')) c
     where c.id = 'd1220000-0000-4000-8000-000000000001'
     order by c.starts_at $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(2), 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-22: list_calendar_events gives Laura on M1 and Marco on M2'
);
select results_eq(
  $$ select g.escort_member_id, g.escort_mode, g.pickup_mode
     from public.get_event_occurrence('d1220000-0000-4000-8000-000000000001', pg_temp.m(1)) g $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 'rotation'::public.ride_mode, null::public.ride_mode) $$,
  'CA-22: get_event_occurrence gives Laura on M1, escort_mode rotation, no pickup'
);
select is(
  (select g.escort_member_id from public.get_event_occurrence('d1220000-0000-4000-8000-000000000001', pg_temp.m(2)) g),
  'a1000000-0000-4000-8000-000000000001'::uuid,
  'CA-22: get_event_occurrence gives Marco on M2'
);
select is(
  (select g.escort_member_id from public.get_event_occurrence('d1220000-0000-4000-8000-000000000001') g),
  'a1000000-0000-4000-8000-000000000002'::uuid,
  'CA-22: get_event_occurrence of the next occurrence gives Laura'
);
reset role;
select results_eq(
  $$ select r.occurrence_date, r.escort_member_id
     from private.household_event_rows_for_member('a1000000-0000-4000-8000-000000000001',
       pg_temp.at(pg_temp.m(1), '00:00'), pg_temp.at(pg_temp.m(3), '00:00')) r
     where r.event_id = 'd1220000-0000-4000-8000-000000000001'
     order by r.starts_at $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(2), 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-22: household_event_rows_for_member gives Laura on M1 and Marco on M2'
);

-- ---------------------------------------------------------------------------
-- CA-3: «Sempre la stessa persona» and «Si decide ogni volta» on «Lo riprende»
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'pickup', 'same_person',
       array['a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'CA-3: Marco saves «Sempre la stessa persona» Marco on «Lo riprende»'
);
select results_eq(
  $$ select count(*)::integer, bool_and(member_id = 'a1000000-0000-4000-8000-000000000001'),
            bool_and(mode = 'same_person'), bool_and(not is_once), bool_and(turn_member_id is null)
     from public.list_event_rides('d1220000-0000-4000-8000-000000000001', current_setting('test.d')::date, 4)
     where leg = 'pickup' $$,
  $$ values (4, true, true, true, true) $$,
  'CA-3: every time Marco picks up, mode same_person'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'pickup', 'each_time', array[]::uuid[]) $$,
  'CA-3: Marco saves «Si decide ogni volta» on «Lo riprende»'
);
select results_eq(
  $$ select e.pickup_member_id, e.pickup_undecided from public.events e
     where e.id = 'd1220000-0000-4000-8000-000000000001' $$,
  $$ values (null::uuid, true) $$,
  'CA-3: pickup_undecided is true, nobody picks up'
);
select results_eq(
  $$ select count(*)::integer, bool_and(member_id is null), bool_and(undecided), bool_and(mode = 'each_time')
     from public.list_event_rides('d1220000-0000-4000-8000-000000000001', current_setting('test.d')::date, 4)
     where leg = 'pickup' $$,
  $$ values (4, true, true, true) $$,
  'CA-3: every time «Da decidere», member_id null, mode each_time'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'pickup', 'same_person',
       array['a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'Marco picks up again, always'
);
select is(
  (select g.pickup_mode from public.get_event_occurrence('d1220000-0000-4000-8000-000000000001', pg_temp.m(1)) g),
  'same_person'::public.ride_mode,
  'get_event_occurrence: pickup_mode same_person'
);

-- ---------------------------------------------------------------------------
-- CA-4, CA-5: what a rotation refuses
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', null, 'CA-4: a rotation of one person is refused (22023)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', null, 'CA-4: a person twice is refused (22023)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  '22023', null, 'CA-4: Sofia (a child) is refused (22023)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000005']::uuid[]) $$,
  '22023', null, 'CA-4: Biscotto (a pet) is refused (22023)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '22023', null, 'CA-4: an adult of Casa Bianchi is refused (22023)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
             'a1000000-0000-4000-8000-00000000000a', 'a1000000-0000-4000-8000-00000000000b',
             'a1000000-0000-4000-8000-00000000000c', 'a1000000-0000-4000-8000-00000000000d',
             'a1000000-0000-4000-8000-00000000000e']::uuid[]) $$,
  'FN016', null, 'CA-4: seven adults are refused (FN016)'
);
select throws_ok(
  $$ select * from public.preview_ride_rotation('d1220000-0000-4000-8000-000000000001', 'escort',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
             'a1000000-0000-4000-8000-00000000000a', 'a1000000-0000-4000-8000-00000000000b',
             'a1000000-0000-4000-8000-00000000000c', 'a1000000-0000-4000-8000-00000000000d',
             'a1000000-0000-4000-8000-00000000000e']::uuid[], 4) $$,
  'FN016', null, 'CA-4: the preview refuses seven adults too (FN016)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'same_person',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '22023', null, 'R5: «Sempre la stessa persona» with two people is refused (22023)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'each_time',
       array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '22023', null, 'R5: «Si decide ogni volta» with a person is refused (22023)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', null]::uuid[]) $$,
  '22023', null, 'R5: a null person is refused (22023)'
);
select is(
  pg_temp.people('d1220000-0000-4000-8000-000000000001', current_setting('test.d')::date, 4, 'escort'),
  array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001',
        'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[],
  'CA-4: nothing changed (still Laura, Marco)'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000002', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '23514', null, 'CA-5: a rotation on an event that does not repeat is refused (23514)'
);
select throws_ok(
  $$ select * from public.preview_ride_rotation('d1220000-0000-4000-8000-000000000002', 'escort',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[], 4) $$,
  '23514', null, 'CA-5: the preview of a rotation on an event that does not repeat too (23514)'
);
select is(
  (select count(*)::integer from public.event_ride_rotations r where r.event_id = 'd1220000-0000-4000-8000-000000000002'),
  0,
  'CA-5: no rotation on Colloquio'
);
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select throws_ok(
  $$ select public.set_event_ride('b1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '42501', null, 'CA-5: a rotation on an imported event is refused (42501)'
);
select throws_ok(
  $$ select public.set_event_ride('b1220000-0000-4000-8000-000000000001', 'escort', 'same_person',
       array['b1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '42501', null, 'CA-5: an imported event changes only on its calendar (42501)'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-6: Nonna Anna (no account) in a rotation
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000006', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-00000000000a', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'CA-6: a rotation of Nonna Anna and Laura works'
);
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000006', pg_temp.m(2), 'escort',
       'a1000000-0000-4000-8000-00000000000a', false) $$,
  'CA-6: Marco chooses Nonna Anna for M2'
);
reset role;
select is(
  (select count(*)::integer from public.notifications n where n.recipient_member_id = 'a1000000-0000-4000-8000-00000000000a'),
  0,
  'CA-6: Nonna Anna gets no notification'
);

-- ---------------------------------------------------------------------------
-- CA-23 (before), CA-24 (before), answer 11: the reminders and the digest follow the turn
-- ---------------------------------------------------------------------------
select is(
  private.notifications_ride_reminders(pg_temp.at(pg_temp.m(2), '16:00'), '11111111-1111-4111-8111-111111111111') >= 1,
  true,
  'CA-23: the job of the rides runs one hour before the swim of M2'
);
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'ride_reminder' and n.event_id = 'd1220000-0000-4000-8000-000000000001'
       and n.occurrence_date = pg_temp.m(2) and n.ride_leg = 'escort' $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-23: the reminder of M2 goes to Marco (on turn), not to Laura'
);
update public.events set reminder_minutes_before = 30 where id = 'd1220000-0000-4000-8000-000000000001';
select is(
  private.notifications_event_reminders(pg_temp.at(pg_temp.m(2), '16:30'), '11111111-1111-4111-8111-111111111111') >= 1,
  true,
  'answer 11: the job of the event reminders runs half an hour before the swim of M2'
);
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'event_reminder' and n.event_id = 'd1220000-0000-4000-8000-000000000001'
       and n.occurrence_date = pg_temp.m(2) order by 1 $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'answer 11: the reminder of M2 goes to Marco (author and on turn), not to Laura'
);
delete from public.notifications where kind in ('ride_reminder', 'event_reminder');

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select results_eq(
  $$ select d.driver_member_id, d.at from public.get_morning_digest(pg_temp.m(2)) d
     where d.line = 'ride' and d.event_id = 'd1220000-0000-4000-8000-000000000001' and d.leg = 'escort' $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, pg_temp.at(pg_temp.m(2), '17:00')) $$,
  'CA-24: the morning digest of M2 of Marco has the ride of the swim with Marco'
);

-- ---------------------------------------------------------------------------
-- CA-7, CA-8: Laura, only this time
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'CA-7: Marco chooses Laura for M2 only'
);
select results_eq(
  $$ select occurrence_date, member_id, undecided, mode, is_once, turn_member_id
     from public.list_event_rides('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 3)
     where leg = 'escort' $$,
  $$ values (pg_temp.m(2), 'a1000000-0000-4000-8000-000000000002'::uuid, false, 'rotation'::public.ride_mode, true,
             'a1000000-0000-4000-8000-000000000001'::uuid),
            (pg_temp.m(3), 'a1000000-0000-4000-8000-000000000002'::uuid, false, 'rotation'::public.ride_mode, false,
             'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(4), 'a1000000-0000-4000-8000-000000000001'::uuid, false, 'rotation'::public.ride_mode, false,
             'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-7: M2 Laura only this time (Marco was on turn); M3 Laura, M4 Marco: the turn goes on'
);
select results_eq(
  $$ select x.escort_member_id, x.escort_from_series, x.pickup_member_id, x.pickup_from_series, x.title,
            x.starts_at, x.ends_at
     from public.event_exceptions x
     where x.event_id = 'd1220000-0000-4000-8000-000000000001' and x.occurrence_date = pg_temp.m(2) $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, false, null::uuid, true, 'Nuoto Sofia'::text,
             pg_temp.at(pg_temp.m(2), '17:00'), pg_temp.at(pg_temp.m(2), '18:30')) $$,
  'R6: the row of M2 has the values of the occurrence, «Lo riprende» following the series'
);
select is(
  (select g.pickup_member_id from public.get_event_occurrence('d1220000-0000-4000-8000-000000000001', pg_temp.m(2)) g),
  'a1000000-0000-4000-8000-000000000001'::uuid,
  'R4: on M2 «Lo riprende» is still the series (Marco)'
);
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'the same choice again works'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id, n.actor_member_id, n.occurrence_date, n.ride_leg
     from public.notifications n where n.kind = 'ride_assigned' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid,
             pg_temp.m(2), 'escort'::public.ride_leg) $$,
  'CA-8: one ride_assigned only, to Laura, from Marco, for M2 and «Lo porta»; Marco none'
);
select is(
  (select num_nonnulls(n.todo_id, n.deadline_id, n.days_before, n.evening_date, n.free_from, n.item_count,
                       n.wishlist_reservation_id, n.other_event_id, n.other_occurrence_date, n.subject_member_id,
                       n.occasion_id, n.birthday_member_id, n.occasion_date, n.school_region, n.school_year,
                       n.reusable_list_id)
   from public.notifications n where n.kind = 'ride_assigned'),
  0,
  'CA-8: ride_assigned carries only who chose, the event, the day and the way'
);
select ok(
  exists (
    select 1 from private.push_deliveries d
    join public.notifications n on n.id = d.notification_id
    where n.kind = 'ride_assigned'
  )
  or not exists (
    select 1 from public.push_subscriptions s where s.member_id = 'a1000000-0000-4000-8000-000000000002'
  ),
  'R6: ride_assigned goes through the push of the notifications (only with a subscription)'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'ride_assigned'),
  1,
  'CA-8: Laura reads her ride_assigned'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'ride_assigned'),
  0,
  'CA-8: Marco reads none'
);

-- CA-22 after CA-7: the calendar says Laura on M2.
select is(
  (select c.escort_member_id
   from public.list_calendar_events(pg_temp.at(pg_temp.m(2), '00:00'), pg_temp.at(pg_temp.m(3), '00:00')) c
   where c.id = 'd1220000-0000-4000-8000-000000000001'),
  'a1000000-0000-4000-8000-000000000002'::uuid,
  'CA-22: after the change for one time, the calendar gives Laura on M2'
);
-- CA-24 after CA-7.
select results_eq(
  $$ select d.driver_member_id from public.get_morning_digest(pg_temp.m(2)) d
     where d.line = 'ride' and d.event_id = 'd1220000-0000-4000-8000-000000000001' and d.leg = 'escort' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-24: after the change, the ride of M2 in the digest is Laura''s and not Marco''s'
);
reset role;

-- CA-23 after CA-7.
select is(
  private.notifications_ride_reminders(pg_temp.at(pg_temp.m(2), '16:00'), '11111111-1111-4111-8111-111111111111') >= 1,
  true,
  'CA-23: the job of the rides runs again one hour before the swim of M2'
);
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'ride_reminder' and n.event_id = 'd1220000-0000-4000-8000-000000000001'
       and n.occurrence_date = pg_temp.m(2) and n.ride_leg = 'escort' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-23: after the change, the reminder of M2 goes to Laura and not to Marco'
);
select is(
  private.notifications_event_reminders(pg_temp.at(pg_temp.m(2), '16:30'), '11111111-1111-4111-8111-111111111111') >= 1,
  true,
  'answer 11: the job of the event reminders runs again'
);
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'event_reminder' and n.event_id = 'd1220000-0000-4000-8000-000000000001'
       and n.occurrence_date = pg_temp.m(2) order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid), ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'answer 11: after the change, the reminder of M2 goes to Marco (author) and Laura (takes)'
);
delete from public.notifications where kind in ('ride_reminder', 'event_reminder');
update public.events set reminder_minutes_before = null where id = 'd1220000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- CA-9, CA-10: who is not told
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok($$ select public.set_notification_preference('rides', false) $$, 'Laura switches «Viaggi» off');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(4), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'CA-9: Marco chooses Laura for M4'
);
reset role;
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'ride_assigned' and n.occurrence_date = pg_temp.m(4)),
  0,
  'CA-9: with «Viaggi» off Laura gets no ride_assigned'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok($$ select public.set_notification_preference('rides', true) $$, 'Laura switches «Viaggi» on again');
select lives_ok(
  $$ select public.reset_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(4), 'escort') $$,
  'Laura undoes M4'
);
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(4), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'CA-9: Laura chooses herself for M4'
);
reset role;
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'ride_assigned' and n.occurrence_date = pg_temp.m(4)),
  0,
  'CA-9: who chooses herself gets no ride_assigned'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.reset_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(4), 'escort') $$,
  'Laura undoes M4 again'
);
reset role;
select is(
  (select count(*)::integer from public.event_exceptions x
   where x.event_id = 'd1220000-0000-4000-8000-000000000001' and x.occurrence_date = pg_temp.m(4)),
  0,
  'R6: a row that no longer differs from the series goes'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(5), 'escort', null, true) $$,
  'CA-10: Marco chooses «Chi è libero» for M5'
);
select results_eq(
  $$ select member_id, undecided, is_once from public.list_event_rides('d1220000-0000-4000-8000-000000000001', pg_temp.m(5), 1)
     where leg = 'escort' $$,
  $$ values (null::uuid, true, true) $$,
  'CA-10: M5 has «Da decidere», only this time'
);
reset role;
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'ride_assigned'),
  1,
  'CA-10: nobody is told (only the ride_assigned of M2 exists)'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.reset_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(5), 'escort') $$,
  'Marco undoes M5'
);

-- Decision 3: another person chosen for the same time removes the unread ride_assigned of
-- whoever was chosen before.
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(5), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'decision 3: Marco chooses Laura for M5'
);
reset role;
select is(
  (select count(*)::integer from public.notifications n
   where n.kind = 'ride_assigned' and n.occurrence_date = pg_temp.m(5)
     and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000002' and n.read_at is null),
  1,
  'decision 3: Laura has an unread ride_assigned for M5'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(5), 'escort',
       'a1000000-0000-4000-8000-00000000000a', false) $$,
  'decision 3: then Marco chooses Nonna Anna for M5'
);
reset role;
select is(
  (select count(*)::integer from public.notifications n
   where n.kind = 'ride_assigned' and n.occurrence_date = pg_temp.m(5)),
  0,
  'decision 3: the ride_assigned of Laura for M5 is gone (Nonna Anna has no account)'
);
select results_eq(
  $$ select n.recipient_member_id, n.occurrence_date from public.notifications n where n.kind = 'ride_assigned' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, pg_temp.m(2)) $$,
  'decision 3: the one of M2 stays'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.reset_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(5), 'escort') $$,
  'Marco undoes M5 again'
);

-- ---------------------------------------------------------------------------
-- CA-11, CA-12: «Annulla»
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.reset_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'escort') $$,
  'CA-11: Marco undoes M2'
);
select results_eq(
  $$ select member_id, is_once from public.list_event_rides('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 1)
     where leg = 'escort' $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, false) $$,
  'CA-11: M2 is Marco again, not only this time'
);
reset role;
select is(
  (select count(*)::integer from public.event_exceptions x
   where x.event_id = 'd1220000-0000-4000-8000-000000000001' and x.occurrence_date = pg_temp.m(2)),
  0,
  'CA-11: the row of M2 is gone'
);
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'ride_assigned'),
  0,
  'CA-11: the unread ride_assigned of Laura is gone'
);
select lives_ok(
  $$ select public.reset_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'escort') $$,
  'nothing to undo: nothing happens'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
-- The form of one occurrence sent with the values it shows: the turn is not pinned (R4).
select lives_ok(
  $$ select public.update_event_occurrence('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'Nuoto Sofia',
       pg_temp.at(pg_temp.m(2), '17:30'), pg_temp.at(pg_temp.m(2), '19:00'), 'Piscina',
       'a1000000-0000-4000-8000-000000000001', null, 'a1000000-0000-4000-8000-000000000001', false, false) $$,
  'CA-12: Marco moves M2 to 17:30, with the people it shows'
);
reset role;
select results_eq(
  $$ select x.escort_member_id, x.escort_from_series, x.pickup_member_id, x.pickup_from_series
     from public.event_exceptions x
     where x.event_id = 'd1220000-0000-4000-8000-000000000001' and x.occurrence_date = pg_temp.m(2) $$,
  $$ values (null::uuid, true, null::uuid, true) $$,
  'R4: the values equal to the effective ones keep following the series (new row: true)'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'CA-12: Marco chooses Laura for the moved M2'
);
select lives_ok(
  $$ select public.reset_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'escort') $$,
  'CA-12: and undoes it'
);
reset role;
select results_eq(
  $$ select x.starts_at, x.escort_member_id, x.escort_from_series
     from public.event_exceptions x
     where x.event_id = 'd1220000-0000-4000-8000-000000000001' and x.occurrence_date = pg_temp.m(2) $$,
  $$ values (pg_temp.at(pg_temp.m(2), '17:30'), null::uuid, true) $$,
  'CA-12: the row stays with the new time and escort_from_series true'
);
select is(
  (select r.member_id from private.event_ride_on('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'escort') r),
  'a1000000-0000-4000-8000-000000000001'::uuid,
  'CA-12: M2 is Marco (on turn)'
);
select lives_ok(
  $$ update public.event_exceptions set escort_member_id = 'a1000000-0000-4000-8000-000000000002'
     where event_id = 'd1220000-0000-4000-8000-000000000001' and occurrence_date = pg_temp.m(2) $$,
  'R4: a person written on the row (by the owner here)'
);
select is(
  (select x.escort_from_series from public.event_exceptions x
   where x.event_id = 'd1220000-0000-4000-8000-000000000001' and x.occurrence_date = pg_temp.m(2)),
  false,
  'R4: a way with a person never follows the series'
);
update public.event_exceptions set escort_member_id = null, escort_from_series = true
where event_id = 'd1220000-0000-4000-8000-000000000001' and occurrence_date = pg_temp.m(2);

-- ---------------------------------------------------------------------------
-- CA-14, CA-13: removed occurrences and refused days
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.delete_event_occurrence('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'this') $$,
  'CA-14: Marco removes M2'
);
select results_eq(
  $$ select occurrence_date, member_id from public.list_event_rides('d1220000-0000-4000-8000-000000000001',
       current_setting('test.d')::date, 4) where leg = 'escort' $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(3), 'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(4), 'a1000000-0000-4000-8000-000000000001'::uuid),
            (pg_temp.m(5), 'a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-14: M2 removed, M3 is still Laura: the turn does not slip'
);
select throws_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(3) + 1, 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  '22023', null, 'CA-13: a day without an occurrence is refused (22023)'
);
select throws_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(2), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  '22023', null, 'CA-13: a removed occurrence is refused (22023)'
);
select throws_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(1) - 7, 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  '22023', null, 'CA-13: a past day is refused (22023)'
);
select throws_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(3), 'escort',
       'a1000000-0000-4000-8000-000000000002', true) $$,
  '22023', null, 'CA-13: a person and «Chi è libero» together are refused (22023)'
);
select throws_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(3), 'escort', null, false) $$,
  '22023', null, 'R6: neither a person nor «Chi è libero» is refused (22023)'
);
select throws_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(3), 'escort',
       'a1000000-0000-4000-8000-000000000003', false) $$,
  '22023', null, 'R6: Sofia (a child) for one time is refused (22023)'
);
reset role;
select is(
  (select count(*)::integer from public.event_exceptions x
   where x.event_id = 'd1220000-0000-4000-8000-000000000001' and not x.is_cancelled),
  0,
  'CA-13: nothing changed'
);

-- ---------------------------------------------------------------------------
-- CA-15: saving again starts again
-- ---------------------------------------------------------------------------
-- The rotation as if it had been saved a week before M1 (prepared by the owner).
update public.event_ride_rotations set starts_on = pg_temp.m(1) - 7
where event_id = 'd1220000-0000-4000-8000-000000000001' and leg = 'escort';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  (select member_id from public.list_event_rides('d1220000-0000-4000-8000-000000000001', pg_temp.m(1), 1)
   where leg = 'escort'),
  'a1000000-0000-4000-8000-000000000001'::uuid,
  'CA-15: counted from the week before, M1 would be Marco''s'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'CA-15: Marco saves Marco, Laura'
);
select results_eq(
  $$ select occurrence_date, member_id from public.list_event_rides('d1220000-0000-4000-8000-000000000001',
       current_setting('test.d')::date, 2) where leg = 'escort' $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-000000000001'::uuid),
            (pg_temp.m(3), 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-15: the first occurrence from the day of the saving on goes to Marco, the first person'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'Marco saves Laura, Marco again'
);

-- ---------------------------------------------------------------------------
-- CA-26, CA-27, CA-28: list_rides
-- ---------------------------------------------------------------------------
select set_config('test.monday', (pg_temp.m(1) - 2)::text, true);
select results_eq(
  $$ select l.leg, l.ride_at, l.title, l.child_member_ids, l.member_id, l.undecided, l.mode, l.is_once
     from public.list_rides(current_setting('test.monday')::date, current_setting('test.monday')::date + 6) l
     where l.event_id = 'd1220000-0000-4000-8000-000000000001' $$,
  $$ values ('escort'::public.ride_leg, pg_temp.at(pg_temp.m(1), '16:40'), 'Nuoto Sofia'::text,
             array['a1000000-0000-4000-8000-000000000003']::uuid[], 'a1000000-0000-4000-8000-000000000002'::uuid,
             false, 'rotation'::public.ride_mode, false),
            ('pickup'::public.ride_leg, pg_temp.at(pg_temp.m(1), '18:30'), 'Nuoto Sofia'::text,
             array['a1000000-0000-4000-8000-000000000003']::uuid[], 'a1000000-0000-4000-8000-000000000001'::uuid,
             false, 'same_person'::public.ride_mode, false) $$,
  'CA-26: the week of M1: Laura takes at 16:40 (20 minutes before), Marco picks up at 18:30, Sofia'
);
select is_empty(
  $$ select 1 from public.list_rides(current_setting('test.monday')::date, current_setting('test.monday')::date + 6) l
     where l.event_id in ('d1220000-0000-4000-8000-000000000002', 'd1220000-0000-4000-8000-000000000003') $$,
  'CA-26: an event without ways set does not appear'
);
select ok(
  (select bool_and(l.ride_at <= x.ride_at) from (
     select l.ride_at, lead(l.ride_at) over (order by l.ride_at, l.title) as next_at
     from public.list_rides(current_setting('test.monday')::date, current_setting('test.monday')::date + 6) l
   ) l cross join lateral (select coalesce(l.next_at, l.ride_at) as ride_at) x),
  'CA-26: the rows come in the order of the time'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'pickup', 'each_time', array[]::uuid[]) $$,
  'Marco: «Si decide ogni volta» on «Lo riprende»'
);
select results_eq(
  $$ select l.member_id, l.undecided, l.mode
     from public.list_rides(current_setting('test.monday')::date, current_setting('test.monday')::date + 6) l
     where l.event_id = 'd1220000-0000-4000-8000-000000000001' and l.leg = 'pickup' $$,
  $$ values (null::uuid, true, 'each_time'::public.ride_mode) $$,
  'CA-27: a pickup «Da decidere» appears with member_id null'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'pickup', 'same_person',
       array['a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'Marco picks up again, always'
);
select is_empty(
  $$ select 1 from public.list_rides(current_setting('test.monday')::date, current_setting('test.monday')::date + 6) l
     where l.event_id = 'd1220000-0000-4000-8000-000000000009' $$,
  'CA-27: an «Occupato» of Laura does not appear for Marco'
);
select is_empty(
  $$ select 1 from public.list_rides(pg_temp.m(1) - 70, pg_temp.m(1) - 64) $$,
  'CA-28: a week without rides: 0 rows, no error'
);
select throws_ok(
  $$ select * from public.list_rides(current_setting('test.d')::date, current_setting('test.d')::date + 42) $$,
  '22023', null, 'CA-28: 43 days are refused (22023)'
);
select lives_ok(
  $$ select * from public.list_rides(current_setting('test.d')::date, current_setting('test.d')::date + 41) $$,
  'CA-28: 42 days work'
);
select throws_ok(
  $$ select * from public.list_rides(null, current_setting('test.d')::date) $$,
  '22023', null, 'CA-28: a missing start is refused (22023)'
);
select throws_ok(
  $$ select * from public.list_rides(current_setting('test.d')::date, null) $$,
  '22023', null, 'CA-28: a missing end is refused (22023)'
);
select throws_ok(
  $$ select * from public.list_rides(current_setting('test.d')::date + 1, current_setting('test.d')::date) $$,
  '22023', null, 'CA-28: an inverted period is refused (22023)'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select is(
  (select count(*)::integer
   from public.list_rides(current_setting('test.monday')::date, current_setting('test.monday')::date + 6) l
   where l.event_id = 'd1220000-0000-4000-8000-000000000009'),
  1,
  'CA-27: Laura sees her own «Occupato» ride'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-25: «Solo io» of Laura with a rotation
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  (select count(*)::integer from public.events e where e.id = 'd1220000-0000-4000-8000-000000000008'),
  0,
  'CA-25: before the rotation Marco does not read Laura''s «Solo io»'
);
select throws_ok(
  $$ select * from public.list_event_rides('d1220000-0000-4000-8000-000000000008', current_setting('test.d')::date, 2) $$,
  '42501', null, 'CA-25: nor its rides (42501)'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000008', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'CA-25: Laura (the author) saves Laura, Marco on her «Solo io»'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select results_eq(
  $$ select e.title from public.events e where e.id = 'd1220000-0000-4000-8000-000000000008' $$,
  $$ values ('Visita'::text) $$,
  'CA-25: Marco, in the rotation, reads it in full'
);
select is(
  (select c.is_masked
   from public.list_calendar_events(pg_temp.at(pg_temp.m(2), '00:00'), pg_temp.at(pg_temp.m(3), '00:00')) c
   where c.author_member_id = 'a1000000-0000-4000-8000-000000000002' and c.starts_at = pg_temp.at(pg_temp.m(2), '09:00')),
  false,
  'CA-25: also in the calendar, on an occurrence that is not his'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000008', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001',
             'a1000000-0000-4000-8000-00000000000a']::uuid[]) $$,
  '42501', null, 'CA-25: Marco adding Nonna Anna is refused (42501)'
);
select throws_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000008', pg_temp.m(2), 'escort',
       'a1000000-0000-4000-8000-00000000000a', false) $$,
  '42501', null, 'CA-25: nor for one time (42501)'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000008', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'CA-25: Marco may reorder the people already there'
);
reset role;

-- Laura takes Marco out of her «Solo io»: his time chosen only for him goes back to the series.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000008', pg_temp.m(3), 'escort',
       'a1000000-0000-4000-8000-000000000001', false) $$,
  'Laura chooses Marco for M3 of her «Solo io»'
);
reset role;
select is(
  (select count(*)::integer from public.notifications n
   where n.kind = 'ride_assigned' and n.event_id = 'd1220000-0000-4000-8000-000000000008'
     and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'),
  1,
  'Marco gets a ride_assigned for it'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000008', 'escort', 'same_person',
       array['a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'Laura takes Marco out: «Sempre la stessa persona» Laura'
);
reset role;
select results_eq(
  $$ select x.escort_member_id, x.escort_from_series from public.event_exceptions x
     where x.event_id = 'd1220000-0000-4000-8000-000000000008' and x.occurrence_date = pg_temp.m(3) $$,
  $$ values (null::uuid, true) $$,
  'the time of M3 given to Marco follows the series again (he no longer sees the event)'
);
select is(
  (select count(*)::integer from public.notifications n
   where n.kind = 'ride_assigned' and n.event_id = 'd1220000-0000-4000-8000-000000000008'),
  0,
  'his unread ride_assigned of the «Solo io» is gone'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  (select count(*)::integer from public.events e where e.id = 'd1220000-0000-4000-8000-000000000008'),
  0,
  'Marco no longer reads Laura''s «Solo io»'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000008', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'Laura puts Marco back in the rotation of her «Solo io»'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-16, CA-17: the repetition changes
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000003', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'Judo: Laura, Marco'
);
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000003', pg_temp.m(2), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'Judo: Laura on M2 (so the turn has moved on once)'
);
-- Move the whole series to Monday (from its first occurrence).
select lives_ok(
  $$ select * from public.update_event(
       p_event_id => 'd1220000-0000-4000-8000-000000000003', p_day => null, p_title => 'Judo',
       p_starts_at => pg_temp.at(pg_temp.m(1) + 5, '15:00'), p_ends_at => pg_temp.at(pg_temp.m(1) + 5, '16:00'),
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => null,
       p_escort_member_id => null, p_recurrence => 'weekly', p_recurrence_weekdays => array[1]::smallint[],
       p_recurrence_until => null, p_notes => null) $$,
  'CA-16: Judo moves to Monday'
);
select set_config(
  'test.first_monday',
  (current_setting('test.d')::date + ((1 - extract(isodow from current_setting('test.d')::date)::integer + 7) % 7))::text,
  true
);
reset role;
select results_eq(
  $$ select r.starts_on from public.event_ride_rotations r where r.event_id = 'd1220000-0000-4000-8000-000000000003' $$,
  $$ select (s.occurrence_start at time zone 'Europe/Rome')::date
     from public.events e
     cross join lateral private.event_occurrence_starts(e.starts_at, e.recurrence, e.recurrence_weekdays,
       e.recurrence_until, current_setting('test.d')::date::timestamp at time zone 'Europe/Rome',
       (current_setting('test.d')::date + 60)::timestamp at time zone 'Europe/Rome') s (occurrence_start)
     where e.id = 'd1220000-0000-4000-8000-000000000003'
       and (s.occurrence_start at time zone 'Europe/Rome')::date >= current_setting('test.d')::date
     order by 1 limit 1 $$,
  'CA-16: the rotation starts again from the first Monday with an occurrence from today on'
);
select is(
  (select r.member_id
   from private.event_ride_on('d1220000-0000-4000-8000-000000000003',
     (select r2.starts_on from public.event_ride_rotations r2 where r2.event_id = 'd1220000-0000-4000-8000-000000000003'),
     'escort') r),
  'a1000000-0000-4000-8000-000000000002'::uuid,
  'CA-16: with the first person (Laura)'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select * from public.update_event(
       p_event_id => 'd1220000-0000-4000-8000-000000000003', p_day => null, p_title => 'Judo',
       p_starts_at => pg_temp.at(pg_temp.m(1) + 5, '15:00'), p_ends_at => pg_temp.at(pg_temp.m(1) + 5, '16:00'),
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => null,
       p_escort_member_id => null, p_recurrence => 'none', p_recurrence_weekdays => null,
       p_recurrence_until => null, p_notes => null) $$,
  'CA-17: Judo does not repeat any more'
);
reset role;
select is(
  (select count(*)::integer from public.event_ride_rotations r where r.event_id = 'd1220000-0000-4000-8000-000000000003'),
  0,
  'CA-17: the rotation is gone'
);
select is(
  (select count(*)::integer from public.event_ride_rotation_members r where r.event_id = 'd1220000-0000-4000-8000-000000000003'),
  0,
  'CA-17: its people too'
);
select results_eq(
  $$ select e.escort_member_id, e.escort_undecided from public.events e where e.id = 'd1220000-0000-4000-8000-000000000003' $$,
  $$ values (null::uuid, true) $$,
  'CA-17: «Lo porta» becomes «Si decide ogni volta»'
);

-- ---------------------------------------------------------------------------
-- CA-18, CA-19: update_event on a series with a rotation
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000004', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'Calcio: Laura, Marco'
);
select lives_ok(
  $$ select * from public.update_event(
       p_event_id => 'd1220000-0000-4000-8000-000000000004', p_day => null, p_title => 'Calcio di Sofia',
       p_starts_at => pg_temp.at(pg_temp.m(1), '10:00'), p_ends_at => pg_temp.at(pg_temp.m(1), '11:00'),
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => null,
       p_escort_member_id => null, p_recurrence => 'weekly', p_recurrence_weekdays => array[3]::smallint[],
       p_recurrence_until => null, p_notes => null) $$,
  'CA-18: update_event with «Lo porta» null'
);
reset role;
select results_eq(
  $$ select r.starts_on, (select count(*)::integer from public.event_ride_rotation_members m where m.event_id = r.event_id)
     from public.event_ride_rotations r where r.event_id = 'd1220000-0000-4000-8000-000000000004' $$,
  $$ values (pg_temp.m(1), 2) $$,
  'CA-18: with «Lo porta» null the rotation stays as it was'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
-- Decision 8: an unread ride_assigned of a time of the new part follows it.
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000004', pg_temp.m(5), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'decision 8: Marco chooses Laura for M5 of Calcio (she gets a ride_assigned)'
);
select set_config(
  'test.split',
  (select u.id::text from public.update_event(
     p_event_id => 'd1220000-0000-4000-8000-000000000004', p_day => pg_temp.m(3), p_title => 'Calcio di Sofia',
     p_starts_at => pg_temp.at(pg_temp.m(3), '10:30'), p_ends_at => pg_temp.at(pg_temp.m(3), '11:30'),
     p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => null,
     p_escort_member_id => null, p_recurrence => 'weekly', p_recurrence_weekdays => array[3]::smallint[],
     p_recurrence_until => null, p_notes => null) u),
  true
);
select results_eq(
  $$ select occurrence_date, member_id from public.list_event_rides(current_setting('test.split')::uuid, pg_temp.m(3), 2)
     where leg = 'escort' $$,
  $$ values (pg_temp.m(3), 'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(4), 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-19: «Tutti i prossimi» from M3: the new part has M3 Laura, M4 Marco'
);
select results_eq(
  $$ select occurrence_date, member_id from public.list_event_rides('d1220000-0000-4000-8000-000000000004',
       current_setting('test.d')::date, 4) where leg = 'escort' $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-000000000002'::uuid),
            (pg_temp.m(2), 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-19: the old part has M1 Laura, M2 Marco'
);
reset role;
select results_eq(
  $$ select n.event_id, n.read_at is null from public.notifications n
     where n.kind = 'ride_assigned' and n.occurrence_date = pg_temp.m(5)
       and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  $$ values (current_setting('test.split')::uuid, true) $$,
  'decision 8: the unread ride_assigned of M5 moved to the new part'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select is(
  (select count(*)::integer from public.notifications n
   where n.kind = 'ride_assigned' and n.event_id = current_setting('test.split')::uuid
     and n.occurrence_date = pg_temp.m(5)),
  1,
  'decision 8: Laura still reads it'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select * from public.update_event(
       p_event_id => current_setting('test.split')::uuid, p_day => null, p_title => 'Calcio di Sofia',
       p_starts_at => pg_temp.at(pg_temp.m(3), '10:30'), p_ends_at => pg_temp.at(pg_temp.m(3), '11:30'),
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => null,
       p_escort_member_id => 'a1000000-0000-4000-8000-000000000001', p_recurrence => 'weekly',
       p_recurrence_weekdays => array[3]::smallint[], p_recurrence_until => null, p_notes => null) $$,
  'CA-18: update_event with «Lo porta» Marco on the new part'
);
reset role;
select is(
  (select count(*)::integer from public.event_ride_rotations r where r.event_id = current_setting('test.split')::uuid),
  0,
  'CA-18: with a person written, the rotation of «Lo porta» is gone'
);
select is(
  (select e.escort_member_id from public.events e where e.id = current_setting('test.split')::uuid),
  'a1000000-0000-4000-8000-000000000001'::uuid,
  'CA-18: Marco always'
);

-- ---------------------------------------------------------------------------
-- CA-34: nothing goes to the linked calendars
-- ---------------------------------------------------------------------------
select set_config('test.outbox', (select count(*)::text from public.calendar_outbox), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('b1220000-0000-4000-8000-000000000002', 'escort', 'rotation',
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'CA-34: Giulia saves a rotation on an event sent to Paolo''s calendar'
);
select lives_ok(
  $$ select public.set_occurrence_ride('b1220000-0000-4000-8000-000000000002', pg_temp.m(1), 'escort',
       'b1000000-0000-4000-8000-000000000002', false) $$,
  'CA-34: and Paolo for M1 only'
);
select lives_ok(
  $$ select public.reset_occurrence_ride('b1220000-0000-4000-8000-000000000002', pg_temp.m(1), 'escort') $$,
  'CA-34: and undoes it'
);
reset role;
select is(
  (select count(*)::text from public.calendar_outbox),
  current_setting('test.outbox'),
  'CA-34: calendar_outbox has no new rows'
);

-- ---------------------------------------------------------------------------
-- CA-29: Casa Bianchi sees nothing of Casa D'Angelo
-- ---------------------------------------------------------------------------
-- A ride_assigned of Casa D'Angelo, to check that B never reads it.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(3), 'escort',
       'a1000000-0000-4000-8000-000000000002', false) $$,
  'Marco chooses Laura for M3'
);
select is(
  (select count(*)::integer from public.event_ride_rotations),
  4,
  'Marco reads the rotations of his household (Nuoto, Musica, Calcio, Visita)'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  (select count(*)::integer from public.event_ride_rotations r where r.household_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-29: Giulia reads 0 rotations of Casa D''Angelo'
);
select is(
  (select count(*)::integer from public.event_ride_rotation_members r where r.household_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-29: nor their people'
);
select is(
  (select count(*)::integer from public.event_ride_rotations),
  1,
  'CA-29: Giulia reads only the rotation of her household'
);
select is_empty(
  $$ select 1 from public.list_rides(current_setting('test.monday')::date, current_setting('test.monday')::date + 6) l
     where l.event_id::text like 'd122%' $$,
  'CA-29: list_rides of Giulia has no row of Casa D''Angelo'
);
select is(
  (select count(*)::integer from public.notifications n where n.household_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-29: Giulia reads no notification of Casa D''Angelo'
);
select throws_ok(
  $$ select * from public.list_event_rides('d1220000-0000-4000-8000-000000000001', current_setting('test.d')::date, 2) $$,
  '42501', null, 'CA-29: list_event_rides of the swim of A: 42501'
);
select throws_ok(
  $$ select * from public.preview_ride_rotation('d1220000-0000-4000-8000-000000000001', 'escort',
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[], 2) $$,
  '42501', null, 'CA-29: preview_ride_rotation of the swim of A: 42501'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'rotation',
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '42501', null, 'CA-29: set_event_ride on the swim of A: 42501'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'each_time', array[]::uuid[]) $$,
  '42501', null, 'CA-29: also without people: 42501'
);
select throws_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(4), 'escort', null, true) $$,
  '42501', null, 'CA-29: set_occurrence_ride on the swim of A: 42501'
);
select throws_ok(
  $$ select public.reset_occurrence_ride('d1220000-0000-4000-8000-000000000001', pg_temp.m(3), 'escort') $$,
  '42501', null, 'CA-29: reset_occurrence_ride on the swim of A: 42501'
);
select throws_ok(
  $$ update public.event_ride_rotations set starts_on = starts_on
     where household_id = '11111111-1111-4111-8111-111111111111' $$,
  '42501', null, 'CA-29: Giulia updates no rotation of Casa D''Angelo (42501)'
);
reset role;
select results_eq(
  $$ select count(*)::integer from public.notifications n
     join public.household_members r on r.id = n.recipient_member_id
     where n.kind = 'ride_assigned' and n.household_id = '11111111-1111-4111-8111-111111111111'
       and r.household_id <> n.household_id $$,
  $$ values (0) $$,
  'CA-29: no ride_assigned of A reaches anybody else'
);
select results_eq(
  $$ select distinct n.recipient_member_id from public.notifications n where n.kind = 'ride_assigned' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-29: the ride_assigned are Laura''s only (Paolo''s was undone)'
);
select results_eq(
  $$ select r.member_id, r.is_once
     from private.event_ride_on('d1220000-0000-4000-8000-000000000001', pg_temp.m(3), 'escort') r $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, true) $$,
  'CA-29: nothing of A changed'
);

-- ---------------------------------------------------------------------------
-- CA-30: anon and the direct writes
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
set local request.method to 'POST';
select throws_ok($$ select * from public.event_ride_rotations $$, '42501', null, 'CA-30: anon does not read the rotations');
select throws_ok($$ select * from public.event_ride_rotation_members $$, '42501', null, 'CA-30: nor their people');
select throws_ok(
  $$ select * from public.list_rides(current_setting('test.d')::date, current_setting('test.d')::date + 6) $$,
  '42501', null, 'CA-30: anon does not execute list_rides'
);
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'each_time', array[]::uuid[]) $$,
  '42501', null, 'CA-30: nor set_event_ride'
);
select throws_ok(
  $$ select * from public.list_event_rides('d1220000-0000-4000-8000-000000000001', current_setting('test.d')::date, 2) $$,
  '42501', null, 'CA-30: nor list_event_rides'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select throws_ok(
  $$ insert into public.event_ride_rotations (event_id, household_id, leg, starts_on)
     values ('d1220000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111', 'escort',
             current_setting('test.d')::date) $$,
  '42501', null, 'CA-30: a direct insert of a rotation is refused (42501)'
);
select throws_ok(
  $$ insert into public.event_ride_rotation_members (event_id, leg, household_id, position, member_id)
     values ('d1220000-0000-4000-8000-000000000001', 'pickup', '11111111-1111-4111-8111-111111111111', 0,
             'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'CA-30: a direct insert of a person is refused (42501)'
);
select throws_ok(
  $$ update public.event_ride_rotations set starts_on = starts_on + 7 $$,
  '42501', null, 'CA-30: a direct update is refused (42501)'
);
select throws_ok(
  $$ update public.event_ride_rotation_members set position = position $$,
  '42501', null, 'CA-30: a direct update of the people is refused (42501)'
);
select throws_ok(
  $$ delete from public.event_ride_rotations $$,
  '42501', null, 'CA-30: a direct delete is refused (42501)'
);
select throws_ok(
  $$ delete from public.event_ride_rotation_members $$,
  '42501', null, 'CA-30: a direct delete of the people is refused (42501)'
);

-- ---------------------------------------------------------------------------
-- CA-31: «use POST» before reading anything
-- ---------------------------------------------------------------------------
set local request.method to 'GET';
select throws_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000001', 'escort', 'each_time', array[]::uuid[]) $$,
  'P0001', 'use POST', 'CA-31: set_event_ride with GET: P0001'
);
select throws_ok(
  $$ select public.set_occurrence_ride(null, null, null, null, null) $$,
  'P0001', 'use POST', 'CA-31: set_occurrence_ride with GET: P0001 before any check'
);
select throws_ok(
  $$ select public.reset_occurrence_ride(null, null, null) $$,
  'P0001', 'use POST', 'CA-31: reset_occurrence_ride with GET: P0001 before any check'
);
set local request.method to 'PATCH';
select throws_ok(
  $$ select public.set_event_ride(null, null, null, null) $$,
  'P0001', 'use POST', 'CA-31: also with any method other than POST'
);
set local request.method to 'POST';
reset role;

-- ---------------------------------------------------------------------------
-- CA-32: the engine by formula equals the count of the occurrences
-- ---------------------------------------------------------------------------
-- For each rule: every day with an occurrence in 3 years (4 for the yearly one); the index of
-- each from the 40th one (negative before) must equal its rank minus the rank of the 40th.
select is_empty(
  $$ with rules (name, starts_at, recurrence, weekdays) as (
       values
         ('daily', pg_temp.at(current_setting('test.d')::date, '08:00'), 'daily'::public.event_recurrence, null::smallint[]),
         ('weekly', pg_temp.at(pg_temp.m(1), '08:00'), 'weekly', array[1, 3, 5]::smallint[]),
         ('weekly sunday', pg_temp.at(pg_temp.m(1) + 4, '08:00'), 'weekly', array[7]::smallint[]),
         ('biweekly', pg_temp.at(pg_temp.m(1), '08:00'), 'biweekly', array[2, 3, 6]::smallint[]),
         ('monthly 15', pg_temp.at(make_date(extract(year from now())::integer, 1, 15), '08:00'), 'monthly', null),
         ('monthly 31', pg_temp.at(make_date(extract(year from now())::integer, 1, 31), '08:00'), 'monthly', null),
         ('yearly', pg_temp.at(make_date(extract(year from now())::integer, 3, 10), '08:00'), 'yearly', null),
         ('yearly 29 feb', pg_temp.at(date '2028-02-29', '08:00'), 'yearly', null)
     ),
     days as (
       select r.name, r.starts_at, r.recurrence, r.weekdays,
              (s.occurrence_start at time zone 'Europe/Rome')::date as day,
              row_number() over (partition by r.name order by s.occurrence_start) as rank
       from rules r
       cross join lateral private.event_occurrence_starts(
         r.starts_at, r.recurrence, r.weekdays, null, r.starts_at,
         r.starts_at + case when r.name like 'yearly%' then interval '13 years' else interval '3 years' end
       ) s (occurrence_start)
     ),
     anchor as (
       select d.name, d.day as starts_on, d.rank as anchor_rank
       from days d
       where d.rank = least(40, (select max(x.rank) from days x where x.name = d.name) / 2)
     )
     select d.name, d.day
     from days d
     join anchor a on a.name = d.name
     where private.ride_rotation_index(d.starts_at, d.recurrence, d.weekdays, a.starts_on, d.day)
           is distinct from (d.rank - a.anchor_rank)::integer $$,
  'CA-32: on 3 years of daily, weekly, fortnightly, monthly (also on the 31st) and yearly repetitions the index equals the count'
);
select results_eq(
  $$ select private.rotation_turn(array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
                                       'a1000000-0000-4000-8000-00000000000a']::uuid[], i)
     from unnest(array[0, 1, 2, 3, -1, -2, -3, -4, 7]) as i $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid), ('a1000000-0000-4000-8000-000000000002'::uuid),
            ('a1000000-0000-4000-8000-00000000000a'::uuid), ('a1000000-0000-4000-8000-000000000001'::uuid),
            ('a1000000-0000-4000-8000-00000000000a'::uuid), ('a1000000-0000-4000-8000-000000000002'::uuid),
            ('a1000000-0000-4000-8000-000000000001'::uuid), ('a1000000-0000-4000-8000-00000000000a'::uuid),
            ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'R3: rotation_turn takes the index modulo the number of people, also negative'
);
select is(
  private.recurrence_days_between(pg_temp.at(pg_temp.m(1), '08:00'), 'weekly', array[3]::smallint[], pg_temp.m(3), pg_temp.m(1)),
  0,
  'R3: an empty or inverted interval counts 0'
);

-- ---------------------------------------------------------------------------
-- R3: «Cambio d'orario» reaches who takes the child that time
-- ---------------------------------------------------------------------------
-- «Teatro», every Wednesday 19:00–20:00, «Tutto il Nest» (prepared by the owner).
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence,
                           recurrence_weekdays)
values ('d1220000-0000-4000-8000-000000000010', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'Teatro',
        pg_temp.at(pg_temp.m(1), '19:00'), pg_temp.at(pg_temp.m(1), '20:00'), 'household', 'weekly', '{3}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000010', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'Teatro: Laura, Marco (M1 Laura, M2 Marco, M3 Laura)'
);
select lives_ok(
  $$ select public.update_event_occurrence('d1220000-0000-4000-8000-000000000010', pg_temp.m(3), 'Teatro',
       pg_temp.at(pg_temp.m(3), '19:30'), pg_temp.at(pg_temp.m(3), '20:30'), null,
       'a1000000-0000-4000-8000-000000000002', null, null, false, false) $$,
  'Marco moves M3 of Teatro to 19:30'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id, n.occurrence_date from public.notifications n
     where n.kind = 'event_time_changed' and n.event_id = 'd1220000-0000-4000-8000-000000000010' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, pg_temp.m(3)) $$,
  'R3: the change of M3 reaches Laura, who takes the child that time by the turn'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select * from public.update_event(
       p_event_id => 'd1220000-0000-4000-8000-000000000010', p_day => null, p_title => 'Teatro',
       p_starts_at => pg_temp.at(pg_temp.m(1), '19:15'), p_ends_at => pg_temp.at(pg_temp.m(1), '20:15'),
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => null,
       p_escort_member_id => null, p_recurrence => 'weekly', p_recurrence_weekdays => array[3]::smallint[],
       p_recurrence_until => null, p_notes => null) $$,
  'Marco moves the whole Teatro to 19:15'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'event_time_changed' and n.event_id = 'd1220000-0000-4000-8000-000000000010'
       and n.occurrence_date is null $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'R3: the change of the series reaches Laura, who is in its rotation'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select ok(
  (select count(*)::integer from public.notifications n
   where n.kind = 'event_time_changed' and n.event_id = 'd1220000-0000-4000-8000-000000000010') >= 2,
  'R3: Laura reads both changes'
);
reset role;

-- ---------------------------------------------------------------------------
-- «Metti in calendario»: a continued series keeps its rotation
-- ---------------------------------------------------------------------------
-- «Y» is the school year after the next one, so that Y − 1 and Y are both in the future
-- (LEZIONI). The official calendars are inserted by the database owner.
select set_config('test.y', (private.school_year_of((now() at time zone 'Europe/Rome')::date) + 2)::text, true);
select set_config('test.prev_start', make_date(current_setting('test.y')::integer - 1, 9, 13)::text, true);
select set_config('test.y_start', make_date(current_setting('test.y')::integer, 9, 14)::text, true);
insert into public.school_calendar_years (region, school_year, starts_on, ends_on, source_url)
values
  ('lombardia', current_setting('test.y')::smallint - 1, current_setting('test.prev_start')::date,
   make_date(current_setting('test.y')::integer, 6, 9), 'https://www.regione.example/lombardia-prima'),
  ('lombardia', current_setting('test.y')::smallint, current_setting('test.y_start')::date,
   make_date(current_setting('test.y')::integer + 1, 6, 10), 'https://www.regione.example/lombardia');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000003']::uuid[], 'lombardia') $$,
  'Sofia goes to school in Lombardia'
);
select lives_ok(
  $$ select set_config('test.dance', public.create_event(
       p_title => 'Danza',
       p_starts_at => ((current_setting('test.prev_start')::date + 17 + time '17:00') at time zone 'Europe/Rome'),
       p_ends_at => ((current_setting('test.prev_start')::date + 17 + time '18:00') at time zone 'Europe/Rome'),
       p_visibility => 'household', p_member_ids => array['a1000000-0000-4000-8000-000000000003']::uuid[],
       p_recurrence => 'weekly',
       p_recurrence_weekdays => array[extract(isodow from current_setting('test.prev_start')::date + 17)]::smallint[],
       p_until_school_end => true)::text, true) $$,
  'Marco creates «Danza» of Sofia in the previous school year, «Fino a: Fine della scuola»'
);
select lives_ok(
  $$ select public.set_event_ride(current_setting('test.dance')::uuid, 'pickup', 'rotation',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'Danza: «Lo riprende» Marco, Laura'
);
reset role;
-- «Lo porta» of Danza is Laura, what a rotation left (written by the owner, as the trigger of
-- the members leaving does).
update public.events set escort_member_id = 'a1000000-0000-4000-8000-000000000002', escort_after_rotation = true
where id = current_setting('test.dance')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.apply_typical_week(current_setting('test.y')::integer, array[current_setting('test.dance')::uuid]) $$,
  '«Metti in calendario» of Y continues Danza'
);
select set_config('test.dance_y', (select e.id::text from public.events e
                                    where e.copied_from_event_id = current_setting('test.dance')::uuid), true);
select is(
  pg_temp.people(current_setting('test.dance_y')::uuid, current_setting('test.y_start')::date, 3, 'pickup'),
  array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
        'a1000000-0000-4000-8000-000000000001']::uuid[],
  'the new series has the same rotation: Marco, Laura, Marco from its first time'
);
reset role;
select results_eq(
  $$ select r.leg, r.starts_on = (e.starts_at at time zone 'Europe/Rome')::date,
            array(select m.member_id from public.event_ride_rotation_members m
                  where m.event_id = r.event_id and m.leg = r.leg order by m.position)
     from public.event_ride_rotations r
     join public.events e on e.id = r.event_id
     where r.event_id = current_setting('test.dance_y')::uuid $$,
  $$ values ('pickup'::public.ride_leg, true,
             array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  'only «Lo riprende» has a rotation, counted from the first time of the new series, in the same order'
);
select is(
  (select count(*)::integer from public.event_ride_rotations r where r.event_id = current_setting('test.dance')::uuid),
  1,
  'the old series keeps its rotation'
);
select results_eq(
  $$ select e.escort_member_id, e.escort_after_rotation, e.pickup_member_id, e.pickup_after_rotation
     from public.events e where e.id = current_setting('test.dance_y')::uuid $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, true, null::uuid, false) $$,
  'CA-20 on the new series: «Lo porta» Laura is still what a rotation left'
);

-- ---------------------------------------------------------------------------
-- CA-21, CA-20, CA-33: members leaving
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000007', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-00000000000b', 'a1000000-0000-4000-8000-00000000000c',
             'a1000000-0000-4000-8000-00000000000d']::uuid[]) $$,
  'Pianoforte: Zio Piero, Zia Rita, Nonno Gino'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000006', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-00000000000a', 'a1000000-0000-4000-8000-00000000000e']::uuid[]) $$,
  'Musica: Nonna Anna, Tata Bea'
);
select lives_ok(
  $$ select public.set_event_ride('d1220000-0000-4000-8000-000000000005', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  'Inglese: Laura, Marco'
);
select lives_ok(
  $$ select public.set_occurrence_ride('d1220000-0000-4000-8000-000000000005', current_setting('test.f1')::date + 7,
       'escort', 'a1000000-0000-4000-8000-000000000002', false) $$,
  'Inglese: Laura for the second Friday only (she gets a ride_assigned)'
);
reset role;

-- The second of three leaves (removed by the owner, as «Togli» would do).
update public.event_ride_rotations set starts_on = pg_temp.m(1) - 7
where event_id = 'd1220000-0000-4000-8000-000000000007';
delete from public.household_members where id = 'a1000000-0000-4000-8000-00000000000c';
select results_eq(
  $$ select m.position, m.member_id from public.event_ride_rotation_members m
     where m.event_id = 'd1220000-0000-4000-8000-000000000007' order by m.position $$,
  $$ values (0::smallint, 'a1000000-0000-4000-8000-00000000000b'::uuid),
            (1::smallint, 'a1000000-0000-4000-8000-00000000000d'::uuid) $$,
  'CA-21: the second of three leaves: positions 0 and 1'
);
select results_eq(
  $$ select x.starts_on, r.member_id
     from public.event_ride_rotations x
     cross join lateral private.event_ride_on(x.event_id, x.starts_on, 'escort') r
     where x.event_id = 'd1220000-0000-4000-8000-000000000007' $$,
  $$ values (pg_temp.m(1), 'a1000000-0000-4000-8000-00000000000b'::uuid) $$,
  'CA-21: the next time goes to the first one'
);

-- Nonna Anna leaves Musica [Nonna Anna, Tata Bea], then Tata Bea leaves too.
delete from public.household_members where id = 'a1000000-0000-4000-8000-00000000000a';
select results_eq(
  $$ select e.escort_member_id, e.escort_undecided,
            (select count(*)::integer from public.event_ride_rotations r where r.event_id = e.id)
     from public.events e where e.id = 'd1220000-0000-4000-8000-000000000006' $$,
  $$ values ('a1000000-0000-4000-8000-00000000000e'::uuid, false, 0) $$,
  'CA-20: one person left: «Sempre la stessa persona» Tata Bea, no rotation'
);
select is(
  (select e.escort_after_rotation from public.events e where e.id = 'd1220000-0000-4000-8000-000000000006'),
  true,
  'CA-20: the event remembers that Tata Bea is what the rotation left'
);
delete from public.household_members where id = 'a1000000-0000-4000-8000-00000000000e';
select results_eq(
  $$ select e.escort_member_id, e.escort_undecided, e.escort_after_rotation
     from public.events e where e.id = 'd1220000-0000-4000-8000-000000000006' $$,
  $$ values (null::uuid, true, false) $$,
  'CA-20: Tata Bea, the last of the rotation, leaves too: «Si decide ogni volta»'
);

-- Laura deletes her account: she leaves Inglese [Laura, Marco].
select is(
  (select count(*)::integer from public.notifications n
   where n.kind = 'ride_assigned' and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000002'
     and n.event_id in ('d1220000-0000-4000-8000-000000000001', 'd1220000-0000-4000-8000-000000000005')),
  2,
  'before: Laura has two unread ride_assigned (swim M3, Inglese)'
);
delete from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000002';
select results_eq(
  $$ select e.escort_member_id, e.escort_undecided,
            (select count(*)::integer from public.event_ride_rotations r where r.event_id = e.id)
     from public.events e where e.id = 'd1220000-0000-4000-8000-000000000005' $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, false, 0) $$,
  'CA-33: Laura leaves: Inglese is always Marco'
);
select is(
  (select e.escort_after_rotation from public.events e where e.id = 'd1220000-0000-4000-8000-000000000005'),
  true,
  'CA-20: Marco is what the rotation of Inglese left'
);
-- Inglese changed by hand afterwards (by the owner, as the form of the event would): the way
-- is no longer what the rotation left.
update public.events set escort_member_id = 'a1000000-0000-4000-8000-00000000000b'
where id = 'd1220000-0000-4000-8000-000000000005';
select results_eq(
  $$ select e.escort_member_id, e.escort_after_rotation from public.events e
     where e.id = 'd1220000-0000-4000-8000-000000000005' $$,
  $$ values ('a1000000-0000-4000-8000-00000000000b'::uuid, false) $$,
  'CA-20: another person chosen for the way: it no longer counts as left by the rotation'
);
select is(
  (select count(*)::integer from public.event_ride_rotation_members m where m.member_id = 'a1000000-0000-4000-8000-000000000002'),
  0,
  'CA-33: Laura is in no rotation'
);
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'ride_assigned'),
  0,
  'CA-33: her ride_assigned are gone'
);
select results_eq(
  $$ select x.escort_member_id, x.escort_from_series from public.event_exceptions x
     where x.event_id = 'd1220000-0000-4000-8000-000000000001' and x.occurrence_date = pg_temp.m(3) $$,
  $$ values (null::uuid, true) $$,
  'CA-33: the time of M3 given to Laura follows the series again'
);
select is(
  pg_temp.people('d1220000-0000-4000-8000-000000000001', current_setting('test.d')::date, 2, 'escort'),
  array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001']::uuid[],
  'CA-33: the swim is always Marco, also on M3'
);

-- The household goes: everything of it goes.
delete from public.households where id = '11111111-1111-4111-8111-111111111111';
select is(
  (select count(*)::integer from public.event_ride_rotations r where r.household_id = '11111111-1111-4111-8111-111111111111')
  + (select count(*)::integer from public.event_ride_rotation_members r where r.household_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'deleting Casa D''Angelo removes its rotations and their people'
);
select is(
  (select count(*)::integer from public.event_ride_rotations r where r.household_id = '22222222-2222-4222-8222-222222222222'),
  1,
  'the rotation of Casa Bianchi stays'
);

select * from finish();
rollback;
