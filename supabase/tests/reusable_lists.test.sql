-- Lists to use more than once (issue #523, DB-13 «Liste da riusare», for page B12 #378 and the
-- row «Cosa portare» of A2 #535): schema and privileges (CA-23, CA-25, CA-31), the lists and
-- their things (CA-1 … CA-7), the checks of a use (CA-8 … CA-13), the archive of 3:00 (CA-14
-- … CA-17), «Cosa portare» (CA-18 … CA-21), the deletions (CA-22, CA-30), the isolation in
-- both directions (CA-24), the reminder of the evening before (CA-26 … CA-29) and «use POST»
-- (CA-32). From the review of PR #735: the event and the day of a use only to who sees the
-- event in full (list_reusable_list_uses()), list_name under the rules of DB-2, the choices 2,
-- 4 and 5 of the coordinator on #523, the job refusing a future instant.
-- Seed ids: A = Casa D'Angelo 11…, Marco (admin, user aaaaaaaa…01, member a1…01), Laura a1…02
-- (adult; she accepts her invitation here: user aaaaaaaa…02), Sofia a1…03 (child);
-- B = Casa Bianchi 22…, Giulia (admin, user bbbbbbbb…01, member b1…01), Leo b1…03 (child).
-- «Nuoto»: weekly event of A, «Tutto il Nest», Laura takes Sofia; O = tomorrow (its first
-- occurrence). «Visita»: Marco's, «Solo io», tomorrow. D = today in Rome. Every date is
-- relative to now() (LEZIONI: never a fixed past day); the jobs run with an explicit instant.
-- The rows of a ready list, the events and the starting states are prepared by the database
-- owner (the administrative role), as said next to each one; every action under test goes
-- through the session of the adult. Names are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(216);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.d', ((now() at time zone 'Europe/Rome')::date)::text, true);
select set_config('test.o', ((now() at time zone 'Europe/Rome')::date + 1)::text, true);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-523@example.com', '{"full_name":"Laura Test"}', now(), now());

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

-- Events (prepared by the owner). updated_at in the past: CA-18 checks that it does not change.
insert into public.events (
  id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence, recurrence_weekdays,
  escort_member_id, updated_at
)
values
  ('d1300000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Nuoto',
   (current_setting('test.o')::date + time '17:00') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '18:30') at time zone 'Europe/Rome', 'household', 'weekly',
   array[extract(isodow from current_setting('test.o')::date)::smallint],
   'a1000000-0000-4000-8000-000000000002', now() - interval '1 day'),
  ('d1300000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Visita',
   (current_setting('test.o')::date + time '10:00') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '11:00') at time zone 'Europe/Rome', 'private', 'none', null,
   null, now() - interval '1 day'),
  ('d1300000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'Calcio di Leo',
   (current_setting('test.o')::date + time '15:00') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '16:00') at time zone 'Europe/Rome', 'household', 'none', null,
   null, now() - interval '1 day');
insert into public.event_members (event_id, member_id, household_id)
values ('d1300000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003',
        '11111111-1111-4111-8111-111111111111');

-- Three rows of the ready list «Piscina» (prepared by the owner, as a migration would do;
-- DB-13 ships none). Removed with the rollback.
insert into public.reusable_list_template_items (template_key, position, name, note)
values ('swim', 1, 'Costume', null), ('swim', 2, 'Cuffia', 'Quella blu'), ('swim', 3, 'Ciabatte', null);

-- ---------------------------------------------------------------------------
-- Schema and privileges (CA-23, CA-25, CA-31)
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.reusable_list_templates'::regclass, 'public.reusable_list_template_items'::regclass,
                   'public.reusable_lists'::regclass, 'public.reusable_list_items'::regclass,
                   'public.reusable_list_uses'::regclass, 'public.reusable_list_checks'::regclass,
                   'public.event_reusable_lists'::regclass)),
  'RLS enabled on the seven new tables'
);
select is(
  enum_range(null::public.reusable_list_icon)::text[],
  array['generic', 'swim', 'beach', 'backpack', 'mountain', 'camping', 'travel'],
  'R1: reusable_list_icon has exactly the seven icons'
);
select columns_are(
  'public', 'reusable_list_templates',
  array['key', 'name', 'icon', 'position', 'created_at'],
  'reusable_list_templates has exactly the planned columns'
);
select columns_are(
  'public', 'reusable_list_template_items',
  array['id', 'template_key', 'position', 'name', 'note', 'created_at'],
  'reusable_list_template_items has exactly the planned columns'
);
select columns_are(
  'public', 'reusable_lists',
  array['id', 'household_id', 'name', 'icon', 'last_used_on', 'created_at', 'updated_at'],
  'R3: reusable_lists has exactly the planned columns (no author, person, date or place)'
);
select columns_are(
  'public', 'reusable_list_items',
  array['id', 'household_id', 'list_id', 'name', 'note', 'position', 'created_at', 'updated_at'],
  'R4: reusable_list_items has exactly the planned columns'
);
select columns_are(
  'public', 'reusable_list_uses',
  array['id', 'household_id', 'list_id', 'event_id', 'occurrence_date', 'finished_on', 'changed_at', 'created_at'],
  'R5: reusable_list_uses has exactly the planned columns'
);
select columns_are(
  'public', 'reusable_list_checks',
  array['use_id', 'item_id', 'list_id', 'household_id'],
  'CA-31: reusable_list_checks has neither who nor when'
);
select columns_are(
  'public', 'event_reusable_lists',
  array['event_id', 'household_id', 'list_id', 'created_at'],
  'R7: event_reusable_lists has exactly the planned columns'
);
select is_empty(
  $$ select c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in ('reusable_list_templates', 'reusable_list_template_items', 'reusable_lists',
                            'reusable_list_items', 'reusable_list_uses', 'reusable_list_checks',
                            'event_reusable_lists')
       and c.column_name ~* '(member|person|author|created_by|user|birth|place|location|address|coordinat|health|medical|allerg|photo)' $$,
  'CA-31: no column of person, member, author, birth date, place or health in the tables of DB-13'
);
select is_empty(
  $$ select c.column_name from information_schema.columns c
     where c.table_schema = 'public' and c.table_name = 'reusable_list_checks'
       and (c.column_name ~* '(_at|_on|_by|member|user|author)$' or c.data_type ~* '(time|date)') $$,
  'CA-31: reusable_list_checks has no column of author or time'
);
select fk_ok(
  'public', 'reusable_list_checks', array['item_id', 'list_id'],
  'public', 'reusable_list_items', array['id', 'list_id'],
  'a check is of a thing of the same list'
);
select fk_ok(
  'public', 'reusable_list_checks', array['use_id', 'list_id'],
  'public', 'reusable_list_uses', array['id', 'list_id'],
  'a check is of a use of the same list'
);
select fk_ok(
  'public', 'event_reusable_lists', array['event_id', 'household_id'],
  'public', 'events', array['id', 'household_id'],
  'an attachment is of an event of the same household'
);
select ok(
  not exists (
    select 1 from pg_publication_tables p
    where p.pubname = 'supabase_realtime' and p.schemaname = 'public'
      and p.tablename in ('reusable_lists', 'reusable_list_items', 'reusable_list_uses', 'reusable_list_checks',
                          'event_reusable_lists')
  ),
  'R10: no Realtime for the tables of DB-13'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in ('public.create_reusable_list(text, text)'::regprocedure,
                   'public.rename_reusable_list(uuid, text)'::regprocedure,
                   'public.save_reusable_list_item(uuid, uuid, text, text)'::regprocedure,
                   'public.set_reusable_list_item_checked(uuid, boolean, uuid, date)'::regprocedure,
                   'public.restart_reusable_list(uuid)'::regprocedure,
                   'public.finish_reusable_list(uuid)'::regprocedure,
                   'public.set_event_reusable_list(uuid, uuid)'::regprocedure,
                   'public.run_reusable_lists_job(uuid, timestamptz)'::regprocedure)),
  'the RPC of DB-13 are security definer with an empty search_path'
);
select ok(
  not has_function_privilege('anon', 'public.create_reusable_list(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.rename_reusable_list(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.save_reusable_list_item(uuid, uuid, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.set_reusable_list_item_checked(uuid, boolean, uuid, date)', 'execute')
  and not has_function_privilege('anon', 'public.restart_reusable_list(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.finish_reusable_list(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.set_event_reusable_list(uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.create_reusable_list(text, text)', 'execute')
  and has_function_privilege('authenticated', 'public.set_event_reusable_list(uuid, uuid)', 'execute'),
  'CA-25: anon cannot execute the RPC of DB-13; authenticated can'
);
select ok(
  not has_column_privilege('authenticated', 'public.reusable_list_uses', 'event_id', 'select')
  and not has_column_privilege('authenticated', 'public.reusable_list_uses', 'occurrence_date', 'select')
  and has_column_privilege('authenticated', 'public.reusable_list_uses', 'list_id', 'select')
  and has_column_privilege('authenticated', 'public.reusable_list_uses', 'finished_on', 'select')
  and has_column_privilege('authenticated', 'public.reusable_list_uses', 'changed_at', 'select'),
  'R5 (restricted for privacy): the event and the day of a use are not readable directly'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""'] and p.provolatile = 's'
   from pg_proc p where p.oid = 'public.list_reusable_list_uses()'::regprocedure)
  and not has_function_privilege('anon', 'public.list_reusable_list_uses()', 'execute')
  and has_function_privilege('authenticated', 'public.list_reusable_list_uses()', 'execute'),
  'list_reusable_list_uses(): stable, security definer, empty search_path, only for signed-in users'
);
select ok(
  not has_function_privilege('anon', 'public.run_reusable_lists_job(uuid, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.run_reusable_lists_job(uuid, timestamptz)', 'execute')
  and has_function_privilege('service_role', 'public.run_reusable_lists_job(uuid, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.archive_reusable_list_uses(timestamptz, uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.archive_reusable_list_uses(timestamptz, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.notifications_reusable_list_reminders(timestamptz, uuid)', 'execute'),
  'CA-17: the job of one household only for service_role; the private helpers for nobody'
);
select results_eq(
  $$ select j.schedule, j.command, j.active from cron.job j where j.jobname = 'reusable-lists-archive' $$,
  $$ values ('0 * * * *'::text, 'select private.run_scheduled_reusable_lists_jobs(now());'::text, true) $$,
  'R8: the job of pg_cron runs every hour and archives only in the hour of 3 of Rome'
);
select is(
  private.run_scheduled_reusable_lists_jobs(((current_setting('test.d')::date + 1) + time '14:00') at time zone 'Europe/Rome'),
  0,
  'R8: outside the hour of 3 of Rome the scheduled job archives nothing'
);

