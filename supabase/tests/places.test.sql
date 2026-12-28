-- places and the events linked to them (issue #530, DB-20 «Luoghi», for page B20 #383 and the
-- field «Dove» of A2 #535 and A3 #536): schema and privileges, the two types, reading and
-- writing by every adult of the household, isolation in both directions, a signed-in user
-- without household, anon, fields the app never writes, validations and normalisation, the
-- school (only the word «Scuola», never an address, also for the administrative key), the
-- limit of 100 places, create_event() and update_event() with p_place_id and as called by
-- the app today, the rename and the deletion of a place, imported events, the split of a
-- series, the outbox of «Anche su», list_place_events() and the cascades.
-- Seed ids: A = Marco (Casa D'Angelo, admin, only adult with an account), B = Giulia (Casa
-- Bianchi, admin), B2 = Paolo (Casa Bianchi, not admin), C = Chiara (no household).
-- Members: Casa D'Angelo Marco a1…01; Casa Bianchi Giulia b1…01, Paolo b1…02. Paolo has the
-- writable calendar «Personale» e2…01 of the fake provider.
-- The seed has no place and no event. Names and addresses below are invented. Dates are
-- relative to now() (LEZIONI: never a fixed date in the past).
begin;
create extension if not exists pgtap with schema extensions;

select plan(148);

-- Today and the next days in Europe/Rome, for the repeated events.
select set_config('test.today', ((now() at time zone 'Europe/Rome')::date)::text, true);

-- ---------------------------------------------------------------------------
-- 1. Schema
-- ---------------------------------------------------------------------------
select has_table('public', 'places', 'places exists');
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.places'::regclass),
  'RLS enabled on places'
);
select is(
  enum_range(null::public.place_category)::text[],
  array['home', 'school', 'sport', 'activity', 'family', 'shop', 'other'],
  'exactly the seven categories, no health category'
);
select is(
  enum_range(null::public.travel_mode)::text[],
  array['car', 'walk'],
  'exactly the two ways drawn: in auto, a piedi'
);
select columns_are(
  'public', 'places',
  array['id', 'household_id', 'name', 'category', 'address', 'travel_minutes', 'travel_mode', 'created_at', 'updated_at'],
  'places has exactly the planned columns (no coordinates, no author, no icon)'
);
select is_empty(
  $$ select c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name = 'places'
       and c.column_name ~* '(lat|lng|lon|coord|geo|position|author|created_by|icon|health|medic)' $$,
  'no column of coordinates, position, author, icon or health'
);
select has_column('public', 'events', 'place_id', 'events.place_id exists');
select fk_ok(
  'public', 'places', 'household_id', 'public', 'households', 'id',
  'places.household_id references households'
);
select fk_ok(
  'public', 'events', array['place_id', 'household_id'],
  'public', 'places', array['id', 'household_id'],
  'an event points only to a place of its own household'
);
select is(
  (select k.confdeltype::text from pg_constraint k where k.conname = 'events_place_fkey'),
  'n',
  'a deleted place only unlinks its events (on delete set null)'
);
select col_is_unique('public', 'places', array['id', 'household_id'], 'target of the foreign key of the events');
select has_index('public', 'places', 'places_household_name_key', 'one name per household (case insensitive)');
select has_index('public', 'places', 'places_household_school_key', 'one school per household');
select has_index('public', 'events', 'events_place_id_idx', 'index on events.place_id');
select is(
  (select pg_get_constraintdef(k.oid) from pg_constraint k where k.conname = 'places_school_without_address'),
  'CHECK (((category <> ''school''::place_category) OR ((address IS NULL) AND (name = ''Scuola''::text))))',
  'the school without address is a check of the table, valid for every role'
);
select is_empty(
  $$ select k.conname
     from pg_constraint k
     where k.conrelid = 'public.places'::regclass
       and k.contype = 'f'
       and not exists (
         select 1 from pg_index i
         where i.indrelid = k.conrelid and i.indkey[0] = k.conkey[1]
       ) $$,
  'every foreign key of places is indexed'
);
select ok(
  not exists (select 1 from pg_publication_tables p where p.schemaname = 'public' and p.tablename = 'places'),
  'places are not sent in real time'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'private.places_before_write()'::regprocedure,
     'private.places_after_update_name()'::regprocedure,
     'private.events_link_place()'::regprocedure,
     'private.event_external_links_imported_without_place()'::regprocedure,
     'public.list_place_events(uuid)'::regprocedure
   )),
  'the trigger functions and list_place_events are security definer with an empty search_path'
);
select ok(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'create_event') = 1
  and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'update_event') = 1,
  'one create_event and one update_event (no ambiguous signatures)'
);
select ok(
  pg_get_function_arguments(
    'public.create_event(text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid, uuid, boolean, boolean)'::regprocedure
  ) like '%p_client_request_id uuid DEFAULT NULL::uuid, p_place_id uuid DEFAULT NULL::uuid, p_until_school_end boolean DEFAULT false, p_skip_school_days_off boolean DEFAULT false'
  and pg_get_function_arguments(
    'public.update_event(uuid, date, text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, uuid[], uuid, boolean, boolean)'::regprocedure
  ) like '%p_viewer_ids uuid[] DEFAULT NULL::uuid[], p_place_id uuid DEFAULT NULL::uuid, p_until_school_end boolean DEFAULT false, p_skip_school_days_off boolean DEFAULT false',
  'p_place_id comes last in both before the school flags of #520, with a default'
);
select ok(
  (select bool_and(not p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'public.create_event(text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid, uuid, boolean, boolean)'::regprocedure,
     'public.update_event(uuid, date, text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, uuid[], uuid, boolean, boolean)'::regprocedure
   )),
  'create_event and update_event stay security invoker with an empty search_path'
);
-- No other function (wish list, invitation preview, search, notifications) reads the places.
select is_empty(
  $$ select n.nspname || '.' || p.proname
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private')
       and p.prosrc ~ 'public\.places\M'
       and (n.nspname, p.proname) not in (
         ('private', 'places_before_write'), ('private', 'events_link_place'),
         ('public', 'create_event'), ('public', 'update_event'), ('public', 'list_place_events'),
         -- #520: the place «Scuola» (id and name) for the series of the typical week.
         ('public', 'apply_typical_week'),
         -- #522: only travel_minutes of the place of the event, for the time of «Lo porta».
         ('public', 'list_rides')
       ) $$,
  'no other function reads the places'
);
select is_empty(
  $$ select n.nspname || '.' || p.proname
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private')
       and p.prosrc ~ '\.address\M'
       and p.prosrc ~ 'places'
       and (n.nspname, p.proname) <> ('private', 'places_before_write') $$,
  'no function reads the address of a place (only the trigger that validates it)'
);

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
select ok(
  not has_table_privilege('anon', 'public.places', 'select, insert, update, delete')
  and not has_any_column_privilege('anon', 'public.places', 'select, insert, update')
  and not has_column_privilege('anon', 'public.events', 'place_id', 'insert')
  and not has_column_privilege('anon', 'public.events', 'place_id', 'update'),
  'anon has no privilege on places nor on events.place_id'
);
select ok(
  has_table_privilege('authenticated', 'public.places', 'select')
  and has_table_privilege('authenticated', 'public.places', 'delete')
  and has_column_privilege('authenticated', 'public.places', 'name', 'insert')
  and has_column_privilege('authenticated', 'public.places', 'category', 'insert')
  and has_column_privilege('authenticated', 'public.places', 'address', 'insert')
  and has_column_privilege('authenticated', 'public.places', 'travel_minutes', 'insert')
  and has_column_privilege('authenticated', 'public.places', 'travel_mode', 'insert')
  and has_column_privilege('authenticated', 'public.places', 'name', 'update')
  and has_column_privilege('authenticated', 'public.places', 'category', 'update')
  and has_column_privilege('authenticated', 'public.places', 'address', 'update')
  and has_column_privilege('authenticated', 'public.places', 'travel_minutes', 'update')
  and has_column_privilege('authenticated', 'public.places', 'travel_mode', 'update')
  and has_column_privilege('authenticated', 'public.events', 'place_id', 'insert')
  and has_column_privilege('authenticated', 'public.events', 'place_id', 'update'),
  'the app reads, deletes and writes the content of a place, and links an event'
);
select ok(
  not has_column_privilege('authenticated', 'public.places', 'id', 'insert')
  and not has_column_privilege('authenticated', 'public.places', 'household_id', 'insert')
  and not has_column_privilege('authenticated', 'public.places', 'created_at', 'insert')
  and not has_column_privilege('authenticated', 'public.places', 'updated_at', 'insert')
  and not has_column_privilege('authenticated', 'public.places', 'id', 'update')
  and not has_column_privilege('authenticated', 'public.places', 'household_id', 'update')
  and not has_column_privilege('authenticated', 'public.places', 'created_at', 'update')
  and not has_column_privilege('authenticated', 'public.places', 'updated_at', 'update'),
  'the app never writes id, household or times (LEZIONI: no insert on id)'
);
select ok(
  not has_function_privilege('anon', 'public.list_place_events(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.list_place_events(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.create_event(text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid, uuid, boolean, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.create_event(text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid, uuid, boolean, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.update_event(uuid, date, text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, uuid[], uuid, boolean, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.update_event(uuid, date, text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, uuid[], uuid, boolean, boolean)', 'execute'),
  'list_place_events, create_event and update_event: signed-in users only'
);
select ok(
  not has_function_privilege('authenticated', 'private.places_before_write()', 'execute')
  and not has_function_privilege('anon', 'private.places_before_write()', 'execute')
  and not has_function_privilege('authenticated', 'private.places_after_update_name()', 'execute')
  and not has_function_privilege('authenticated', 'private.events_link_place()', 'execute')
  and not has_function_privilege('authenticated', 'private.event_external_links_imported_without_place()', 'execute'),
  'the trigger functions cannot be called by the app'
);

