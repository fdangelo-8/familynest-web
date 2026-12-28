-- external_calendars_before_write for every role (issue #277) and the read-only calendars
-- (issue #1112, for #545 §7): the administrative key (service_role, used by the fixtures of
-- the e2e tests) writes into external_calendars; nobody, not even the administrative key or
-- the database owner, makes a calendar «Entrata e uscita» or «Dove vanno i nuovi impegni»
-- (the write is refused, no longer changed in silence); the app changes switched on,
-- visibility, «Liberi insieme» and «Solo giorni feriali» of its own calendars, and may name
-- the direction only with its one value «Solo in entrata».
-- Rewritten for #1112 (CA-4): the tests of #277 that wrote is_new_events_target = true or
-- direction = 'two_way' and expected the trigger to clear the choice now expect 23514, the
-- tests of the app that set «Entrata e uscita» expect 23514, and set_new_events_calendar()
-- expects 42501: those writes no longer exist.
-- The administrative key comes first: PL/pgSQL keeps the plan of an expression for the
-- whole session, so the defect of #277 shows only when service_role is the first role that
-- runs the trigger in the session.
-- Seed ids: Paolo (Casa Bianchi, user bbbbbbbb…02, member b1…02) has the fake account
-- e1…01 with «Personale» e2…01 (switched on, «Solo in entrata») and «Festività in Italia»
-- e2…02 (switched off, read only). Giulia (bbbbbbbb…01) is the other adult of Casa Bianchi;
-- Marco (aaaaaaaa…01) is in Casa D'Angelo.
begin;
create extension if not exists pgtap with schema extensions;

select plan(32);

-- ---------------------------------------------------------------------------
-- The administrative key (#277, #1112)
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';

select lives_ok(
  $$ update public.external_calendars set weekdays_only = true
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '#277: the administrative key changes a calendar'
);
select throws_ok(
  $$ update public.external_calendars set is_new_events_target = true
     where id = 'e2000000-0000-4000-8000-000000000002' $$,
  '23514', null,
  'CA-1 #1112: not even the administrative key sets «Dove vanno i nuovi impegni» (refused, not cleared)'
);
select throws_ok(
  $$ update public.external_calendars set direction = 'two_way'
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '23514', null,
  'CA-1 #1112: not even the administrative key sets «Entrata e uscita»'
);
select results_eq(
  $$ select c.id, c.direction::text, c.is_new_events_target from public.external_calendars c
     where c.account_id = 'e1000000-0000-4000-8000-000000000001' order by c.id $$,
  $$ values ('e2000000-0000-4000-8000-000000000001'::uuid, 'incoming'::text, false),
            ('e2000000-0000-4000-8000-000000000002'::uuid, 'incoming'::text, false) $$,
  'the refused writes changed nothing: both calendars «Solo in entrata», no choice'
);
select throws_ok(
  $$ update public.external_calendars set member_id = 'b1000000-0000-4000-8000-000000000001'
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '42501', 'this calendar field cannot be changed',
  'also for the administrative key the adult of a calendar never changes'
);
select lives_ok(
  $$ update public.external_calendars set is_new_events_target = false, direction = 'incoming'
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  'the administrative key may write the only allowed values'
);
select throws_ok(
  $$ insert into public.external_calendars (
       household_id, member_id, account_id, provider_calendar_id, name, is_enabled, direction)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000002',
             'e1000000-0000-4000-8000-000000000001', 'fake-1112-two-way', 'Prova', true, 'two_way') $$,
  '23514', null,
  'CA-1 #1112: a new calendar «Entrata e uscita» is refused'
);
select throws_ok(
  $$ insert into public.external_calendars (
       household_id, member_id, account_id, provider_calendar_id, name, is_enabled, is_new_events_target)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000002',
             'e1000000-0000-4000-8000-000000000001', 'fake-1112-target', 'Prova', true, true) $$,
  '23514', null,
  'CA-1 #1112: a new calendar «Dove vanno i nuovi impegni» is refused'
);

-- Every combination of switched on and read only, with the default values.
select lives_ok(
  $$ insert into public.external_calendars (
       household_id, member_id, account_id, provider_calendar_id, name, is_enabled, is_read_only)
     select '22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000002',
            'e1000000-0000-4000-8000-000000000001',
            'fake-277-' || e::text || '-' || r::text, '  Prova   277 ', e, r
     from unnest(array[false, true]) as e
     cross join unnest(array[false, true]) as r $$,
  '#277: the administrative key inserts calendars'
);

reset role;
select results_eq(
  $$ select count(*)::integer, count(*) filter (where c.is_new_events_target)::integer,
            count(*) filter (where c.name = 'Prova 277')::integer,
            count(*) filter (where c.direction <> 'incoming')::integer,
            count(*) filter (where c.visibility <> 'busy')::integer
     from public.external_calendars c where c.provider_calendar_id like 'fake-277-%' $$,
  $$ values (4, 0, 4, 0, 0) $$,
  '#545 §7 point 4: four calendars, names normalised, every one «Solo in entrata» and «Occupato», no choice'
);
select results_eq(
  $$ select c.conname::text collate "default", c.convalidated from pg_constraint c
     where c.conrelid = 'public.external_calendars'::regclass
       and c.conname in ('external_calendars_direction_incoming', 'external_calendars_no_new_events_target')
     order by c.conname $$,
  $$ values ('external_calendars_direction_incoming'::text, true),
            ('external_calendars_no_new_events_target'::text, true) $$,
  'CA-1 #1112: the two checks exist and hold for every row'
);
select col_default_is(
  'public', 'external_calendars', 'direction', 'incoming'::public.calendar_direction,
  '#1112: a new calendar is «Solo in entrata» by default'
);