-- ---------------------------------------------------------------------------
-- CA-1 … CA-4: the lists
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.l1', public.create_reusable_list('Piscina di Sofia')::text, true);
select results_eq(
  $$ select l.name, l.icon::text, l.last_used_on,
            (select count(*)::integer from public.reusable_list_items i where i.list_id = l.id)
     from public.reusable_lists l where l.id = current_setting('test.l1')::uuid $$,
  $$ values ('Piscina di Sofia'::text, 'generic'::text, null::date, 0) $$,
  'CA-1: the new list has the icon generic, no last use and no thing'
);
select set_config('test.l2', public.create_reusable_list('Piscina del sabato', 'swim')::text, true);
select results_eq(
  $$ select l.icon::text from public.reusable_lists l where l.id = current_setting('test.l2')::uuid $$,
  $$ values ('swim'::text) $$,
  'CA-2: a list from «Piscina» has its icon'
);
select results_eq(
  $$ select i.name, i.note, i.position from public.reusable_list_items i
     where i.list_id = current_setting('test.l2')::uuid order by i.position $$,
  $$ values ('Costume'::text, null::text, 1), ('Cuffia', 'Quella blu', 2), ('Ciabatte', null, 3) $$,
  'CA-2: and its three things, with names, notes and order'
);
select throws_ok($$ select public.create_reusable_list(null) $$, '22023', 'invalid name', 'CA-3: no name: 22023');
select throws_ok($$ select public.create_reusable_list('   ') $$, '22023', 'invalid name', 'CA-3: only spaces: 22023');
select throws_ok(
  $$ select public.create_reusable_list(repeat('a', 41)) $$, '22023', 'invalid name', 'CA-3: 41 characters: 22023'
);
select throws_ok(
  $$ select public.create_reusable_list('Zaino', 'xyz') $$, '22023', 'invalid ready list', 'CA-3: a ready list that does not exist: 22023'
);
select results_eq(
  $$ select count(*)::integer from public.reusable_lists $$,
  $$ values (2) $$,
  'CA-3: no list was created by the refused calls'
);
select set_config('test.l3', public.create_reusable_list(E'  Zaino \t  del lunedì ')::text, true);
select results_eq(
  $$ select l.name from public.reusable_lists l where l.id = current_setting('test.l3')::uuid $$,
  $$ values ('Zaino del lunedì'::text) $$,
  'CA-3: the name is saved normalised'
);
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select l.name from public.reusable_lists l where l.id = current_setting('test.l1')::uuid $$,
  $$ values ('Piscina di Sofia'::text) $$,
  'CA-1: Laura reads the list of Marco'
);
reset role;

-- CA-4: 47 more lists prepared by the owner (50 in all).
insert into public.reusable_lists (household_id, name)
select '11111111-1111-4111-8111-111111111111', 'Lista ' || g from generate_series(1, 47) g;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.create_reusable_list('Valigia') $$, 'FN017', 'reusable list limit reached', 'CA-4: the 51st list gives FN017'
);
select results_eq(
  $$ select count(*)::integer from public.reusable_lists $$,
  $$ values (50) $$,
  'CA-4: 50 lists remain'
);
reset role;
delete from public.reusable_lists l where l.name ~ '^Lista [0-9]+$';

-- ---------------------------------------------------------------------------
-- CA-5 … CA-7: the things
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.costume', public.save_reusable_list_item(null, current_setting('test.l1')::uuid, 'Costume', null)::text, true);
select set_config('test.merenda', public.save_reusable_list_item(null, current_setting('test.l1')::uuid, ' Merenda ', ' Per  dopo ')::text, true);
select results_eq(
  $$ select i.name, i.note from public.reusable_list_items i
     where i.list_id = current_setting('test.l1')::uuid order by i.position $$,
  $$ values ('Costume'::text, null::text), ('Merenda', 'Per dopo') $$,
  'CA-5: the order is Costume, Merenda; texts normalised'
);
select throws_ok(
  $$ select public.save_reusable_list_item(null, current_setting('test.l1')::uuid, repeat('a', 81), null) $$,
  '22023', 'invalid name', 'CA-5: a thing of 81 characters: 22023'
);
select throws_ok(
  $$ select public.save_reusable_list_item(null, current_setting('test.l1')::uuid, 'Telo', repeat('a', 61)) $$,
  '22023', 'invalid note', 'CA-5: a note of 61 characters: 22023'
);
select throws_ok(
  $$ select public.save_reusable_list_item(null, current_setting('test.l1')::uuid, '  ', null) $$,
  '22023', 'invalid name', 'CA-5: a thing without name: 22023'
);
reset role;

-- CA-6: 100 things in «Zaino del lunedì», prepared by the owner.
insert into public.reusable_list_items (household_id, list_id, name, position)
select '11111111-1111-4111-8111-111111111111', current_setting('test.l3')::uuid, 'Cosa ' || g, g
from generate_series(1, 100) g;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.save_reusable_list_item(null, current_setting('test.l3')::uuid, 'Astuccio', null) $$,
  'FN017', 'reusable list limit reached', 'CA-6: the 101st thing gives FN017'
);
select results_eq(
  $$ select count(*)::integer from public.reusable_list_items i where i.list_id = current_setting('test.l3')::uuid $$,
  $$ values (100) $$,
  'CA-6: 100 things remain'
);
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.rename_reusable_list(current_setting('test.l1')::uuid, 'Borsa piscina') $$,
  'CA-7: Laura renames the list'
);
select is(
  public.save_reusable_list_item(current_setting('test.costume')::uuid, current_setting('test.l1')::uuid, 'Costume rosso', 'Nella sacca'),
  current_setting('test.costume')::uuid,
  'CA-7: Laura changes a thing (same id)'
);
select throws_ok(
  $$ select public.save_reusable_list_item(
       (select i.id from public.reusable_list_items i where i.list_id = current_setting('test.l2')::uuid and i.position = 1),
       current_setting('test.l1')::uuid, 'Costume', null) $$,
  '22023', 'invalid thing', 'CA-7: a thing of another list: 22023'
);
select throws_ok(
  $$ select public.rename_reusable_list(current_setting('test.l1')::uuid, repeat('b', 41)) $$,
  '22023', 'invalid name', 'CA-7: a new name of 41 characters: 22023'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select l.name, i.name, i.note, i.position
     from public.reusable_lists l join public.reusable_list_items i on i.list_id = l.id
     where l.id = current_setting('test.l1')::uuid order by i.position $$,
  $$ values ('Borsa piscina'::text, 'Costume rosso'::text, 'Nella sacca'::text, 1),
            ('Borsa piscina', 'Merenda', 'Per dopo', 2) $$,
  'CA-7: Marco reads the new values; the order does not change'
);

-- ---------------------------------------------------------------------------
-- CA-8 … CA-13: the use
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.costume')::uuid, true) $$,
  'CA-8: Marco checks Costume'
);
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.costume')::uuid, true) $$,
  'CA-8: the same check again is not an error'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select u.event_id, u.occurrence_date, u.finished_on,
            (select count(*)::integer from public.reusable_list_checks c where c.use_id = u.id),
            (select c.item_id from public.reusable_list_checks c where c.use_id = u.id)
     from public.list_reusable_list_uses() u where u.list_id = current_setting('test.l1')::uuid $$,
  $$ values (null::uuid, null::date, null::date, 1, current_setting('test.costume')::uuid) $$,
  'CA-8: one use without event and one check, read by Laura'
);
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.merenda')::uuid, false) $$,
  'taking out a thing that is not in the bag is not an error'
);
reset role;