-- ---------------------------------------------------------------------------
-- 2. Marco (A) creates, reads, changes and deletes a place of Casa D'Angelo
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';

select is_empty($$ select 1 from public.places $$, 'CA-6: Casa D''Angelo has no place: 0 rows, no error');
select lives_ok(
  $$ insert into public.places (name, category, address, travel_minutes, travel_mode)
     values ('  Casa   dei  nonni ', 'family', '  Via   Garibaldi 3,  Lissone ', 20, 'car') $$,
  'A adds a place with name, category, address, minutes and way'
);
select results_eq(
  $$ select p.name, p.category::text, p.address, p.travel_minutes::integer, p.travel_mode::text, p.household_id,
            p.created_at = now(), p.updated_at = now()
     from public.places p $$,
  $$ values ('Casa dei nonni', 'family', 'Via Garibaldi 3, Lissone', 20, 'car',
             '11111111-1111-4111-8111-111111111111'::uuid, true, true) $$,
  'texts normalised (spaces at the ends and doubled); household and times set by the database'
);
select lives_ok(
  $$ update public.places set travel_minutes = 25, address = null where name = 'Casa dei nonni' $$,
  'A changes the minutes and removes the address'
);
select results_eq(
  $$ select p.travel_minutes::integer, p.address from public.places p where p.name = 'Casa dei nonni' $$,
  $$ values (25, null::text) $$,
  'the changes are saved (a place works without address)'
);
select results_eq(
  $$ with d as (delete from public.places where name = 'Casa dei nonni' returning 1) select count(*)::integer from d $$,
  $$ values (1) $$,
  'A deletes the place («Elimina»)'
);
select is_empty($$ select 1 from public.places where name = 'Casa dei nonni' $$, 'the row is gone (no soft delete)');

