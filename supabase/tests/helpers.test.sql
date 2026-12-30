-- Helpers: nonni e babysitter (issue #531, DB-21, pages B21 #392 and the page of the helper
-- without account): schema and privileges, management (create, new link, renewal, revocation,
-- entrusting a way), the page of the helper (fields, window of 7 days, check at reading),
-- the answers (outcomes, limits, notifications), «Avvisa», «use POST», the session of the
-- caller never read, the isolation in both directions, anon, the coherence with DB-1 and
-- DB-12, «Tutti i prossimi», the number for the emergencies, the job (cleanup, monitoring,
-- helper_expiring), the cascades and the exclusions of §11 (places, occasions, reusable
-- lists, rotations, DB-10, contacts, profiles, cards of Oggi).
-- Seed ids: A = Casa D'Angelo 11…, Marco (admin, user aaaaaaaa…01, member a1…01), Laura a1…02
-- (adult; she accepts her invitation here: user aaaaaaaa…02), Sofia a1…03 and Tommaso a1…04
-- (children, birth dates 2016-12-14 and 2020-04-02), Biscotto a1…05 (pet). B = Casa Bianchi
-- 22…, Giulia (admin, user bbbbbbbb…01, member b1…01), Paolo (user bbbbbbbb…02, member
-- b1…02, calendar «Personale» e2…01 of the fake provider), Leo b1…03 (child), Anna b1…04
-- (adult without account).
-- Every date is relative to now() in Europe/Rome (LEZIONI: never a fixed past day); the job
-- runs with now(). The events, the places, the contacts and the starting states the test
-- needs are prepared by the database owner (the administrative role), as said next to each
-- one; every action under test goes through the session of the adult or of anon. The rows of
-- event_helpers left on purpose on events that cannot have a helper (7b) are inserted by the
-- owner: event_helpers has no trigger, the triggers that remove them are on the events.
-- Names are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(235);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.d', ((now() at time zone 'Europe/Rome')::date)::text, true);

create function pg_temp.d(p_k integer)
returns date
language sql
stable
as $$ select current_setting('test.d')::date + p_k $$;

create function pg_temp.at(p_day date, p_time time)
returns timestamptz
language sql
stable
as $$ select (p_day + p_time) at time zone 'Europe/Rome' $$;

-- The occurrences of a page: (event, day, way, title) in the order of the page.
create function pg_temp.occ(p_page jsonb)
returns text[]
language sql
immutable
as $$
  select coalesce(
    array_agg(
      concat_ws('|', right(o ->> 'event_id', 2), o ->> 'occurrence_date', o ->> 'ride_leg', o ->> 'title')
      order by ord
    ),
    array[]::text[]
  )
  from jsonb_array_elements(p_page -> 'occurrences') with ordinality as x (o, ord)
$$;

create function pg_temp.keys(p_object jsonb)
returns text[]
language sql
immutable
as $$ select coalesce(array_agg(k order by k), array[]::text[]) from jsonb_object_keys(p_object) as k $$;

-- The link of a token (owner only).
create function pg_temp.link_id(p_token text)
returns uuid
language sql
stable
as $$ select l.id from private.helper_links l where l.token = p_token $$;

-- The status of a token as the page says it (owner).
create function pg_temp.status(p_token text)
returns text
language sql
volatile
as $$ select public.get_helper_page(p_token) ->> 'status' $$;

-- Every table or view of public that anon can read and that gives at least one row.
create function pg_temp.anon_readable_rows()
returns setof text
language plpgsql
as $$
declare
  v_name text;
  v_count bigint;
begin
  for v_name in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'v', 'm', 'p')
      -- The versions of the legal documents are public by decision of #513 (not personal
      -- data, read by the public legal pages); they have rows since #1232.
      and c.relname <> 'legal_document_versions'
    order by c.relname
  loop
    begin
      execute format('select count(*) from public.%I', v_name) into v_count;
      if v_count > 0 then
        return next v_name;
      end if;
    exception
      when insufficient_privilege then
        null;
    end;
  end loop;
end;
$$;

select set_config('test.p', '00000000-0000-4000-8000-000000000000', true);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-531@example.com', '{"full_name":"Laura Test"}', now(), now());

-- Laura accepts her invitation (a second adult with an account of Casa D'Angelo).
select set_config('test.inv', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select is(
  public.accept_invitation_with_color(current_setting('test.inv'), 'glicine'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'Laura joins Casa D''Angelo with her account'
);
reset role;

-- A place with an address and a contact of Casa D'Angelo (prepared by the owner).
insert into public.places (id, household_id, name, category, address)
values ('d5310000-0000-4000-8000-000000000099', '11111111-1111-4111-8111-111111111111', 'Scuola Rodari', 'activity',
        'Via Segreta 531');
insert into public.contacts (household_id, name, category, phone, note)
values ('11111111-1111-4111-8111-111111111111', 'Dottor Verdi 531', 'other', '02 9876 5431', 'Nota contatto 531');

-- Data of DB-11, DB-13 and DB-10 in Casa D'Angelo (prepared by the owner).
insert into public.occasions (household_id, kind, title, day, month)
values ('11111111-1111-4111-8111-111111111111', 'other', 'Ricorrenza segreta 531', 1, 3);
insert into public.reusable_lists (household_id, name)
values ('11111111-1111-4111-8111-111111111111', 'Borsa segreta 531');
insert into public.school_closures (household_id, starts_on, ends_on, kind, reason)
values ('11111111-1111-4111-8111-111111111111', pg_temp.d(40), pg_temp.d(40), 'all_day', 'Chiusura segreta 531');

-- Events (prepared by the owner). Casa D'Angelo, author Marco:
-- E1 «Ritorno da scuola»: every day from tomorrow 16:30-17:00, place «Scuola Rodari», a note,
--    Sofia, Tommaso, Laura and Biscotto; «Lo riprende» Marco before the helper.
-- E2 «Festa»: once, the seventh day after today at 00:30 (just out of the window).
-- E3 «Gita»: all day today (already started, not ended).
-- E4 «Visita» «Solo io», E5 «Impegno» «Occupato», E6 «Riunione» «Solo alcune persone»: the day
--    after tomorrow; E7 «Piscina» «Tutto il Nest» never entrusted; E8 «Calcio» every day from
--    tomorrow 9:00, «Lo porta» Laura.
-- Casa Bianchi: EB1 «Dal calendario» imported from Paolo's calendar, EB2 «Nuoto Leo» with Leo,
-- EB3 «Danza Leo», EB4 «Judo Leo».
insert into public.events (
  id, household_id, author_member_id, title, location, notes, place_id, starts_at, ends_at, all_day, visibility,
  recurrence, escort_member_id, pickup_member_id
)
values
  ('d5310000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Ritorno da scuola', 'Scuola Rodari', 'Nota privata 531',
   'd5310000-0000-4000-8000-000000000099', pg_temp.at(pg_temp.d(1), '16:30'), pg_temp.at(pg_temp.d(1), '17:00'),
   false, 'household', 'daily', null, 'a1000000-0000-4000-8000-000000000001'),
  ('d5310000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Festa', null, null, null,
   pg_temp.at(pg_temp.d(7), '00:30'), pg_temp.at(pg_temp.d(7), '01:30'), false, 'household', 'none', null, null),
  ('d5310000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Gita', null, null, null,
   pg_temp.at(pg_temp.d(0), '00:00'), pg_temp.at(pg_temp.d(1), '00:00'), true, 'household', 'none', null, null),
  ('d5310000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Visita', null, null, null,
   pg_temp.at(pg_temp.d(2), '10:00'), pg_temp.at(pg_temp.d(2), '11:00'), false, 'private', 'none', null, null),
  ('d5310000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Impegno', null, null, null,
   pg_temp.at(pg_temp.d(2), '11:00'), pg_temp.at(pg_temp.d(2), '12:00'), false, 'busy', 'none', null, null),
  ('d5310000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Riunione', null, null, null,
   pg_temp.at(pg_temp.d(2), '12:00'), pg_temp.at(pg_temp.d(2), '13:00'), false, 'selected', 'none', null, null),
  ('d5310000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Piscina', null, null, null,
   pg_temp.at(pg_temp.d(2), '13:00'), pg_temp.at(pg_temp.d(2), '14:00'), false, 'household', 'none', null, null),
  ('d5310000-0000-4000-8000-000000000008', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Calcio', null, null, null,
   pg_temp.at(pg_temp.d(1), '09:00'), pg_temp.at(pg_temp.d(1), '10:00'), false, 'household', 'daily',
   'a1000000-0000-4000-8000-000000000002', null),
  ('b5310000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000002', 'Dal calendario', null, null, null,
   pg_temp.at(pg_temp.d(1), '10:00'), pg_temp.at(pg_temp.d(1), '11:00'), false, 'household', 'none', null, null),
  ('b5310000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'Nuoto Leo', null, null, null,
   pg_temp.at(pg_temp.d(1), '17:00'), pg_temp.at(pg_temp.d(1), '18:00'), false, 'household', 'none', null, null),
  ('b5310000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'Danza Leo', null, null, null,
   pg_temp.at(pg_temp.d(1), '15:00'), pg_temp.at(pg_temp.d(1), '16:00'), false, 'household', 'none', null, null),
  ('b5310000-0000-4000-8000-000000000004', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'Judo Leo', null, null, null,
   pg_temp.at(pg_temp.d(1), '14:00'), pg_temp.at(pg_temp.d(1), '15:00'), false, 'household', 'none', null, null);

insert into public.event_members (event_id, member_id, household_id)
values
  ('d5310000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111'),
  ('d5310000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111'),
  ('d5310000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111'),
  ('d5310000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111'),
  ('b5310000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222');

-- E1: the day after tomorrow removed, d+3 Marco for that time only, d+4 «Da decidere» for that
-- time only, d+5 a changed title (the ways follow the series).
insert into public.event_exceptions (
  event_id, household_id, occurrence_date, is_cancelled, title, location, notes, starts_at, ends_at,
  escort_member_id, escort_from_series, pickup_member_id, pickup_undecided, pickup_from_series
)
values
  ('d5310000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', pg_temp.d(2), true,
   null, null, null, null, null, null, false, null, false, false),
  ('d5310000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', pg_temp.d(3), false,
   'Ritorno da scuola', 'Scuola Rodari', 'Nota privata 531', pg_temp.at(pg_temp.d(3), '16:30'),
   pg_temp.at(pg_temp.d(3), '17:00'), null, true, 'a1000000-0000-4000-8000-000000000001', false, false),
  ('d5310000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', pg_temp.d(4), false,
   'Ritorno da scuola', 'Scuola Rodari', 'Nota privata 531', pg_temp.at(pg_temp.d(4), '16:30'),
   pg_temp.at(pg_temp.d(4), '17:00'), null, true, null, true, false),
  ('d5310000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', pg_temp.d(5), false,
   'Ritorno anticipato', 'Scuola Rodari', 'Nota privata 531', pg_temp.at(pg_temp.d(5), '15:30'),
   pg_temp.at(pg_temp.d(5), '16:00'), null, true, null, false, true);

insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
values
  ('22222222-2222-4222-8222-222222222222', 'b5310000-0000-4000-8000-000000000001',
   'e2000000-0000-4000-8000-000000000001', 'imported', 'fake-531-imported');

select set_config('test.dismissals', (select count(*) from public.today_card_dismissals)::text, true);

-- ---------------------------------------------------------------------------
-- 1, 1b. Schema and privileges
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.household_helpers'::regclass, 'public.event_helpers'::regclass,
                   'public.helper_responses'::regclass, 'private.helper_links'::regclass,
                   'private.helper_link_writes'::regclass)),
  '1: RLS enabled on the five new tables (private ones included)'
);
select columns_are(
  'public', 'household_helpers',
  array['id', 'household_id', 'name', 'relation', 'expires_at', 'last_seen_at', 'created_by_member_id',
        'client_request_id', 'created_at', 'updated_at'],
  '1: household_helpers has exactly the planned columns (no colour, email or phone)'
);
select columns_are(
  'private', 'helper_links',
  array['id', 'household_id', 'helper_id', 'token', 'closed_at', 'closed_reason', 'relay_requested_at',
        'client_request_id', 'created_at'],
  '1: helper_links has exactly the planned columns (the token, in the private schema)'
);
select columns_are(
  'private', 'helper_link_writes',
  array['id', 'link_id', 'created_at'],
  '1: helper_link_writes keeps only the link and the time'
);
select columns_are(
  'public', 'event_helpers',
  array['id', 'event_id', 'ride_leg', 'helper_id', 'household_id', 'created_at'],
  '1: event_helpers has exactly the planned columns'
);
select columns_are(
  'public', 'helper_responses',
  array['id', 'event_id', 'occurrence_date', 'ride_leg', 'helper_id', 'household_id', 'response', 'change_count',
        'responded_at', 'created_at', 'updated_at'],
  '1: helper_responses has exactly the planned columns'
);
select is(
  array[enum_range(null::public.helper_relation)::text, enum_range(null::public.helper_access_duration)::text,
        enum_range(null::public.helper_response)::text, enum_range(null::public.helper_response_outcome)::text],
  array['{grandparent,babysitter,aunt_uncle,friend}', '{one_month,three_months,until_june}', '{yes,no}',
        '{saved,unavailable,already_started,too_many_changes,rate_limited}'],
  '1: the four types have exactly their values'
);
select ok(
  not exists (
    select 1
    from (values ('public.household_helpers'), ('public.event_helpers'), ('public.helper_responses'),
                 ('private.helper_links'), ('private.helper_link_writes')) t (name),
         (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) p (priv)
    where has_table_privilege('anon', t.name, p.priv)
  ),
  '1: anon has no privilege on the new tables'
);
select ok(
  not exists (
    select 1
    from (values ('public.household_helpers'), ('public.event_helpers'), ('public.helper_responses')) t (name),
         (values ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) p (priv)
    where has_table_privilege('authenticated', t.name, p.priv)
  )
  and has_table_privilege('authenticated', 'public.household_helpers', 'select')
  and has_table_privilege('authenticated', 'public.event_helpers', 'select')
  and has_table_privilege('authenticated', 'public.helper_responses', 'select'),
  '1b: authenticated only reads the three tables of public'
);
select ok(
  not exists (
    select 1
    from (values ('private.helper_links'), ('private.helper_link_writes')) t (name),
         (values ('select'), ('insert'), ('update'), ('delete')) p (priv),
         (values ('authenticated'), ('service_role')) r (role)
    where has_table_privilege(r.role, t.name, p.priv)
  ),
  '1b: no API role (service_role included) touches the private tables'
);
select ok(
  not has_column_privilege('authenticated', 'public.household_members', 'emergency_phone', 'update')
  and not has_column_privilege('authenticated', 'public.household_members', 'emergency_phone', 'insert'),
  '16: nobody writes emergency_phone directly'
);