-- CA-9: «Piscina del sabato» with 12 things and 7 of them checked, prepared by the owner (the
-- use changed an hour ago).
insert into public.reusable_list_items (household_id, list_id, name, position)
select '11111111-1111-4111-8111-111111111111', current_setting('test.l2')::uuid, 'Cosa ' || g, g
from generate_series(4, 12) g;
insert into public.reusable_list_uses (household_id, list_id, changed_at)
values ('11111111-1111-4111-8111-111111111111', current_setting('test.l2')::uuid, now() - interval '1 hour');
insert into public.reusable_list_checks (use_id, item_id, list_id, household_id)
select u.id, i.id, i.list_id, i.household_id
from public.reusable_list_items i
join public.reusable_list_uses u on u.list_id = i.list_id
where i.list_id = current_setting('test.l2')::uuid and i.position <= 7;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_reusable_list_item_checked(
       (select i.id from public.reusable_list_items i where i.list_id = current_setting('test.l2')::uuid and i.position = 1),
       false) $$,
  'CA-9: Laura takes out one of the 7'
);
select results_eq(
  $$ select (select count(*)::integer from public.reusable_list_checks c where c.list_id = current_setting('test.l2')::uuid),
            (select count(*)::integer from public.reusable_list_items i where i.list_id = current_setting('test.l2')::uuid),
            (select u.changed_at = now() from public.reusable_list_uses u where u.list_id = current_setting('test.l2')::uuid) $$,
  $$ values (6, 12, true) $$,
  'CA-9: 6 of 12 in the bag and changed_at is written'
);
reset role;

-- CA-10, CA-11, CA-18: «Borsa nuoto» attached to Nuoto.
select set_config('test.outbox', (select count(*)::text from public.calendar_outbox), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.l4', public.create_reusable_list('Borsa nuoto')::text, true);
select set_config('test.l4_item', public.save_reusable_list_item(null, current_setting('test.l4')::uuid, 'Accappatoio', null)::text, true);
select set_config('test.l5', public.create_reusable_list('Cartellina')::text, true);
select set_config('test.l5_item', public.save_reusable_list_item(null, current_setting('test.l5')::uuid, 'Tessera', null)::text, true);
select lives_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000001', current_setting('test.l4')::uuid) $$,
  'CA-18: Marco attaches «Borsa nuoto» to Nuoto'
);
reset role;
select results_eq(
  $$ select el.list_id, el.household_id from public.event_reusable_lists el
     where el.event_id = 'd1300000-0000-4000-8000-000000000001' $$,
  $$ values (current_setting('test.l4')::uuid, '11111111-1111-4111-8111-111111111111'::uuid) $$,
  'CA-18: one row in the attachments'
);
-- Attached yesterday (written by the owner): a replaced list keeps created_at.
update public.event_reusable_lists el set created_at = now() - interval '1 day'
where el.event_id = 'd1300000-0000-4000-8000-000000000001';
select results_eq(
  $$ select e.updated_at < now(), (select count(*)::text from public.calendar_outbox) = current_setting('test.outbox')
     from public.events e where e.id = 'd1300000-0000-4000-8000-000000000001' $$,
  $$ values (true, true) $$,
  'CA-18: the event is not written (updated_at unchanged, no row in calendar_outbox)'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l5_item')::uuid, true,
       'd1300000-0000-4000-8000-000000000001', current_setting('test.o')::date) $$,
  '22023', 'invalid event', 'CA-11: an event the list is not attached to: 22023'
);
select throws_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l4_item')::uuid, true,
       'd1300000-0000-4000-8000-000000000001', current_setting('test.o')::date + 1) $$,
  '22023', 'invalid event', 'CA-11: a day without occurrence: 22023'
);
select throws_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l4_item')::uuid, true,
       'd1300000-0000-4000-8000-000000000001', null) $$,
  '22023', 'invalid event', 'CA-11: only the event: 22023'
);
select throws_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l4_item')::uuid, true,
       null, current_setting('test.o')::date) $$,
  '22023', 'invalid event', 'CA-11: only the day: 22023'
);
select is_empty(
  $$ select 1 from public.reusable_list_uses u
     where u.list_id in (current_setting('test.l4')::uuid, current_setting('test.l5')::uuid) $$,
  'CA-11: no use was started'
);
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l4_item')::uuid, true,
       'd1300000-0000-4000-8000-000000000001', current_setting('test.o')::date) $$,
  'CA-10: Laura checks with Nuoto and O'
);
select results_eq(
  $$ select u.event_id, u.occurrence_date from public.list_reusable_list_uses() u
     where u.list_id = current_setting('test.l4')::uuid $$,
  $$ values ('d1300000-0000-4000-8000-000000000001'::uuid, current_setting('test.o')::date) $$,
  'CA-10: the use has that event and that day (Laura sees Nuoto in full)'
);
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l4_item')::uuid, true, null, current_setting('test.o')::date) $$,
  'with a use going on the event and the day are ignored'
);
reset role;

-- CA-12: «Zaino» with 5 things, all checked by Marco; last use set by the owner 10 days ago.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.l6', public.create_reusable_list('Zaino')::text, true);
select public.save_reusable_list_item(null, current_setting('test.l6')::uuid, 'Cosa ' || g, null)
from generate_series(1, 5) g;
reset role;
update public.reusable_lists l set last_used_on = current_setting('test.d')::date - 10
where l.id = current_setting('test.l6')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select public.set_reusable_list_item_checked(i.id, true)
from public.reusable_list_items i where i.list_id = current_setting('test.l6')::uuid;
select results_eq(
  $$ select count(*)::integer from public.reusable_list_checks c where c.list_id = current_setting('test.l6')::uuid $$,
  $$ values (5) $$,
  'CA-12: 5 things in the bag'
);
select lives_ok($$ select public.restart_reusable_list(current_setting('test.l6')::uuid) $$, 'CA-12: «Ricomincia da capo»');
select results_eq(
  $$ select (select count(*)::integer from public.reusable_list_checks c where c.list_id = current_setting('test.l6')::uuid),
            (select count(*)::integer from public.reusable_list_uses u where u.list_id = current_setting('test.l6')::uuid),
            (select l.last_used_on from public.reusable_lists l where l.id = current_setting('test.l6')::uuid),
            (select count(*)::integer from public.reusable_list_items i where i.list_id = current_setting('test.l6')::uuid) $$,
  $$ values (0, 0, current_setting('test.d')::date - 10, 5) $$,
  'CA-12: no check, no use, last_used_on unchanged, the things stay'
);
select lives_ok($$ select public.restart_reusable_list(current_setting('test.l6')::uuid) $$, 'CA-12: again, no error');

-- CA-13
select lives_ok($$ select public.finish_reusable_list(current_setting('test.l1')::uuid) $$, 'CA-13: «Fatto» on «Borsa piscina»');
select results_eq(
  $$ select u.finished_on, l.last_used_on,
            (select count(*)::integer from public.reusable_list_checks c where c.use_id = u.id)
     from public.reusable_list_uses u join public.reusable_lists l on l.id = u.list_id
     where u.list_id = current_setting('test.l1')::uuid $$,
  $$ values (current_setting('test.d')::date, current_setting('test.d')::date, 1) $$,
  'CA-13: finished_on and last_used_on are today, the checks stay'
);
select lives_ok($$ select public.finish_reusable_list(current_setting('test.l5')::uuid) $$, 'CA-13: «Fatto» without a use');
select results_eq(
  $$ select l.last_used_on from public.reusable_lists l where l.id = current_setting('test.l5')::uuid $$,
  $$ values (null::date) $$,
  'CA-13: without a use last_used_on stays null'
);

-- CA-18: replaced, taken away, attached again.
select lives_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000001', current_setting('test.l1')::uuid) $$,
  'CA-18: another list replaces it'
);
select results_eq(
  $$ select el.list_id, el.created_at = now() - interval '1 day'
     from public.event_reusable_lists el where el.event_id = 'd1300000-0000-4000-8000-000000000001' $$,
  $$ values (current_setting('test.l1')::uuid, true) $$,
  'CA-18: still one row, with the new list and the same created_at'
);
select lives_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000001', null) $$,
  'CA-18: null takes the list away'
);
select is_empty(
  $$ select 1 from public.event_reusable_lists el where el.event_id = 'd1300000-0000-4000-8000-000000000001' $$,
  'CA-18: the row is gone'
);
select lives_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000001', current_setting('test.l4')::uuid) $$,
  '«Borsa nuoto» attached again to Nuoto'
);

-- CA-19: «Visita» («Solo io» of Marco) with «Cartellina».
select lives_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000002', current_setting('test.l5')::uuid) $$,
  'CA-19: Marco attaches «Cartellina» to his Visita'
);
reset role;
select results_eq(
  $$ select e.updated_at < now(), (select count(*)::text from public.calendar_outbox) = current_setting('test.outbox')
     from public.events e where e.id = 'd1300000-0000-4000-8000-000000000001' $$,
  $$ values (true, true) $$,
  'CA-18: after every change the event is still not written'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.event_reusable_lists el where el.event_id = 'd1300000-0000-4000-8000-000000000002' $$,
  'CA-19: Laura reads 0 rows of the attachment of Visita'
);
select throws_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000002', current_setting('test.l1')::uuid) $$,
  '42501', null, 'CA-19: Laura cannot attach a list to Visita'
);
select throws_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000002', null) $$,
  '42501', null, 'CA-19: nor take it away'
);
select results_eq(
  $$ select l.name from public.reusable_lists l where l.id = current_setting('test.l5')::uuid $$,
  $$ values ('Cartellina'::text) $$,
  'CA-19: the list stays readable to Laura'
);
select results_eq(
  $$ select el.event_id from public.event_reusable_lists el where el.list_id = current_setting('test.l4')::uuid $$,
  $$ values ('d1300000-0000-4000-8000-000000000001'::uuid) $$,
  'Laura reads the attachment of Nuoto («Tutto il Nest»)'
);
reset role;

