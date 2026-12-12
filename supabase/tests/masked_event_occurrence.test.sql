-- Issue #824 (for A3 #536, CA-32 and CA-34): get_masked_event_occurrence() and the opaque
-- masked_id of the masked rows of list_calendar_events().
-- Seed ids: A = Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), B = Giulia (Casa
-- Bianchi, bbbbbbbb…01, b1…01), B2 = Paolo (bbbbbbbb…02, b1…02), C = Chiara (no household).
-- Casa D'Angelo: Laura a1…02, Sofia a1…03 (child).
-- This test gives Laura an account (user aaaaaaaa…02) and adds the adult Davide (a1…06, user
-- aaaaaaaa…03). Dates are fixed and every rule tested here with a day does not depend on the
-- real clock (the only call without a day is on an event that happens once). No health data
-- (D1).
begin;
create extension if not exists pgtap with schema extensions;

select plan(47);

-- ---------------------------------------------------------------------------
-- Fixtures (prepared by the owner)
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-824@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000003', 'authenticated',
   'authenticated', 'utente-davide-824@example.com', '{"full_name":"Davide Test"}', now(), now());
update public.household_members
set user_id = 'aaaaaaaa-0000-4000-8000-000000000002', joined_at = now()
where id = 'a1000000-0000-4000-8000-000000000002';
insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at)
values ('a1000000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', 'adult', 'Davide',
        'lampone', 'aaaaaaaa-0000-4000-8000-000000000003', now());

insert into public.events (
  id, household_id, author_member_id, title, location, notes, starts_at, ends_at, visibility, recurrence,
  recurrence_weekdays
)
values
  -- CA-32: the Call of Marco, «Solo io» (busy), once, for Sofia.
  ('e8240000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Call con Acme', 'In videochiamata', 'Codice riunione 4321',
   '2027-01-14 16:00+01', '2027-01-14 17:00+01', 'busy', 'none', null),
  -- CA-34: «Solo alcune persone» of Marco, chosen Laura.
  ('e8240000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Sorpresa per Davide', 'Ristorante Lume', 'Prenotato',
   '2027-01-15 20:00+01', '2027-01-15 22:00+01', 'selected', 'none', null),
  -- A busy series of Marco, every Tuesday; the 19th is cancelled below.
  ('e8240000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Corso serale', 'Palestra Nord', null,
   '2027-01-12 18:00+01', '2027-01-12 19:00+01', 'busy', 'weekly', '{2}'),
  -- For everybody.
  ('e8240000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Cena insieme', null, null,
   '2027-01-14 20:00+01', '2027-01-14 21:00+01', 'household', 'none', null),
  -- Laura's own «Solo io».
  ('e8240000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000002', 'Dentista Laura', null, null,
   '2027-01-14 09:00+01', '2027-01-14 10:00+01', 'busy', 'none', null),
  -- An old «private» of Marco: not in the calendar of the others, not even as «Occupato».
  ('e8240000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Vecchio segreto', null, null,
   '2027-01-14 07:00+01', '2027-01-14 07:30+01', 'private', 'none', null),
  -- Casa Bianchi: a «Solo io» of Giulia.
  ('e8240000-0000-4000-8000-0000000000b1', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'Riunione Bianchi', 'Ufficio Sud', 'Nota di Giulia',
   '2027-01-14 16:00+01', '2027-01-14 17:00+01', 'busy', 'none', null);

