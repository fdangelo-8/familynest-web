-- Issue #825 (for A3 #536): update_event_visibility() changes only who sees an event, for the
-- whole event or from one occurrence on, without touching the other values of the series nor
-- its exceptions.
-- Seed ids: A = Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), B = Giulia (Casa
-- Bianchi, bbbbbbbb…01, b1…01). Casa D'Angelo: Laura a1…02, Sofia a1…03 (child).
-- This test gives Laura an account (user aaaaaaaa…02) and adds the adult Davide (a1…06, user
-- aaaaaaaa…03). Events and exceptions are inserted by the database owner with fixed ids.
-- Dates are fixed and in the future; no rule tested here depends on the real clock. No health
-- data (D1).
begin;
create extension if not exists pgtap with schema extensions;

select plan(64);

-- ---------------------------------------------------------------------------
-- Fixtures (prepared by the owner)
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-825@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000003', 'authenticated',
   'authenticated', 'utente-davide-825@example.com', '{"full_name":"Davide Test"}', now(), now());
update public.household_members
set user_id = 'aaaaaaaa-0000-4000-8000-000000000002', joined_at = now()
where id = 'a1000000-0000-4000-8000-000000000002';
insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at)
values ('a1000000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', 'adult', 'Davide',
        'lampone', 'aaaaaaaa-0000-4000-8000-000000000003', now());

insert into public.events (
  id, household_id, author_member_id, title, location, notes, starts_at, ends_at, visibility,
  escort_member_id, recurrence, recurrence_weekdays, recurrence_until
)
values
  -- «Nuoto» of Marco for Sofia, every Wednesday from 13 January 2027, Laura takes her.
  ('e8250000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Nuoto', 'Piscina comunale', null,
   '2027-01-13 17:00+01', '2027-01-13 18:00+01', 'household',
   'a1000000-0000-4000-8000-000000000002', 'weekly', '{3}', null),
  -- «Scuola» of Marco for Sofia and Laura, every Monday from 11 January 2027.
  ('e8250000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Scuola', null, null,
   '2027-01-11 08:00+01', '2027-01-11 08:30+01', 'household',
   'a1000000-0000-4000-8000-000000000001', 'weekly', '{1}', null),
  -- «Musica» of Marco for Sofia, every Thursday from 14 January 2027, «Solo alcune persone»
  -- (Davide chosen below).
  ('e8250000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Musica', null, null,
   '2027-01-14 16:00+01', '2027-01-14 17:00+01', 'selected',
   null, 'weekly', '{4}', null),
  -- «Teatro» of Marco, every Friday from 15 January 2027 (the 15th is removed below).
  ('e8250000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Teatro', null, null,
   '2027-01-15 18:00+01', '2027-01-15 19:00+01', 'household',
   null, 'weekly', '{5}', null),
  -- Casa Bianchi: «Corso importato» of Paolo, every Thursday from 14 January 2027, imported
  -- from his calendar «Personale» of the seed (link below).
  ('e8250000-0000-4000-8000-0000000000b2', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000002', 'Corso importato', null, null,
   '2027-01-14 10:00+01', '2027-01-14 11:00+01', 'household',
   null, 'weekly', '{4}', null),
  -- Casa Bianchi: «Yoga» of Giulia, every Tuesday from 12 January 2027.
  ('e8250000-0000-4000-8000-0000000000b1', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'Yoga', 'Palestra Sud', null,
   '2027-01-12 18:00+01', '2027-01-12 19:00+01', 'household',
   null, 'weekly', '{2}', null);

insert into public.event_members (event_id, member_id, household_id)
values
  ('e8250000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111'),
  ('e8250000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111'),
  ('e8250000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111'),
  ('e8250000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111');

insert into public.event_viewers (event_id, member_id, household_id)
values ('e8250000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111');

insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
values ('22222222-2222-4222-8222-222222222222', 'e8250000-0000-4000-8000-0000000000b2',
        'e2000000-0000-4000-8000-000000000001', 'imported', 'fake-825-1');