-- A place of Casa D'Angelo for the isolation tests below.
select lives_ok(
  $$ insert into public.places (name, category, address, travel_minutes, travel_mode)
     values ('Piscina comunale', 'sport', 'Via Rossini 10, Lissone', 10, 'car') $$,
  'A adds «Piscina comunale»'
);
do $$
begin
  perform set_config('test.pool_a', (select p.id::text from public.places p where p.name = 'Piscina comunale'), true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Giulia (B, administrator) and Paolo (B2, not administrator): two adults of Casa Bianchi
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select is_empty($$ select 1 from public.places $$, 'CA-6 and CA-2: Casa Bianchi reads 0 places, none of Casa D''Angelo');
-- The same name as a place of another household: one name per household, not in the database.
select lives_ok(
  $$ insert into public.places (name, category, address, travel_minutes, travel_mode)
     values ('Piscina comunale', 'sport', 'Via Roma 1, Monza', 15, 'car') $$,
  'B adds «Piscina comunale» too (the name is unique only in the household)'
);
do $$
begin
  perform set_config('test.pool_b', (select p.id::text from public.places p where p.name = 'Piscina comunale'), true);
end;
$$;

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select p.id::text, p.name, p.category::text, p.address, p.travel_minutes::integer, p.travel_mode::text
     from public.places p $$,
  $$ values (current_setting('test.pool_b'), 'Piscina comunale', 'sport', 'Via Roma 1, Monza', 15, 'car') $$,
  'CA-1: B2 (not administrator) reads the place of B with the same values'
);
select lives_ok(
  $$ update public.places set travel_minutes = 12, travel_mode = 'walk' where name = 'Piscina comunale' $$,
  'B2 changes the minutes and the way'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select p.travel_minutes::integer, p.travel_mode::text from public.places p where p.name = 'Piscina comunale' $$,
  $$ values (12, 'walk') $$,
  'B sees the change of B2'
);

-- ---------------------------------------------------------------------------
-- 3. Isolation, B towards Casa D'Angelo
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select 1 from public.places where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-2: B reads no place of Casa D''Angelo'
);
select results_eq(
  $$ with u as (update public.places set address = 'Via Falsa 1', name = 'Rubato'
                where id = current_setting('test.pool_a')::uuid returning 1)
     select count(*)::integer from u $$,
  $$ values (0) $$,
  'CA-3: B changes no place of Casa D''Angelo'
);
select results_eq(
  $$ with d as (delete from public.places where id = current_setting('test.pool_a')::uuid returning 1)
     select count(*)::integer from d $$,
  $$ values (0) $$,
  'CA-3: B deletes no place of Casa D''Angelo'
);
select throws_ok(
  $$ insert into public.places (household_id, name, category)
     values ('11111111-1111-4111-8111-111111111111', 'Intruso', 'other') $$,
  '42501', null,
  'CA-3: B cannot insert a place with the household of Casa D''Angelo: 42501'
);
select throws_ok(
  $$ select public.create_event(
       p_title => 'Nuoto', p_starts_at => now() + interval '1 day', p_ends_at => now() + interval '1 day 1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[],
       p_place_id => current_setting('test.pool_a')::uuid) $$,
  '23503', 'place not found',
  'CA-4: B cannot create an event at a place of Casa D''Angelo'
);
select lives_ok(
  $$ select set_config('test.ev_b', public.create_event(
       p_title => 'Corsa', p_starts_at => now() + interval '2 days', p_ends_at => now() + interval '2 days 1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => 'Parco')::text, true) $$,
  'B creates an event without place'
);
select throws_ok(
  $$ select public.update_event(
       p_event_id => current_setting('test.ev_b')::uuid, p_day => null, p_title => 'Corsa',
       p_starts_at => now() + interval '2 days', p_ends_at => now() + interval '2 days 1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => 'Parco',
       p_escort_member_id => null, p_recurrence => 'none', p_recurrence_weekdays => null,
       p_recurrence_until => null, p_notes => null, p_place_id => current_setting('test.pool_a')::uuid) $$,
  '23503', 'place not found',
  'CA-4: B cannot move an event to a place of Casa D''Angelo with update_event'
);
select throws_ok(
  $$ update public.events set place_id = current_setting('test.pool_a')::uuid where id = current_setting('test.ev_b')::uuid $$,
  '23503', 'place not found',
  'CA-4: nor by writing the table'
);
select results_eq(
  $$ select e.place_id, e.location from public.events e where e.id = current_setting('test.ev_b')::uuid $$,
  $$ values (null::uuid, 'Parco') $$,
  'CA-4: nothing is saved'
);
select is_empty(
  $$ select * from public.list_place_events(current_setting('test.pool_a')::uuid) $$,
  'list_place_events on a place of Casa D''Angelo: 0 rows for B'
);
select is_empty(
  $$ select * from public.list_place_events('00000000-0000-4000-8000-000000000000') $$,
  'list_place_events on a place that does not exist: 0 rows, no error'
);

-- Isolation, A towards Casa Bianchi (the other direction).
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select p.id::text from public.places p $$,
  $$ values (current_setting('test.pool_a')) $$,
  'A reads only the place of Casa D''Angelo'
);
select results_eq(
  $$ with u as (update public.places set name = 'Rubato' where id = current_setting('test.pool_b')::uuid returning 1)
     select count(*)::integer from u $$,
  $$ values (0) $$,
  'A changes no place of Casa Bianchi'
);
select results_eq(
  $$ with d as (delete from public.places where id = current_setting('test.pool_b')::uuid returning 1)
     select count(*)::integer from d $$,
  $$ values (0) $$,
  'A deletes no place of Casa Bianchi'
);
select throws_ok(
  $$ insert into public.places (household_id, name, category)
     values ('22222222-2222-4222-8222-222222222222', 'Intruso', 'other') $$,
  '42501', null,
  'A cannot insert a place with the household of Casa Bianchi: 42501'
);
select throws_ok(
  $$ insert into public.events (title, starts_at, ends_at, visibility, place_id)
     values ('Nuoto', now() + interval '1 day', now() + interval '1 day 1 hour', 'household',
             current_setting('test.pool_b')::uuid) $$,
  '23503', 'place not found',
  'A cannot insert an event at a place of Casa Bianchi'
);
select is_empty(
  $$ select * from public.list_place_events(current_setting('test.pool_b')::uuid) $$,
  'list_place_events on a place of Casa Bianchi: 0 rows for A'
);

-- Chiara, signed in without household.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.places $$, 'a user without household reads no place');
select throws_ok(
  $$ insert into public.places (name, category) values ('Casa', 'home') $$,
  '42501', null,
  'a user without household cannot add a place'
);
select is_empty(
  $$ select * from public.list_place_events(current_setting('test.pool_b')::uuid) $$,
  'list_place_events for a user without household: 0 rows'
);