-- The functions.
select set_config(
  'test.rpc51',
  'public.create_helper(text,public.helper_relation,public.helper_access_duration,uuid),public.get_helper_link(uuid),'
  || 'public.renew_helper_access(uuid,public.helper_access_duration,uuid),public.regenerate_helper_link(uuid,uuid),'
  || 'public.revoke_helper(uuid),public.set_event_helper(uuid,public.ride_leg,uuid),public.set_my_emergency_phone(text)',
  true
);
select set_config(
  'test.rpc52',
  'public.get_helper_page(text),'
  || 'public.respond_helper_occurrence(text,uuid,date,public.ride_leg,public.helper_response),'
  || 'public.request_helper_relay(text)',
  true
);
select set_config(
  'test.private',
  'private.helper_new_link(uuid,uuid,uuid),private.helper_open_token(uuid,uuid),private.helper_link_of_token(text),'
  || 'private.helper_last_valid_day(timestamptz),private.helper_expires_at(date,public.helper_access_duration),'
  || 'private.helper_assigned_occurrences(uuid,uuid),private.helper_caller(),private.helper_locked(uuid,uuid),'
  || 'private.helper_replace_link(uuid,uuid,uuid),private.events_drop_helpers(),'
  || 'private.event_ride_rotations_drop_helpers(),private.event_external_links_drop_helpers(),'
  || 'private.purge_household_helpers(timestamptz),private.notify_expiring_helpers(timestamptz)',
  true
);
create function pg_temp.fns(p_setting text)
returns setof regprocedure
language sql
stable
as $$
  select f::regprocedure
  from regexp_split_to_table(current_setting(p_setting), '(?<=\)),') as f
$$;

select is(
  (select count(*)::integer from pg_temp.fns('test.rpc51') f where not has_function_privilege('anon', f, 'execute')
     and has_function_privilege('authenticated', f, 'execute')),
  7,
  '1b, CA-23: the 7 functions of 5.1 for authenticated only, never anon'
);
select is(
  (select count(*)::integer from pg_temp.fns('test.rpc52') f where has_function_privilege('anon', f, 'execute')
     and has_function_privilege('authenticated', f, 'execute')),
  3,
  '1b: the 3 functions of 5.2 for anon and authenticated'
);
select is(
  (select count(*)::integer from pg_temp.fns('test.private') f
   where not has_function_privilege('anon', f, 'execute')
     and not has_function_privilege('authenticated', f, 'execute')
     and not has_function_privilege('service_role', f, 'execute')),
  14,
  '1b, CA-23: no API role executes the 14 new private functions (the cleanup not even service_role)'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p, aclexplode(p.proacl) a
     where p.oid in (select pg_temp.fns('test.rpc51') union all select pg_temp.fns('test.rpc52')
                     union all select pg_temp.fns('test.private'))
       and a.grantee = 0 $$,
  '1b: no new function is executable by PUBLIC'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.oid in (select pg_temp.fns('test.rpc51') union all select pg_temp.fns('test.rpc52'))
       and not (p.prosecdef and p.proconfig @> array['search_path=""']) $$,
  '5: every function of the app is security definer with an empty search_path'
);
-- 11b: the page never reads the session; §11: it reads none of the excluded tables.
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.oid in (select pg_temp.fns('test.rpc52') union all
                     select 'private.helper_link_of_token(text)'::regprocedure union all
                     select 'private.helper_assigned_occurrences(uuid,uuid)'::regprocedure)
       and p.prosrc ~* 'auth\.|current_household_id|is_household_member|current_member_id|can_read_event|event_open_to_member|household_event_rows_for_member|is_ride_rotation_member|current_user|session_user|request\.jwt' $$,
  'CA-26: the page of the helper never reads the session of the caller'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.oid in (select pg_temp.fns('test.rpc52') union all
                     select 'private.helper_link_of_token(text)'::regprocedure union all
                     select 'private.helper_assigned_occurrences(uuid,uuid)'::regprocedure)
       and p.prosrc ~* 'places|place_id|occasion|reusable_list|school_|ride_rotation|contacts|child_profiles|child_teachers|pet_profiles|notes|birth_date|today_' $$,
  '20: the page reads no place, occasion, reusable list, rotation, DB-10 data, contact, profile, note or card of Oggi'
);
select ok(
  (select strpos(p.prosrc, 'pg_advisory_xact_lock') between 1 and strpos(p.prosrc, 'from private.helper_link_writes w')
   from pg_proc p
   where p.oid = 'public.respond_helper_occurrence(text,uuid,date,public.ride_leg,public.helper_response)'::regprocedure)
  and (select strpos(p.prosrc, 'pg_advisory_xact_lock') between 1 and strpos(p.prosrc, 'count(*)')
       from pg_proc p
       where p.oid = 'public.create_helper(text,public.helper_relation,public.helper_access_duration,uuid)'::regprocedure)
  and (select strpos(p.prosrc, 'pg_advisory_xact_lock') between 1 and strpos(p.prosrc, 'h.client_request_id = p_client_request_id')
       from pg_proc p
       where p.oid = 'public.create_helper(text,public.helper_relation,public.helper_access_duration,uuid)'::regprocedure),
  '12b, 14: the lock comes before every count and before the lookup of a repeated request'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.oid in ('public.get_helper_link(uuid)'::regprocedure, 'private.helper_open_token(uuid,uuid)'::regprocedure)
       and p.prosrc ~* 'insert |update |delete |merge |helper_replace_link|helper_new_link|pg_advisory' $$,
  '5: get_helper_link only reads (no write, no new link)'
);

-- ---------------------------------------------------------------------------
-- 2, 5, CA-1, CA-18. Management
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';

select set_config('test.h1', c.helper_id::text, true), set_config('test.t1', c.token, true)
from public.create_helper('Nonna Anna', 'grandparent', 'three_months') c;
select set_config('test.h2', c.helper_id::text, true), set_config('test.t2', c.token, true)
from public.create_helper('  Tata   Bea ', 'babysitter', 'three_months') c;
select set_config('test.h3', c.helper_id::text, true), set_config('test.t3', c.token, true)
from public.create_helper('Zio Piero', 'aunt_uncle', 'one_month') c;
select set_config('test.h4', c.helper_id::text, true), set_config('test.t4', c.token, true)
from public.create_helper('Amica Rita', 'friend', 'until_june', '00000000-0000-4000-8000-0000000005a1') c;