-- «Nuoto»: 27 January changed for that time only (another pool, later, Davide takes her and
-- Marco picks her up), 10 February removed. «Scuola»: 18 January changed (Laura takes her).
insert into public.event_exceptions (
  event_id, household_id, occurrence_date, is_cancelled, title, location, notes, starts_at, ends_at,
  escort_member_id, pickup_member_id
)
values
  ('e8250000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '2027-01-27', false,
   'Piscina recupero', 'Piscina nord', 'Porta la cuffia', '2027-01-27 18:00+01', '2027-01-27 19:00+01',
   'a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000001'),
  ('e8250000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '2027-02-10', true,
   null, null, null, null, null, null, null),
  ('e8250000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', '2027-01-18', false,
   'Scuola gita', null, 'Pranzo al sacco', '2027-01-18 07:00+01', '2027-01-18 08:30+01',
   'a1000000-0000-4000-8000-000000000002', null),
  -- «Musica»: on the 21st Davide (chosen) takes Sofia and Marco picks her up.
  ('e8250000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', '2027-01-21', false,
   'Musica', null, null, '2027-01-21 16:00+01', '2027-01-21 17:00+01',
   'a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000001'),
  -- «Teatro»: its first occurrence is removed.
  ('e8250000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', '2027-01-15', true,
   null, null, null, null, null, null, null);

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------
select has_function(
  'public', 'update_event_visibility', array['uuid', 'date', 'event_visibility', 'uuid[]'],
  'update_event_visibility(uuid, date, event_visibility, uuid[]) exists'
);
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p
   where p.oid = 'public.update_event_visibility(uuid, date, public.event_visibility, uuid[])'::regprocedure),
  'it runs as the caller (RLS and triggers apply), with an empty search_path'
);
select ok(
  has_function_privilege('authenticated', 'public.update_event_visibility(uuid, date, public.event_visibility, uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.update_event_visibility(uuid, date, public.event_visibility, uuid[])', 'execute')
  and not has_function_privilege('service_role', 'public.update_event_visibility(uuid, date, public.event_visibility, uuid[])', 'execute')
  and not exists (
    select 1
    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid = 'public.update_event_visibility(uuid, date, public.event_visibility, uuid[])'::regprocedure
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  ),
  'signed-in users only: never anon, service_role or PUBLIC'
);
select ok(
  (select p.prosrc !~* 'delete\s+from\s+public\.event_exceptions' from pg_proc p
   where p.oid = 'public.update_event_visibility(uuid, date, public.event_visibility, uuid[])'::regprocedure),
  'it never deletes the exceptions of a series'
);

-- ---------------------------------------------------------------------------
-- Laura: sees «Nuoto» in full (she takes Sofia), but is not its author
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';

select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', '2027-01-20', 'busy') $$,
  '42501', 'only the author can change who sees an event',
  'only the author: Laura, who sees the series in full, cannot change who sees it'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000002', null, 'busy') $$,
  '42501', 'only the author can change who sees an event',
  'not for the whole series either'
);
select results_eq(
  $$ select count(*)::int from public.events e where e.title = 'Nuoto' $$,
  $$ values (1) $$,
  'her refused call split nothing'
);

-- ---------------------------------------------------------------------------
-- Giulia (B): the events of A do not exist for her; her own work
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', '2027-01-20', 'busy') $$,
  'P0002', 'event not found',
  'B cannot change who sees a series of A from one occurrence on (same error as an unknown event)'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000002', null, 'busy') $$,
  'P0002', 'event not found',
  'B cannot change who sees a whole event of A'
);
select throws_ok(
  $$ select * from public.update_event_visibility('00000000-0000-4000-8000-000000000000', null, 'busy') $$,
  'P0002', 'event not found',
  'an unknown id gives the same error'
);
select results_eq(
  $$ select u.id, u.day from public.update_event_visibility('e8250000-0000-4000-8000-0000000000b1', null, 'busy') u $$,
  $$ values ('e8250000-0000-4000-8000-0000000000b1'::uuid, '2027-01-12'::date) $$,
  'Giulia changes who sees her own whole series: the same event, the day of its first occurrence'
);
select results_eq(
  $$ select e.visibility::text, e.title, e.starts_at from public.events e where e.id = 'e8250000-0000-4000-8000-0000000000b1' $$,
  $$ values ('busy'::text, 'Yoga'::text, '2027-01-12 18:00+01'::timestamptz) $$,
  'her series is now «Solo io», nothing else changed'
);