insert into public.event_members (event_id, member_id, household_id)
values ('e8240000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111');
insert into public.event_viewers (event_id, member_id, household_id)
values ('e8240000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111');
insert into public.event_exceptions (event_id, household_id, occurrence_date, is_cancelled)
values ('e8240000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', '2027-01-19', true);

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------
select has_function(
  'public', 'get_masked_event_occurrence', array['uuid', 'date'],
  'get_masked_event_occurrence(uuid, date) exists'
);
select is(
  (select p.proargnames from pg_proc p where p.oid = 'public.get_masked_event_occurrence(uuid, date)'::regprocedure),
  array['p_id', 'p_day', 'starts_at', 'ends_at', 'author_name', 'is_masked']::text[],
  'it answers only start, end, name of the author and the masked flag: no id, title, location, notes or people'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""']) from pg_proc p
   where p.oid in ('public.get_masked_event_occurrence(uuid, date)'::regprocedure,
                   'public.list_calendar_events(timestamptz, timestamptz)'::regprocedure))
  and (select not p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p
       where p.oid = 'private.masked_occurrence_id(uuid, date)'::regprocedure),
  'the two readers are security definer with an empty search_path; the opaque id runs as the caller'
);
select ok(
  not has_function_privilege('anon', 'public.get_masked_event_occurrence(uuid, date)', 'execute')
  and not has_function_privilege('anon', 'public.list_calendar_events(timestamptz, timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.get_masked_event_occurrence(uuid, date)', 'execute')
  and has_function_privilege('authenticated', 'public.list_calendar_events(timestamptz, timestamptz)', 'execute'),
  'signed-in users only, never anon'
);
select ok(
  not has_function_privilege('anon', 'private.masked_occurrence_id(uuid, date)', 'execute')
  and not has_function_privilege('authenticated', 'private.masked_occurrence_id(uuid, date)', 'execute')
  and not has_function_privilege('service_role', 'private.masked_occurrence_id(uuid, date)', 'execute'),
  'no API role computes an opaque id'
);
select ok(
  (select p.prosrc ~ 'private\.can_read_event\(' from pg_proc p
   where p.oid = 'public.get_masked_event_occurrence(uuid, date)'::regprocedure),
  'who sees in full comes from private.can_read_event(), the single source of the rule'
);

-- ---------------------------------------------------------------------------
-- CA-32: Laura and the Call of Marco
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';

select is_empty(
  $$ select 1 from public.get_event_occurrence('e8240000-0000-4000-8000-000000000001', '2027-01-14') $$,
  'get_event_occurrence still gives Laura nothing of the Call'
);
select results_eq(
  $$ select g.starts_at, g.ends_at, g.author_name, g.is_masked
     from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000001', '2027-01-14') g $$,
  $$ values ('2027-01-14 16:00+01'::timestamptz, '2027-01-14 17:00+01'::timestamptz, 'Marco'::text, true) $$,
  'CA-32: by the id of the address, Laura gets only start, end, «Marco» and masked'
);
select results_eq(
  $$ select g.starts_at, g.ends_at, g.author_name, g.is_masked
     from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000001') g $$,
  $$ values ('2027-01-14 16:00+01'::timestamptz, '2027-01-14 17:00+01'::timestamptz, 'Marco'::text, true) $$,
  'also without the day, for an event that happens once'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000001', '2027-01-15') $$,
  'no occurrence that day: nothing'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000001', '2027-01-14') g
     where row(g.*)::text ~* 'Acme|videochiamata|4321|Sofia|a1000000-0000-4000-8000-000000000003|e8240000' $$,
  'CA-32: the answer has no title, location, notes, people or id of the Call'
);

-- The masked row of the calendar and its opaque id.
select results_eq(
  $$ select c.is_masked, c.id, c.title, c.location, c.member_ids, c.masked_id is not null
     from public.list_calendar_events('2027-01-14 00:00+01', '2027-01-15 00:00+01') c
     where c.starts_at = '2027-01-14 16:00+01' $$,
  $$ values (true, null::uuid, null::text, null::text, null::uuid[], true) $$,
  'the masked row of the Call: still no id, but an opaque masked_id'
);
select set_config('test.call_masked', (
  select c.masked_id::text
  from public.list_calendar_events('2027-01-14 00:00+01', '2027-01-15 00:00+01') c
  where c.starts_at = '2027-01-14 16:00+01'
), true);
select isnt(
  current_setting('test.call_masked')::uuid, 'e8240000-0000-4000-8000-000000000001'::uuid,
  'the opaque id is not the id of the event'
);
select is_empty(
  $$ select 1 from public.list_calendar_events('2027-01-14 00:00+01', '2027-01-15 00:00+01') c
     where c.is_masked and row(c.*)::text ~* 'Acme|videochiamata|4321|e8240000' $$,
  'CA-32: no masked row of the calendar carries a title, a location, notes or the id of an event'
);
select is_empty(
  $$ select 1 from public.list_calendar_events('2027-01-14 00:00+01', '2027-01-15 00:00+01') c
     where not c.is_masked and c.masked_id is not null $$,
  'masked_id is null on every row Laura sees in full'
);
select results_eq(
  $$ select g.starts_at, g.ends_at, g.author_name, g.is_masked
     from public.get_masked_event_occurrence(current_setting('test.call_masked')::uuid, '2027-01-14') g $$,
  $$ values ('2027-01-14 16:00+01'::timestamptz, '2027-01-14 17:00+01'::timestamptz, 'Marco'::text, true) $$,
  'the opaque id of the row, with the day of its start, gives the same answer'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence(current_setting('test.call_masked')::uuid, '2027-01-15') $$,
  'the opaque id with another day: nothing'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence(current_setting('test.call_masked')::uuid) $$,
  'the opaque id without the day: nothing'
);