select ok(
  current_setting('test.t1') ~ '^[0-9a-f]{64}$' and current_setting('test.t2') ~ '^[0-9a-f]{64}$'
  and current_setting('test.t3') ~ '^[0-9a-f]{64}$' and current_setting('test.t4') ~ '^[0-9a-f]{64}$',
  'CA-1, 5: every token is 64 hexadecimal characters'
);
select is(
  (select count(distinct t)::integer from unnest(array[current_setting('test.t1'), current_setting('test.t2'),
                                                       current_setting('test.t3'), current_setting('test.t4')]) t),
  4,
  '5: a different token at every creation'
);
select is(
  (select h.expires_at from public.household_helpers h where h.id = current_setting('test.h1')::uuid),
  ((pg_temp.d(0) + interval '3 months')::date + 1)::timestamp at time zone 'Europe/Rome',
  'CA-1: three_months: 00:00 Europe/Rome of the day after today + 3 months'
);
select results_eq(
  $$ select h.name, h.relation::text, h.created_by_member_id, h.last_seen_at is null
     from public.household_helpers h order by h.created_at, h.name $$,
  $$ values ('Amica Rita', 'friend', 'a1000000-0000-4000-8000-000000000001'::uuid, true),
            ('Nonna Anna', 'grandparent', 'a1000000-0000-4000-8000-000000000001'::uuid, true),
            ('Tata Bea', 'babysitter', 'a1000000-0000-4000-8000-000000000001'::uuid, true),
            ('Zio Piero', 'aunt_uncle', 'a1000000-0000-4000-8000-000000000001'::uuid, true) $$,
  '2: Marco sees the four helpers, name normalised, created by him, never seen'
);
select throws_ok(
  $$ select * from public.create_helper('Amico Quinto', 'friend', 'one_month') $$,
  'FN018',
  'a household has at most 4 helpers',
  'CA-18: a fifth helper gives FN018'
);
-- A retry of the creation of Amica Rita after a lost answer (same p_client_request_id).
select results_eq(
  $$ select c.helper_id, c.token
     from public.create_helper('Amica Rita', 'friend', 'until_june', '00000000-0000-4000-8000-0000000005a1') c $$,
  $$ values (current_setting('test.h4')::uuid, current_setting('test.t4')) $$,
  'retry: the same request again gives the helper already made and its token, before the limit of 4'
);
select results_eq(
  $$ select c.helper_id, c.token
     from public.create_helper('Altro nome', 'babysitter', 'one_month', '00000000-0000-4000-8000-0000000005a1') c $$,
  $$ values (current_setting('test.h4')::uuid, current_setting('test.t4')) $$,
  'retry: the saved result comes before every other check, also with other arguments'
);
select is(
  (select count(*)::integer from public.household_helpers),
  4,
  'retry: no second helper'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select * from public.create_helper('Amica Rita', 'friend', 'until_june', '00000000-0000-4000-8000-0000000005a1') $$,
  'FN018',
  null,
  'retry: the same value from another adult is another request (here: the limit of 4)'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select * from public.create_helper('   ', 'friend', 'one_month') $$,
  '22023', null, 'create_helper: an empty name gives 22023'
);
select throws_ok(
  $$ select * from public.create_helper(repeat('x', 41), 'friend', 'one_month') $$,
  '22023', null, 'create_helper: a name of 41 characters gives 22023'
);
select throws_ok(
  $$ select * from public.create_helper('Amico', 'friend', null) $$,
  '22023', null, 'create_helper: no duration gives 22023'
);

-- The number for the emergencies of Marco, then the ways.
select lives_ok($$ select public.set_my_emergency_phone('  +39  333 1234567 ') $$, '16: Marco writes his number');
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000001', 'pickup', current_setting('test.h1')::uuid) $$,
  '2: Marco entrusts «Lo riprende» of «Ritorno da scuola» to Nonna Anna'
);
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000003', 'escort', current_setting('test.h1')::uuid) $$,
  '2: Marco entrusts «Lo porta» of «Gita»'
);
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000002', 'escort', current_setting('test.h1')::uuid) $$,
  '2: Marco entrusts «Lo porta» of «Festa»'
);
reset role;

select is(
  (select e.pickup_member_id from public.events e where e.id = 'd5310000-0000-4000-8000-000000000001'),
  null,
  '15: entrusting «Lo riprende» empties the person of the series'
);
select is(
  (select h.emergency_phone from public.household_members h where h.id = 'a1000000-0000-4000-8000-000000000001'),
  '+39 333 1234567',
  '16: the number is saved with the spaces normalised'
);
select results_eq(
  $$ select h.name, l.closed_at is null
     from private.helper_links l join public.household_helpers h on h.id = l.helper_id
     where l.token in (current_setting('test.t1'), current_setting('test.t4')) order by h.name $$,
  $$ values ('Amica Rita', true), ('Nonna Anna', true) $$,
  '§0: each token is the one of the open link of its helper (saved only in the private schema)'
);

-- Laura (second adult with an account) sees everything.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select (select count(*)::integer from public.household_helpers),
            (select count(*)::integer from public.event_helpers) $$,
  $$ values (4, 3) $$,
  '2: Laura sees the four helpers and the three ways entrusted'
);
-- 5: «Manda di nuovo il link» gives the same link and writes nothing.
reset role;
select set_config('test.links_snapshot', (select string_agg(l.id || coalesce(l.closed_at::text, '-'), ',' order by l.id) from private.helper_links l), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select is(public.get_helper_link(current_setting('test.h1')::uuid), current_setting('test.t1'),
  '5: get_helper_link (Laura) gives the token of the open link');
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.get_helper_link(current_setting('test.h1')::uuid), current_setting('test.t1'),
  '5: get_helper_link again (Marco) gives the same token');
set local request.method to 'GET';
select throws_ok($$ select public.get_helper_link(current_setting('test.h1')::uuid) $$, 'P0001', 'use POST',
  '5: get_helper_link refuses GET (the token never in a URL)');
set local request.method to 'POST';
reset role;
select results_eq(
  $$ select (select string_agg(l.id || coalesce(l.closed_at::text, '-'), ',' order by l.id) from private.helper_links l),
            pg_temp.status(current_setting('test.t1')) $$,
  $$ values (current_setting('test.links_snapshot'), 'active') $$,
  '5: no link opened or closed: the helper keeps the link he has'
);

-- ---------------------------------------------------------------------------
-- 6, 7, 20, CA-2 – CA-7. The page
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
set local request.method to 'POST';
select set_config('test.page', public.get_helper_page(current_setting('test.t1'))::text, true);
select set_config('test.page2', public.get_helper_page(current_setting('test.t2'))::text, true);
reset role;

select is(current_setting('test.page')::jsonb ->> 'status', 'active', 'CA-2: an active token gives active');
select is(
  pg_temp.keys(current_setting('test.page')::jsonb),
  array['emergency', 'helper_name', 'household_name', 'last_valid_day', 'occurrences', 'status'],
  'CA-2, 6: exactly the fields of 5.2'
);
select ok(
  (select bool_and(pg_temp.keys(o) = array['all_day', 'children', 'ends_at', 'event_id', 'location', 'occurrence_date',
                                          'response', 'ride_leg', 'starts_at', 'title'])
   from jsonb_array_elements(current_setting('test.page')::jsonb -> 'occurrences') o)
  and (select bool_and(pg_temp.keys(a) = array['color', 'name', 'phone'])
       from jsonb_array_elements(current_setting('test.page')::jsonb -> 'emergency') a),
  '6: exactly the fields of 5.2 in every occurrence and every adult'
);
select results_eq(
  $$ select p ->> 'household_name', p ->> 'helper_name', p ->> 'last_valid_day'
     from (select current_setting('test.page')::jsonb as p) x $$,
  $$ values ('Casa D''Angelo', 'Nonna Anna', ((current_setting('test.d')::date + interval '3 months')::date)::text) $$,
  'CA-2: the household, the helper and the last valid day'
);
select is(
  pg_temp.occ(current_setting('test.page')::jsonb),
  array[
    '03|' || pg_temp.d(0) || '|escort|Gita',
    '01|' || pg_temp.d(1) || '|pickup|Ritorno da scuola',
    '01|' || pg_temp.d(5) || '|pickup|Ritorno anticipato',
    '01|' || pg_temp.d(6) || '|pickup|Ritorno da scuola'
  ],
  'CA-5, CA-7, 7: today not ended and up to the sixth day; not the seventh, nor removed, nor given to a person or «Da decidere» for that time, nor not entrusted'
);
select results_eq(
  $$ select o ->> 'title', o -> 'children', o ->> 'location', (o ->> 'all_day')::boolean,
            (o ->> 'starts_at')::timestamptz, (o ->> 'ends_at')::timestamptz, o -> 'response'
     from jsonb_array_elements(current_setting('test.page')::jsonb -> 'occurrences') with ordinality x (o, n)
     where n in (1, 2) order by n $$,
  $$ values ('Gita', '[]'::jsonb, null::text, true, pg_temp.at(pg_temp.d(0), '00:00'), pg_temp.at(pg_temp.d(1), '00:00'),
             'null'::jsonb),
            ('Ritorno da scuola', '["Sofia", "Tommaso"]'::jsonb, 'Scuola Rodari', false,
             pg_temp.at(pg_temp.d(1), '16:30'), pg_temp.at(pg_temp.d(1), '17:00'), 'null'::jsonb) $$,
  'CA-3: title, times, place as written and the names of the children only'
);
select is(
  current_setting('test.page')::jsonb -> 'emergency',
  '[{"name": "Marco", "color": "pomodoro", "phone": "+39 333 1234567"}]'::jsonb,
  '6: the adults with an account and a number, with colour and number'
);
select ok(
  current_setting('test.page') not like '%Nota privata 531%'
  and current_setting('test.page') not like '%Laura%'
  and current_setting('test.page') not like '%Biscotto%'
  and current_setting('test.page') not like '%2016-12-14%'
  and current_setting('test.page') not like '%2020-04-02%'
  and current_setting('test.page') not like '%a1000000-%',
  'CA-3: no note, no adult or pet taking part, no birth date, no id of a member'
);
select ok(
  current_setting('test.page') not like '%Dottor Verdi 531%'
  and current_setting('test.page') not like '%9876%'
  and current_setting('test.page') not like '%Nota contatto 531%'
  and current_setting('test.page') not like '%Maestra%'
  and current_setting('test.page') not like '%039 000 0000%'
  and current_setting('test.page') not like '%Manzoni%',
  'CA-4: nothing of contacts, teachers or profiles of the children'
);
select ok(
  current_setting('test.page') not like '%Visita%'
  and current_setting('test.page') not like '%Impegno%'
  and current_setting('test.page') not like '%Riunione%'
  and current_setting('test.page') not like '%Piscina%'
  and current_setting('test.page') not like '%Festa%',
  'CA-5, CA-7: no event not entrusted, «Solo io», «Occupato», nor out of the window'
);
select ok(
  current_setting('test.page') not like '%place_id%'
  and current_setting('test.page') not like '%d5310000-0000-4000-8000-000000000099%'
  and current_setting('test.page') not like '%Via Segreta 531%'
  and current_setting('test.page') not like '%Ricorrenza segreta 531%'
  and current_setting('test.page') not like '%Borsa segreta 531%'
  and current_setting('test.page') not like '%Chiusura segreta 531%',
  '20: no place id or address, no occasion, reusable list or data of DB-10: only the text of the place'
);
select isnt(
  (select h.last_seen_at from public.household_helpers h where h.id = current_setting('test.h1')::uuid),
  null,
  '«Ultima visita»: the page writes last_seen_at'
);
select results_eq(
  $$ select p ->> 'status', p -> 'occurrences' from (select current_setting('test.page2')::jsonb as p) x $$,
  $$ values ('active', '[]'::jsonb) $$,
  'CA-6: a helper with nothing entrusted: active and no occurrence'
);