-- ---------------------------------------------------------------------------
-- Marco (A): the events of B do not exist for him; wrong arguments
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-0000000000b1', null, 'household') $$,
  'P0002', 'event not found',
  'A cannot change who sees an event of B'
);
select is_empty(
  $$ select 1 from public.events e where e.household_id = '22222222-2222-4222-8222-222222222222' $$,
  'A reads no event of B'
);

select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', null, null) $$,
  '22023', 'invalid visibility',
  'a visibility is always sent'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', null, 'busy',
       array['a1000000-0000-4000-8000-000000000006']::uuid[]) $$,
  '22023', 'invalid chosen people',
  'people are chosen only for «Solo alcune persone»'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', null, 'selected',
       array[]::uuid[]) $$,
  '22023', 'invalid chosen people',
  '«Solo alcune persone» with nobody chosen'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', null, 'selected',
       array['a1000000-0000-4000-8000-000000000006', null]::uuid[]) $$,
  '22023', 'invalid chosen people',
  'a null among the chosen people'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', null, 'selected') $$,
  '22023', 'invalid chosen people',
  '«Solo alcune persone» without people on an event that has none yet'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', '2027-01-14', 'busy') $$,
  'P0002', 'event not found',
  'a day that is not an occurrence of the series'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', '2027-02-10', 'busy') $$,
  'P0002', 'event not found',
  'a removed occurrence'
);
set local request.method to 'GET';
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', '2027-01-20', 'busy') $$,
  'P0001', 'use POST',
  'GET is refused'
);
set local request.method to 'PATCH';
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', '2027-01-20', 'busy') $$,
  'P0001', 'use POST',
  'every method other than POST is refused'
);
set local request.method to 'POST';

-- An error after the split (a child chosen, a person of B chosen): nothing is left behind.
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', '2027-01-20', 'selected',
       array['a1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  '23514', null,
  'only adults can be chosen (error after the split)'
);
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000001', '2027-01-20', 'selected',
       array['b1000000-0000-4000-8000-000000000001']::uuid[]) $$,
  '23503', null,
  'a person of another household cannot be chosen (error after the split)'
);
select results_eq(
  $$ select count(*)::int, max(e.recurrence_until), max(e.visibility::text) from public.events e where e.title = 'Nuoto' $$,
  $$ values (1, null::date, 'household'::text) $$,
  'the failed calls left no split: one «Nuoto», with no last day, for everybody'
);
select results_eq(
  $$ select x.occurrence_date from public.event_exceptions x
     where x.event_id = 'e8250000-0000-4000-8000-000000000001' order by 1 $$,
  $$ values ('2027-01-27'::date), ('2027-02-10'::date) $$,
  'and its exceptions are still on it'
);

-- ---------------------------------------------------------------------------
-- «Nuoto» from Wednesday 20 on: «Solo alcune persone», chosen Davide
-- ---------------------------------------------------------------------------
select set_config('test.nuoto_result', (
  select u.id::text || '|' || u.day::text
  from public.update_event_visibility(
    'e8250000-0000-4000-8000-000000000001', '2027-01-20', 'selected',
    array['a1000000-0000-4000-8000-000000000006']::uuid[]
  ) u
), true);
select set_config('test.nuoto_new', split_part(current_setting('test.nuoto_result'), '|', 1), true);