-- ---------------------------------------------------------------------------
-- The trigger
-- ---------------------------------------------------------------------------
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.external_calendars_before_write()'::regprocedure),
  'the trigger is security invoker with an empty search_path'
);
select ok(
  (select p.prosrc !~ 'private\.'
   from pg_proc p where p.oid = 'private.external_calendars_before_write()'::regprocedure),
  '#277: the trigger does not call the private schema'
);
select ok(
  (select p.prosrc !~ 'is_new_events_target'
   from pg_proc p where p.oid = 'private.external_calendars_before_write()'::regprocedure),
  '#1112: the trigger no longer changes «Dove vanno i nuovi impegni»: the check decides'
);
select ok(
  not has_schema_privilege('service_role', 'private', 'usage')
  and not has_function_privilege('service_role', 'private.external_calendar_is_target_eligible(public.external_calendars)', 'execute'),
  'no privilege for service_role on the schema private'
);
select ok(
  not has_function_privilege('authenticated', 'private.external_calendars_before_write()', 'execute')
  and not has_function_privilege('anon', 'private.external_calendars_before_write()', 'execute'),
  'the trigger function is still not callable by the Data API roles'
);

-- Back to the seed for the app: only «Personale» and «Festività in Italia».
delete from public.external_calendars c where c.provider_calendar_id like 'fake-277-%';
update public.external_calendars c
set weekdays_only = false
where c.id = 'e2000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- The app (Paolo, the adult of the calendars)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.method to 'POST';
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';

select throws_ok(
  $$ update public.external_calendars set is_new_events_target = false
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'the app never sets «Dove vanno i nuovi impegni» directly'
);
select throws_ok(
  $$ update public.external_calendars set account_id = 'e1000000-0000-4000-8000-000000000001'
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'the app never changes the account of a calendar'
);
select throws_ok(
  $$ update public.external_calendars set direction = 'two_way'
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '23514', null,
  'CA-2 #1112: Paolo cannot set «Personale» to «Entrata e uscita»'
);
select lives_ok(
  $$ update public.external_calendars set direction = 'incoming', visibility = 'busy'
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '#1112: the save of the page, which names direction with «Solo in entrata», still works'
);
select throws_ok(
  $$ select public.set_new_events_calendar('e2000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'CA-2 #1112: Paolo cannot execute set_new_events_calendar()'
);
select throws_ok(
  $$ select public.set_new_events_calendar(null) $$,
  '42501', null,
  'CA-2 #1112: not even to choose «Nessuno»'
);
select lives_ok(
  $$ update public.external_calendars set is_enabled = false
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  'Paolo switches «Personale» off'
);
select results_eq(
  $$ select c.is_enabled, c.direction::text, c.is_new_events_target from public.external_calendars c
     where c.id = 'e2000000-0000-4000-8000-000000000001' $$,
  $$ values (false, 'incoming'::text, false) $$,
  'switched off'
);
select lives_ok(
  $$ update public.external_calendars set is_enabled = true
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  'Paolo switches «Personale» on again'
);
select results_eq(
  $$ select c.is_enabled, c.direction::text, c.is_new_events_target from public.external_calendars c
     where c.id = 'e2000000-0000-4000-8000-000000000001' $$,
  $$ values (true, 'incoming'::text, false) $$,
  '#1112: switched on again it never becomes «Dove vanno i nuovi impegni»'
);

-- ---------------------------------------------------------------------------
-- Isolation: the other adult of the household, another household, anon
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ with u as (
       update public.external_calendars set is_enabled = false
       where id = 'e2000000-0000-4000-8000-000000000001' returning id
     ) select * from u $$,
  'Giulia (same household) changes no calendar of Paolo'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ with u as (
       update public.external_calendars set visibility = 'household'
       where id = 'e2000000-0000-4000-8000-000000000001' returning id
     ) select * from u $$,
  'Marco (Casa D''Angelo) changes no calendar of Paolo'
);
select is_empty(
  $$ select 1 from public.external_calendars $$,
  'Marco reads no calendar of Paolo'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ update public.external_calendars set is_enabled = false $$,
  '42501', null,
  'anon cannot change the calendars'
);

reset role;
select results_eq(
  $$ select c.is_enabled, c.direction::text, c.visibility::text, c.is_new_events_target
     from public.external_calendars c
     where c.id = 'e2000000-0000-4000-8000-000000000001' $$,
  $$ values (true, 'incoming'::text, 'busy'::text, false) $$,
  'after the refused changes «Personale» is unchanged'
);

select * from finish();
rollback;