-- 7b, CA-25: rows of event_helpers left on purpose (by the owner) on a «Solo io», an
-- «Occupato», a «Solo alcune persone» and an imported event.
insert into public.event_helpers (event_id, ride_leg, helper_id, household_id)
values
  ('d5310000-0000-4000-8000-000000000004', 'escort', current_setting('test.h1')::uuid, '11111111-1111-4111-8111-111111111111'),
  ('d5310000-0000-4000-8000-000000000005', 'escort', current_setting('test.h1')::uuid, '11111111-1111-4111-8111-111111111111'),
  ('d5310000-0000-4000-8000-000000000006', 'escort', current_setting('test.h1')::uuid, '11111111-1111-4111-8111-111111111111');

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  pg_temp.occ(public.get_helper_page(current_setting('test.t1'))),
  pg_temp.occ(current_setting('test.page')::jsonb),
  'CA-25, 7b: a row left on «Solo io», «Occupato» or «Solo alcune persone» shows nothing'
);
select is(
  array[
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000004', pg_temp.d(2), 'escort', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000005', pg_temp.d(2), 'escort', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000006', pg_temp.d(2), 'escort', 'yes')
  ]::text[],
  array['unavailable', 'unavailable', 'unavailable'],
  'CA-25, 7b: and answering on them gives unavailable'
);
reset role;
select is((select count(*)::integer from public.helper_responses), 0, 'CA-25: nothing saved');
delete from public.event_helpers a
where a.event_id in ('d5310000-0000-4000-8000-000000000004', 'd5310000-0000-4000-8000-000000000005',
                     'd5310000-0000-4000-8000-000000000006');

-- ---------------------------------------------------------------------------
-- 12, CA-15, CA-16. The answers
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes')::text,
  'saved',
  'CA-15: «Ok, ci penso io» on an occurrence not started gives saved'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id, n.kind::text, n.helper_id, n.occurrence_date, n.ride_leg::text
     from public.notifications n where n.helper_id is not null order by n.recipient_member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'helper_accepted', current_setting('test.h1')::uuid,
             pg_temp.d(1), 'pickup'),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 'helper_accepted', current_setting('test.h1')::uuid,
             pg_temp.d(1), 'pickup') $$,
  'CA-15: every adult with an account receives helper_accepted'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select (select count(*)::integer from public.notifications n where n.kind = 'helper_accepted'),
            (select r.response::text from public.helper_responses r
             where r.event_id = 'd5310000-0000-4000-8000-000000000001' and r.occurrence_date = pg_temp.d(1)) $$,
  $$ values (1, 'yes') $$,
  'CA-15: Marco sees his notification and reads response = yes'
);
reset role;

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes')::text,
  'saved',
  '12: the same answer again gives saved'
);
reset role;
select results_eq(
  $$ select (select r.change_count::integer from public.helper_responses r
             where r.event_id = 'd5310000-0000-4000-8000-000000000001' and r.occurrence_date = pg_temp.d(1)),
            (select count(*)::integer from public.notifications n where n.helper_id is not null) $$,
  $$ values (1, 2) $$,
  '12: the same answer writes nothing and notifies nothing'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'no')::text,
  'saved',
  '12: «Non posso» after «Ok» gives saved'
);
select is(
  public.get_helper_page(current_setting('test.t1')) -> 'occurrences' -> 1 ->> 'response',
  'no',
  '12: the page shows the answer'
);
reset role;
select results_eq(
  $$ select r.response::text, r.change_count::integer from public.helper_responses r $$,
  $$ values ('no', 2) $$,
  '12: one row with no, counted twice'
);
select results_eq(
  $$ select n.recipient_member_id, n.kind::text from public.notifications n
     where n.helper_id is not null and n.read_at is null order by 1 $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'helper_declined'),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 'helper_declined') $$,
  '12: one unread notification per adult, the new answer replaces the previous one'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000003', pg_temp.d(0), 'escort', 'yes')::text,
  'already_started',
  'CA-16: an occurrence already started (all day today) gives already_started'
);
select is(
  array[
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000002', pg_temp.d(7), 'escort', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000007', pg_temp.d(2), 'escort', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'escort', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(2), 'pickup', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(3), 'pickup', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(9), 'pickup', 'yes')
  ]::text[],
  array['unavailable', 'unavailable', 'unavailable', 'unavailable', 'unavailable', 'unavailable'],
  'CA-16: out of the window, not entrusted, other way, removed, given to a person, beyond: unavailable'
);
select is(
  array[
    public.respond_helper_occurrence(repeat('0123456789abcdef', 4), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes'),
    public.respond_helper_occurrence('not-a-token', 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes'),
    public.respond_helper_occurrence(upper(current_setting('test.t1')), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes'),
    public.respond_helper_occurrence(null, 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), null, pg_temp.d(1), 'pickup', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', null, 'pickup', 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), null, 'yes'),
    public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', null)
  ]::text[],
  array['unavailable', 'unavailable', 'unavailable', 'unavailable', 'unavailable', 'unavailable', 'unavailable',
        'unavailable'],
  'CA-16: unknown or malformed token, null arguments: unavailable, never an error'
);
select is(
  public.get_helper_page('not-a-token'),
  '{"status": "unknown"}'::jsonb,
  'a malformed token gives only unknown'
);
select is(
  public.get_helper_page(null),
  '{"status": "unknown"}'::jsonb,
  'a null token gives only unknown'
);
-- Ten writes on the same occurrence, then the eleventh.
select is(
  (select array_agg(
     public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(6),
                                      'pickup', case when i % 2 = 1 then 'yes' else 'no' end::public.helper_response)::text
     order by i)
   from generate_series(1, 10) i),
  array_fill('saved'::text, array[10]),
  '12: ten changes on the same occurrence are saved'
);
select is(
  public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(6), 'pickup', 'yes')::text,
  'too_many_changes',
  'CA-16: the eleventh change gives too_many_changes'
);
reset role;
select results_eq(
  $$ select r.occurrence_date, r.response::text, r.change_count::integer
     from public.helper_responses r order by r.occurrence_date $$,
  $$ values (pg_temp.d(1), 'no', 2), (pg_temp.d(6), 'no', 10) $$,
  'CA-16: nothing saved by the refused answers'
);

-- 12b, CA-27: 30 writes of the link in the last 60 minutes (12 made above, 18 recorded by the
-- owner), then the thirty-first.
insert into private.helper_link_writes (link_id, created_at)
select pg_temp.link_id(current_setting('test.t1')), now() - interval '10 minutes'
from generate_series(1, 18);
select set_config('test.notes', (select count(*) from public.notifications)::text, true);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(5), 'pickup', 'yes')::text,
  'rate_limited',
  'CA-27: the thirty-first answer of the link in 60 minutes gives rate_limited'
);
reset role;
select results_eq(
  $$ select (select count(*)::integer from public.helper_responses r where r.occurrence_date = pg_temp.d(5)),
            (select count(*)::integer from public.notifications) $$,
  $$ values (0, current_setting('test.notes')::integer) $$,
  'CA-27: nothing saved, no notification'
);
update private.helper_link_writes w
set created_at = now() - interval '61 minutes'
where w.link_id = pg_temp.link_id(current_setting('test.t1'));
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(5), 'pickup', 'yes')::text,
  'saved',
  '12b: after 60 minutes the answer is saved again'
);
reset role;
select is(
  (select count(*)::integer from private.helper_link_writes w where w.link_id = pg_temp.link_id(current_setting('test.t1'))),
  1,
  '12b: the writes older than one hour are deleted by the function'
);

-- ---------------------------------------------------------------------------
-- 11, CA-14. Only POST
-- ---------------------------------------------------------------------------
update public.household_helpers h set last_seen_at = null where h.id = current_setting('test.h1')::uuid;
select set_config('test.notes', (select count(*) from public.notifications)::text, true);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
set local request.method to 'GET';
select throws_ok($$ select public.get_helper_page(current_setting('test.t1')) $$, 'P0001', 'use POST', 'CA-14: get_helper_page refuses GET');
select throws_ok($$ select public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes') $$,
  'P0001', 'use POST', 'CA-14: respond_helper_occurrence refuses GET');
select throws_ok($$ select public.request_helper_relay(current_setting('test.t2')) $$, 'P0001', 'use POST', 'CA-14: request_helper_relay refuses GET');
set local request.method to 'HEAD';
select throws_ok($$ select public.get_helper_page(current_setting('test.t1')) $$, 'P0001', 'use POST', '11: get_helper_page refuses HEAD');
select throws_ok($$ select public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes') $$,
  'P0001', 'use POST', '11: respond_helper_occurrence refuses HEAD');
select throws_ok($$ select public.request_helper_relay(current_setting('test.t2')) $$, 'P0001', 'use POST', '11: request_helper_relay refuses HEAD');
set local request.method to 'PUT';
select throws_ok($$ select public.get_helper_page(current_setting('test.t1')) $$, 'P0001', 'use POST', '11: get_helper_page refuses PUT');
select throws_ok($$ select public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes') $$,
  'P0001', 'use POST', '11: respond_helper_occurrence refuses PUT');
select throws_ok($$ select public.request_helper_relay(current_setting('test.t2')) $$, 'P0001', 'use POST', '11: request_helper_relay refuses PUT');
set local request.method to 'PATCH';
select throws_ok($$ select public.get_helper_page(current_setting('test.t1')) $$, 'P0001', 'use POST', '11: get_helper_page refuses PATCH');
select throws_ok($$ select public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes') $$,
  'P0001', 'use POST', '11: respond_helper_occurrence refuses PATCH');
select throws_ok($$ select public.request_helper_relay(current_setting('test.t2')) $$, 'P0001', 'use POST', '11: request_helper_relay refuses PATCH');
set local request.method to 'DELETE';
select throws_ok($$ select public.get_helper_page(current_setting('test.t1')) $$, 'P0001', 'use POST', '11: get_helper_page refuses DELETE');
select throws_ok($$ select public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes') $$,
  'P0001', 'use POST', '11: respond_helper_occurrence refuses DELETE');
