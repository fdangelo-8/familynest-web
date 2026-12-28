-- The linked calendars are read only (issue #1112, for #545 §6 and §7, A12):
-- - CA-1: no calendar is «Entrata e uscita» or «Dove vanno i nuovi impegni», and every
--   insert or update that asks for it fails, for every role (app, administrative key,
--   database owner); a new calendar starts «Solo in entrata» and «Occupato»;
-- - CA-2: authenticated executes neither set_new_events_calendar() nor set_event_also_on()
--   and cannot change the direction;
-- - CA-3: calendar_outbox is empty, no event is linked as sent, and the changes of the app
--   queue nothing;
-- - isolation between Nest A (Casa D'Angelo) and Nest B (Casa Bianchi) in reading and in
--   writing, also through household_member_calendars() (R3), the calendars «Solo io»
--   (private) of the other adults never shown by R3, anon.
-- Seed: A = Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), B = Giulia (Casa
-- Bianchi, bbbbbbbb…01, b1…01), B2 = Paolo (Casa Bianchi, bbbbbbbb…02, b1…02) with the fake
-- Google account e1…01, «Personale» e2…01 (on, «Occupato») and «Festività in Italia» e2…02
-- (off, read only).
-- Created here, as database owner and administrative key: a fake Outlook account of Marco
-- (e1…1112) with «Lavoro» (main) and «Privato», written by save_external_calendars() like
-- the synchronisation service does.
begin;
create extension if not exists pgtap with schema extensions;

select plan(44);

-- ---------------------------------------------------------------------------
-- CA-1, CA-3: the state after the migrations (seed included)
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select 1 from public.external_calendars c where c.direction <> 'incoming' or c.is_new_events_target $$,
  'CA-1: no calendar is «Entrata e uscita» or «Dove vanno i nuovi impegni»'
);
select is_empty($$ select 1 from public.calendar_outbox $$, 'CA-3: calendar_outbox is empty');
select is_empty(
  $$ select 1 from public.event_external_links l where l.origin = 'sent' $$,
  'CA-3: no event is linked as sent to a provider'
);
select col_default_is(
  'public', 'external_calendars', 'direction', 'incoming'::public.calendar_direction,
  'a new calendar is «Solo in entrata» by default'
);
select is_empty(
  $$ select t.tgname from pg_trigger t
     where not t.tgisinternal
       and t.tgname in ('events_queue_sent_update', 'event_exceptions_queue_sent_update', 'events_queue_sent_delete') $$,
  'CA-3: the triggers that queued changes for the providers are gone'
);
select ok(
  to_regprocedure('private.queue_sent_event_update(uuid)') is null
  and to_regprocedure('private.events_queue_sent_update()') is null
  and to_regprocedure('private.event_exceptions_queue_sent_update()') is null
  and to_regprocedure('private.events_queue_sent_delete()') is null,
  'CA-3: and so are their functions'
);
select ok(
  (select count(*) from pg_constraint c
   where c.conrelid = 'public.external_calendars'::regclass
     and c.contype = 'c'
     and c.convalidated
     and c.conname in ('external_calendars_direction_incoming', 'external_calendars_no_new_events_target')) = 2,
  'CA-1: the two checks exist and are validated'
);

-- ---------------------------------------------------------------------------
-- CA-1: a new calendar of the synchronisation service
-- ---------------------------------------------------------------------------
insert into public.calendar_accounts (
  id, household_id, member_id, provider, provider_account_id, email, is_fake, credentials_ciphertext
)
values ('e1000000-0000-4000-8000-000000001112', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'outlook', 'fake-marco-1112', 'marco.finto@example.test', true,
        'v1:test.placeholder.not.a.credential.001112');

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(
  public.save_external_calendars(
    'e1000000-0000-4000-8000-000000001112',
    '[{"id":"cal-lavoro","name":"Lavoro","is_primary":true,"is_read_only":false},
      {"id":"cal-privato","name":"Privato","is_primary":false,"is_read_only":false}]'::jsonb
  ),
  2,
  'the service saves two writable calendars of Marco'
);
select throws_ok(
  $$ update public.external_calendars set direction = 'two_way'
     where account_id = 'e1000000-0000-4000-8000-000000001112' $$,
  '23514', null,
  'CA-1: the administrative key cannot set «Entrata e uscita»'
);
select throws_ok(
  $$ update public.external_calendars set is_new_events_target = true
     where account_id = 'e1000000-0000-4000-8000-000000001112' and is_primary $$,
  '23514', null,
  'CA-1: the administrative key cannot set «Dove vanno i nuovi impegni»'
);
reset role;
select results_eq(
  $$ select c.name, c.is_enabled, c.direction::text, c.visibility::text, c.is_new_events_target
     from public.external_calendars c where c.account_id = 'e1000000-0000-4000-8000-000000001112'
     order by c.name $$,
  $$ values ('Lavoro'::text, true, 'incoming'::text, 'busy'::text, false),
            ('Privato'::text, false, 'incoming'::text, 'busy'::text, false) $$,
  '#545 §7 point 4: a new calendar starts «Solo in entrata» and «Occupato», even when writable; none is the choice'
);
select throws_ok(
  $$ insert into public.external_calendars (household_id, member_id, account_id, provider_calendar_id, name, direction)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
             'e1000000-0000-4000-8000-000000001112', 'cal-two-way', 'Prova', 'two_way') $$,
  '23514', null,
  'CA-1: the database owner cannot insert a calendar «Entrata e uscita»'
);
select throws_ok(
  $$ insert into public.external_calendars (household_id, member_id, account_id, provider_calendar_id, name, is_enabled, is_new_events_target)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
             'e1000000-0000-4000-8000-000000001112', 'cal-target', 'Prova', true, true) $$,
  '23514', null,
  'CA-1: nor a calendar «Dove vanno i nuovi impegni»'
);
select throws_ok(
  $$ update public.external_calendars set direction = 'two_way' where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '23514', null,
  'CA-1: nor change a calendar of the seed to «Entrata e uscita»'
);

