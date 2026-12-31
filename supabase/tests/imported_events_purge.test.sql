-- Purge by age of the imported events (issue #1353): private.purge_old_imported_events()
-- and its pg_cron job purge-old-imported-events.
-- - it deletes only the imported events that ended at or before p_now - 30 days, in every
--   household, also for an account in «Ricollega» (no synchronisation works) and for an
--   adult whose synchronisation is suspended by a deletion request (#1244, issue #1355);
-- - it keeps the imported events inside the window (one second after the edge, recent,
--   future);
-- - it never touches the events created in FamilyNest, however old;
-- - no API role (anon, authenticated, service_role) can execute it.
-- Seed ids: Marco (Casa D'Angelo, a1…01), Giulia (Casa Bianchi, b1…01), Paolo (Casa
-- Bianchi, b1…02, fake Google account e1…01 with «Personale» e2…01 switched on).
-- Here: Marco links a fake Outlook account with a main calendar «Personale». The
-- synchronisations happen 20 days ago, so their window (from 50 days ago) still takes
-- events that ended more than 30 days before now. All the instants are relative to now():
-- the test never depends on today.
begin;
create extension if not exists pgtap with schema extensions;

select plan(29);

-- ---------------------------------------------------------------------------
-- Catalogue, privileges, schedule
-- ---------------------------------------------------------------------------
select has_function(
  'private', 'purge_old_imported_events', array['timestamp with time zone'],
  'private.purge_old_imported_events(timestamptz) exists'
);
select ok(
  (select not p.prosecdef and p.provolatile = 'v' and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.purge_old_imported_events(timestamptz)'::regprocedure),
  'the purge runs as its caller (postgres for pg_cron), volatile, with an empty search_path'
);
select ok(
  not has_function_privilege('anon', 'private.purge_old_imported_events(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.purge_old_imported_events(timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.purge_old_imported_events(timestamptz)', 'execute')
  and not exists (
    select 1
    from pg_proc p
    cross join lateral aclexplode(p.proacl) x
    where p.oid = 'private.purge_old_imported_events(timestamptz)'::regprocedure
      and x.grantee = 0
      and x.privilege_type = 'EXECUTE'
  ),
  'no API role (anon, authenticated, service_role) nor public can execute it'
);
-- Only the text of the function, not the behaviour (issue #1355). To see «skip locked» at
-- work, a second session must hold the lock of a calendar row (as a synchronisation in
-- progress does) while the purge runs. pgTAP runs the whole file in one connection and one
-- transaction: a row locked by this same transaction is never skipped (a transaction does
-- not conflict with its own locks), so the purge would delete the events anyway and the
-- test would prove nothing. Without dblink or a second connection, the check stays on the
-- text: it fails if the clause is removed or changed to a lock that waits.
select ok(
  position('for update skip locked' in (
    select p.prosrc from pg_proc p where p.oid = 'private.purge_old_imported_events(timestamptz)'::regprocedure
  )) > 0,
  'the text of the purge locks each calendar with «for update skip locked» (not a behaviour test)'
);
select results_eq(
  $$ select j.schedule, j.command, j.active from cron.job j where j.jobname = 'purge-old-imported-events' $$,
  $$ values ('31 * * * *'::text, 'select private.purge_old_imported_events(now());'::text, true) $$,
  'pg_cron runs the purge every hour, at minute 31'
);
select is(
  (select count(*)::integer from cron.job j where j.schedule = '31 * * * *'),
  1,
  'no other job runs at minute 31'
);

-- ---------------------------------------------------------------------------
-- Setup: Marco's account and calendar, the imported events (synchronisation service)
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
do $$
begin
  perform set_config(
    'test.marco_account',
    (select s.account_id::text from public.save_calendar_account(
       'aaaaaaaa-0000-4000-8000-000000000001', 'outlook', 'fake-purge-marco', 'marco.finto@example.test',
       'v1:test.placeholder.not.a.credential.prg002', true) s),
    true
  );
  perform public.save_external_calendars(
    current_setting('test.marco_account')::uuid,
    '[{"id":"cal-marco","name":"Personale","is_primary":true,"is_read_only":false}]'::jsonb
  );
end;
$$;
reset role;
do $$
begin
  perform set_config(
    'test.marco_calendar',
    (select c.id::text from public.external_calendars c
     where c.account_id = current_setting('test.marco_account')::uuid and c.is_enabled),
    true
  );
end;
$$;
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';

-- Paolo (Casa Bianchi): two out of the window by now, three inside.
select results_eq(
  $$ select * from public.sync_external_calendar_events(
       'e2000000-0000-4000-8000-000000000001',
       jsonb_build_array(
         jsonb_build_object('id', 'p-old', 'title', 'Vecchio',
           'starts_at', now() - interval '45 days', 'ends_at', now() - interval '45 days' + interval '1 hour'),
         jsonb_build_object('id', 'p-edge', 'title', 'Bordo',
           'starts_at', now() - interval '30 days' - interval '1 hour', 'ends_at', now() - interval '30 days'),
         jsonb_build_object('id', 'p-inside', 'title', 'Dentro',
           'starts_at', now() - interval '30 days' - interval '1 hour', 'ends_at', now() - interval '30 days' + interval '1 second'),
         jsonb_build_object('id', 'p-recent', 'title', 'Ieri',
           'starts_at', now() - interval '1 day', 'ends_at', now() - interval '1 day' + interval '1 hour'),
         jsonb_build_object('id', 'p-future', 'title', 'Futuro',
           'starts_at', now() + interval '300 days', 'ends_at', now() + interval '300 days' + interval '1 hour')
       ),
       true, 'cursor-purge-p', now() - interval '20 days') $$,
  $$ values (5, 0) $$,
  'Paolo: five imported events, all inside the window of the synchronisation 20 days ago'
);
-- Marco (Casa D'Angelo, other household): one out of the window by now, one inside.
select results_eq(
  $$ select * from public.sync_external_calendar_events(
       current_setting('test.marco_calendar')::uuid,
       jsonb_build_array(
         jsonb_build_object('id', 'm-old', 'title', 'Vecchio',
           'starts_at', now() - interval '40 days', 'ends_at', now() - interval '40 days' + interval '1 hour'),
         jsonb_build_object('id', 'm-soon', 'title', 'Presto',
           'starts_at', now() + interval '5 days', 'ends_at', now() + interval '5 days' + interval '1 hour')
       ),
       true, 'cursor-purge-m', now() - interval '20 days') $$,
  $$ values (2, 0) $$,
  'Marco: two imported events'
);
reset role;

-- Paolo's account goes to «Ricollega»: no synchronisation of his calendar works any more.
select lives_ok(
  $$ update public.calendar_accounts
     set status = 'reconnect', failing_since = now() - interval '25 days'
     where id = 'e1000000-0000-4000-8000-000000000001' $$,
  'Paolo''s account is in «Ricollega»'
);

-- Marco asks to delete his account (#1244): from now on the synchronisation of his
-- calendars is suspended, as long as the request row exists (issue #1355).
insert into private.account_deletion_requests (user_id, household_id, delete_on, deletes_household)
values ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
        (now() at time zone 'Europe/Rome')::date + 14, false);
select ok(
  private.external_calendar_sync_suspended(current_setting('test.marco_calendar')::uuid),
  'Marco''s calendar: synchronisation suspended by his deletion request'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok(
  $$ select * from public.sync_external_calendar_events(
       current_setting('test.marco_calendar')::uuid, '[]'::jsonb, true) $$,
  '55000', 'calendar sync suspended',
  'no synchronisation of Marco''s calendar can remove his old events any more'
);
reset role;

-- Events created in FamilyNest, much older than 30 days, in both households.
select lives_ok(
  $$ insert into public.events (household_id, author_member_id, title, starts_at, ends_at, visibility)
     values
       ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001', 'Vecchio di casa',
        now() - interval '90 days', now() - interval '90 days' + interval '1 hour', 'household'),
       ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000002', 'Vecchio di Paolo',
        now() - interval '45 days', now() - interval '45 days' + interval '1 hour', 'busy') $$,
  'two old events created in FamilyNest in Casa Bianchi'
);
select lives_ok(
  $$ insert into public.events (household_id, author_member_id, title, starts_at, ends_at, visibility)
     values
       ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', 'Vecchio D''Angelo',
        now() - interval '60 days', now() - interval '60 days' + interval '1 hour', 'household') $$,
  'one old event created in FamilyNest in Casa D''Angelo'
);

create temporary table purge_native_before on commit drop as
select e.id
from public.events e
where not exists (
  select 1 from public.event_external_links l where l.event_id = e.id and l.origin = 'imported'
);

-- ---------------------------------------------------------------------------
-- Errors
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select private.purge_old_imported_events(null) $$,
  '22004', null,
  'the reference time is required'
);
select throws_ok(
  $$ select private.purge_old_imported_events('infinity') $$,
  '22023', 'invalid instant',
  'an infinite instant is refused (it would delete every imported event)'
);
select throws_ok(
  $$ select private.purge_old_imported_events(now() + interval '1 day') $$,
  '22023', 'invalid instant',
  'an instant in the future is refused (it would delete events still inside the window)'
);

-- ---------------------------------------------------------------------------
-- No API role can run it
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select private.purge_old_imported_events(now()) $$,
  '42501', null,
  'anon cannot run the purge'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select private.purge_old_imported_events(now()) $$,
  '42501', null,
  'authenticated (Paolo, owner of the events) cannot run the purge'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok(
  $$ select private.purge_old_imported_events(now()) $$,
  '42501', null,
  'the administrative key cannot run the purge'
);
reset role;
reset request.jwt.claims;

select is(
  (select count(*)::integer from public.event_external_links l where l.origin = 'imported'),
  7,
  'the refused calls deleted nothing'
);

-- ---------------------------------------------------------------------------
-- The purge
-- ---------------------------------------------------------------------------
select is(
  private.purge_old_imported_events(now()),
  3,
  'the purge deletes three imported events: two of Paolo (in «Ricollega») and one of Marco (suspended)'
);
select results_eq(
  $$ select l.provider_event_id
     from public.event_external_links l
     join public.events e on e.id = l.event_id
     where l.origin = 'imported'
       and l.calendar_id = current_setting('test.marco_calendar')::uuid
     order by l.provider_event_id $$,
  $$ values ('m-soon'::text) $$,
  'synchronisation suspended (#1244): Marco''s old imported event is gone, the one inside the window stays'
);
select ok(
  exists (select 1 from private.account_deletion_requests r
          where r.user_id = 'aaaaaaaa-0000-4000-8000-000000000001')
  and private.external_calendar_sync_suspended(current_setting('test.marco_calendar')::uuid),
  'the purge leaves the deletion request alone: the synchronisation stays suspended'
);
select results_eq(
  $$ select l.provider_event_id
     from public.event_external_links l
     join public.events e on e.id = l.event_id
     where l.origin = 'imported'
     order by l.provider_event_id $$,
  $$ values ('m-soon'::text), ('p-future'), ('p-inside'), ('p-recent') $$,
  'the imported events inside the window stay, also one second after the edge'
);
select is(
  (select count(*)::integer
   from public.events e
   where e.title in ('Vecchio', 'Bordo')),
  0,
  'the events that ended 30 days ago or before are gone, with their links'
);
select set_eq(
  $$ select e.id
     from public.events e
     where not exists (
       select 1 from public.event_external_links l where l.event_id = e.id and l.origin = 'imported'
     ) $$,
  $$ select p.id from purge_native_before p $$,
  'no event created in FamilyNest is touched, however old'
);
select is(
  (select count(*)::integer from public.events e
   where e.title in ('Vecchio di casa', 'Vecchio di Paolo', 'Vecchio D''Angelo')),
  3,
  'the three old events created in FamilyNest are still there'
);

-- The command of the pg_cron job, run as the database owner like the job: nothing left.
select lives_ok(
  (select j.command from cron.job j where j.jobname = 'purge-old-imported-events'),
  'the scheduled purge runs'
);
select is(
  private.purge_old_imported_events(now()),
  0,
  'a second run deletes nothing'
);

select * from finish();
rollback;