select throws_ok($$ select public.request_helper_relay(current_setting('test.t2')) $$, 'P0001', 'use POST', '11: request_helper_relay refuses DELETE');
reset role;
select results_eq(
  $$ select (select h.last_seen_at from public.household_helpers h where h.id = current_setting('test.h1')::uuid),
            (select r.response::text from public.helper_responses r where r.occurrence_date = pg_temp.d(1)),
            (select count(*)::integer from public.notifications) $$,
  $$ values (null::timestamptz, 'no', current_setting('test.notes')::integer) $$,
  'CA-14: refused before reading: last_seen_at unchanged, nothing written'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'GET';
select throws_ok($$ select * from public.create_helper('Amico', 'friend', 'one_month') $$, 'P0001', 'use POST', '5.1: create_helper refuses GET');
reset role;
-- Without a method (SQL directly): it works.
set local request.method to '';
select is(pg_temp.status(current_setting('test.t1')), 'active', '11: without a method (SQL directly) the page works');
set local request.method to 'POST';

-- ---------------------------------------------------------------------------
-- 11b, CA-26. The session of the caller is never read
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select set_config('test.r_anon', public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes')::text, true);
select set_config('test.page_anon', public.get_helper_page(current_setting('test.t1'))::text, true);
select set_config('test.u_anon', (public.get_helper_page(repeat('0123456789abcdef', 4)))::text, true);
select lives_ok($$ select public.request_helper_relay(current_setting('test.t1')) $$, '11b: anon «Avvisa» on an active link');
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.get_helper_page(current_setting('test.t1')), current_setting('test.page_anon')::jsonb,
  'CA-26: an adult of Casa Bianchi gets the same page as anon');
select is(public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'no')::text,
  current_setting('test.r_anon'), 'CA-26: and the same outcome');
select is(public.get_helper_page(repeat('0123456789abcdef', 4)), current_setting('test.u_anon')::jsonb,
  'CA-26: and the same unknown');
select lives_ok($$ select public.request_helper_relay(current_setting('test.t1')) $$, '11b: Giulia «Avvisa» on an active link');
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.respond_helper_occurrence(current_setting('test.t1'), 'd5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'pickup', 'yes')::text,
  current_setting('test.r_anon'), 'CA-26: an adult of Casa D''Angelo gets the same outcome as anon');
select is(public.get_helper_page(current_setting('test.t1')), current_setting('test.page_anon')::jsonb,
  'CA-26: and the same page');
select lives_ok($$ select public.request_helper_relay(current_setting('test.t1')) $$, '11b: Marco «Avvisa» on an active link');
reset role;
select results_eq(
  $$ select (select r.change_count::integer from public.helper_responses r where r.occurrence_date = pg_temp.d(1)),
            (select count(*)::integer from public.notifications n
             where n.household_id = '22222222-2222-4222-8222-222222222222' and n.helper_id is not null),
            (select count(*)::integer from public.notifications n where n.kind = 'helper_link_requested'),
            (select string_agg(n.kind::text, ',' order by n.recipient_member_id) from public.notifications n
             where n.helper_id is not null and n.read_at is null and n.occurrence_date = pg_temp.d(1)) $$,
  $$ values (5, 0, 0, 'helper_accepted,helper_accepted') $$,
  'CA-26: the same effects from every caller (three writes, Casa D''Angelo notified, nothing for Casa Bianchi, no «Avvisa» on an active link)'
);

-- ---------------------------------------------------------------------------
-- 3, 4, CA-8, CA-9, CA-23. Isolation, anon, direct writes
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select set_config('test.hb1', c.helper_id::text, true), set_config('test.tb1', c.token, true)
from public.create_helper('Nonna Pina', 'grandparent', 'one_month') c;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_event_helper('b5310000-0000-4000-8000-000000000002', 'pickup', current_setting('test.hb1')::uuid) $$,
  'Giulia entrusts «Lo riprende» of «Nuoto Leo» to Nonna Pina'
);
select results_eq(
  $$ select (select count(*)::integer from public.household_helpers where household_id = '11111111-1111-4111-8111-111111111111'),
            (select count(*)::integer from public.event_helpers where household_id = '11111111-1111-4111-8111-111111111111'),
            (select count(*)::integer from public.helper_responses where household_id = '11111111-1111-4111-8111-111111111111'),
            (select count(*)::integer from public.household_helpers),
            (select count(*)::integer from public.household_members where household_id = '11111111-1111-4111-8111-111111111111') $$,
  $$ values (0, 0, 0, 1, 0) $$,
  'CA-9: Giulia gets no row of Casa D''Angelo (helpers, ways, answers, numbers) and sees her own helper'
);
select throws_ok($$ select public.get_helper_link(current_setting('test.h1')::uuid) $$, '42501', 'helper not available',
  'CA-9: get_helper_link with a helper of A: error');
select throws_ok($$ select public.renew_helper_access(current_setting('test.h1')::uuid, 'one_month') $$, '42501', 'helper not available',
  'CA-9: renew_helper_access with a helper of A: error');
select throws_ok($$ select public.regenerate_helper_link(current_setting('test.h1')::uuid) $$, '42501', 'helper not available',
  'CA-9: regenerate_helper_link with a helper of A: error');
select throws_ok($$ select public.revoke_helper(current_setting('test.h1')::uuid) $$, '42501', 'helper not available',
  'CA-9: revoke_helper with a helper of A: error');
select throws_ok($$ select public.revoke_helper('00000000-0000-4000-8000-000000000531') $$, '42501', 'helper not available',
  'CA-9: an id that does not exist: the same error');
select throws_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000007', 'escort', current_setting('test.hb1')::uuid) $$,
  '42501', 'event not available', '3: set_event_helper on an event of A: error');
select throws_ok(
  $$ select public.set_event_helper('b5310000-0000-4000-8000-000000000003', 'escort', current_setting('test.h1')::uuid) $$,
  '42501', 'helper not available', '3: set_event_helper with a helper of A on an event of B: error');
select throws_ok(
  $$ select public.set_event_helper('b5310000-0000-4000-8000-000000000001', 'escort', current_setting('test.hb1')::uuid) $$,
  '42501', 'imported events change only on their calendar', '15: an imported event: error');
select throws_ok(
  $$ insert into public.household_helpers (household_id, name, relation, expires_at)
     values ('22222222-2222-4222-8222-222222222222', 'X', 'friend', now()) $$,
  '42501', null, '4: no direct insert into household_helpers, also for the administrator');
select throws_ok($$ update public.household_helpers set name = 'X' $$, '42501', null, '4: no direct update of household_helpers');
select throws_ok($$ delete from public.household_helpers $$, '42501', null, '4: no direct delete from household_helpers');
select throws_ok(
  $$ insert into public.event_helpers (event_id, ride_leg, helper_id, household_id)
     values ('b5310000-0000-4000-8000-000000000003', 'escort', current_setting('test.hb1')::uuid, '22222222-2222-4222-8222-222222222222') $$,
  '42501', null, '4: no direct insert into event_helpers');
select throws_ok($$ update public.event_helpers set ride_leg = 'escort' $$, '42501', null, '4: no direct update of event_helpers');
select throws_ok($$ delete from public.event_helpers $$, '42501', null, '4: no direct delete from event_helpers');
select throws_ok(
  $$ insert into public.helper_responses (event_id, occurrence_date, ride_leg, helper_id, household_id, response)
     values ('b5310000-0000-4000-8000-000000000002', pg_temp.d(1), 'pickup', current_setting('test.hb1')::uuid, '22222222-2222-4222-8222-222222222222', 'yes') $$,
  '42501', null, '4: no direct insert into helper_responses');
select throws_ok($$ update public.helper_responses set response = 'yes' $$, '42501', null, '4: no direct update of helper_responses');
select throws_ok($$ delete from public.helper_responses $$, '42501', null, '4: no direct delete from helper_responses');
select throws_ok($$ select 1 from private.helper_links $$, '42501', null, '4: authenticated cannot read private.helper_links');
select throws_ok($$ select private.purge_household_helpers(now()) $$, '42501', null, 'CA-23, CA-28: authenticated cannot run the cleanup');
select throws_ok($$ select private.helper_link_of_token(current_setting('test.t1')) $$, '42501', null, 'CA-23: authenticated cannot run a private function');
select throws_ok(
  $$ update public.household_members set emergency_phone = '02 1234567' where id = 'b1000000-0000-4000-8000-000000000001' $$,
  '42501', null, '16: not even the adult writes emergency_phone directly');
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select (select count(*)::integer from public.household_helpers where household_id = '22222222-2222-4222-8222-222222222222'),
            (select count(*)::integer from public.event_helpers where household_id = '22222222-2222-4222-8222-222222222222'),
            (select count(*)::integer from public.helper_responses where household_id = '22222222-2222-4222-8222-222222222222') $$,
  $$ values (0, 0, 0) $$,
  'CA-9: Marco gets no row of Casa Bianchi'
);
select throws_ok($$ select public.revoke_helper(current_setting('test.hb1')::uuid) $$, '42501', 'helper not available',
  'CA-9: revoke_helper with a helper of B: error');
select throws_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000007', 'escort', current_setting('test.hb1')::uuid) $$,
  '42501', 'helper not available', '3: set_event_helper with a helper of B on an event of A: error');
select throws_ok(
  $$ select public.set_event_helper('b5310000-0000-4000-8000-000000000002', 'pickup', null) $$,
  '42501', 'event not available', '3: taking the helper away from an event of B: error');
reset role;
select results_eq(
  $$ select pg_temp.status(current_setting('test.t1')), pg_temp.status(current_setting('test.tb1')),
            (select count(*)::integer from public.household_helpers),
            (select count(*)::integer from private.helper_links),
            (select count(*)::integer from public.event_helpers) $$,
  $$ values ('active', 'active', 5, 5, 4) $$,
  'CA-9: nothing changed by the calls with the ids of the other household'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.household_helpers $$, '42501', null, 'CA-8: anon cannot read household_helpers');
select throws_ok($$ select 1 from public.event_helpers $$, '42501', null, 'CA-8: anon cannot read event_helpers');
select throws_ok($$ select 1 from public.helper_responses $$, '42501', null, 'CA-8: anon cannot read helper_responses');
select throws_ok($$ select 1 from public.contacts $$, '42501', null, 'CA-8: anon cannot read contacts');
select throws_ok($$ select 1 from private.helper_links $$, '42501', null, 'CA-8: anon cannot read private.helper_links');
select is_empty(
  $$ select * from pg_temp.anon_readable_rows() $$,
  '0, CA-8: without account no table or view of public gives any row (the helper reads only through 5.2)'
);
select throws_ok($$ select * from public.create_helper('X', 'friend', 'one_month') $$, '42501', null, 'CA-23: anon cannot run create_helper');
select throws_ok($$ select public.get_helper_link(current_setting('test.h1')::uuid) $$, '42501', null, 'CA-23: anon cannot run get_helper_link');
select throws_ok($$ select public.renew_helper_access(current_setting('test.h1')::uuid, 'one_month') $$, '42501', null, 'CA-23: anon cannot run renew_helper_access');
select throws_ok($$ select public.regenerate_helper_link(current_setting('test.h1')::uuid) $$, '42501', null, 'CA-23: anon cannot run regenerate_helper_link');
select throws_ok($$ select public.revoke_helper(current_setting('test.h1')::uuid) $$, '42501', null, 'CA-23: anon cannot run revoke_helper');
select throws_ok($$ select public.set_event_helper('d5310000-0000-4000-8000-000000000007', 'escort', current_setting('test.h1')::uuid) $$,
  '42501', null, 'CA-23: anon cannot run set_event_helper');