-- «Privato» on and «Solo io» (only the database owner prepares it here).
update public.external_calendars c
set is_enabled = true, visibility = 'private'
where c.account_id = 'e1000000-0000-4000-8000-000000001112' and c.name = 'Privato';

-- ---------------------------------------------------------------------------
-- CA-2: privileges
-- ---------------------------------------------------------------------------
select ok(
  not has_column_privilege('authenticated', 'public.external_calendars', 'direction', 'update')
  and not has_column_privilege('authenticated', 'public.external_calendars', 'is_new_events_target', 'update')
  and has_column_privilege('authenticated', 'public.external_calendars', 'is_enabled', 'update')
  and has_column_privilege('authenticated', 'public.external_calendars', 'visibility', 'update')
  and has_column_privilege('authenticated', 'public.external_calendars', 'counts_for_free_time', 'update')
  and has_column_privilege('authenticated', 'public.external_calendars', 'weekdays_only', 'update')
  and has_column_privilege('authenticated', 'public.external_calendars', 'direction', 'select'),
  'CA-2: the app reads the direction but cannot change it; the other choices stay'
);
select ok(
  not has_function_privilege('authenticated', 'public.set_new_events_calendar(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.set_event_also_on(uuid, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.set_new_events_calendar(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.set_event_also_on(uuid, boolean)', 'execute')
  and not has_function_privilege('service_role', 'public.set_new_events_calendar(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.set_event_also_on(uuid, boolean)', 'execute')
  and not has_function_privilege('public', 'public.set_new_events_calendar(uuid)', 'execute')
  and not has_function_privilege('public', 'public.set_event_also_on(uuid, boolean)', 'execute'),
  'CA-2: set_new_events_calendar() and set_event_also_on() are executable by no API role'
);
select ok(
  has_function_privilege('authenticated', 'public.household_member_calendars()', 'execute')
  and has_function_privilege('authenticated', 'public.get_event_calendar_link(uuid)', 'execute')
  and not has_any_column_privilege('authenticated', 'public.calendar_outbox', 'select, insert, update'),
  'R3 and the link of an event stay for the app; the outbox stays closed'
);

-- ---------------------------------------------------------------------------
-- CA-2, CA-3: Paolo (Nest B) with his own session
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.method to 'POST';
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ update public.external_calendars set direction = 'two_way' where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'CA-2: Paolo cannot change the direction of his calendar'
);
select lives_ok(
  $$ update public.external_calendars
     set visibility = 'busy', counts_for_free_time = true, weekdays_only = false
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  'Paolo still saves the other choices of his calendar'
);
select throws_ok(
  $$ select public.set_new_events_calendar('e2000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'CA-2: Paolo cannot execute set_new_events_calendar()'
);
select lives_ok(
  $$ select set_config('test.event', public.create_event(
       'Riunione 1112', '2027-02-10 09:00+01', '2027-02-10 10:00+01', 'busy', array[]::uuid[])::text, true) $$,
  'Paolo creates an event in FamilyNest'
);
-- A link «sent» as one left from before #1112 (prepared by the owner): even then, a change
-- or a deletion of the event queues nothing.
reset role;
insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
values ('22222222-2222-4222-8222-222222222222', current_setting('test.event')::uuid,
        'e2000000-0000-4000-8000-000000000001', 'sent', 'fake-1112-sent');
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select public.set_event_also_on(current_setting('test.event')::uuid, true) $$,
  '42501', null,
  'CA-2: Paolo cannot execute set_event_also_on()'
);
select lives_ok(
  $$ update public.events set title = 'Riunione 1112 spostata', starts_at = '2027-02-10 11:00+01',
       ends_at = '2027-02-10 12:00+01' where id = current_setting('test.event')::uuid $$,
  'and changes it'
);
select lives_ok(
  $$ update public.external_calendars set visibility = 'household' where id = 'e2000000-0000-4000-8000-000000000001' $$,
  'Paolo still changes the visibility of his calendar'
);
select results_eq(
  $$ select c.member_id, c.provider, c.calendar_name, c.visibility::text from public.household_member_calendars() c $$,
  $$ values ('b1000000-0000-4000-8000-000000000002'::uuid, 'google'::public.calendar_provider, 'Personale'::text, 'household'::text) $$,
  'R3 for Paolo: only the calendar switched on of Nest B, nothing of Nest A'
);

