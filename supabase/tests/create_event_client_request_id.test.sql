-- create_event() with p_client_request_id (issue #692, DB-24, for F7b #691): an event sent
-- again by the queue on the phone is saved once; people and households stay isolated.
-- Seed ids: A = Marco (Casa D'Angelo), B = Giulia (Casa Bianchi), B2 = Paolo (Casa
-- Bianchi), C = Chiara (no household). Members: Casa D'Angelo Marco a1…01, Sofia a1…03
-- (child), Tommaso a1…04 (child); Casa Bianchi Giulia b1…01, Paolo b1…02.
-- Request ids used here: X1 d2400000-…-01 (sent by Marco, Giulia and Paolo), X2 …-02.
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------
select col_type_is('public', 'events', 'client_request_id', 'uuid', 'events.client_request_id is a uuid');
select col_is_null('public', 'events', 'client_request_id', 'events.client_request_id may be missing');
select ok(
  (select i.indisunique
          and pg_get_indexdef(i.indexrelid) like '%(author_member_id, client_request_id)%'
          and pg_get_expr(i.indpred, i.indrelid) = '(client_request_id IS NOT NULL)'
   from pg_index i
   where i.indexrelid = 'public.events_author_client_request_key'::regclass),
  'one event per author and request id (unique index, only where the id is given)'
);
select ok(
  has_column_privilege('authenticated', 'public.events', 'client_request_id', 'insert')
  and not has_column_privilege('authenticated', 'public.events', 'client_request_id', 'update')
  and not has_column_privilege('anon', 'public.events', 'client_request_id', 'select')
  and not has_column_privilege('anon', 'public.events', 'client_request_id', 'insert'),
  'signed-in users write the request id only when the event is created; anon has nothing'
);
select ok(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'create_event') = 1
  and pg_get_function_arguments(
    'public.create_event(text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid, uuid, boolean, boolean)'::regprocedure
  ) like '%p_viewer_ids uuid[] DEFAULT NULL::uuid[], p_client_request_id uuid DEFAULT NULL::uuid, p_place_id uuid DEFAULT NULL::uuid, p_until_school_end boolean DEFAULT false, p_skip_school_days_off boolean DEFAULT false',
  'one create_event: the arguments of DB-1, then p_client_request_id, p_place_id (#530) and the school flags (#520) with a default'
);
select ok(
  not has_function_privilege('anon', 'public.create_event(text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid, uuid, boolean, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.create_event(text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid, uuid, boolean, boolean)', 'execute'),
  'create_event is for signed-in users only'
);

-- ---------------------------------------------------------------------------
-- Marco (A): the same request twice makes one event
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ select set_config('test.marco', public.create_event(
       p_title => 'Dentista Tommaso',
       p_starts_at => '2027-11-18 16:00+01',
       p_ends_at => '2027-11-18 17:00+01',
       p_visibility => 'household',
       p_member_ids => array['a1000000-0000-4000-8000-000000000004']::uuid[],
       p_client_request_id => 'd2400000-0000-4000-8000-000000000001'
     )::text, true) $$,
  'A creates an event with a request id'
);
select is(
  (select e.client_request_id from public.events e where e.id = current_setting('test.marco')::uuid),
  'd2400000-0000-4000-8000-000000000001'::uuid,
  'the request id is stored with the event'
);
select is(
  public.create_event(
    p_title => 'Dentista Tommaso',
    p_starts_at => '2027-11-18 16:00+01',
    p_ends_at => '2027-11-18 17:00+01',
    p_visibility => 'household',
    p_member_ids => array['a1000000-0000-4000-8000-000000000004']::uuid[],
    p_client_request_id => 'd2400000-0000-4000-8000-000000000001'
  ),
  current_setting('test.marco')::uuid,
  'the same request again returns the event already created'
);
select is(
  public.create_event(
    'Altro titolo', '2027-11-19 10:00+01', '2027-11-19 11:00+01', 'busy',
    array['a1000000-0000-4000-8000-000000000003']::uuid[],
    p_client_request_id => 'd2400000-0000-4000-8000-000000000001'
  ),
  current_setting('test.marco')::uuid,
  'a request sent again with other values still returns the first event'
);
select results_eq(
  $$ select e.id, e.title, e.visibility::text, e.starts_at
     from public.events e where e.client_request_id = 'd2400000-0000-4000-8000-000000000001' $$,
  $$ values (current_setting('test.marco')::uuid, 'Dentista Tommaso', 'household', '2027-11-18 16:00+01'::timestamptz) $$,
  'one event for the request, never changed by the calls sent again'
);
select results_eq(
  $$ select em.member_id from public.event_members em where em.event_id = current_setting('test.marco')::uuid $$,
  $$ values ('a1000000-0000-4000-8000-000000000004'::uuid) $$,
  'the people of the event are those of the first call'
);