select throws_ok($$ select public.set_my_emergency_phone('02 1234567') $$, '42501', null, 'CA-23: anon cannot run set_my_emergency_phone');
select throws_ok($$ select private.purge_household_helpers(now()) $$, '42501', null, 'CA-23, CA-28: anon cannot run the cleanup');
select throws_ok($$ select private.helper_assigned_occurrences(current_setting('test.h1')::uuid) $$, '42501', null, 'CA-23: anon cannot run a private function');
select throws_ok(
  $$ select public.dismiss_today_card(null, null, null, null, null, null, null) $$,
  '42501', null, '§11: dismiss_today_card is not for anon (cards of Oggi only for the adults)');
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok($$ select private.purge_household_helpers(now()) $$, '42501', null, 'CA-28: service_role cannot run the cleanup');
select throws_ok($$ select private.notify_expiring_helpers(now()) $$, '42501', null, 'CA-23: service_role cannot run helper_expiring');
reset role;

-- ---------------------------------------------------------------------------
-- 15, 19, CA-19. Coherence with DB-1 and DB-12
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000008', 'escort', current_setting('test.h1')::uuid) $$,
  '15: Marco entrusts «Lo porta» of «Calcio» (Laura before)'
);
select results_eq(
  $$ select e.escort_member_id, e.escort_undecided from public.events e where e.id = 'd5310000-0000-4000-8000-000000000008' $$,
  $$ values (null::uuid, false) $$,
  '15: entrusting empties the person of the way'
);
update public.events set escort_member_id = 'a1000000-0000-4000-8000-000000000002'
where id = 'd5310000-0000-4000-8000-000000000008';
select is(
  (select count(*)::integer from public.event_helpers where event_id = 'd5310000-0000-4000-8000-000000000008'),
  0,
  'CA-19: writing a person in «Lo porta» takes the helper away'
);
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000008', 'escort', current_setting('test.h1')::uuid) $$,
  '15: entrusted again'
);
select lives_ok(
  $$ select public.set_event_ride('d5310000-0000-4000-8000-000000000008', 'escort', 'each_time', array[]::uuid[]) $$,
  '15: «Si decide ogni volta» on the way'
);
select is(
  (select count(*)::integer from public.event_helpers where event_id = 'd5310000-0000-4000-8000-000000000008'),
  0,
  '15: «Da decidere» takes the helper away'
);
select lives_ok(
  $$ select public.set_event_ride('d5310000-0000-4000-8000-000000000008', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '15: «A turno» on the way'
);
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000008', 'escort', current_setting('test.h1')::uuid) $$,
  '15: entrusted on a way «A turno»'
);
select results_eq(
  $$ select (select count(*)::integer from public.event_ride_rotations where event_id = 'd5310000-0000-4000-8000-000000000008'),
            (select count(*)::integer from public.event_helpers where event_id = 'd5310000-0000-4000-8000-000000000008') $$,
  $$ values (0, 1) $$,
  '15: entrusting removes «A turno» of the way'
);
select lives_ok(
  $$ select public.set_event_ride('d5310000-0000-4000-8000-000000000008', 'escort', 'rotation',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) $$,
  '15: «A turno» again'
);
select is(
  (select count(*)::integer from public.event_helpers where event_id = 'd5310000-0000-4000-8000-000000000008'),
  0,
  '15, DB-12: «A turno» takes the helper away (the helper is never in a rotation)'
);
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000008', 'escort', current_setting('test.h1')::uuid) $$,
  '15: entrusted again'
);
update public.events set visibility = 'private' where id = 'd5310000-0000-4000-8000-000000000008';
select is(
  (select count(*)::integer from public.event_helpers where event_id = 'd5310000-0000-4000-8000-000000000008'),
  0,
  'CA-19: «Solo io» takes the helper away'
);
select throws_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000008', 'escort', current_setting('test.h1')::uuid) $$,
  '23514', 'helpers only on events of the whole household', '15: no helper on a «Solo io»'
);
update public.events set visibility = 'household' where id = 'd5310000-0000-4000-8000-000000000008';
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000008', 'escort', current_setting('test.h1')::uuid) $$,
  '15: entrusted again'
);
update public.events set visibility = 'selected' where id = 'd5310000-0000-4000-8000-000000000008';
select is(
  (select count(*)::integer from public.event_helpers where event_id = 'd5310000-0000-4000-8000-000000000008'),
  0,
  '15: «Solo alcune persone» takes the helper away'
);
update public.events set visibility = 'household' where id = 'd5310000-0000-4000-8000-000000000008';
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000008', 'escort', current_setting('test.h1')::uuid) $$,
  '19: entrusted again'
);
reset role;
-- 19: the same triggers with the administrative key.
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
update public.events set escort_undecided = true where id = 'd5310000-0000-4000-8000-000000000008';
reset role;
select is(
  (select count(*)::integer from public.event_helpers where event_id = 'd5310000-0000-4000-8000-000000000008'),
  0,
  '19: with service_role the same trigger takes the helper away'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000003', 'escort', null) $$,
  '15: null takes the helper away from «Gita»'
);
reset role;
select results_eq(
  $$ select (select count(*)::integer from public.event_helpers where event_id = 'd5310000-0000-4000-8000-000000000003'),
            (select count(*)::integer from public.events where id in ('d5310000-0000-4000-8000-000000000003',
                                                                      'd5310000-0000-4000-8000-000000000008')) $$,
  $$ values (0, 2) $$,
  '15: the way is empty, the events stay'
);
-- An imported event: the link that makes it imported takes the helpers away.
insert into public.event_helpers (event_id, ride_leg, helper_id, household_id)
values ('b5310000-0000-4000-8000-000000000003', 'escort', current_setting('test.hb1')::uuid, '22222222-2222-4222-8222-222222222222');
insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
values ('22222222-2222-4222-8222-222222222222', 'b5310000-0000-4000-8000-000000000003',
        'e2000000-0000-4000-8000-000000000001', 'imported', 'fake-531-imported-2');
select is(
  (select count(*)::integer from public.event_helpers where event_id = 'b5310000-0000-4000-8000-000000000003'),
  0,
  '15: an event that becomes imported loses its helpers'
);
-- 7b, CA-25 on an imported event: a row left on purpose by the owner.
insert into public.event_helpers (event_id, ride_leg, helper_id, household_id)
values ('b5310000-0000-4000-8000-000000000001', 'escort', current_setting('test.hb1')::uuid, '22222222-2222-4222-8222-222222222222');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select results_eq(
  $$ select pg_temp.occ(public.get_helper_page(current_setting('test.tb1'))),
            public.respond_helper_occurrence(current_setting('test.tb1'), 'b5310000-0000-4000-8000-000000000001', pg_temp.d(1), 'escort', 'yes')::text $$,
  $$ values (array['02|' || pg_temp.d(1) || '|pickup|Nuoto Leo'], 'unavailable') $$,
  'CA-25: an imported event does not appear and answering on it gives unavailable'
);
reset role;
delete from public.event_helpers where event_id = 'b5310000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- «Tutti i prossimi»: the helpers stay on the new part
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.split', private.split_event_series('d5310000-0000-4000-8000-000000000001', pg_temp.d(5))::text, true);
reset request.jwt.claims;
select results_eq(
  $$ select (select a.helper_id from public.event_helpers a
             where a.event_id = current_setting('test.split')::uuid and a.ride_leg = 'pickup'),
            (select count(*)::integer from public.helper_responses r
             where r.event_id = current_setting('test.split')::uuid and r.occurrence_date in (pg_temp.d(5), pg_temp.d(6))),
            (select count(*)::integer from public.helper_responses r
             where r.event_id = 'd5310000-0000-4000-8000-000000000001' and r.occurrence_date = pg_temp.d(1)) $$,
  $$ values (current_setting('test.h1')::uuid, 2, 1) $$,
  'split: the new part keeps the helper; the answers of its occurrences follow it, the older ones stay'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  pg_temp.occ(public.get_helper_page(current_setting('test.t1'))),
  array[
    '01|' || pg_temp.d(1) || '|pickup|Ritorno da scuola',
    right(current_setting('test.split'), 2) || '|' || pg_temp.d(5) || '|pickup|Ritorno anticipato',
    right(current_setting('test.split'), 2) || '|' || pg_temp.d(6) || '|pickup|Ritorno da scuola'
  ],
  'split: the page shows the same occurrences (without «Gita», taken away above)'
);
reset role;

-- ---------------------------------------------------------------------------
-- 16, CA-29. The number for the emergencies
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$ select public.set_my_emergency_phone('abc') $$, '22023', 'phone number not valid', '16: letters: 22023');
select throws_ok($$ select public.set_my_emergency_phone('12345') $$, '22023', 'phone number not valid', '16: fewer than 6 digits: 22023');
select throws_ok($$ select public.set_my_emergency_phone('+39 333 123456789012') $$, '22023', 'phone number not valid', '16: more than 20 characters: 22023');
select lives_ok($$ select public.set_my_emergency_phone('02 555 1234') $$, '16: Laura writes her number');
reset role;
select throws_ok(
  $$ update public.household_members set emergency_phone = '02 555 1234' where id = 'a1000000-0000-4000-8000-000000000003' $$,
  '23514', null, '16: a child cannot have a number');
select throws_ok(
  $$ update public.household_members set emergency_phone = '02 555 1234' where id = 'b1000000-0000-4000-8000-000000000004' $$,
  '23514', null, '16: an adult without account cannot have a number');
select throws_ok(
  $$ update public.household_members set emergency_phone = '02 555 1234' where id = 'a1000000-0000-4000-8000-000000000005' $$,
  '23514', null, '16: a pet cannot have a number');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  public.get_helper_page(current_setting('test.t1')) -> 'emergency',
  '[{"name": "Marco", "color": "pomodoro", "phone": "+39 333 1234567"},
    {"name": "Laura", "color": "glicine", "phone": "02 555 1234"}]'::jsonb,
  '6: both numbers, in the order of the household'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.set_my_emergency_phone('') $$, 'CA-29: Marco empties his number');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  public.get_helper_page(current_setting('test.t1')) -> 'emergency',
  '[{"name": "Laura", "color": "glicine", "phone": "02 555 1234"}]'::jsonb,
  'CA-29: at the next call Marco is not in emergency any more'
);
reset role;
select is(
  (select h.emergency_phone from public.household_members h where h.id = 'a1000000-0000-4000-8000-000000000001'),
  null,
  'CA-29: the number is gone'
);
select is_empty(
  $$ select p.proname from pg_proc p
     where p.oid in ('public.invitation_preview(text)'::regprocedure, 'public.get_public_wishlist(text, text)'::regprocedure,
                     'public.get_public_wishlist_photo(text, uuid)'::regprocedure,
                     'public.reserve_public_wishlist_item(text, uuid, text, text)'::regprocedure)
       and p.prosrc like '%emergency_phone%' $$,
  '16: the number is not in the preview of the invitation nor in the public wish list'
);