-- A role authenticated without a session.
set local request.jwt.claims to '{"role":"authenticated"}';
select throws_ok(
  $$ select * from public.list_place_events(current_setting('test.pool_b')::uuid) $$,
  '42501', null,
  'list_place_events without a session: 42501'
);

-- ---------------------------------------------------------------------------
-- 4. anon
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.places $$, '42501', null, 'CA-5: anon cannot read places');
select throws_ok(
  $$ insert into public.places (name, category) values ('Casa', 'home') $$,
  '42501', null,
  'CA-5: anon cannot insert places'
);
select throws_ok(
  $$ update public.places set name = 'Casa' $$,
  '42501', null,
  'CA-5: anon cannot change places'
);
select throws_ok($$ delete from public.places $$, '42501', null, 'CA-5: anon cannot delete places');
select throws_ok(
  $$ select * from public.list_place_events(current_setting('test.pool_b')::uuid) $$,
  '42501', null,
  'CA-5: anon cannot call list_place_events'
);

-- ---------------------------------------------------------------------------
-- 5. Fields the app never writes
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ insert into public.places (household_id, name, category)
     values ('11111111-1111-4111-8111-111111111111', 'Casa', 'home') $$,
  '42501', null,
  'the household sent by the app is refused, even its own'
);
select throws_ok(
  $$ insert into public.places (id, name, category) values (gen_random_uuid(), 'Casa', 'home') $$,
  '42501', null,
  'the id sent by the app is refused'
);
select throws_ok(
  $$ update public.places set household_id = '22222222-2222-4222-8222-222222222222'
     where id = current_setting('test.pool_a')::uuid $$,
  '42501', null,
  'the household of a place cannot be changed'
);
select throws_ok(
  $$ update public.places set created_at = now() - interval '1 year' where id = current_setting('test.pool_a')::uuid $$,
  '42501', null,
  'the creation time cannot be changed'
);

-- ---------------------------------------------------------------------------
-- 6. Validations and normalisation (CA-11, CA-12)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.places (name, category) values ('   ', 'home') $$,
  '23514', null, 'CA-11: an empty name is refused'
);
select throws_ok(
  $$ insert into public.places (name, category) values (repeat('a', 41), 'home') $$,
  '23514', null, 'CA-11: a name of 41 characters is refused'
);
select lives_ok(
  $$ insert into public.places (name, category) values (repeat('b', 40), 'other') $$,
  'a name of 40 characters is accepted'
);
select throws_ok(
  $$ insert into public.places (name, category, address) values ('Casa', 'home', repeat('v', 201)) $$,
  '23514', null, 'CA-11: an address of 201 characters is refused'
);
select throws_ok(
  $$ insert into public.places (name, category, address) values ('Casa', 'home', '    ') $$,
  '23514', null, 'an address of only spaces is refused (the page sends null)'
);
select throws_ok(
  $$ insert into public.places (name, category, travel_minutes, travel_mode) values ('Casa', 'home', 0, 'car') $$,
  '23514', null, 'CA-11: 0 minutes are refused'
);
select throws_ok(
  $$ insert into public.places (name, category, travel_minutes, travel_mode) values ('Casa', 'home', 601, 'car') $$,
  '23514', null, 'CA-11: 601 minutes are refused'
);
select throws_ok(
  $$ insert into public.places (name, category, travel_minutes) values ('Casa', 'home', 10) $$,
  '23514', null, 'CA-11: minutes without the way are refused'
);
select throws_ok(
  $$ insert into public.places (name, category, travel_mode) values ('Casa', 'home', 'walk') $$,
  '23514', null, 'CA-11: the way without minutes is refused'
);
select throws_ok(
  $$ insert into public.places (name, category) values ('piscina  COMUNALE', 'sport') $$,
  '23505', null, 'CA-12: «piscina comunale» next to «Piscina comunale» is refused: 23505'
);
select throws_ok(
  $$ update public.places set name = 'PISCINA comunale' where name = repeat('b', 40) $$,
  '23505', null, 'a rename to a name already used is refused too'
);
select results_eq(
  $$ select p.name from public.places p order by p.name collate "C" $$,
  $$ values ('Piscina comunale'), (repeat('b', 40)) $$,
  'CA-11, CA-12: nothing refused was saved'
);
-- The messages never contain the values.
select throws_ok(
  $$ insert into public.places (name, category, address) values ('Casa', 'home', repeat('Via Segreta ', 20)) $$,
  '23514', 'the address of a place has from 1 to 200 characters',
  'the error of a refused address does not contain it'
);
select throws_ok(
  $$ insert into public.places (name, category) values ('Piscina Comunale', 'sport') $$,
  '23505', 'the household already has a place with this name',
  'the error of a name already used does not contain it'
);