-- A series: an opaque id per occurrence, the series stays hidden.
select set_config('test.corso_12', (
  select c.masked_id::text
  from public.list_calendar_events('2027-01-11 00:00+01', '2027-01-30 00:00+01') c
  where c.starts_at = '2027-01-12 18:00+01'
), true);
select set_config('test.corso_26', (
  select c.masked_id::text
  from public.list_calendar_events('2027-01-11 00:00+01', '2027-01-30 00:00+01') c
  where c.starts_at = '2027-01-26 18:00+01'
), true);
select ok(
  current_setting('test.corso_12')::uuid <> current_setting('test.corso_26')::uuid
  and current_setting('test.corso_12')::uuid <> 'e8240000-0000-4000-8000-000000000003'::uuid
  and current_setting('test.corso_26')::uuid <> 'e8240000-0000-4000-8000-000000000003'::uuid,
  'two occurrences of the same series have unrelated opaque ids'
);
select results_eq(
  $$ select g.starts_at, g.ends_at from public.get_masked_event_occurrence(current_setting('test.corso_26')::uuid, '2027-01-26') g $$,
  $$ values ('2027-01-26 18:00+01'::timestamptz, '2027-01-26 19:00+01'::timestamptz) $$,
  'each opaque id gives its own occurrence'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence(current_setting('test.corso_12')::uuid, '2027-01-26') $$,
  'the opaque id of the 12th does not open the 26th'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000003', '2027-01-19') $$,
  'a cancelled occurrence: nothing'
);
select results_eq(
  $$ select g.starts_at from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000003', '2027-01-26') g $$,
  $$ values ('2027-01-26 18:00+01'::timestamptz) $$,
  'by the id of the series and the day, the occurrence of that day'
);

-- «Non c'è»: what Laura sees in full, what is not in her calendar, what does not exist.
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000002', '2027-01-15') $$,
  'CA-34: Laura, chosen, sees the event in full: nothing here'
);
select isnt_empty(
  $$ select 1 from public.get_event_occurrence('e8240000-0000-4000-8000-000000000002', '2027-01-15') $$,
  'CA-34: get_event_occurrence gives it to her'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000004', '2027-01-14') $$,
  'an event for everybody: nothing'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000005', '2027-01-14') $$,
  'her own «Solo io»: nothing'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000006', '2027-01-14') $$,
  'an old «private» of somebody else: nothing, as in the calendar'
);
select is_empty(
  $$ select 1 from public.list_calendar_events('2027-01-14 00:00+01', '2027-01-15 00:00+01') c
     where c.starts_at = '2027-01-14 07:00+01' $$,
  'and it is not in her calendar either'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('00000000-0000-4000-8000-000000000000', '2027-01-14') $$,
  'an id that does not exist: nothing'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-0000000000b1', '2027-01-14') $$,
  'an event of another household, by its id: nothing (the same answer)'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence(null, '2027-01-14') $$,
  'no id: nothing'
);