-- R5 restricted for privacy (PR #735): Marco prepares «Cartellina» for his Visita («Solo io»);
-- Laura sees the list and its checks, never the event nor its day.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l5_item')::uuid, true,
       'd1300000-0000-4000-8000-000000000002', current_setting('test.o')::date) $$,
  'privacy: Marco prepares «Cartellina» for his Visita'
);
select results_eq(
  $$ select u.event_id, u.occurrence_date from public.list_reusable_list_uses() u
     where u.list_id = current_setting('test.l5')::uuid $$,
  $$ values ('d1300000-0000-4000-8000-000000000002'::uuid, current_setting('test.o')::date) $$,
  'privacy: Marco reads the event and the day of his bag'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select u.event_id, u.occurrence_date,
            (select count(*)::integer from public.reusable_list_checks c where c.use_id = u.id),
            (select c.item_id from public.reusable_list_checks c where c.use_id = u.id)
     from public.list_reusable_list_uses() u where u.list_id = current_setting('test.l5')::uuid $$,
  $$ values (null::uuid, null::date, 1, current_setting('test.l5_item')::uuid) $$,
  'privacy: Laura sees the bag of «Cartellina» and its check, neither Visita nor its day'
);
select results_eq(
  $$ select count(*)::integer from public.reusable_list_uses u where u.list_id = current_setting('test.l5')::uuid $$,
  $$ values (1) $$,
  'privacy: Laura reads the use of «Cartellina» directly, without event and day'
);
select throws_ok(
  $$ select u.event_id from public.reusable_list_uses u $$, '42501', null,
  'privacy: Laura cannot select the event of a use directly'
);
select throws_ok(
  $$ select u.occurrence_date from public.reusable_list_uses u $$, '42501', null,
  'privacy: nor its day'
);
select throws_ok(
  $$ select count(*) from public.reusable_list_uses u where u.event_id = 'd1300000-0000-4000-8000-000000000002' $$,
  '42501', null,
  'privacy: nor filter the uses by event'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-26 … CA-29: the reminder of the evening before (events prepared by the owner)
-- ---------------------------------------------------------------------------
--   Danza (household, nobody takes)           «Danza» list with one thing     CA-27
--   Judo (household, nobody takes)            empty list                      CA-28
--   Inglese (weekly, tomorrow cancelled)      «Danza» list                    CA-28
--   Musica (household, use with «Fatto»)      «Musica» list with one thing    CA-28
--   Teatro (household, Nonna Rita takes)      «Danza» list                    choice 2
-- Nonna Rita: an adult of A without account (prepared by the owner).
insert into public.household_members (id, household_id, kind, name, color)
values ('a1000000-0000-4000-8000-000000000009', '11111111-1111-4111-8111-111111111111', 'adult', 'Nonna Rita',
        'lampone');
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence,
                           recurrence_weekdays, escort_member_id)
values ('d1300000-0000-4000-8000-000000000009', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'Teatro',
        (current_setting('test.o')::date + time '15:00') at time zone 'Europe/Rome',
        (current_setting('test.o')::date + time '16:00') at time zone 'Europe/Rome', 'household', 'none', null,
        'a1000000-0000-4000-8000-000000000009');
-- Laura has a browser (choice 5: when the reminder rings).
insert into public.push_subscriptions (household_id, member_id, platform, endpoint, p256dh, auth)
values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', 'web',
        'https://fcm.googleapis.com/fcm/send/laura-523', repeat('L', 87), repeat('l', 22));
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence,
                           recurrence_weekdays)
values
  ('d1300000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Danza',
   (current_setting('test.o')::date + time '16:00') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '17:00') at time zone 'Europe/Rome', 'household', 'none', null),
  ('d1300000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Judo',
   (current_setting('test.o')::date + time '18:00') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '19:00') at time zone 'Europe/Rome', 'household', 'none', null),
  ('d1300000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Inglese',
   (current_setting('test.o')::date + time '14:00') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '15:00') at time zone 'Europe/Rome', 'household', 'weekly',
   array[extract(isodow from current_setting('test.o')::date)::smallint]),
  ('d1300000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Musica',
   (current_setting('test.o')::date + time '12:00') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '13:00') at time zone 'Europe/Rome', 'household', 'none', null);
insert into public.event_exceptions (event_id, household_id, occurrence_date, is_cancelled)
values ('d1300000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', current_setting('test.o')::date, true);
insert into public.reusable_lists (id, household_id, name)
values
  ('d1310000-0000-4000-8000-000000000010', '11111111-1111-4111-8111-111111111111', 'Danza'),
  ('d1310000-0000-4000-8000-000000000011', '11111111-1111-4111-8111-111111111111', 'Judo'),
  ('d1310000-0000-4000-8000-000000000012', '11111111-1111-4111-8111-111111111111', 'Musica');
insert into public.reusable_list_items (household_id, list_id, name, position)
values
  ('11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000010', 'Scarpette', 1),
  ('11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000012', 'Flauto', 1);
insert into public.event_reusable_lists (event_id, household_id, list_id)
values
  ('d1300000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000010'),
  ('d1300000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000011'),
  ('d1300000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000010'),
  ('d1300000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000012'),
  ('d1300000-0000-4000-8000-000000000009', '11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000010');
insert into public.reusable_list_uses (household_id, list_id, event_id, occurrence_date, finished_on)
values ('11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000012',
        'd1300000-0000-4000-8000-000000000007', current_setting('test.o')::date, current_setting('test.d')::date);
-- Casa Bianchi: its own list on «Calcio di Leo», tomorrow too.
insert into public.reusable_lists (id, household_id, name)
values ('d1310000-0000-4000-8000-000000000020', '22222222-2222-4222-8222-222222222222', 'Calcio');
insert into public.reusable_list_items (household_id, list_id, name, position)
values ('22222222-2222-4222-8222-222222222222', 'd1310000-0000-4000-8000-000000000020', 'Parastinchi', 1);
insert into public.event_reusable_lists (event_id, household_id, list_id)
values ('d1300000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222', 'd1310000-0000-4000-8000-000000000020');
select set_config('test.evening', ((current_setting('test.d')::date + time '20:00') at time zone 'Europe/Rome')::text, true);

set local role service_role;
select ok(
  public.run_notification_job('reusable_list_reminders', '11111111-1111-4111-8111-111111111111',
                              current_setting('test.evening')::timestamptz) > 0,
  'CA-26: the job of 20:00 creates reminders'
);
select is(
  public.run_notification_job('reusable_list_reminders', '11111111-1111-4111-8111-111111111111',
                              current_setting('test.evening')::timestamptz),
  0,
  'CA-26: run again, it creates nothing'
);
select is(
  public.run_notification_job('reusable_list_reminders', '11111111-1111-4111-8111-111111111111',
                              current_setting('test.evening')::timestamptz - interval '20 minutes'),
  0,
  'before 20:00 nothing is due'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id, n.event_id, n.occurrence_date, n.reusable_list_id
     from public.notifications n
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000001' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 'd1300000-0000-4000-8000-000000000001'::uuid,
             current_setting('test.o')::date, current_setting('test.l4')::uuid) $$,
  'CA-26: one reminder for Laura, who takes Sofia, with event, day and list; none for Marco'
);
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000004'
     order by 1 $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid), ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-27: nobody takes: Marco and Laura get one each'
);
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000009'
     order by 1 $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid), ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'choice 2: Nonna Rita (an adult without account) takes: every adult who sees Teatro gets one'
);
select results_eq(
  $$ select d.kind::text, d.due_at
     from private.push_deliveries d
     join public.notifications n on n.id = d.notification_id
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000001' $$,
  $$ values ('single'::text, current_setting('test.evening')::timestamptz) $$,
  'choice 5: with «Subito quelle per me» the reminder of Laura rings at once, at 20:00'
);
select is_empty(
  $$ select 1 from private.push_digest_items i
     join public.notifications n on n.id = i.notification_id
     where n.kind = 'reusable_list_reminder' $$,
  'choice 5: no reminder of a list waits for the evening summary'
);
select is_empty(
  $$ select 1 from public.notifications n
     where n.kind = 'reusable_list_reminder'
       and n.event_id in ('d1300000-0000-4000-8000-000000000005', 'd1300000-0000-4000-8000-000000000006',
                          'd1300000-0000-4000-8000-000000000007') $$,
  'CA-28: nothing for an empty list, a cancelled occurrence or a use of that occurrence with «Fatto»'
);
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000002' $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-29: Visita («Solo io»): only Marco, nothing for Laura'
);
select is_empty(
  $$ select 1 from public.notifications n
     join public.household_members m on m.id = n.recipient_member_id
     where n.kind = 'reusable_list_reminder' and m.household_id = '22222222-2222-4222-8222-222222222222' $$,
  'CA-29: no adult of B gets a notification from the job of A'
);
select is(
  (select num_nonnulls(n.actor_member_id, n.todo_id, n.deadline_id, n.days_before, n.ride_leg, n.other_event_id,
                       n.subject_member_id, n.occasion_id, n.school_region, n.school_year)
   from public.notifications n
   where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000001'),
  0,
  'R9: the reminder saves only event, day and list'
);
select throws_ok(
  $$ insert into public.notifications (household_id, recipient_member_id, kind, event_id, occurrence_date)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', 'reusable_list_reminder',
             'd1300000-0000-4000-8000-000000000001', current_setting('test.o')::date) $$,
  '23514', null,
  'R9: a reminder without list is refused'
);
select throws_ok(
  $$ insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id, reusable_list_id)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', 'member_joined',
             'a1000000-0000-4000-8000-000000000002', current_setting('test.l4')::uuid) $$,
  '23514', null,
  'R9: another kind never carries a list'
);