-- Isolation, B towards A: reading and writing.
select is_empty(
  $$ select 1 from public.external_calendars c where c.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'Paolo (Nest B) reads no calendar of Nest A'
);
select is_empty(
  $$ with u as (
       update public.external_calendars set is_enabled = false
       where account_id = 'e1000000-0000-4000-8000-000000001112' returning id
     ) select * from u $$,
  'Paolo changes no calendar of Nest A (0 rows)'
);
select is_empty(
  $$ with d as (
       delete from public.calendar_accounts where id = 'e1000000-0000-4000-8000-000000001112' returning id
     ) select * from d $$,
  'Paolo deletes no account of Nest A (0 rows)'
);
reset role;
select is_empty(
  $$ select 1 from public.calendar_outbox $$,
  'CA-3: creating and changing an event queues nothing for the providers'
);
select lives_ok(
  $$ delete from public.events where id = current_setting('test.event')::uuid $$,
  'the event is deleted'
);
select is_empty(
  $$ select 1 from public.calendar_outbox $$,
  'CA-3: deleting it queues nothing either'
);
select results_eq(
  $$ select count(*)::integer from public.external_calendars c
     where c.account_id = 'e1000000-0000-4000-8000-000000001112' and c.is_enabled $$,
  $$ values (2) $$,
  'the calendars of Marco are untouched'
);

-- ---------------------------------------------------------------------------
-- Marco (Nest A): his own calendars, «Solo io» included; nothing of Nest B
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select c.member_id, c.provider, c.calendar_name, c.visibility::text from public.household_member_calendars() c $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'outlook'::public.calendar_provider, 'Lavoro'::text, 'busy'::text),
            ('a1000000-0000-4000-8000-000000000001'::uuid, 'outlook'::public.calendar_provider, 'Privato'::text, 'private'::text) $$,
  'R3 for Marco: his own calendars switched on, his «Solo io» included, nothing of Nest B'
);
select is_empty(
  $$ select 1 from public.external_calendars c where c.household_id = '22222222-2222-4222-8222-222222222222' $$,
  'Marco (Nest A) reads no calendar of Nest B'
);
select is_empty(
  $$ with u as (
       update public.external_calendars set visibility = 'busy'
       where id = 'e2000000-0000-4000-8000-000000000001' returning id
     ) select * from u $$,
  'Marco changes no calendar of Nest B (0 rows)'
);
select throws_ok(
  $$ update public.external_calendars set direction = 'incoming'
     where id = 'e2000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'CA-2: Marco cannot change the direction of a calendar of Nest B'
);
select throws_ok(
  $$ update public.external_calendars set direction = 'two_way'
     where account_id = 'e1000000-0000-4000-8000-000000001112' $$,
  '42501', null,
  'CA-2: nor of his own calendars'
);
select throws_ok(
  $$ select public.set_new_events_calendar('e2000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'CA-2: nor choose a calendar of Nest B for his new events'
);

-- ---------------------------------------------------------------------------
-- «Solo io» of another adult of the same Nest (Giulia, Nest B)
-- ---------------------------------------------------------------------------
reset role;
update public.external_calendars set visibility = 'private' where id = 'e2000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.household_member_calendars() $$,
  'R3 for Giulia: the «Solo io» calendar of Paolo does not appear at all, nor anything of Nest A'
);
select is_empty(
  $$ select 1 from public.external_calendars $$,
  'Giulia reads no calendar of Paolo directly'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select c.calendar_name, c.visibility::text from public.household_member_calendars() c $$,
  $$ values ('Personale'::text, 'private'::text) $$,
  'R3 for Paolo: his own «Solo io» calendar'
);

-- ---------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.external_calendars $$, '42501', null, 'anon reads no calendar');
select throws_ok($$ select * from public.household_member_calendars() $$, '42501', null, 'anon cannot call R3');
select throws_ok(
  $$ select public.set_event_also_on(gen_random_uuid(), true) $$,
  '42501', null,
  'anon cannot execute set_event_also_on()'
);

select * from finish();
rollback;