select ok(
  current_setting('test.nuoto_new')::uuid <> 'e8250000-0000-4000-8000-000000000001'::uuid
  and split_part(current_setting('test.nuoto_result'), '|', 2) = '2027-01-20',
  'from a later occurrence: a new part, and the day of the opened occurrence'
);
select results_eq(
  $$ select e.visibility::text, e.recurrence_until, e.title, e.escort_member_id
     from public.events e where e.id = 'e8250000-0000-4000-8000-000000000001' $$,
  $$ values ('household'::text, '2027-01-19'::date, 'Nuoto'::text, 'a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'the old part stays for everybody and ends the day before'
);
select is_empty(
  $$ select 1 from public.event_exceptions x where x.event_id = 'e8250000-0000-4000-8000-000000000001' $$,
  'the old part has no exception of the days after'
);
select results_eq(
  $$ select e.visibility::text, e.title, e.location, e.notes, e.starts_at, e.ends_at, e.escort_member_id,
            e.pickup_member_id, e.recurrence::text, e.recurrence_weekdays, e.recurrence_until, e.author_member_id
     from public.events e where e.id = current_setting('test.nuoto_new')::uuid $$,
  $$ values ('selected'::text, 'Nuoto'::text, 'Piscina comunale'::text, null::text,
             '2027-01-20 17:00+01'::timestamptz, '2027-01-20 18:00+01'::timestamptz,
             'a1000000-0000-4000-8000-000000000002'::uuid, null::uuid, 'weekly'::text, '{3}'::smallint[],
             null::date, 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'the new part: only who sees it changed; title, place, times, rides, repetition and author as the series'
);
select results_eq(
  $$ select em.member_id from public.event_members em where em.event_id = current_setting('test.nuoto_new')::uuid $$,
  $$ values ('a1000000-0000-4000-8000-000000000003'::uuid) $$,
  'the participants of the new part are those of the series'
);
select results_eq(
  $$ select v.member_id from public.event_viewers v where v.event_id = current_setting('test.nuoto_new')::uuid $$,
  $$ values ('a1000000-0000-4000-8000-000000000006'::uuid) $$,
  'the chosen person is Davide'
);
select results_eq(
  $$ select x.occurrence_date, x.is_cancelled, x.title, x.location, x.notes, x.starts_at, x.ends_at,
            x.escort_member_id, x.pickup_member_id
     from public.event_exceptions x
     where x.event_id = current_setting('test.nuoto_new')::uuid
     order by x.occurrence_date $$,
  $$ values
       ('2027-01-27'::date, false, 'Piscina recupero'::text, 'Piscina nord'::text, 'Porta la cuffia'::text,
        '2027-01-27 18:00+01'::timestamptz, '2027-01-27 19:00+01'::timestamptz,
        'a1000000-0000-4000-8000-000000000006'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid),
       ('2027-02-10'::date, true, null::text, null::text, null::text, null::timestamptz, null::timestamptz,
        null::uuid, null::uuid) $$,
  'the exceptions follow the new part unchanged: Davide, chosen, still takes Sofia on the 27th'
);

-- Davide, chosen, now sees the new part in full.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}';
select isnt_empty(
  $$ select 1 from public.events e where e.id = current_setting('test.nuoto_new')::uuid $$,
  'Davide, chosen, sees the new part in full'
);

-- ---------------------------------------------------------------------------
-- The whole new part: another person chosen, Laura instead of Davide
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select u.id, u.day from public.update_event_visibility(
       current_setting('test.nuoto_new')::uuid, null, 'selected',
       array['a1000000-0000-4000-8000-000000000002']::uuid[]) u $$,
  $$ values (current_setting('test.nuoto_new')::uuid, '2027-01-20'::date) $$,
  'the whole new part: the same event, no split'
);
select results_eq(
  $$ select v.member_id from public.event_viewers v where v.event_id = current_setting('test.nuoto_new')::uuid $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'the chosen person is now Laura only'
);
select results_eq(
  $$ select x.title, x.notes, x.starts_at, x.ends_at, x.escort_member_id, x.pickup_member_id
     from public.event_exceptions x
     where x.event_id = current_setting('test.nuoto_new')::uuid and x.occurrence_date = '2027-01-27' $$,
  $$ values ('Piscina recupero'::text, 'Porta la cuffia'::text, '2027-01-27 18:00+01'::timestamptz,
             '2027-01-27 19:00+01'::timestamptz, null::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'the 27th keeps its values; only Davide, who no longer sees the event, is taken off that time'
);
select results_eq(
  $$ select count(*)::int from public.events e where e.title = 'Nuoto' $$,
  $$ values (2) $$,
  'no new part'
);

-- The same choice again: nothing changes.
select results_eq(
  $$ select u.id, u.day from public.update_event_visibility(
       current_setting('test.nuoto_new')::uuid, '2027-02-03', 'selected',
       array['a1000000-0000-4000-8000-000000000002']::uuid[]) u $$,
  $$ values (current_setting('test.nuoto_new')::uuid, '2027-02-03'::date) $$,
  'the same visibility and people from a later occurrence: no split, the same event'
);
select results_eq(
  $$ select count(*)::int, (count(*) filter (where e.recurrence_until is null))::int
     from public.events e where e.title = 'Nuoto' $$,
  $$ values (2, 1) $$,
  'still two parts, the new one without a last day'
);

-- Davide no longer sees the new part in full.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.events e where e.id = current_setting('test.nuoto_new')::uuid $$,
  'Davide, no longer chosen, does not see the new part in full'
);
select is_empty(
  $$ select 1 from public.event_viewers v where v.event_id = current_setting('test.nuoto_new')::uuid $$,
  'nor who is chosen'
);