-- Laura reads her reminder (visible while the event is open to her), not Marco's of Visita.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select n.event_id, n.reusable_list_id from public.notifications n
     where n.kind = 'reusable_list_reminder' order by n.event_id $$,
  $$ values ('d1300000-0000-4000-8000-000000000001'::uuid, current_setting('test.l4')::uuid),
            ('d1300000-0000-4000-8000-000000000004'::uuid, 'd1310000-0000-4000-8000-000000000010'::uuid),
            ('d1300000-0000-4000-8000-000000000009'::uuid, 'd1310000-0000-4000-8000-000000000010'::uuid) $$,
  'R9: Laura reads her three reminders'
);
-- CA-27: «Prima di un tuo impegno» off for Laura.
select lives_ok(
  $$ select public.set_notification_preference('event_reminders', false) $$,
  'CA-27: Laura turns off «Prima di un tuo impegno»'
);
reset role;
delete from public.notifications n where n.event_id = 'd1300000-0000-4000-8000-000000000004';
set local role service_role;
select is(
  public.run_notification_job('reusable_list_reminders', '11111111-1111-4111-8111-111111111111',
                              current_setting('test.evening')::timestamptz),
  1,
  'CA-27: with the switch off for Laura, one reminder'
);
reset role;
select results_eq(
  $$ select n.recipient_member_id from public.notifications n
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000004' $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-27: only Marco'
);

-- push_content: the name of the list and the title of the event («Tutto il Nest»).
insert into private.push_deliveries (household_id, recipient_member_id, kind, notification_id, due_at)
select n.household_id, n.recipient_member_id, 'single', n.id, now()
from public.notifications n
where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000001'
on conflict do nothing;
select results_eq(
  $$ select c.kind::text, c.title, c.list_name, c.at
     from private.push_deliveries d
     join public.notifications n on n.id = d.notification_id
     cross join lateral private.push_content(d.id) c
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000001' $$,
  $$ values ('reusable_list_reminder'::text, 'Nuoto'::text, 'Borsa nuoto'::text,
             (current_setting('test.o')::date + time '17:00') at time zone 'Europe/Rome') $$,
  'R9: the text of the phone is composed when read: event, list and time'
);

-- list_name follows title and place (DB-2): only «Tutto il Nest», never with «Nascondi il
-- contenuto». Marco's reminder of Visita («Solo io», «Cartellina»): a delivery written by the
-- owner (Marco has no device).
insert into private.push_deliveries (household_id, recipient_member_id, kind, notification_id, due_at)
select n.household_id, n.recipient_member_id, 'single', n.id, now()
from public.notifications n
where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000002'
on conflict do nothing;
-- The content is read by the sending service, without a user (no claims of a session).
set local request.jwt.claims to '{"role":"service_role"}';
select results_eq(
  $$ select c.kind::text, c.title, c.place, c.list_name, c.is_hidden
     from private.push_deliveries d
     join public.notifications n on n.id = d.notification_id
     cross join lateral private.push_content(d.id) c
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000002' $$,
  $$ values ('reusable_list_reminder'::text, null::text, null::text, null::text, false) $$,
  'privacy: an event not «Tutto il Nest» gives neither title nor place nor name of the list'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_notification_preference('hide_content', true) $$,
  'Laura turns on «Nascondi il contenuto»'
);
reset role;
set local request.jwt.claims to '{"role":"service_role"}';
select results_eq(
  $$ select c.kind::text, c.title, c.list_name, c.is_hidden
     from private.push_deliveries d
     join public.notifications n on n.id = d.notification_id
     cross join lateral private.push_content(d.id) c
     where n.kind = 'reusable_list_reminder' and n.event_id = 'd1300000-0000-4000-8000-000000000001' $$,
  $$ values ('reusable_list_reminder'::text, null::text, null::text, true) $$,
  'privacy: with «Nascondi il contenuto» neither the title nor the name of the list'
);

-- Choice 5: a reminder created in the silence of the night (23:00, written by the owner as
-- the job would) rings at 7:00, and not at all when the occurrence starts by 7:00. Gita
-- (6:30) and Passeggiata (9:00), tomorrow, without a list attached (no job touches them).
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence)
values
  ('d1300000-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Gita',
   (current_setting('test.o')::date + time '06:30') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '08:00') at time zone 'Europe/Rome', 'household', 'none'),
  ('d1300000-0000-4000-8000-00000000000b', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'Passeggiata',
   (current_setting('test.o')::date + time '09:00') at time zone 'Europe/Rome',
   (current_setting('test.o')::date + time '10:00') at time zone 'Europe/Rome', 'household', 'none');
insert into public.notifications (household_id, recipient_member_id, kind, event_id, occurrence_date, reusable_list_id,
                                  created_at)
values
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', 'reusable_list_reminder',
   'd1300000-0000-4000-8000-00000000000a', current_setting('test.o')::date, 'd1310000-0000-4000-8000-000000000010',
   (current_setting('test.d')::date + time '23:00') at time zone 'Europe/Rome'),
  ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', 'reusable_list_reminder',
   'd1300000-0000-4000-8000-00000000000b', current_setting('test.o')::date, 'd1310000-0000-4000-8000-000000000010',
   (current_setting('test.d')::date + time '23:00') at time zone 'Europe/Rome');
select results_eq(
  $$ select d.kind::text, d.due_at
     from private.push_deliveries d
     join public.notifications n on n.id = d.notification_id
     where n.event_id = 'd1300000-0000-4000-8000-00000000000b' $$,
  $$ values ('single'::text, (current_setting('test.o')::date + time '07:00') at time zone 'Europe/Rome') $$,
  'choice 5: created at 23:00, the reminder of Passeggiata (9:00) rings at 7:00'
);
select is_empty(
  $$ select 1 from private.push_deliveries d
     join public.notifications n on n.id = d.notification_id
     where n.event_id = 'd1300000-0000-4000-8000-00000000000a'
     union all
     select 1 from private.push_digest_items i
     join public.notifications n on n.id = i.notification_id
     where n.event_id = 'd1300000-0000-4000-8000-00000000000a' $$,
  'choice 5: the reminder of Gita (6:30) does not ring after the start, nor waits for a summary'
);

-- The ready-made copy of «Metti in calendario»: a series continued from Danza (written by
-- the owner, as apply_typical_week() does) keeps its list.
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence,
                           copied_from_event_id)
values ('d1300000-0000-4000-8000-000000000008', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'Danza',
        (current_setting('test.o')::date + 7 + time '16:00') at time zone 'Europe/Rome',
        (current_setting('test.o')::date + 7 + time '17:00') at time zone 'Europe/Rome', 'household', 'none',
        'd1300000-0000-4000-8000-000000000004');
select results_eq(
  $$ select el.list_id from public.event_reusable_lists el where el.event_id = 'd1300000-0000-4000-8000-000000000008' $$,
  $$ values ('d1310000-0000-4000-8000-000000000010'::uuid) $$,
  'a series continued by «Metti in calendario» keeps the list of the old one'
);

-- ---------------------------------------------------------------------------
-- CA-20: Marco changes Nuoto «questo e i successivi» from O + 7
-- ---------------------------------------------------------------------------
-- Choice 4: «Borsa del corso» already prepared for the occurrence O + 7 of Nuoto (written by
-- the owner: «Borsa nuoto» already has the use for O).
insert into public.reusable_lists (id, household_id, name)
values ('d1310000-0000-4000-8000-000000000013', '11111111-1111-4111-8111-111111111111', 'Borsa del corso');
insert into public.reusable_list_items (household_id, list_id, name, position)
values ('11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000013', 'Occhialini', 1);
insert into public.reusable_list_uses (id, household_id, list_id, event_id, occurrence_date)
values ('d1320000-0000-4000-8000-000000000013', '11111111-1111-4111-8111-111111111111',
        'd1310000-0000-4000-8000-000000000013', 'd1300000-0000-4000-8000-000000000001',
        current_setting('test.o')::date + 7);