-- ---------------------------------------------------------------------------
-- 5b, 9, 10, CA-11, CA-12, CA-13, CA-17, CA-24, CA-30. Renewal, new link, expiry
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select set_config('test.t2b', public.renew_helper_access(current_setting('test.h2')::uuid, 'three_months', '00000000-0000-4000-8000-0000000005b1'), true);
select is(
  public.renew_helper_access(current_setting('test.h2')::uuid, 'three_months', '00000000-0000-4000-8000-0000000005b1'),
  current_setting('test.t2b'),
  'retry: the same renewal again gives the same token'
);
reset role;
select results_eq(
  $$ select current_setting('test.t2b') ~ '^[0-9a-f]{64}$' and current_setting('test.t2b') <> current_setting('test.t2'),
            pg_temp.status(current_setting('test.t2')), pg_temp.status(current_setting('test.t2b')),
            (select h.expires_at from public.household_helpers h where h.id = current_setting('test.h2')::uuid) $$,
  $$ values (true, 'closed', 'active',
             ((((current_setting('test.d')::date + interval '3 months')::date + interval '3 months')::date + 1)::timestamp
              at time zone 'Europe/Rome')) $$,
  'CA-11, 9: Laura renews: the old token is closed, the new one active, the expiry counted from the last valid day'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select set_config('test.closed', public.get_helper_page(current_setting('test.t2'))::text, true);
reset role;
select is(
  current_setting('test.closed')::jsonb,
  '{"status": "closed", "household_name": "Casa D''Angelo", "adult_names": ["Marco", "Laura"], "can_relay": true}'::jsonb,
  'CA-11, tavola 04: closed gives only the household, the adults with an account and «Avvisa»'
);
select ok(
  current_setting('test.closed') not like '%02 555 1234%' and current_setting('test.closed') not like '%emergency%',
  'CA-30, 6b: no number with closed'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select lives_ok($$ select public.request_helper_relay(current_setting('test.t2')) $$, 'CA-17: «Avvisa» from a link closed by a renewal');
select lives_ok($$ select public.request_helper_relay(current_setting('test.t2')) $$, 'CA-17: «Avvisa» a second time');
select is((public.get_helper_page(current_setting('test.t2')) ->> 'can_relay')::boolean, false, '13: after «Avvisa» can_relay is false');
reset role;
select results_eq(
  $$ select n.recipient_member_id, n.helper_id from public.notifications n where n.kind = 'helper_link_requested' order by 1 $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, current_setting('test.h2')::uuid),
            ('a1000000-0000-4000-8000-000000000002'::uuid, current_setting('test.h2')::uuid) $$,
  'CA-17: one helper_link_requested per adult with an account, only once'
);
-- The limit of 13 months.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.t2c', public.renew_helper_access(current_setting('test.h2')::uuid, 'three_months'), true);
select set_config('test.t2d', public.renew_helper_access(current_setting('test.h2')::uuid, 'three_months'), true);
select set_config('test.exp2', (select h.expires_at::text from public.household_helpers h where h.id = current_setting('test.h2')::uuid), true);
reset role;
select set_config('test.links2', (select count(*) from private.helper_links l where l.helper_id = current_setting('test.h2')::uuid)::text, true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.renew_helper_access(current_setting('test.h2')::uuid, 'three_months') $$,
  '23514', 'an access lasts at most 13 months', 'CA-13: a renewal beyond 13 months from today gives 23514'
);
reset role;
select results_eq(
  $$ select pg_temp.status(current_setting('test.t2d')),
            (select h.expires_at::text from public.household_helpers h where h.id = current_setting('test.h2')::uuid),
            (select count(*)::text from private.helper_links l where l.helper_id = current_setting('test.h2')::uuid) $$,
  $$ values ('active', current_setting('test.exp2'), current_setting('test.links2')) $$,
  'CA-13, 10: the refused renewal leaves nothing: same token active, same expiry, no new link'
);
-- The rules of the expiry (file §2), on days of the future.
select results_eq(
  $$ select private.helper_last_valid_day(private.helper_expires_at(d, p))
     from (values (date '2031-11-18', 'three_months'::public.helper_access_duration),
                  (date '2032-02-18', 'three_months'), (date '2031-01-31', 'one_month'),
                  (date '2032-01-31', 'one_month'), (date '2031-03-10', 'until_june'),
                  (date '2031-06-30', 'until_june'), (date '2031-09-15', 'until_june')) t (d, p) $$,
  $$ values (date '2032-02-18'), (date '2032-05-18'), (date '2031-02-28'), (date '2032-02-29'),
            (date '2031-06-30'), (date '2032-06-30'), (date '2032-06-30') $$,
  '2: the cases of the expiry (invitation, renewal, end of month, leap year, until June before and after)'
);
select is(
  (private.helper_expires_at(date '2031-11-18', 'three_months') at time zone 'Europe/Rome')::time,
  time '00:00',
  '2: expires_at is 00:00 Europe/Rome of the day after the last valid day'
);
-- CA-24: a new link near the limit (expiry put 13 months less one day from today by the owner).
update public.household_helpers h
set expires_at = ((current_setting('test.d')::date + interval '13 months')::date - 1)::timestamp at time zone 'Europe/Rome'
where h.id = current_setting('test.h4')::uuid;
select set_config('test.exp4', (select h.expires_at::text from public.household_helpers h where h.id = current_setting('test.h4')::uuid), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.t4b', public.regenerate_helper_link(current_setting('test.h4')::uuid, '00000000-0000-4000-8000-0000000005c1'), true);
select is(
  public.regenerate_helper_link(current_setting('test.h4')::uuid, '00000000-0000-4000-8000-0000000005c1'),
  current_setting('test.t4b'),
  'retry: the same «Rigenera il link» again gives the same token, no third link'
);
select throws_ok(
  $$ select public.renew_helper_access(current_setting('test.h4')::uuid, 'one_month') $$,
  '23514', null, 'CA-13: there a renewal is refused'
);
select set_config('test.t4c', public.get_helper_link(current_setting('test.h4')::uuid), true);
reset role;
select results_eq(
  $$ select current_setting('test.t4b') ~ '^[0-9a-f]{64}$', pg_temp.status(current_setting('test.t4')),
            pg_temp.status(current_setting('test.t4b')),
            (select h.expires_at::text from public.household_helpers h where h.id = current_setting('test.h4')::uuid),
            (select count(*)::integer from private.helper_links l where l.helper_id = current_setting('test.h4')::uuid) $$,
  $$ values (true, 'closed', 'active', current_setting('test.exp4'), 2) $$,
  'CA-24, 5b: regenerate near the limit works: the old token is closed, the new one active, the expiry is the same'
);
select results_eq(
  $$ select current_setting('test.t4c') = current_setting('test.t4b'),
            (select count(distinct t)::integer from unnest(array[current_setting('test.t1'), current_setting('test.t2'),
               current_setting('test.t2b'), current_setting('test.t2c'), current_setting('test.t2d'),
               current_setting('test.t3'), current_setting('test.t4'), current_setting('test.t4b'),
               current_setting('test.tb1')]) t) $$,
  $$ values (true, 9) $$,
  '5: after «Rigenera il link», get_helper_link gives the new token; every token made is different'
);
-- CA-12: an expired helper (expiry put at 00:00 today by the owner).
update public.household_helpers h
set expires_at = pg_temp.at(pg_temp.d(0), '00:00')
where h.id = current_setting('test.h3')::uuid;
select set_config('test.links3', (select count(*) from private.helper_links l where l.helper_id = current_setting('test.h3')::uuid)::text, true);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select results_eq(
  $$ select p ->> 'status', pg_temp.keys(p) from (select public.get_helper_page(current_setting('test.t3')) as p) x $$,
  $$ values ('closed', array['adult_names', 'can_relay', 'household_name', 'status']) $$,
  'CA-12: an expired helper gives closed'
);
select is(
  public.respond_helper_occurrence(current_setting('test.t3'), 'd5310000-0000-4000-8000-000000000007', pg_temp.d(2), 'escort', 'yes')::text,
  'unavailable',
  'CA-16: an expired link: unavailable'
);
select lives_ok($$ select public.request_helper_relay(current_setting('test.t3')) $$, 'CA-17: «Avvisa» from an expired link');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select public.regenerate_helper_link(current_setting('test.h3')::uuid), public.get_helper_link(current_setting('test.h3')::uuid) $$,
  $$ values (null::text, null::text) $$,
  '5b: on an expired helper a new link is null'
);
select throws_ok(
  $$ select public.set_event_helper('d5310000-0000-4000-8000-000000000007', 'escort', current_setting('test.h3')::uuid) $$,
  '22023', 'the access of the helper has expired', '15: an expired helper cannot be entrusted'
);
reset role;
select results_eq(
  $$ select (select count(*)::text from private.helper_links l where l.helper_id = current_setting('test.h3')::uuid),
            pg_temp.status(current_setting('test.t3')),
            (select count(*)::integer from public.notifications n
             where n.kind = 'helper_link_requested' and n.helper_id = current_setting('test.h3')::uuid) $$,
  $$ values (current_setting('test.links3'), 'closed', 2) $$,
  '5b, CA-17: nothing changed by the new link; «Avvisa» from the expired link reached both adults'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.t3b', public.renew_helper_access(current_setting('test.h3')::uuid, 'one_month'), true);
reset role;
select results_eq(
  $$ select pg_temp.status(current_setting('test.t3')), pg_temp.status(current_setting('test.t3b')),
            (select h.expires_at from public.household_helpers h where h.id = current_setting('test.h3')::uuid) $$,
  $$ values ('closed', 'active', ((current_setting('test.d')::date + interval '1 month')::date + 1)::timestamp at time zone 'Europe/Rome') $$,
  '9: an expired helper renewed: from today, a new active token'
);

-- ---------------------------------------------------------------------------
-- 8, CA-10, CA-30. Revocation
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.t1b', public.regenerate_helper_link(current_setting('test.h1')::uuid), true);
reset role;
insert into public.notifications (household_id, recipient_member_id, kind, helper_id)
values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', 'helper_link_requested',
        current_setting('test.h1')::uuid);
select results_eq(
  $$ select (select count(*)::integer from public.notifications n where n.helper_id = current_setting('test.h1')::uuid) > 0,
            (select count(*)::integer from public.event_helpers a where a.helper_id = current_setting('test.h1')::uuid) > 0,
            pg_temp.status(current_setting('test.t1')), pg_temp.status(current_setting('test.t1b')) $$,
  $$ values (true, true, 'closed', 'active') $$,
  'CA-10: before the revocation Nonna Anna has notifications, ways, an old and a new link'
);
select set_config('test.notes', (select count(*) from public.notifications)::text, true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.revoke_helper(current_setting('test.h1')::uuid) $$, 'CA-10: Marco revokes Nonna Anna');
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select results_eq(
  $$ select public.get_helper_page(current_setting('test.t1b')), public.get_helper_page(current_setting('test.t1')) $$,
  $$ values ('{"status": "revoked"}'::jsonb, '{"status": "revoked"}'::jsonb) $$,
  'CA-10, D9: the token, and every older one, gives only {"status":"revoked"}'
);
select is(
  public.respond_helper_occurrence(current_setting('test.t1b'), current_setting('test.split')::uuid, pg_temp.d(6), 'pickup', 'yes')::text,
  'unavailable',
  'CA-16: a revoked link: unavailable'
);
select lives_ok($$ select public.request_helper_relay(current_setting('test.t1b')) $$, 'CA-17: «Avvisa» on a revoked link');
reset role;
select results_eq(
  $$ select (select count(*)::integer from public.household_helpers h where h.id = current_setting('test.h1')::uuid),
            (select count(*)::integer from public.event_helpers a where a.helper_id = current_setting('test.h1')::uuid),
            (select count(*)::integer from public.helper_responses r where r.helper_id = current_setting('test.h1')::uuid),
            (select count(*)::integer from public.notifications n where n.helper_id = current_setting('test.h1')::uuid),
            (select count(*)::integer from public.notifications n
             where n.kind = 'helper_link_requested' and n.household_id = '11111111-1111-4111-8111-111111111111'),
            (select count(*)::integer from public.events e
             where e.id in ('d5310000-0000-4000-8000-000000000001', current_setting('test.split')::uuid)
               and e.pickup_member_id is null and not e.pickup_undecided) $$,
  $$ values (0, 0, 0, 0, 4, 2) $$,
  'CA-10, CA-17: helper, ways, answers and notifications gone; no «Avvisa» from a revoked link; the events stay with the way empty'
);
select ok(
  (select bool_and(p::text not like '%555%' and p::text not like '%emergency%')
   from (values (public.get_helper_page(current_setting('test.t1b'))),
                (public.get_helper_page(repeat('0123456789abcdef', 4)))) t (p)),
  'CA-30: no number with revoked or unknown'
);

-- ---------------------------------------------------------------------------
-- 14, 17, 18, CA-18, CA-20, CA-21, CA-28. The job
-- ---------------------------------------------------------------------------
-- Casa Bianchi (prepared by the owner): Nonno Tino expired 31 days ago, Zia Lia expired 29
-- days ago, both with a way, an answer and a notification; Tata Sara with the last valid day
-- in 7 days. Casa Bianchi has then 4 helpers.
insert into public.household_helpers (id, household_id, name, relation, expires_at, created_by_member_id)
values
  ('b5310000-0000-4000-8000-0000000000a2', '22222222-2222-4222-8222-222222222222', 'Nonno Tino', 'grandparent',
   pg_temp.at(pg_temp.d(-31), '00:00'), 'b1000000-0000-4000-8000-000000000001'),
  ('b5310000-0000-4000-8000-0000000000a3', '22222222-2222-4222-8222-222222222222', 'Zia Lia', 'aunt_uncle',
   pg_temp.at(pg_temp.d(-29), '00:00'), 'b1000000-0000-4000-8000-000000000001'),
  ('b5310000-0000-4000-8000-0000000000a4', '22222222-2222-4222-8222-222222222222', 'Tata Sara', 'babysitter',
   pg_temp.at(pg_temp.d(8), '00:00'), 'b1000000-0000-4000-8000-000000000001');
select set_config('test.tb2', private.helper_new_link('22222222-2222-4222-8222-222222222222', 'b5310000-0000-4000-8000-0000000000a2'), true);
select set_config('test.tb3', private.helper_new_link('22222222-2222-4222-8222-222222222222', 'b5310000-0000-4000-8000-0000000000a3'), true);
insert into public.event_helpers (event_id, ride_leg, helper_id, household_id)
values
  ('b5310000-0000-4000-8000-000000000003', 'pickup', 'b5310000-0000-4000-8000-0000000000a2', '22222222-2222-4222-8222-222222222222'),
  ('b5310000-0000-4000-8000-000000000004', 'pickup', 'b5310000-0000-4000-8000-0000000000a3', '22222222-2222-4222-8222-222222222222');
insert into public.helper_responses (event_id, occurrence_date, ride_leg, helper_id, household_id, response)
values
  ('b5310000-0000-4000-8000-000000000003', pg_temp.d(1), 'pickup', 'b5310000-0000-4000-8000-0000000000a2', '22222222-2222-4222-8222-222222222222', 'yes'),
  ('b5310000-0000-4000-8000-000000000004', pg_temp.d(1), 'pickup', 'b5310000-0000-4000-8000-0000000000a3', '22222222-2222-4222-8222-222222222222', 'yes'),
  -- Answers of occurrences past by 31 and by 29 days (open question 8).
  ('b5310000-0000-4000-8000-000000000002', pg_temp.d(-31), 'pickup', current_setting('test.hb1')::uuid, '22222222-2222-4222-8222-222222222222', 'no'),
  ('b5310000-0000-4000-8000-000000000002', pg_temp.d(-29), 'pickup', current_setting('test.hb1')::uuid, '22222222-2222-4222-8222-222222222222', 'no');
insert into public.notifications (household_id, recipient_member_id, kind, helper_id)
values
  ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001', 'helper_link_requested', 'b5310000-0000-4000-8000-0000000000a2'),
  ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001', 'helper_link_requested', 'b5310000-0000-4000-8000-0000000000a3');
-- A write of a link older than one hour.
insert into private.helper_link_writes (link_id, created_at)
values (pg_temp.link_id(current_setting('test.tb3')), now() - interval '2 hours');

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select * from public.create_helper('Amico', 'friend', 'one_month') $$,
  'FN018', null, '14: the expired helpers count in the limit of 4'
);
reset role;