-- ---------------------------------------------------------------------------
-- «Scuola», the whole series: «Solo io»
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select u.id, u.day from public.update_event_visibility('e8250000-0000-4000-8000-000000000002', null, 'busy') u $$,
  $$ values ('e8250000-0000-4000-8000-000000000002'::uuid, '2027-01-11'::date) $$,
  'the whole series: the same event, the day of its first occurrence'
);
select results_eq(
  $$ select e.visibility::text, e.title, e.starts_at, e.ends_at, e.escort_member_id, e.recurrence_until
     from public.events e where e.title = 'Scuola' $$,
  $$ values ('busy'::text, 'Scuola'::text, '2027-01-11 08:00+01'::timestamptz, '2027-01-11 08:30+01'::timestamptz,
             'a1000000-0000-4000-8000-000000000001'::uuid, null::date) $$,
  'one «Scuola», now «Solo io», with the values of the series'
);
select results_eq(
  $$ select x.occurrence_date, x.title, x.notes, x.starts_at, x.ends_at, x.escort_member_id
     from public.event_exceptions x where x.event_id = 'e8250000-0000-4000-8000-000000000002' $$,
  $$ values ('2027-01-18'::date, 'Scuola gita'::text, 'Pranzo al sacco'::text, '2027-01-18 07:00+01'::timestamptz,
             '2027-01-18 08:30+01'::timestamptz, 'a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'its exception is untouched (Laura, a participant, still sees it and still takes Sofia)'
);

-- Laura, a participant, still sees it in full; Davide no longer does.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select isnt_empty(
  $$ select 1 from public.events e where e.id = 'e8250000-0000-4000-8000-000000000002' $$,
  'Laura, a participant, still sees «Scuola» in full'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.events e where e.id = 'e8250000-0000-4000-8000-000000000002' $$,
  'Davide, not involved, no longer sees «Scuola» in full'
);

-- ---------------------------------------------------------------------------
-- «Musica», already «Solo alcune persone»: a person added keeps her rides, a person removed
-- loses only hers
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select u.id from public.update_event_visibility(
       'e8250000-0000-4000-8000-000000000003', null, 'selected',
       array['a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000002']::uuid[]) u $$,
  $$ values ('e8250000-0000-4000-8000-000000000003'::uuid) $$,
  '{Davide} → {Davide, Laura}: the same event'
);
select results_eq(
  $$ select x.occurrence_date, x.title, x.starts_at, x.escort_member_id, x.pickup_member_id
     from public.event_exceptions x where x.event_id = 'e8250000-0000-4000-8000-000000000003' $$,
  $$ values ('2027-01-21'::date, 'Musica'::text, '2027-01-21 16:00+01'::timestamptz,
             'a1000000-0000-4000-8000-000000000006'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'Davide, still chosen, still takes Sofia on the 21st; Marco still picks her up'
);

-- Laura, now chosen, picks Sofia up on the 28th and takes her (prepared by the owner).
reset role;
insert into public.event_exceptions (
  event_id, household_id, occurrence_date, is_cancelled, title, starts_at, ends_at, escort_member_id, pickup_member_id
)
values ('e8250000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', '2027-01-28', false,
        'Musica', '2027-01-28 16:00+01', '2027-01-28 17:00+01',
        'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000006');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select u.id from public.update_event_visibility(
       'e8250000-0000-4000-8000-000000000003', null, 'selected',
       array['a1000000-0000-4000-8000-000000000002']::uuid[]) u $$,
  $$ values ('e8250000-0000-4000-8000-000000000003'::uuid) $$,
  '{Davide, Laura} → {Laura}: the same event'
);
select results_eq(
  $$ select v.member_id from public.event_viewers v where v.event_id = 'e8250000-0000-4000-8000-000000000003' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'Laura only is chosen'
);
select results_eq(
  $$ select x.occurrence_date, x.escort_member_id, x.pickup_member_id
     from public.event_exceptions x where x.event_id = 'e8250000-0000-4000-8000-000000000003'
     order by x.occurrence_date $$,
  $$ values ('2027-01-21'::date, null::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid),
            ('2027-01-28'::date, 'a1000000-0000-4000-8000-000000000002'::uuid, null::uuid) $$,
  'only the rides of Davide, removed, go; those of Marco and Laura stay'
);