insert into public.reusable_list_checks (use_id, item_id, list_id, household_id)
select 'd1320000-0000-4000-8000-000000000013', i.id, i.list_id, i.household_id
from public.reusable_list_items i where i.list_id = 'd1310000-0000-4000-8000-000000000013';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.nuoto2', (
  select u.id::text from public.update_event(
    'd1300000-0000-4000-8000-000000000001', current_setting('test.o')::date + 7, 'Nuoto avanzato',
    (current_setting('test.o')::date + 7 + time '17:00') at time zone 'Europe/Rome',
    (current_setting('test.o')::date + 7 + time '18:30') at time zone 'Europe/Rome',
    'household', array['a1000000-0000-4000-8000-000000000003']::uuid[], null,
    'a1000000-0000-4000-8000-000000000002', 'weekly',
    array[extract(isodow from current_setting('test.o')::date)::smallint], null, null
  ) u
), true);
select isnt(current_setting('test.nuoto2')::uuid, 'd1300000-0000-4000-8000-000000000001'::uuid, 'CA-20: the series is split');
reset role;
select results_eq(
  $$ select el.event_id, el.list_id from public.event_reusable_lists el
     where el.event_id in ('d1300000-0000-4000-8000-000000000001', current_setting('test.nuoto2')::uuid)
     order by el.event_id = 'd1300000-0000-4000-8000-000000000001' desc $$,
  $$ values ('d1300000-0000-4000-8000-000000000001'::uuid, current_setting('test.l4')::uuid),
            (current_setting('test.nuoto2')::uuid, current_setting('test.l4')::uuid) $$,
  'CA-20: the new series has the same list, the old one keeps it'
);
select results_eq(
  $$ select u.event_id, u.occurrence_date from public.reusable_list_uses u where u.list_id = current_setting('test.l4')::uuid $$,
  $$ values ('d1300000-0000-4000-8000-000000000001'::uuid, current_setting('test.o')::date) $$,
  'CA-20: the use of O (before the split) stays with the old series'
);
select results_eq(
  $$ select u.event_id, u.occurrence_date,
            (select count(*)::integer from public.reusable_list_checks c where c.use_id = u.id)
     from public.reusable_list_uses u where u.id = 'd1320000-0000-4000-8000-000000000013' $$,
  $$ values (current_setting('test.nuoto2')::uuid, current_setting('test.o')::date + 7, 1) $$,
  'choice 4: the bag for O + 7 follows its occurrence to the new series, with its check'
);

-- ---------------------------------------------------------------------------
-- CA-14 … CA-17: the archive of 3:00 (starting states prepared by the owner)
-- ---------------------------------------------------------------------------
-- The jobs run at an instant in the past (a future instant is refused): the job of yesterday
-- at 3:00 (D - 1) archives the uses of the day before yesterday (D - 2).
--   «Cucina» (L7): use without event, 2 checks, last change D - 2          CA-14
--   «Spiaggia» (L8): use without event, last change today                  CA-14
--   «Montagna» (L9): use without event, no check, no «Fatto», D - 2        CA-16
insert into public.reusable_lists (id, household_id, name)
values
  ('d1310000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111', 'Cucina'),
  ('d1310000-0000-4000-8000-000000000008', '11111111-1111-4111-8111-111111111111', 'Spiaggia'),
  ('d1310000-0000-4000-8000-000000000009', '11111111-1111-4111-8111-111111111111', 'Montagna');
insert into public.reusable_list_items (household_id, list_id, name, position)
values
  ('11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000007', 'Grembiule', 1),
  ('11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000007', 'Mestolo', 2),
  ('11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000009', 'Scarponi', 1);
insert into public.reusable_list_uses (id, household_id, list_id, changed_at)
values
  ('d1320000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111',
   'd1310000-0000-4000-8000-000000000007', (current_setting('test.d')::date - 2 + time '12:00') at time zone 'Europe/Rome'),
  ('d1320000-0000-4000-8000-000000000008', '11111111-1111-4111-8111-111111111111',
   'd1310000-0000-4000-8000-000000000008', now()),
  ('d1320000-0000-4000-8000-000000000009', '11111111-1111-4111-8111-111111111111',
   'd1310000-0000-4000-8000-000000000009', (current_setting('test.d')::date - 2 + time '12:00') at time zone 'Europe/Rome');
insert into public.reusable_list_checks (use_id, item_id, list_id, household_id)
select 'd1320000-0000-4000-8000-000000000007', i.id, i.list_id, i.household_id
from public.reusable_list_items i where i.list_id = 'd1310000-0000-4000-8000-000000000007';
select set_config('test.three', ((current_setting('test.d')::date - 1 + time '03:00') at time zone 'Europe/Rome')::text, true);

set local role service_role;
select is(
  public.run_reusable_lists_job('11111111-1111-4111-8111-111111111111', current_setting('test.three')::timestamptz),
  2,
  'CA-14, CA-16: the job of D - 1 at 3:00 deletes the two uses of D - 2'
);
select is(
  public.run_reusable_lists_job('11111111-1111-4111-8111-111111111111', current_setting('test.three')::timestamptz),
  0,
  'CA-14: run again, nothing more'
);
reset role;
select results_eq(
  $$ select (select count(*)::integer from public.reusable_list_uses u where u.list_id = 'd1310000-0000-4000-8000-000000000007'),
            (select count(*)::integer from public.reusable_list_checks c where c.list_id = 'd1310000-0000-4000-8000-000000000007'),
            (select l.last_used_on from public.reusable_lists l where l.id = 'd1310000-0000-4000-8000-000000000007'),
            (select count(*)::integer from public.reusable_list_items i where i.list_id = 'd1310000-0000-4000-8000-000000000007') $$,
  $$ values (0, 0, current_setting('test.d')::date - 2, 2) $$,
  'CA-14: no use, no check, last_used_on the day of the use, the things stay'
);
select isnt_empty(
  $$ select 1 from public.reusable_list_uses u where u.id = 'd1320000-0000-4000-8000-000000000008' $$,
  'CA-14: the use changed today stays'
);
select results_eq(
  $$ select (select count(*)::integer from public.reusable_list_uses u where u.list_id = 'd1310000-0000-4000-8000-000000000009'),
            (select l.last_used_on from public.reusable_lists l where l.id = 'd1310000-0000-4000-8000-000000000009') $$,
  $$ values (0, null::date) $$,
  'CA-16: a past use without checks nor «Fatto» is deleted; last_used_on stays null'
);
select results_eq(
  $$ select count(*)::integer from public.reusable_list_uses u
     where u.list_id in (current_setting('test.l1')::uuid, current_setting('test.l2')::uuid, current_setting('test.l4')::uuid) $$,
  $$ values (3) $$,
  'the uses of today and the use for O stay'
);

-- CA-15: a use for an occurrence (prepared the day before) stays on the day of the occurrence
-- and goes the day after. In the past, prepared by the owner:
--   «Valigia» (L10): use for Nuoto on D - 2, changed on D - 3, one check     CA-15
--   «Borsa calcio» (L11): last use today, use with «Fatto» on D - 2          greatest
insert into public.reusable_lists (id, household_id, name, last_used_on)
values
  ('d1310000-0000-4000-8000-000000000014', '11111111-1111-4111-8111-111111111111', 'Valigia', null),
  ('d1310000-0000-4000-8000-000000000015', '11111111-1111-4111-8111-111111111111', 'Borsa calcio',
   current_setting('test.d')::date);
insert into public.reusable_list_items (household_id, list_id, name, position)
values ('11111111-1111-4111-8111-111111111111', 'd1310000-0000-4000-8000-000000000014', 'Pigiama', 1);
insert into public.reusable_list_uses (id, household_id, list_id, event_id, occurrence_date, finished_on, changed_at)
values
  ('d1320000-0000-4000-8000-000000000014', '11111111-1111-4111-8111-111111111111',
   'd1310000-0000-4000-8000-000000000014', 'd1300000-0000-4000-8000-000000000001',
   current_setting('test.d')::date - 2, null,
   (current_setting('test.d')::date - 3 + time '12:00') at time zone 'Europe/Rome'),
  ('d1320000-0000-4000-8000-000000000015', '11111111-1111-4111-8111-111111111111',
   'd1310000-0000-4000-8000-000000000015', null, null, current_setting('test.d')::date - 2,
   (current_setting('test.d')::date - 2 + time '12:00') at time zone 'Europe/Rome');
insert into public.reusable_list_checks (use_id, item_id, list_id, household_id)
select 'd1320000-0000-4000-8000-000000000014', i.id, i.list_id, i.household_id
from public.reusable_list_items i where i.list_id = 'd1310000-0000-4000-8000-000000000014';

set local role service_role;
select is(
  public.run_reusable_lists_job('11111111-1111-4111-8111-111111111111',
                                (current_setting('test.d')::date - 2 + time '03:00') at time zone 'Europe/Rome'),
  0,
  'the job of the day of the occurrence deletes nothing'
);
reset role;
select results_eq(
  $$ select u.occurrence_date from public.reusable_list_uses u where u.list_id = 'd1310000-0000-4000-8000-000000000014' $$,
  $$ values (current_setting('test.d')::date - 2) $$,
  'CA-15: the job of the day of the occurrence leaves its use'
);
set local role service_role;
select is(
  public.run_reusable_lists_job('11111111-1111-4111-8111-111111111111', current_setting('test.three')::timestamptz),
  2,
  'the job of the day after deletes the two uses'
);
reset role;
select results_eq(
  $$ select (select count(*)::integer from public.reusable_list_uses u where u.list_id = 'd1310000-0000-4000-8000-000000000014'),
            (select l.last_used_on from public.reusable_lists l where l.id = 'd1310000-0000-4000-8000-000000000014') $$,
  $$ values (0, current_setting('test.d')::date - 2) $$,
  'CA-15: the job of the day after archives it with last_used_on = the day of the occurrence'
);
select results_eq(
  $$ select l.last_used_on from public.reusable_lists l where l.id = 'd1310000-0000-4000-8000-000000000015' $$,
  $$ values (current_setting('test.d')::date) $$,
  'the archive never moves last_used_on back (greatest)'
);