-- ---------------------------------------------------------------------------
-- 7. The school (answer 64): only the word «Scuola», never an address (CA-7 – CA-10)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.places (name, category, address) values ('Scuola', 'school', 'Via Dante 5, Lissone') $$,
  '23514', 'a school has no address',
  'CA-7: a school with an address is refused'
);
select is_empty($$ select 1 from public.places where category = 'school' $$, 'CA-7: nothing is saved');
select lives_ok(
  $$ insert into public.places (name, category, travel_minutes, travel_mode) values ('Istituto Manzoni', 'school', 8, 'walk') $$,
  'a school with 8 minutes a piedi is accepted'
);
select results_eq(
  $$ select p.name, p.address, p.travel_minutes::integer, p.travel_mode::text from public.places p where p.category = 'school' $$,
  $$ values ('Scuola', null::text, 8, 'walk') $$,
  'CA-8: «Istituto Manzoni» is saved as «Scuola»: the name of the school is never kept'
);
do $$
begin
  perform set_config('test.school_a', (select p.id::text from public.places p where p.category = 'school'), true);
end;
$$;
select throws_ok(
  $$ update public.places set address = 'Via Dante 5, Lissone' where id = current_setting('test.school_a')::uuid $$,
  '23514', 'a school has no address',
  'CA-7: an address added to the school is refused'
);
select lives_ok(
  $$ update public.places set name = 'Istituto Manzoni' where id = current_setting('test.school_a')::uuid $$,
  'a new name for the school is accepted …'
);
select results_eq(
  $$ select p.name, p.address from public.places p where p.id = current_setting('test.school_a')::uuid $$,
  $$ values ('Scuola', null::text) $$,
  '… and stays «Scuola», without address'
);
select throws_ok(
  $$ insert into public.places (name, category) values ('Scuola', 'school') $$,
  '23505', 'the household already has a school',
  'CA-9: a second school is refused: 23505'
);
select lives_ok(
  $$ insert into public.places (name, category, address) values ('Palestra comunale', 'sport', 'Via Verdi 3, Lissone') $$,
  'A adds a gym with an address'
);
select throws_ok(
  $$ update public.places set category = 'school' where name = 'Palestra comunale' $$,
  '23514', 'a school has no address',
  'CA-7: a place with an address cannot become a school (the page removes the address first)'
);
select results_eq(
  $$ select p.name, p.category::text, p.address from public.places p where p.name = 'Palestra comunale' $$,
  $$ values ('Palestra comunale', 'sport', 'Via Verdi 3, Lissone') $$,
  'CA-7: nothing changes'
);

-- The administrative key: the same rules.
reset role;
set local role service_role;
select throws_ok(
  $$ insert into public.places (household_id, name, category, address)
     values ('22222222-2222-4222-8222-222222222222', 'Scuola', 'school', 'Via Dante 5, Monza') $$,
  '23514', null,
  'CA-10: the administrative key cannot save a school with an address'
);
select throws_ok(
  $$ update public.places set address = 'Via Dante 5, Lissone' where id = current_setting('test.school_a')::uuid $$,
  '23514', null,
  'CA-10: nor add one to an existing school'
);
select lives_ok(
  $$ insert into public.places (household_id, name, category)
     values ('22222222-2222-4222-8222-222222222222', 'Liceo Volta', 'school') $$,
  'the administrative key adds a school to Casa Bianchi …'
);
select results_eq(
  $$ select p.name from public.places p
     where p.household_id = '22222222-2222-4222-8222-222222222222' and p.category = 'school' $$,
  $$ values ('Scuola') $$,
  '… named «Scuola» for every role'
);
delete from public.places p where p.household_id = '22222222-2222-4222-8222-222222222222' and p.category = 'school';
reset role;

-- ---------------------------------------------------------------------------
-- 8. The limit: 100 places per household (CA-13)
-- ---------------------------------------------------------------------------
-- Prepared by the database owner: Casa Bianchi gets to 100 places.
insert into public.places (household_id, name, category)
select '22222222-2222-4222-8222-222222222222', 'Luogo ' || g, 'other'
from generate_series(1, 100 - (select count(*)::integer from public.places where household_id = '22222222-2222-4222-8222-222222222222')) g;

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is((select count(*)::integer from public.places), 100, 'Casa Bianchi has 100 places');
select throws_ok(
  $$ insert into public.places (name, category) values ('Il centunesimo', 'other') $$,
  'FN012', 'place limit reached',
  'CA-13: the 101st place is refused with FN012'
);
select is((select count(*)::integer from public.places), 100, 'CA-13: Casa Bianchi stays at 100 places');
reset role;
delete from public.places p where p.household_id = '22222222-2222-4222-8222-222222222222' and p.name like 'Luogo %';