select is(private.run_scheduled_account_jobs(now()), 0, 'CA-20: the job runs without errors');
select results_eq(
  $$ select (select count(*)::integer from public.household_helpers h where h.id = 'b5310000-0000-4000-8000-0000000000a2'),
            (select count(*)::integer from public.event_helpers a where a.helper_id = 'b5310000-0000-4000-8000-0000000000a2'),
            (select count(*)::integer from public.helper_responses r where r.helper_id = 'b5310000-0000-4000-8000-0000000000a2'),
            (select count(*)::integer from public.notifications n where n.helper_id = 'b5310000-0000-4000-8000-0000000000a2'),
            (select count(*)::integer from private.helper_links l where l.token = current_setting('test.tb2')),
            pg_temp.status(current_setting('test.tb2')) $$,
  $$ values (0, 0, 0, 0, 0, 'unknown') $$,
  'CA-20: expired for more than 30 days: helper, ways, answers, notifications and link gone, the token unknown'
);
select results_eq(
  $$ select (select count(*)::integer from public.household_helpers h where h.id = 'b5310000-0000-4000-8000-0000000000a3'),
            (select count(*)::integer from public.event_helpers a where a.helper_id = 'b5310000-0000-4000-8000-0000000000a3'),
            (select count(*)::integer from public.helper_responses r where r.helper_id = 'b5310000-0000-4000-8000-0000000000a3'),
            (select count(*)::integer from public.notifications n where n.helper_id = 'b5310000-0000-4000-8000-0000000000a3'),
            pg_temp.status(current_setting('test.tb3')),
            pg_temp.status(current_setting('test.t1b')) $$,
  $$ values (1, 1, 1, 1, 'closed', 'revoked') $$,
  'CA-20: expired for 29 days everything stays; a link revoked today still says revoked'
);
select results_eq(
  $$ select (select count(*)::integer from private.helper_link_writes w where w.link_id = pg_temp.link_id(current_setting('test.tb3'))),
            (select array_agg(r.occurrence_date order by r.occurrence_date) from public.helper_responses r
             where r.helper_id = current_setting('test.hb1')::uuid) $$,
  $$ values (0, array[pg_temp.d(-29)]) $$,
  '17: the writes older than one hour and the answers of occurrences past by more than 30 days are gone'
);
select is(private.run_scheduled_account_jobs(now()), 0, 'CA-21: the job runs a second time');
select results_eq(
  $$ select n.recipient_member_id, n.helper_expires_at from public.notifications n
     where n.kind = 'helper_expiring' order by 1 $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, pg_temp.at(pg_temp.d(8), '00:00')),
            ('b1000000-0000-4000-8000-000000000002'::uuid, pg_temp.at(pg_temp.d(8), '00:00')) $$,
  'CA-21: one helper_expiring per adult with an account, also after two runs'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'helper_expiring'),
  1,
  '18: Paolo sees his helper_expiring'
);
reset role;
-- CA-28: a step of the helpers that fails is counted by the monitoring of the job.
alter table private.helper_link_writes rename to helper_link_writes_531;
select is(private.run_scheduled_account_jobs(now()), 1, 'CA-28: a failing cleanup counts one error');
alter table private.helper_link_writes_531 rename to helper_link_writes;
select is(
  (select array_agg(r.errors order by r.errors) from private.account_job_runs r where r.ran_at = now()),
  array[0, 0, 1],
  'CA-28: the error is in the record of the runs'
);

-- ---------------------------------------------------------------------------
-- Notifications in the push: the name of the helper, never the children
-- ---------------------------------------------------------------------------
insert into private.push_deliveries (household_id, recipient_member_id, kind, notification_id, due_at)
select n.household_id, n.recipient_member_id, 'single', n.id, now()
from public.notifications n
where n.kind = 'helper_expiring' and n.recipient_member_id = 'b1000000-0000-4000-8000-000000000001';
-- The sender of the push has no session of an adult.
reset request.jwt.claims;
select results_eq(
  $$ select c.kind::text, c.person_name, c.title, c.place
     from private.push_deliveries d
     cross join lateral private.push_content(d.id) c
     where d.recipient_member_id = 'b1000000-0000-4000-8000-000000000001' and d.kind = 'single'
       and c.kind = 'helper_expiring' $$,
  $$ values ('helper_expiring', 'Tata Sara', null::text, null::text) $$,
  '6: the push of helper_expiring carries only the name of the helper'
);

-- ---------------------------------------------------------------------------
-- 17. Cascades
-- ---------------------------------------------------------------------------
delete from public.household_members where id = 'b1000000-0000-4000-8000-000000000002';
select is(
  (select h.created_by_member_id from public.household_helpers h where h.id = current_setting('test.hb1')::uuid),
  null,
  '17: the adult who created the helper leaves: created_by_member_id null, the helper stays'
);
delete from public.households where id = '22222222-2222-4222-8222-222222222222';
select results_eq(
  $$ select (select count(*)::integer from public.household_helpers where household_id = '22222222-2222-4222-8222-222222222222'),
            (select count(*)::integer from public.event_helpers where household_id = '22222222-2222-4222-8222-222222222222'),
            (select count(*)::integer from public.helper_responses where household_id = '22222222-2222-4222-8222-222222222222'),
            (select count(*)::integer from private.helper_links where household_id = '22222222-2222-4222-8222-222222222222'),
            (select count(*)::integer from public.notifications where household_id = '22222222-2222-4222-8222-222222222222') $$,
  $$ values (0, 0, 0, 0, 0) $$,
  '17: household deleted: nothing of its helpers is left'
);
select is(
  (select count(*) from public.today_card_dismissals)::text,
  current_setting('test.dismissals'),
  '20: no function of DB-21 writes the cards of Oggi'
);

select * from finish();
rollback;