-- Without the request id: as before, a new event every time.
select isnt(
  public.create_event('Spesa grande', '2027-11-20 10:00+01', '2027-11-20 11:00+01', 'household', array[]::uuid[]),
  public.create_event('Spesa grande', '2027-11-20 10:00+01', '2027-11-20 11:00+01', 'household', array[]::uuid[]),
  'two calls without the request id make two events'
);
select lives_ok(
  $$ select public.create_event(
       'Spesa grande', '2027-11-20 10:00+01', '2027-11-20 11:00+01', 'household', array[]::uuid[],
       p_client_request_id => null
     ) $$,
  'a null request id is accepted'
);
select is(
  (select count(*)::int from public.events e where e.title = 'Spesa grande' and e.client_request_id is null),
  3,
  'a null request id makes a new event every time'
);

-- The request id is never written outside create_event's rules.
select throws_ok(
  $$ insert into public.events (title, starts_at, ends_at, visibility, client_request_id)
     values ('Doppione', '2027-11-18 16:00+01', '2027-11-18 17:00+01', 'household',
             'd2400000-0000-4000-8000-000000000001') $$,
  '23505', null,
  'a second event of the same author with the same request id is refused'
);
select throws_ok(
  $$ update public.events set client_request_id = 'd2400000-0000-4000-8000-000000000002'
     where id = current_setting('test.marco')::uuid $$,
  '42501', null,
  'the request id of an event never changes'
);

-- ---------------------------------------------------------------------------
-- Giulia (B, another household): the same request id is a different request
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ select set_config('test.giulia', public.create_event(
       'Calcetto Leo', '2027-11-18 16:00+01', '2027-11-18 17:00+01', 'household', array[]::uuid[],
       p_client_request_id => 'd2400000-0000-4000-8000-000000000001'
     )::text, true) $$,
  'B creates an event with the request id already used by A'
);
select isnt(
  current_setting('test.giulia')::uuid,
  current_setting('test.marco')::uuid,
  'B gets an event of her own, never the event of A'
);
select results_eq(
  $$ select e.id, e.household_id, e.title
     from public.events e where e.client_request_id = 'd2400000-0000-4000-8000-000000000001' $$,
  $$ values (current_setting('test.giulia')::uuid, '22222222-2222-4222-8222-222222222222'::uuid, 'Calcetto Leo') $$,
  'B sees only her own event with that request id (nothing of A)'
);
select is(
  public.create_event(
    'Calcetto Leo', '2027-11-18 16:00+01', '2027-11-18 17:00+01', 'household', array[]::uuid[],
    p_client_request_id => 'd2400000-0000-4000-8000-000000000001'
  ),
  current_setting('test.giulia')::uuid,
  'the request of B sent again returns the event of B'
);
select is_empty(
  $$ delete from public.events e where e.id = current_setting('test.marco')::uuid returning e.id $$,
  'B cannot delete the event of A'
);
select is_empty(
  $$ update public.events e set title = 'Cambiato' where e.id = current_setting('test.marco')::uuid returning e.id $$,
  'B cannot change the event of A'
);

-- ---------------------------------------------------------------------------
-- Paolo (B2, same household as Giulia): sees her event, but his request is his own
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';

select isnt_empty(
  $$ select 1 from public.events e where e.id = current_setting('test.giulia')::uuid $$,
  'B2 sees the «Tutto il Nest» event of B'
);
select isnt(
  public.create_event(
    'Riunione', '2027-11-18 16:00+01', '2027-11-18 17:00+01', 'household', array[]::uuid[],
    p_client_request_id => 'd2400000-0000-4000-8000-000000000001'
  ),
  current_setting('test.giulia')::uuid,
  'the same request id sent by another author of the household makes a new event'
);

-- ---------------------------------------------------------------------------
-- Chiara (no household) and anonymous users
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.create_event(
       'Senza Nest', '2027-11-18 16:00+01', '2027-11-18 17:00+01', 'household', array[]::uuid[],
       p_client_request_id => 'd2400000-0000-4000-8000-000000000001'
     ) $$,
  '42501', null,
  'a user without household never gets an event of others for a known request id'
);

reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select public.create_event(
       'Anonimo', '2027-11-18 16:00+01', '2027-11-18 17:00+01', 'household', array[]::uuid[],
       p_client_request_id => 'd2400000-0000-4000-8000-000000000001'
     ) $$,
  '42501', null,
  'anonymous users cannot call create_event'
);
select throws_ok(
  $$ select 1 from public.events e where e.client_request_id = 'd2400000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'anonymous users read no event'
);

reset role;
select results_eq(
  $$ select e.household_id, count(*)::int from public.events e
     where e.client_request_id = 'd2400000-0000-4000-8000-000000000001'
     group by e.household_id order by e.household_id $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid, 1), ('22222222-2222-4222-8222-222222222222'::uuid, 2) $$,
  'one event per author for the same request id: A in Casa D''Angelo, B and B2 in Casa Bianchi'
);
select is(
  (select count(*)::int from public.events e where e.title in ('Doppione', 'Senza Nest', 'Anonimo', 'Altro titolo', 'Cambiato')),
  0,
  'no refused or repeated call created or changed anything'
);

select * from finish();
rollback;