-- ---------------------------------------------------------------------------
-- 9. Events at a place (CA-14 – CA-19, CA-21)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ select set_config('test.ev_pool', public.create_event(
       p_title => 'Nuoto', p_starts_at => now() + interval '1 day', p_ends_at => now() + interval '1 day 1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => 'Via Roma 1, Monza',
       p_place_id => current_setting('test.pool_b')::uuid)::text, true) $$,
  'B creates an event at «Piscina comunale» with create_event'
);
select results_eq(
  $$ select e.place_id::text, e.location from public.events e where e.id = current_setting('test.ev_pool')::uuid $$,
  $$ values (current_setting('test.pool_b'), 'Piscina comunale') $$,
  'CA-14: the event is linked and its «Dove» is the name of the place, never the address (p_location ignored)'
);
-- The app writes the table directly: the database writes the name.
select lives_ok(
  $$ insert into public.events (title, starts_at, ends_at, visibility, location, place_id)
     values ('Gara', now() + interval '3 days', now() + interval '3 days 2 hours', 'household', 'Via Roma 1',
             current_setting('test.pool_b')::uuid) $$,
  'B inserts an event at the place directly'
);
select results_eq(
  $$ select e.location from public.events e where e.title = 'Gara' $$,
  $$ values ('Piscina comunale') $$,
  'rule 1: with a place, location is its name, whatever the app sent'
);