-- An instant in the future is refused (DATABASE.md, #658): it would delete at once the uses of
-- today and the bag for O.
set local role service_role;
select throws_ok(
  $$ select public.run_reusable_lists_job('11111111-1111-4111-8111-111111111111', now() + interval '1 minute') $$,
  '22023', 'the instant cannot be in the future',
  'run_reusable_lists_job refuses an instant in the future'
);
reset role;
select results_eq(
  $$ select count(*)::integer from public.reusable_list_uses u
     where u.list_id in (current_setting('test.l1')::uuid, current_setting('test.l2')::uuid, current_setting('test.l4')::uuid) $$,
  $$ values (3) $$,
  'the uses of today and the use for O are still there'
);

-- CA-17
set local role service_role;
select throws_ok(
  $$ select public.run_reusable_lists_job(null, now()) $$, '22023', 'the household is required',
  'CA-17: without household: 22023'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.run_reusable_lists_job('11111111-1111-4111-8111-111111111111', now()) $$, '42501', null,
  'CA-17: authenticated cannot run it'
);
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select public.run_reusable_lists_job('11111111-1111-4111-8111-111111111111', now()) $$, '42501', null,
  'CA-17: anon cannot run it'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-21: Nuoto deleted with a use for O
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l4_item')::uuid, true,
       'd1300000-0000-4000-8000-000000000001', current_setting('test.o')::date) $$,
  'CA-21: Laura prepares the bag for O again'
);
reset role;
delete from public.events e where e.id = 'd1300000-0000-4000-8000-000000000001';
select is_empty(
  $$ select 1 from public.event_reusable_lists el where el.event_id = 'd1300000-0000-4000-8000-000000000001' $$,
  'CA-21: the attachment of the deleted event is gone'
);
select results_eq(
  $$ select u.event_id, u.occurrence_date,
            (select count(*)::integer from public.reusable_list_checks c where c.use_id = u.id)
     from public.reusable_list_uses u where u.list_id = current_setting('test.l4')::uuid $$,
  $$ values (null::uuid, null::date, 1) $$,
  'CA-21: the use stays, without event and day, with its check'
);

-- ---------------------------------------------------------------------------
-- CA-22: deletions
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ with d as (delete from public.reusable_lists l where l.id = current_setting('test.l4')::uuid returning l.id)
     select count(*)::integer from d $$,
  $$ values (1) $$,
  'CA-22: Laura deletes «Borsa nuoto» (things, use, checks and attachment)'
);
reset role;
select is_empty(
  $$ select 1 from public.reusable_list_items i where i.list_id = current_setting('test.l4')::uuid
     union all select 1 from public.reusable_list_uses u where u.list_id = current_setting('test.l4')::uuid
     union all select 1 from public.reusable_list_checks c where c.list_id = current_setting('test.l4')::uuid
     union all select 1 from public.event_reusable_lists el where el.list_id = current_setting('test.l4')::uuid
     union all select 1 from public.notifications n where n.reusable_list_id = current_setting('test.l4')::uuid $$,
  'CA-22: 0 rows of the list in every table of DB-13 (its reminders go too)'
);
select set_config('test.l2_checked', (
  select i.id::text from public.reusable_list_items i
  where i.list_id = current_setting('test.l2')::uuid and i.position = 2
), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.l2_checked')::uuid, true) $$,
  'CA-22: Laura puts a thing of «Piscina del sabato» in the bag'
);
select results_eq(
  $$ with d as (delete from public.reusable_list_items i where i.id = current_setting('test.l2_checked')::uuid returning i.id)
     select count(*)::integer from d $$,
  $$ values (1) $$,
  'CA-22: Laura deletes a thing in the bag'
);
select is_empty(
  $$ select 1 from public.reusable_list_checks c where c.item_id = current_setting('test.l2_checked')::uuid $$,
  'CA-22: its check is gone'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-23: no direct insert or update
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ insert into public.reusable_lists (name) values ('Diretta') $$, '42501', null, 'CA-23: no direct insert of a list'
);
select throws_ok(
  $$ update public.reusable_lists set name = 'Diretta' where id = current_setting('test.l1')::uuid $$, '42501', null,
  'CA-23: no direct update of a list'
);
select throws_ok(
  $$ update public.reusable_lists set last_used_on = null where id = current_setting('test.l1')::uuid $$, '42501', null,
  'CA-23: no direct update of the last use'
);
select throws_ok(
  $$ insert into public.reusable_list_items (household_id, list_id, name, position)
     values ('11111111-1111-4111-8111-111111111111', current_setting('test.l1')::uuid, 'Diretta', 99) $$,
  '42501', null, 'CA-23: no direct insert of a thing'
);
select throws_ok(
  $$ update public.reusable_list_items set name = 'Diretta' where list_id = current_setting('test.l1')::uuid $$, '42501', null,
  'CA-23: no direct update of a thing'
);
select throws_ok(
  $$ insert into public.reusable_list_uses (household_id, list_id)
     values ('11111111-1111-4111-8111-111111111111', current_setting('test.l6')::uuid) $$,
  '42501', null, 'CA-23: no direct insert of a use'
);
select throws_ok(
  $$ update public.reusable_list_uses set finished_on = null $$, '42501', null, 'CA-23: no direct update of a use'
);
select throws_ok(
  $$ delete from public.reusable_list_uses $$, '42501', null, 'no direct delete of a use'
);
select throws_ok(
  $$ insert into public.reusable_list_checks (use_id, item_id, list_id, household_id)
     select u.id, current_setting('test.merenda')::uuid, u.list_id, u.household_id
     from public.reusable_list_uses u where u.list_id = current_setting('test.l1')::uuid $$,
  '42501', null, 'CA-23: no direct insert of a check'
);
select throws_ok(
  $$ delete from public.reusable_list_checks $$, '42501', null, 'no direct delete of a check'
);
select throws_ok(
  $$ insert into public.event_reusable_lists (event_id, household_id, list_id)
     values ('d1300000-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', current_setting('test.l1')::uuid) $$,
  '42501', null, 'CA-23: no direct insert of an attachment'
);
select throws_ok(
  $$ update public.event_reusable_lists set list_id = current_setting('test.l1')::uuid $$, '42501', null,
  'CA-23: no direct update of an attachment'
);
select throws_ok(
  $$ insert into public.reusable_list_templates (key, name, icon, position) values ('sci', 'Sci', 'mountain', 9) $$,
  '42501', null, 'CA-23: no direct insert of a ready list'
);
select throws_ok(
  $$ update public.reusable_list_templates set name = 'Altro' $$, '42501', null, 'CA-23: no direct update of a ready list'
);
select throws_ok(
  $$ insert into public.reusable_list_template_items (template_key, position, name) values ('swim', 9, 'Telo') $$,
  '42501', null, 'CA-23: no direct insert of a thing of a ready list'
);
select throws_ok(
  $$ delete from public.reusable_list_templates $$, '42501', null, 'no direct delete of a ready list'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-24: isolation in both directions
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.reusable_lists where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.reusable_list_items where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.reusable_list_uses where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.reusable_list_checks where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.event_reusable_lists where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-24: Giulia (B) reads 0 rows of A'
);
select results_eq(
  $$ select count(*)::integer from public.reusable_lists $$,
  $$ values (1) $$,
  'CA-24: Giulia reads only the list of her household'
);
select throws_ok(
  $$ select public.rename_reusable_list(current_setting('test.l1')::uuid, 'Rubata') $$, '42501', null,
  'CA-24: B cannot rename a list of A'
);
select throws_ok(
  $$ select public.save_reusable_list_item(null, current_setting('test.l1')::uuid, 'Intrusa', null) $$, '42501', null,
  'CA-24: B cannot add a thing to a list of A'
);
select throws_ok(
  $$ select public.save_reusable_list_item(current_setting('test.costume')::uuid, current_setting('test.l1')::uuid, 'X', null) $$,
  '42501', null, 'CA-24: B cannot change a thing of A'
);
select throws_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.merenda')::uuid, true) $$, '42501', null,
  'CA-24: B cannot check a thing of A'
);
select throws_ok(
  $$ select public.restart_reusable_list(current_setting('test.l1')::uuid) $$, '42501', null,
  'CA-24: B cannot restart a list of A'
);
select throws_ok(
  $$ select public.finish_reusable_list(current_setting('test.l1')::uuid) $$, '42501', null,
  'CA-24: B cannot finish a list of A'
);
select throws_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000004', 'd1310000-0000-4000-8000-000000000020') $$,
  '42501', null, 'CA-24: B cannot attach a list to an event of A'
);
select throws_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000003', current_setting('test.l1')::uuid) $$,
  '42501', null, 'CA-24: B cannot attach a list of A to its own event'
);
select is_empty(
  $$ with d as (delete from public.reusable_lists l where l.id = current_setting('test.l1')::uuid returning l.id)
     select * from d $$,
  'CA-24: delete … returning of a list of A by B: 0 rows'
);
select is_empty(
  $$ with d as (delete from public.reusable_list_items i where i.id = current_setting('test.merenda')::uuid returning i.id)
     select * from d $$,
  'CA-24: delete … returning of a thing of A by B: 0 rows'
);
select set_config('test.lb', public.create_reusable_list('Borsa di Leo')::text, true);
select set_config('test.lb_item', public.save_reusable_list_item(null, current_setting('test.lb')::uuid, 'Borraccia', null)::text, true);
select lives_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.lb_item')::uuid, true) $$,
  'Giulia checks a thing of her list'
);
select results_eq(
  $$ select u.list_id, u.event_id, u.occurrence_date from public.list_reusable_list_uses() u $$,
  $$ values (current_setting('test.lb')::uuid, null::uuid, null::date) $$,
  'CA-24: list_reusable_list_uses() gives Giulia only the use of her household'
);
reset role;
select results_eq(
  $$ select count(*)::integer from public.reusable_lists where id = current_setting('test.l1')::uuid
     union all select count(*)::integer from public.reusable_list_items where id = current_setting('test.merenda')::uuid $$,
  $$ values (1), (1) $$,
  'CA-24: the list and the thing of A are still there'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.reusable_lists where household_id = '22222222-2222-4222-8222-222222222222'
     union all select 1 from public.reusable_list_items where household_id = '22222222-2222-4222-8222-222222222222'
     union all select 1 from public.reusable_list_uses where household_id = '22222222-2222-4222-8222-222222222222'
     union all select 1 from public.reusable_list_checks where household_id = '22222222-2222-4222-8222-222222222222'
     union all select 1 from public.event_reusable_lists where household_id = '22222222-2222-4222-8222-222222222222' $$,
  'CA-24: Marco (A, administrator) reads 0 rows of B'
);
select throws_ok(
  $$ select public.rename_reusable_list(current_setting('test.lb')::uuid, 'Rubata') $$, '42501', null,
  'CA-24: A cannot rename a list of B'
);
select throws_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.lb_item')::uuid, false) $$, '42501', null,
  'CA-24: A cannot uncheck a thing of B'
);
select throws_ok(
  $$ select public.restart_reusable_list(current_setting('test.lb')::uuid) $$, '42501', null,
  'CA-24: A cannot restart a list of B'
);
select throws_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000003', null) $$, '42501', null,
  'CA-24: A cannot touch the list of an event of B'
);
select throws_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000004', current_setting('test.lb')::uuid) $$,
  '42501', null, 'CA-24: A cannot attach a list of B'
);
select is_empty(
  $$ with d as (delete from public.reusable_lists l where l.id = current_setting('test.lb')::uuid returning l.id)
     select * from d $$,
  'CA-24: delete … returning of a list of B by A: 0 rows'
);
reset role;
select results_eq(
  $$ select count(*)::integer from public.reusable_list_checks c where c.list_id = current_setting('test.lb')::uuid $$,
  $$ values (1) $$,
  'CA-24: the list of B and its check are still there'
);