-- ---------------------------------------------------------------------------
-- «Teatro»: from the 22nd, with only a removed occurrence before; an empty list of chosen
-- people with «Solo io» is the same as none (as update_event())
-- ---------------------------------------------------------------------------
select set_config('test.teatro_new', (
  select u.id::text
  from public.update_event_visibility('e8250000-0000-4000-8000-000000000004', '2027-01-22', 'busy', array[]::uuid[]) u
), true);
select isnt(
  current_setting('test.teatro_new')::uuid, 'e8250000-0000-4000-8000-000000000004'::uuid,
  'a new part from the 22nd'
);
select is_empty(
  $$ select 1 from public.events e where e.id = 'e8250000-0000-4000-8000-000000000004' $$,
  'the old part, with only a removed occurrence left, is deleted'
);
select results_eq(
  $$ select e.id, e.visibility::text, e.starts_at from public.events e where e.title = 'Teatro' $$,
  $$ values (current_setting('test.teatro_new')::uuid, 'busy'::text, '2027-01-22 18:00+01'::timestamptz) $$,
  'one «Teatro» left, «Solo io», from the 22nd'
);

-- ---------------------------------------------------------------------------
-- Paolo (B): an imported series changes only as a whole
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';

select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-0000000000b2', '2027-01-21', 'busy') $$,
  '42501', 'imported events change only on their calendar',
  'an imported series cannot change from a later occurrence'
);
select results_eq(
  $$ select count(*)::int, max(e.recurrence_until), max(e.visibility::text) from public.events e
     where e.title = 'Corso importato' $$,
  $$ values (1, null::date, 'household'::text) $$,
  'no split left behind, nothing changed'
);
select results_eq(
  $$ select u.id from public.update_event_visibility('e8250000-0000-4000-8000-0000000000b2', null, 'busy') u $$,
  $$ values ('e8250000-0000-4000-8000-0000000000b2'::uuid) $$,
  'the whole imported series can change'
);
select results_eq(
  $$ select e.visibility::text from public.events e where e.id = 'e8250000-0000-4000-8000-0000000000b2' $$,
  $$ values ('busy'::text) $$,
  'it is now «Solo io»'
);

-- ---------------------------------------------------------------------------
-- Giulia (B) after the changes: still nothing of A
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.events e where e.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'B reads no event of A'
);
select is_empty(
  $$ select 1 from public.event_viewers v where v.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'B reads no chosen person of A'
);
select is_empty(
  $$ select 1 from public.event_exceptions x where x.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'B reads no exception of A'
);

-- ---------------------------------------------------------------------------
-- Anonymous: nothing
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select * from public.update_event_visibility('e8250000-0000-4000-8000-000000000002', null, 'household') $$,
  '42501', null,
  'anon cannot call it'
);

select * from finish();
rollback;