-- An event of B sent with «Anche su» to the calendar of Paolo (prepared by the owner, as a
-- link left from before #1112).
select lives_ok(
  $$ select set_config('test.ev_sent', public.create_event(
       p_title => 'Lezione', p_starts_at => now() + interval '4 days', p_ends_at => now() + interval '4 days 1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[],
       p_place_id => current_setting('test.pool_b')::uuid)::text, true) $$,
  'B creates another event at the place'
);
reset role;
insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
values ('22222222-2222-4222-8222-222222222222', current_setting('test.ev_sent')::uuid,
        'e2000000-0000-4000-8000-000000000001', 'sent', 'fake-530-sent');
delete from public.calendar_outbox o where o.household_id = '22222222-2222-4222-8222-222222222222';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';

-- B2 renames the place.
select lives_ok(
  $$ update public.places set name = 'Piscina di Monza' where id = current_setting('test.pool_b')::uuid $$,
  'B2 renames the place'
);
select results_eq(
  $$ select e.location from public.events e where e.place_id = current_setting('test.pool_b')::uuid order by e.title $$,
  $$ values ('Piscina di Monza'), ('Piscina di Monza'), ('Piscina di Monza') $$,
  'CA-15: the «Dove» of every linked event is the new name'
);
reset role;
-- #1112: the linked calendars are read only and nothing is sent to the providers any more
-- (the triggers that queued the changes are gone), so the rename queues nothing.
select is_empty(
  $$ select 1 from public.calendar_outbox o where o.event_id = current_setting('test.ev_sent')::uuid $$,
  'CA-21, #1112: the renamed place sends nothing to the external calendar …'
);
select is_empty(
  $$ select 1 from public.calendar_outbox o where row_to_json(o)::text ~* '\mvia\M|\mroma\M' $$,
  'CA-21: … and the outbox contains no address (only references)'
);
select is_empty(
  $$ select 1 from public.events e where concat_ws(' ', e.location, e.title, e.notes) ~* '\mvia\M' $$,
  'CA-21: no address in the text of any event (what the synchronisation sends)'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

-- update_event as the page calls it today (no p_place_id), with the same text.
select lives_ok(
  $$ select public.update_event(
       p_event_id => current_setting('test.ev_pool')::uuid, p_day => null, p_title => 'Nuoto con Leo',
       p_starts_at => now() + interval '1 day', p_ends_at => now() + interval '1 day 1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => 'Piscina di Monza',
       p_escort_member_id => null, p_recurrence => 'none', p_recurrence_weekdays => null,
       p_recurrence_until => null, p_notes => null) $$,
  'B changes the title with update_event as the page calls it today'
);
select results_eq(
  $$ select e.title, e.place_id::text, e.location from public.events e where e.id = current_setting('test.ev_pool')::uuid $$,
  $$ values ('Nuoto con Leo', current_setting('test.pool_b'), 'Piscina di Monza') $$,
  'CA-17: without p_place_id and with the same text the link stays'
);
select lives_ok(
  $$ select public.update_event(
       p_event_id => current_setting('test.ev_pool')::uuid, p_day => null, p_title => 'Nuoto con Leo',
       p_starts_at => now() + interval '1 day', p_ends_at => now() + interval '1 day 1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => 'Piscina vecchia',
       p_escort_member_id => null, p_recurrence => 'none', p_recurrence_weekdays => null,
       p_recurrence_until => null, p_notes => null) $$,
  'B writes another text in «Dove»'
);
select results_eq(
  $$ select e.place_id, e.location from public.events e where e.id = current_setting('test.ev_pool')::uuid $$,
  $$ values (null::uuid, 'Piscina vecchia') $$,
  'CA-16: another text unlinks the event and keeps the text («Usa così com''è»)'
);
select lives_ok(
  $$ select public.update_event(
       p_event_id => current_setting('test.ev_pool')::uuid, p_day => null, p_title => 'Nuoto con Leo',
       p_starts_at => now() + interval '1 day', p_ends_at => now() + interval '1 day 1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => 'Piscina vecchia',
       p_escort_member_id => null, p_recurrence => 'none', p_recurrence_weekdays => null,
       p_recurrence_until => null, p_notes => null, p_place_id => current_setting('test.pool_b')::uuid) $$,
  'B links the event again with p_place_id («Cambia il luogo di questo impegno»)'
);
select results_eq(
  $$ select e.place_id::text, e.location from public.events e where e.id = current_setting('test.ev_pool')::uuid $$,
  $$ values (current_setting('test.pool_b'), 'Piscina di Monza') $$,
  'with p_place_id the event is linked and its «Dove» is the name (p_location ignored)'
);
select lives_ok(
  $$ update public.events set location = null where id = current_setting('test.ev_pool')::uuid $$,
  'B empties «Dove» on the table'
);
select results_eq(
  $$ select e.place_id, e.location from public.events e where e.id = current_setting('test.ev_pool')::uuid $$,
  $$ values (null::uuid, null::text) $$,
  'an empty «Dove» unlinks the event'
);

-- The split of a series («Tutti i prossimi» from the second time on).
select lives_ok(
  $$ select set_config('test.series', public.create_event(
       p_title => 'Acquagym',
       p_starts_at => ((current_setting('test.today')::date + 1) + time '17:00') at time zone 'Europe/Rome',
       p_ends_at => ((current_setting('test.today')::date + 1) + time '18:00') at time zone 'Europe/Rome',
       p_visibility => 'household', p_member_ids => array[]::uuid[],
       p_recurrence => 'weekly',
       p_recurrence_weekdays => array[extract(isodow from current_setting('test.today')::date + 1)::smallint],
       p_place_id => current_setting('test.pool_b')::uuid)::text, true) $$,
  'B creates a weekly event at the place'
);
select lives_ok(
  $$ select set_config('test.series_new', (select u.id::text from public.update_event(
       p_event_id => current_setting('test.series')::uuid, p_day => current_setting('test.today')::date + 8,
       p_title => 'Acquagym avanzato',
       p_starts_at => ((current_setting('test.today')::date + 8) + time '17:00') at time zone 'Europe/Rome',
       p_ends_at => ((current_setting('test.today')::date + 8) + time '18:00') at time zone 'Europe/Rome',
       p_visibility => 'household', p_member_ids => array[]::uuid[], p_location => 'Piscina di Monza',
       p_escort_member_id => null, p_recurrence => 'weekly',
       p_recurrence_weekdays => array[extract(isodow from current_setting('test.today')::date + 1)::smallint],
       p_recurrence_until => null, p_notes => null) u), true) $$,
  'B changes the series from the second time on'
);
select results_eq(
  $$ select e.id = current_setting('test.series')::uuid, e.title, e.place_id::text, e.location
     from public.events e
     where e.id in (current_setting('test.series')::uuid, current_setting('test.series_new')::uuid)
     order by e.starts_at $$,
  $$ values (true, 'Acquagym', current_setting('test.pool_b'), 'Piscina di Monza'),
            (false, 'Acquagym avanzato', current_setting('test.pool_b'), 'Piscina di Monza') $$,
  'the split: the new part has the same place as the old one'
);

-- Deleting the place.
select lives_ok(
  $$ insert into public.places (name, category) values ('Casa dei nonni', 'family') $$,
  'B adds «Casa dei nonni»'
);
select lives_ok(
  $$ select set_config('test.ev_grandparents', public.create_event(
       p_title => 'Pranzo', p_starts_at => now() + interval '5 days', p_ends_at => now() + interval '5 days 2 hours',
       p_visibility => 'household', p_member_ids => array[]::uuid[],
       p_place_id => (select p.id from public.places p where p.name = 'Casa dei nonni'))::text, true) $$,
  'B creates an event at «Casa dei nonni»'
);
select lives_ok($$ delete from public.places where name = 'Casa dei nonni' $$, 'B deletes the place');
select results_eq(
  $$ select e.place_id, e.location from public.events e where e.id = current_setting('test.ev_grandparents')::uuid $$,
  $$ values (null::uuid, 'Casa dei nonni') $$,
  'CA-18: the event stays, unlinked, with the old name as «Dove»'
);

-- Imported events (prepared by the owner: an event of Paolo from his calendar).
reset role;
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility)
values ('b5300000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
        'b1000000-0000-4000-8000-000000000002', 'Dal calendario', now() + interval '6 days',
        now() + interval '6 days 1 hour', 'busy');
insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
values ('22222222-2222-4222-8222-222222222222', 'b5300000-0000-4000-8000-000000000001',
        'e2000000-0000-4000-8000-000000000001', 'imported', 'fake-530-imported');
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ update public.events set place_id = current_setting('test.pool_b')::uuid
     where id = 'b5300000-0000-4000-8000-000000000001' $$,
  '23514', 'an imported event is not linked to a place',
  'CA-19: an imported event cannot be linked to a place, not even by its author'
);
reset role;
set local role service_role;
select throws_ok(
  $$ update public.events set place_id = current_setting('test.pool_b')::uuid
     where id = 'b5300000-0000-4000-8000-000000000001' $$,
  '23514', 'an imported event is not linked to a place',
  'CA-19: nor by the administrative key'
);
reset role;
select throws_ok(
  $$ insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
     values ('22222222-2222-4222-8222-222222222222', current_setting('test.series')::uuid,
             'e2000000-0000-4000-8000-000000000001', 'imported', 'fake-530-linked') $$,
  '23514', 'an imported event is not linked to a place',
  'a linked event never becomes imported'
);
select results_eq(
  $$ select e.place_id from public.events e where e.id = 'b5300000-0000-4000-8000-000000000001' $$,
  $$ values (null::uuid) $$,
  'CA-19: the imported event has no place'
);