-- ---------------------------------------------------------------------------
-- CA-34: Davide, not chosen
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}';
select results_eq(
  $$ select g.starts_at, g.ends_at, g.author_name, g.is_masked
     from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000002', '2027-01-15') g $$,
  $$ values ('2027-01-15 20:00+01'::timestamptz, '2027-01-15 22:00+01'::timestamptz, 'Marco'::text, true) $$,
  'CA-34: Davide, not chosen, gets the page «Occupato»'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000002', '2027-01-15') g
     where row(g.*)::text ~* 'Sorpresa|Lume|Prenotato|Laura|a1000000-0000-4000-8000-000000000002|e8240000' $$,
  'CA-34: no title, location, notes, chosen people or id'
);
select results_eq(
  $$ select g.starts_at, g.ends_at, g.author_name
     from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000005', '2027-01-14') g $$,
  $$ values ('2027-01-14 09:00+01'::timestamptz, '2027-01-14 10:00+01'::timestamptz, 'Laura'::text) $$,
  'the «Solo io» of Laura, for Davide: «Laura»'
);
-- One rule with the calendar: every masked row opens with its opaque id, nothing else does.
select results_eq(
  $$ select c.starts_at, c.ends_at
     from public.list_calendar_events('2027-01-11 00:00+01', '2027-01-30 00:00+01') c
     where c.is_masked
     order by 1, 2 $$,
  $$ select g.starts_at, g.ends_at
     from public.list_calendar_events('2027-01-11 00:00+01', '2027-01-30 00:00+01') c
     cross join lateral public.get_masked_event_occurrence(c.masked_id, (c.starts_at at time zone 'Europe/Rome')::date) g
     order by 1, 2 $$,
  'every masked row of the calendar, and only those, opens with its opaque id'
);
select is(
  (select count(*)::integer from public.list_calendar_events('2027-01-11 00:00+01', '2027-01-30 00:00+01') c where c.is_masked),
  5,
  'Davide has five masked rows: the Call, the surprise, two Tuesdays (the 19th is cancelled) and the «Solo io» of Laura'
);
select is_empty(
  $$ select 1
     from public.list_calendar_events('2027-01-11 00:00+01', '2027-01-30 00:00+01') c
     cross join lateral public.get_masked_event_occurrence(c.id, (c.starts_at at time zone 'Europe/Rome')::date) g
     where not c.is_masked $$,
  'no row he sees in full opens here'
);

-- ---------------------------------------------------------------------------
-- Isolation between households
-- ---------------------------------------------------------------------------
-- Paolo (Casa Bianchi) gets the opaque id of the «Solo io» of Giulia.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select set_config('test.bianchi_masked', (
  select c.masked_id::text
  from public.list_calendar_events('2027-01-14 00:00+01', '2027-01-15 00:00+01') c
  where c.is_masked and c.starts_at = '2027-01-14 16:00+01'
), true);
select results_eq(
  $$ select g.author_name from public.get_masked_event_occurrence(current_setting('test.bianchi_masked')::uuid, '2027-01-14') g $$,
  $$ values ('Giulia'::text) $$,
  'Paolo opens the «Occupato» of Giulia'
);
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000001', '2027-01-14')
     union all
     select 1 from public.get_masked_event_occurrence(current_setting('test.call_masked')::uuid, '2027-01-14') $$,
  'Paolo gets nothing of Casa D''Angelo, by id or by opaque id'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000001', '2027-01-14')
     union all
     select 1 from public.get_masked_event_occurrence(current_setting('test.call_masked')::uuid, '2027-01-14')
     union all
     select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000002', '2027-01-15') $$,
  'Giulia gets nothing of Casa D''Angelo'
);
select is_empty(
  $$ update public.events set starts_at = starts_at
     where id = 'e8240000-0000-4000-8000-000000000001' returning 1 $$,
  'Giulia cannot change the Call (0 rows)'
);
select is_empty(
  $$ delete from public.events where id = 'e8240000-0000-4000-8000-000000000001' returning 1 $$,
  'Giulia cannot remove the Call (0 rows)'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence(current_setting('test.bianchi_masked')::uuid, '2027-01-14') $$,
  'Laura gets nothing with the opaque id of Casa Bianchi'
);

-- Without a household.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000001', '2027-01-14')
     union all
     select 1 from public.get_masked_event_occurrence(current_setting('test.call_masked')::uuid, '2027-01-14') $$,
  'Chiara, without a household, gets nothing'
);

-- ---------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select 1 from public.get_masked_event_occurrence('e8240000-0000-4000-8000-000000000001', '2027-01-14') $$,
  '42501', null,
  'anon cannot call get_masked_event_occurrence'
);
select throws_ok(
  $$ select 1 from public.list_calendar_events('2027-01-14 00:00+01', '2027-01-15 00:00+01') $$,
  '42501', null,
  'anon cannot call list_calendar_events'
);

select * from finish();
rollback;