-- A user without household (Chiara) has no list and creates none.
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.create_reusable_list('Senza casa') $$, '42501', null, 'a user without household cannot create a list'
);
select is_empty($$ select 1 from public.reusable_lists $$, 'a user without household reads no list');
select is_empty($$ select 1 from public.list_reusable_list_uses() $$, 'a user without household gets no use');
reset role;

-- ---------------------------------------------------------------------------
-- CA-25: anon and the ready lists
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.reusable_list_templates $$, '42501', null, 'CA-25: anon cannot read the ready lists');
select throws_ok($$ select 1 from public.reusable_list_template_items $$, '42501', null, 'CA-25: nor their things');
select throws_ok($$ select 1 from public.reusable_lists $$, '42501', null, 'CA-25: anon cannot read the lists');
select throws_ok($$ select 1 from public.reusable_list_items $$, '42501', null, 'CA-25: nor the things');
select throws_ok($$ select 1 from public.reusable_list_uses $$, '42501', null, 'CA-25: nor the uses');
select throws_ok($$ select 1 from public.reusable_list_checks $$, '42501', null, 'CA-25: nor the checks');
select throws_ok($$ select 1 from public.list_reusable_list_uses() $$, '42501', null, 'CA-25: nor the uses through the function');
select throws_ok($$ select 1 from public.event_reusable_lists $$, '42501', null, 'CA-25: nor the attachments');
select throws_ok($$ select public.create_reusable_list('Anonima') $$, '42501', null, 'CA-25: anon cannot create a list');
select throws_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.merenda')::uuid, true) $$, '42501', null,
  'CA-25: anon cannot check'
);
select throws_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000004', null) $$, '42501', null,
  'CA-25: anon cannot attach'
);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select t.key, t.name, t.icon::text from public.reusable_list_templates t order by t.position $$,
  $$ values ('swim'::text, 'Piscina'::text, 'swim'::text), ('beach', 'Mare', 'beach'), ('backpack', 'Zaino', 'backpack'),
            ('mountain', 'Montagna', 'mountain'), ('camping', 'Campeggio', 'camping'), ('travel', 'Viaggio', 'travel') $$,
  'CA-25: a signed-in user reads the six ready lists, in order'
);
reset role;
select is(
  (select count(*)::integer from public.reusable_list_template_items ti where ti.template_key <> 'swim'),
  0,
  'R2: DB-13 ships no thing in the ready lists (only the rows of this test in «Piscina»)'
);

-- ---------------------------------------------------------------------------
-- CA-32: «use POST»
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'GET';
select throws_ok($$ select public.create_reusable_list('Get') $$, 'P0001', 'use POST', 'CA-32: create_reusable_list refuses GET');
select throws_ok(
  $$ select public.rename_reusable_list(current_setting('test.l1')::uuid, 'Get') $$, 'P0001', 'use POST',
  'CA-32: rename_reusable_list refuses GET'
);
select throws_ok(
  $$ select public.save_reusable_list_item(null, current_setting('test.l1')::uuid, 'Get', null) $$, 'P0001', 'use POST',
  'CA-32: save_reusable_list_item refuses GET'
);
select throws_ok(
  $$ select public.set_reusable_list_item_checked(current_setting('test.merenda')::uuid, true) $$, 'P0001', 'use POST',
  'CA-32: set_reusable_list_item_checked refuses GET'
);
select throws_ok(
  $$ select public.restart_reusable_list(current_setting('test.l1')::uuid) $$, 'P0001', 'use POST',
  'CA-32: restart_reusable_list refuses GET'
);
select throws_ok(
  $$ select public.finish_reusable_list(current_setting('test.l1')::uuid) $$, 'P0001', 'use POST',
  'CA-32: finish_reusable_list refuses GET'
);
select throws_ok(
  $$ select public.set_event_reusable_list('d1300000-0000-4000-8000-000000000004', null) $$, 'P0001', 'use POST',
  'CA-32: set_event_reusable_list refuses GET'
);
-- Before reading anything: even a caller without household gets P0001.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'PATCH';
select throws_ok(
  $$ select public.create_reusable_list(null) $$, 'P0001', 'use POST',
  'CA-32: any method other than POST is refused before the arguments and the caller are read'
);
reset role;
set local role service_role;
set local request.method to 'GET';
select throws_ok(
  $$ select public.run_reusable_lists_job('11111111-1111-4111-8111-111111111111', now()) $$, 'P0001', 'use POST',
  'CA-32: run_reusable_lists_job refuses GET'
);
set local request.method to 'POST';
reset role;

-- ---------------------------------------------------------------------------
-- CA-30: deletions of an account and of a household
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_notification_preference('event_reminders', true) $$,
  'Laura turns «Prima di un tuo impegno» on again'
);
reset role;
set local role service_role;
select is(
  public.run_notification_job('reusable_list_reminders', '11111111-1111-4111-8111-111111111111',
                              current_setting('test.evening')::timestamptz),
  1,
  'her reminder of Danza is created (Musica still has its use with «Fatto»)'
);
reset role;
select isnt_empty(
  $$ select 1 from public.notifications n
     where n.kind = 'reusable_list_reminder' and n.recipient_member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'Laura has a reminder before deleting her account'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(false) $$, 'CA-30: Laura deletes her account');
reset role;
select is_empty(
  $$ select 1 from public.notifications n where n.recipient_member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-30: her reminders no longer exist'
);
select results_eq(
  $$ select count(*)::integer > 0 from public.reusable_lists l
     where l.household_id = '11111111-1111-4111-8111-111111111111' and l.id = current_setting('test.l1')::uuid $$,
  $$ values (true) $$,
  'CA-30: the lists of A stay'
);

delete from public.households h where h.id = '11111111-1111-4111-8111-111111111111';
select is_empty(
  $$ select 1 from public.reusable_lists where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.reusable_list_items where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.reusable_list_uses where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.reusable_list_checks where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.event_reusable_lists where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-30: Casa D''Angelo deleted → 0 rows of A in DB-13'
);
select results_eq(
  $$ select count(*)::integer from public.reusable_list_templates $$,
  $$ values (6) $$,
  'CA-30: the ready lists stay'
);
select isnt_empty(
  $$ select 1 from public.reusable_lists l where l.id = current_setting('test.lb')::uuid $$,
  'Casa Bianchi keeps its list'
);

select * from finish();
rollback;