-- ---------------------------------------------------------------------------
-- 10. list_place_events(): «Gli impegni qui» (CA-20)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ insert into public.places (name, category) values ('Palestra', 'activity') $$,
  'B adds «Palestra»'
);
do $$
begin
  perform set_config('test.gym', (select p.id::text from public.places p where p.name = 'Palestra'), true);
end;
$$;
select is_empty(
  $$ select * from public.list_place_events(current_setting('test.gym')::uuid) $$,
  'a place without events: 0 rows'
);
-- «Tutto il Nest», every week from tomorrow at 17:00; tomorrow is removed below.
select lives_ok(
  $$ select set_config('test.gym_weekly', public.create_event(
       p_title => 'Allenamento',
       p_starts_at => ((current_setting('test.today')::date + 1) + time '17:00') at time zone 'Europe/Rome',
       p_ends_at => ((current_setting('test.today')::date + 1) + time '18:30') at time zone 'Europe/Rome',
       p_visibility => 'household', p_member_ids => array[]::uuid[],
       p_recurrence => 'weekly',
       p_recurrence_weekdays => array[extract(isodow from current_setting('test.today')::date + 1)::smallint],
       p_place_id => current_setting('test.gym')::uuid)::text, true) $$,
  'B creates a weekly event «Tutto il Nest» at the gym'
);
select lives_ok(
  $$ select public.delete_event_occurrence(current_setting('test.gym_weekly')::uuid, current_setting('test.today')::date + 1, 'this') $$,
  'B removes the first time (tomorrow)'
);
-- In the past, without repetitions.
select lives_ok(
  $$ select public.create_event(
       p_title => 'Prova gratuita', p_starts_at => now() - interval '10 days', p_ends_at => now() - interval '10 days' + interval '1 hour',
       p_visibility => 'household', p_member_ids => array[]::uuid[],
       p_place_id => current_setting('test.gym')::uuid) $$,
  'B creates an event in the past at the gym'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select set_config('test.gym_private', public.create_event(
       p_title => 'Personal trainer', p_starts_at => now() + interval '2 days', p_ends_at => now() + interval '2 days 1 hour',
       p_visibility => 'private', p_member_ids => array[]::uuid[],
       p_place_id => current_setting('test.gym')::uuid)::text, true) $$,
  'B2 creates a «Solo io» event at the gym'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select l.event_id::text, l.title, l.next_starts_at, l.next_ends_at, l.all_day, l.recurrence::text, l.recurrence_weekdays
     from public.list_place_events(current_setting('test.gym')::uuid) l $$,
  $$ values (current_setting('test.gym_weekly'), 'Allenamento',
             ((current_setting('test.today')::date + 8) + time '17:00') at time zone 'Europe/Rome',
             ((current_setting('test.today')::date + 8) + time '18:30') at time zone 'Europe/Rome',
             false, 'weekly', array[extract(isodow from current_setting('test.today')::date + 1)::smallint]) $$,
  'CA-20: B sees only the weekly event, next time a week after the removed one; not the «Solo io» of B2, not the past one'
);
-- The same visibility as the policy of the events (one source): B does not read it either.
select is_empty(
  $$ select 1 from public.events e where e.id = current_setting('test.gym_private')::uuid $$,
  'the «Solo io» of B2 is not readable by B in the table either'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select l.event_id::text, l.title from public.list_place_events(current_setting('test.gym')::uuid) l $$,
  $$ values (current_setting('test.gym_private'), 'Personal trainer'), (current_setting('test.gym_weekly'), 'Allenamento') $$,
  'B2 sees his own «Solo io» and the weekly event, in the order of the next time'
);
select is_empty(
  $$ select l.event_id from public.list_place_events(current_setting('test.gym')::uuid) l
     except
     select e.id from public.events e where e.place_id = current_setting('test.gym')::uuid $$,
  'every event of list_place_events is readable by the caller in the table (same rule)'
);
select throws_ok(
  $$ select * from public.list_place_events(null) $$,
  '22023', null,
  'list_place_events without a place: 22023'
);

-- ---------------------------------------------------------------------------
-- 11. Cascades (CA-22)
-- ---------------------------------------------------------------------------
-- Giulia deletes her account: Casa Bianchi stays with Paolo, the places stay with it.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(false) $$, 'B deletes her account (Casa Bianchi stays)');
reset role;
select results_eq(
  $$ select p.name from public.places p where p.household_id = '22222222-2222-4222-8222-222222222222' order by p.name $$,
  $$ values ('Palestra'), ('Piscina di Monza') $$,
  'CA-22: the places stay with the household when an adult deletes the account'
);

-- Paolo, last adult with an account of Casa Bianchi, deletes his account: the household goes.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(true) $$, 'B2 deletes his account (Casa Bianchi goes)');
reset role;
set local role service_role;
select is_empty(
  $$ select 1 from public.places where household_id = '22222222-2222-4222-8222-222222222222' $$,
  'CA-22: the household is deleted: the administrative key finds none of its places'
);
reset role;
select ok(
  exists (select 1 from public.places where household_id = '11111111-1111-4111-8111-111111111111'),
  'the places of Casa D''Angelo are untouched'
);

select * from finish();
rollback;
