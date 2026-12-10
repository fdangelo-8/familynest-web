-- Errors of the database without personal data in the detail (issue #706).
-- The functions that write as the owner (security definer, jobs of pg_cron) raise the errors
-- of class 23 again with private.raise_without_detail(): same SQLSTATE, same message, no
-- detail, no hint. The direct writes of the app already carry no detail (row level security).
-- A «forced constraint» is a check (false) not valid added here and removed before the next
-- case (everything is rolled back at the end anyway); 23502 comes from a trigger added here
-- that empties a not null column.
-- Seed: A = Marco (Casa D'Angelo, organises: Marco pomodoro, Laura glicine, Sofia salvia,
-- Tommaso cobalto, Biscotto zafferano), B = Giulia (Casa Bianchi, organises), B2 = Paolo
-- (Casa Bianchi, does not organise; calendar «Personale» e2…01 of the fake provider).
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(61);

-- The error of a statement as the caller receives it: code, message, detail and hint.
-- '{}' when the statement works. Created in pg_temp: gone with the session.
create function pg_temp.error_of(p_sql text)
returns jsonb
language plpgsql
as $$
declare
  v_state text;
  v_message text;
  v_detail text;
  v_hint text;
begin
  execute p_sql;
  return '{}'::jsonb;
exception when others then
  get stacked diagnostics
    v_state = returned_sqlstate,
    v_message = message_text,
    v_detail = pg_exception_detail,
    v_hint = pg_exception_hint;
  return jsonb_build_object(
    'state', v_state, 'message', v_message,
    'detail', coalesce(v_detail, ''), 'hint', coalesce(v_hint, '')
  );
end;
$$;

-- CA-11: the guard. The functions of public and private that must remove the detail and do
-- not: security definer functions that write (insert, update or merge in the source) or that
-- call, directly or through other functions, a function that writes; and the entry points of
-- pg_cron private.run_scheduled_*, unless they catch every error and log only the SQLSTATE.
create function pg_temp.functions_keeping_detail()
returns setof text
language sql
set search_path = ''
as $$
  with recursive f as (
    select p.oid, n.nspname, p.proname, p.prosrc, p.prosecdef
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
  ),
  writers (oid) as (
    select f.oid from f where f.prosrc ~* '\m(insert|update|merge)\M'
    union
    select c.oid
    from f c
    join f w on c.prosrc ~* ('\m' || w.nspname || '\.' || w.proname || '\s*\(')
    join writers on writers.oid = w.oid
  )
  select f.oid::regprocedure::text
  from f
  where (
      (f.prosecdef and f.oid in (select writers.oid from writers))
      or (f.nspname = 'private' and f.proname like 'run\_scheduled\_%')
    )
    and strpos(f.prosrc, 'private.raise_without_detail(sqlstate, sqlerrm)') = 0
    and not (
      f.nspname = 'private' and f.proname like 'run\_scheduled\_%'
      and f.prosrc ~* 'when\s+others\s+then'
      and f.prosrc ~* 'raise\s+warning\s+''[^'']*\(SQLSTATE %\)'',\s*sqlstate'
      and f.prosrc !~* 'sqlerrm|message_text|pg_exception_detail|pg_exception_context'
    )
  order by 1;
$$;

-- ---------------------------------------------------------------------------
-- CA-12: the function and its privileges
-- ---------------------------------------------------------------------------
select has_function(
  'private', 'raise_without_detail', array['text', 'text'],
  'private.raise_without_detail(text, text) exists'
);
select ok(
  (select p.proconfig @> array['search_path=""'] and not p.prosecdef
   from pg_proc p where p.oid = 'private.raise_without_detail(text, text)'::regprocedure),
  'it runs as the caller (the owner of the functions), with an empty search_path'
);
select ok(
  not has_function_privilege('anon', 'private.raise_without_detail(text, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.raise_without_detail(text, text)', 'execute')
  and not has_function_privilege('service_role', 'private.raise_without_detail(text, text)', 'execute')
  and not has_function_privilege('public', 'private.raise_without_detail(text, text)', 'execute'),
  'CA-12: no API role (nor public) can execute it; service_role has no direct privilege'
);
select hasnt_function(
  'private', 'add_errors_without_detail', array['regprocedure'],
  'the temporary tool of the migrations is gone'
);
select is(
  pg_temp.error_of($$ select private.raise_without_detail('23505', 'duplicate key value violates unique constraint "x_key"') $$),
  '{"state": "23505", "message": "duplicate key value violates unique constraint \"x_key\"", "detail": "", "hint": ""}'::jsonb,
  'the owner gets the same code and message, no detail and no hint'
);
select is(
  pg_temp.error_of($$ select private.raise_without_detail('23514', 'value 50% of "x"') $$) ->> 'message',
  'value 50% of "x"',
  'a % in the message is kept as it is'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  pg_temp.error_of($$ select private.raise_without_detail('23505', 'x') $$) ->> 'state',
  '42501',
  'CA-12: anon calling it gets 42501'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  pg_temp.error_of($$ select private.raise_without_detail('23505', 'x') $$) ->> 'state',
  '42501',
  'CA-12: authenticated calling it gets 42501'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-11: the guard on the catalog
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select * from pg_temp.functions_keeping_detail() $$,
  'CA-11: every security definer function that writes, and every run_scheduled_*, removes the detail'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     join pg_language l on l.oid = p.prolang
     where n.nspname in ('public', 'private')
       and (p.prosecdef or p.proname like 'run\_scheduled\_%')
       and p.prosrc ~* '\m(insert|update|merge)\M'
       and l.lanname <> 'plpgsql' $$,
  'CA-11: no security definer function that writes (nor run_scheduled_*) is in sql: it could not catch the error'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     join pg_language l on l.oid = p.prolang
     where n.nspname = 'private' and p.proname like 'run\_scheduled\_%' and l.lanname <> 'plpgsql' $$,
  'CA-11: every run_scheduled_* is in plpgsql'
);
select results_eq(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.oid in ('private.mark_imported_visibility_overridden(uuid)'::regprocedure,
                     'private.queue_sent_event_update(uuid)'::regprocedure,
                     'private.purge_removed_shopping_items()'::regprocedure,
                     'private.run_scheduled_wishlist_cleanup()'::regprocedure)
       and p.prolang = (select l.oid from pg_language l where l.lanname = 'plpgsql')
     order by 1 $$,
  $$ values ('private.mark_imported_visibility_overridden(uuid)'),
            ('private.purge_removed_shopping_items()'),
            ('private.queue_sent_event_update(uuid)'),
            ('private.run_scheduled_wishlist_cleanup()') $$,
  'CA-11: the functions that were in sql are now in plpgsql'
);
-- The guard finds a new function without the block, and names it.
create function public.t706_writer_without_handler()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.households set name = name where false;
end;
$$;
create function private.t706_caller_of_writer()
returns void
language sql
security definer
set search_path = ''
as $$
  select public.t706_writer_without_handler();
$$;
create function private.run_scheduled_t706()
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform 1;
end;
$$;
select results_eq(
  $$ select * from pg_temp.functions_keeping_detail() $$,
  $$ values ('private.run_scheduled_t706()'), ('private.t706_caller_of_writer()'),
            ('public.t706_writer_without_handler()') $$,
  'CA-11: a new function without the block makes the guard fail and is listed by name'
);
drop function private.run_scheduled_t706();
drop function private.t706_caller_of_writer();
drop function public.t706_writer_without_handler();

-- ---------------------------------------------------------------------------
-- CA-1, CA-2: direct writes of the app on places: no detail (row level security)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  pg_temp.error_of($$ insert into public.places (name, category) values (null, 'sport') $$),
  '{"state": "23502", "message": "null value in column \"name\" of relation \"places\" violates not-null constraint", "detail": "", "hint": ""}'::jsonb,
  'CA-1: a place without name: 23502, same message, no detail'
);
select lives_ok(
  $$ insert into public.places (name, category, address) values ('Piscina', 'sport', 'Via Rossini 10, Lissone') $$,
  'A adds «Piscina»'
);
select is(
  pg_temp.error_of($$ insert into public.places (name, category, address) values ('piscina', 'sport', 'Via Verdi 2, Lissone') $$) - 'message',
  '{"state": "23505", "detail": "", "hint": ""}'::jsonb,
  'CA-2: a second «piscina»: 23505, no detail'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-3, CA-4, CA-5: add_household_member() (security definer)
-- ---------------------------------------------------------------------------
alter table public.household_members add constraint t706_forced check (false) not valid;
-- Control: a write as the owner outside the functions (the accepted risk of the
-- administrative key) still gets the whole row in the detail: the forced constraint is real.
select matches(
  pg_temp.error_of(
    $$ insert into public.household_members (household_id, kind, name, color)
       values ('11111111-1111-4111-8111-111111111111', 'child', 'Controllo', 'lampone') $$) ->> 'detail',
  '^Failing row contains .*Controllo',
  'control: without the functions the detail carries the row'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select set_config('test.ca3', pg_temp.error_of(
  $$ select public.add_household_member('Giulia', 'child', 'lampone', '2021-03-04') $$)::text, true);
select is(
  current_setting('test.ca3')::jsonb - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'CA-3: forced constraint on household_members: 23514, no detail, no hint'
);
select ok(
  strpos(current_setting('test.ca3')::jsonb ->> 'message', 't706_forced') > 0
  and strpos(current_setting('test.ca3'), 'Giulia') = 0
  and strpos(current_setting('test.ca3'), '2021') = 0,
  'CA-3: the message names the constraint; neither the name nor the birth date appear'
);
reset role;
alter table public.household_members drop constraint t706_forced;
select is(
  (select count(*)::integer from public.household_members m where m.household_id = '11111111-1111-4111-8111-111111111111'),
  5,
  'CA-3: no new member in Casa D''Angelo'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  pg_temp.error_of($$ select public.add_household_member('Giulia', 'child', 'pomodoro', '2021-03-04') $$),
  '{"state": "23505", "message": "duplicate key value violates unique constraint \"household_members_household_color_key\"", "detail": "", "hint": ""}'::jsonb,
  'CA-4: a colour already used: 23505, the same message the app recognises, no detail'
);
reset role;

create function public.t706_empty_name()
returns trigger
language plpgsql
as $$
begin
  new.name := null;
  return new;
end;
$$;
create trigger zzz_t706_empty_name
before insert on public.household_members
for each row execute function public.t706_empty_name();
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  pg_temp.error_of($$ select public.add_household_member('Giulia', 'child', 'lampone', '2021-03-04') $$),
  '{"state": "23502", "message": "null value in column \"name\" of relation \"household_members\" violates not-null constraint", "detail": "", "hint": ""}'::jsonb,
  'CA-5: an empty name: 23502, same message, no detail'
);
reset role;
drop trigger zzz_t706_empty_name on public.household_members;
drop function public.t706_empty_name();

-- CA-16: the valid call works as before.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  pg_temp.error_of($$ select public.add_household_member('Giulia', 'child', 'lampone', '2021-03-04') $$),
  '{}'::jsonb,
  'CA-16: add_household_member with valid data works'
);
reset role;
select results_eq(
  $$ select m.name, m.kind::text, m.color::text, m.birth_date
     from public.household_members m
     where m.household_id = '11111111-1111-4111-8111-111111111111' and m.color = 'lampone' $$,
  $$ values ('Giulia', 'child', 'lampone', '2021-03-04'::date) $$,
  'CA-16: the member is saved as before'
);

-- ---------------------------------------------------------------------------
-- CA-6: a place renamed by the app, its trigger rewrites a «Solo io» event of another adult
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select lives_ok(
  $$ insert into public.places (name, category, address) values ('Studio Verdi', 'other', 'Via Manzoni 5, Monza') $$,
  'Paolo adds the place «Studio Verdi»'
);
select set_config('test.place_b', (select p.id::text from public.places p where p.name = 'Studio Verdi'), true);
select lives_ok(
  $$ select set_config('test.private_ev', public.create_event(
       p_title => 'Colloquio riservato 706', p_starts_at => now() + interval '3 days',
       p_ends_at => now() + interval '3 days 1 hour', p_visibility => 'private', p_member_ids => array[]::uuid[],
       p_notes => 'Nota privata 706', p_place_id => current_setting('test.place_b')::uuid)::text, true) $$,
  'Paolo creates a «Solo io» event at the place'
);
reset role;
alter table public.events add constraint t706_forced check (false) not valid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.ca6', pg_temp.error_of(
  $$ update public.places set name = 'Studio Rossi' where id = current_setting('test.place_b')::uuid $$)::text, true);
select is(
  current_setting('test.ca6')::jsonb - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'CA-6: Giulia renames the place, the event fails: 23514, no detail'
);
select ok(
  strpos(current_setting('test.ca6'), 'Colloquio') = 0
  and strpos(current_setting('test.ca6'), 'Nota privata') = 0
  and strpos(current_setting('test.ca6'), 'Studio') = 0
  and strpos(current_setting('test.ca6'), current_setting('test.private_ev')) = 0,
  'CA-6: no title, place, note or id of the «Solo io» event of Paolo in the error'
);
reset role;
alter table public.events drop constraint t706_forced;
select is(
  (select p.name from public.places p where p.id = current_setting('test.place_b')::uuid),
  'Studio Verdi',
  'CA-6: the place keeps its old name'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  pg_temp.error_of($$ update public.places set name = 'Studio Rossi' where id = current_setting('test.place_b')::uuid $$),
  '{}'::jsonb,
  'CA-16: the rename works as before'
);
reset role;
select is(
  (select e.location from public.events e where e.id = current_setting('test.private_ev')::uuid),
  'Studio Rossi',
  'CA-16: the event of Paolo follows the new name of the place'
);

-- ---------------------------------------------------------------------------
-- CA-7: a teacher saved with save_child_profile() (written by private.write_child_teacher)
-- ---------------------------------------------------------------------------
alter table public.contacts add constraint t706_forced check (false) not valid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select set_config('test.ca7', pg_temp.error_of(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_birth_date => '2016-12-14',
       p_teachers => '[{"name":"Maestra Ortensia","subject":"Musica","phone":"+39 02 7060 7060"}]') $$)::text, true);
select is(
  current_setting('test.ca7')::jsonb - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'CA-7: forced constraint on contacts: 23514, no detail'
);
select ok(
  strpos(current_setting('test.ca7'), 'Ortensia') = 0
  and strpos(current_setting('test.ca7'), '7060') = 0
  and strpos(current_setting('test.ca7'), 'Musica') = 0,
  'CA-7: neither the name nor the phone of the teacher appear'
);
reset role;
alter table public.contacts drop constraint t706_forced;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  pg_temp.error_of(
    $$ select public.save_child_profile(
         p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
         p_birth_date => '2016-12-14',
         p_teachers => '[{"name":"Maestra Ortensia","subject":"Musica","phone":"+39 02 7060 7060"}]') $$),
  '{}'::jsonb,
  'CA-16: save_child_profile with a valid teacher works'
);
select results_eq(
  $$ select t.name, t.subject, t.phone from public.child_teachers t
     where t.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('Maestra Ortensia', 'Musica', '+39 02 7060 7060') $$,
  'CA-16: the teacher is saved as before'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-8: sync_external_calendar_events() called by the synchronisation service
-- ---------------------------------------------------------------------------
select set_config('test.sync_events', jsonb_build_array(jsonb_build_object(
  'id', 'ev-706', 'title', 'Visita riservata 706', 'all_day', true,
  'start_date', ((now() at time zone 'Europe/Rome')::date + 30)::text,
  'end_date', ((now() at time zone 'Europe/Rome')::date + 31)::text))::text, true);
alter table public.events add constraint t706_forced check (false) not valid;
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
set local request.method to 'POST';
select set_config('test.ca8', pg_temp.error_of(
  $$ select * from public.sync_external_calendar_events(
       'e2000000-0000-4000-8000-000000000001', current_setting('test.sync_events')::jsonb,
       false, 'cursor-706', now()) $$)::text, true);
select is(
  current_setting('test.ca8')::jsonb - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'CA-8: forced constraint on events: 23514, no detail'
);
select ok(
  strpos(current_setting('test.ca8'), 'Visita') = 0,
  'CA-8: the title of the imported event does not appear'
);
reset role;
alter table public.events drop constraint t706_forced;
select is_empty(
  $$ select 1 from public.events e where e.title = 'Visita riservata 706' $$,
  'CA-8: no event is saved'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(
  pg_temp.error_of(
    $$ select * from public.sync_external_calendar_events(
         'e2000000-0000-4000-8000-000000000001', current_setting('test.sync_events')::jsonb,
         false, 'cursor-706', now()) $$),
  '{}'::jsonb,
  'CA-16: the synchronisation works as before'
);
reset role;
select results_eq(
  $$ select e.title, e.all_day from public.events e join public.event_external_links l on l.event_id = e.id
     where l.calendar_id = 'e2000000-0000-4000-8000-000000000001' and l.provider_event_id = 'ev-706' $$,
  $$ values ('Visita riservata 706', true) $$,
  'CA-16: the imported event is saved as before'
);

-- ---------------------------------------------------------------------------
-- CA-9: «Lo regalo io» on the public page (anon)
-- ---------------------------------------------------------------------------
insert into public.wishlist_share_links (id, household_id, wishlist_id, occasion_date, expires_at)
select 'd3000000-0000-4000-8000-000000000706', '11111111-1111-4111-8111-111111111111',
       'd1000000-0000-4000-8000-000000000001', o.day, private.wishlist_link_expires_at(o.day)
from (select private.wishlist_next_birthday('2016-12-14', (now() at time zone 'Europe/Rome')::date) as day) o;
select set_config('test.k', (select l.code from public.wishlist_share_links l where l.id = 'd3000000-0000-4000-8000-000000000706'), true);
alter table public.wishlist_reservations add constraint t706_forced check (false) not valid;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
set local request.method to 'POST';
select set_config('test.ca9', pg_temp.error_of(
  $$ select public.reserve_public_wishlist_item(current_setting('test.k'), 'd2000000-0000-4000-8000-000000000006',
       'Zia Ermenegilda', 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123456789_-') $$)::text, true);
select is(
  current_setting('test.ca9')::jsonb - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'CA-9: forced constraint on wishlist_reservations: 23514, no detail'
);
select ok(
  strpos(current_setting('test.ca9'), 'Ermenegilda') = 0
  and strpos(current_setting('test.ca9'), 'Diario') = 0
  and strpos(current_setting('test.ca9'), 'Sofia') = 0
  and strpos(current_setting('test.ca9'), '11111111') = 0
  and strpos(current_setting('test.ca9'), 'd2000000') = 0
  and strpos(current_setting('test.ca9'), 'd1000000') = 0
  and strpos(current_setting('test.ca9'), current_setting('test.k')) = 0,
  'CA-9: neither the name of the giver nor data of Casa D''Angelo (titles, child, ids, code) appear'
);
reset role;
alter table public.wishlist_reservations drop constraint t706_forced;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  pg_temp.error_of(
    $$ select public.reserve_public_wishlist_item(current_setting('test.k'), 'd2000000-0000-4000-8000-000000000006',
         'Zia Ermenegilda', 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123456789_-') $$),
  '{}'::jsonb,
  'CA-16: «Lo regalo io» works as before'
);
reset role;
select is(
  (select r.giver_name from public.wishlist_reservations r where r.item_id = 'd2000000-0000-4000-8000-000000000006'),
  'Zia Ermenegilda',
  'CA-16: the reservation is saved as before'
);

-- ---------------------------------------------------------------------------
-- CA-10: registration (trigger on auth.users writes the profile)
-- ---------------------------------------------------------------------------
alter table public.profiles add constraint t706_forced check (false) not valid;
select set_config('test.ca10', pg_temp.error_of(
  $$ insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
     values ('00000000-0000-0000-0000-000000000000', 'f7060000-0000-4000-8000-000000000001', 'authenticated',
             'authenticated', 'utente-706@example.com', '{"display_name":"Ottavia Riservata"}', now(), now()) $$)::text, true);
select is(
  current_setting('test.ca10')::jsonb - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'CA-10: forced constraint on profiles: 23514, no detail'
);
select ok(
  strpos(current_setting('test.ca10'), 'Ottavia') = 0
  and strpos(current_setting('test.ca10'), 'f7060000') = 0,
  'CA-10: neither the name nor the id of the new user appear'
);
alter table public.profiles drop constraint t706_forced;
select is(
  pg_temp.error_of(
    $$ insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
       values ('00000000-0000-0000-0000-000000000000', 'f7060000-0000-4000-8000-000000000001', 'authenticated',
               'authenticated', 'utente-706@example.com', '{"display_name":"Ottavia Riservata"}', now(), now()) $$),
  '{}'::jsonb,
  'CA-16: the registration works as before'
);
select is(
  (select p.display_name from public.profiles p where p.id = 'f7060000-0000-4000-8000-000000000001'),
  'Ottavia Riservata',
  'CA-16: the profile is saved as before'
);

-- ---------------------------------------------------------------------------
-- CA-14: isolation, Casa Bianchi towards Casa D'Angelo: the same codes as before, no detail
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select is(
  pg_temp.error_of($$ select public.add_household_member('Biscotto', 'adult', 'peonia') $$),
  '{"state": "42501", "message": "permission denied for function add_household_member", "detail": "", "hint": ""}'::jsonb,
  'CA-14: Paolo (does not organise) cannot add a member: 42501 as before, no detail'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.ca14_pet', pg_temp.error_of(
  $$ select public.save_pet_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000005', p_name => 'Biscotto', p_color => 'zafferano',
       p_species => 'dog', p_vet_name => 'Dottor Ascanio') $$)::text, true);
select is(
  current_setting('test.ca14_pet')::jsonb,
  '{"state": "42501", "message": "permission denied for function save_pet_profile", "detail": "", "hint": ""}'::jsonb,
  'CA-14: Giulia cannot save the pet of Casa D''Angelo: 42501 as before, no detail'
);
select set_config('test.ca14_wish', pg_temp.error_of(
  $$ select public.add_wishlist_item(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_title => 'Pattini 706', p_note => 'Nota 706') $$)::text, true);
select is(
  current_setting('test.ca14_wish')::jsonb,
  '{"state": "42501", "message": "permission denied for the wish list", "detail": "", "hint": ""}'::jsonb,
  'CA-14: Giulia cannot add an idea to the list of Sofia: 42501 as before, no detail'
);
select ok(
  strpos(current_setting('test.ca14_pet') || current_setting('test.ca14_wish'), 'Biscotto') = 0
  and strpos(current_setting('test.ca14_pet') || current_setting('test.ca14_wish'), 'Sofia') = 0
  and strpos(current_setting('test.ca14_pet') || current_setting('test.ca14_wish'), 'Ascanio') = 0
  and strpos(current_setting('test.ca14_pet') || current_setting('test.ca14_wish'), 'Pattini') = 0
  and strpos(current_setting('test.ca14_pet') || current_setting('test.ca14_wish'), 'a1000000') = 0
  and strpos(current_setting('test.ca14_pet') || current_setting('test.ca14_wish'), '11111111') = 0,
  'CA-14: no name, title or id of Casa D''Angelo in the errors'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-13: an error not of class 23 passes unchanged (limit of 10 members)
-- ---------------------------------------------------------------------------
insert into public.household_members (household_id, kind, name, color, birth_date)
values
  ('11111111-1111-4111-8111-111111111111', 'child', 'Uno', 'ceruleo', '2020-01-01'),
  ('11111111-1111-4111-8111-111111111111', 'child', 'Due', 'peonia', '2020-01-01'),
  ('11111111-1111-4111-8111-111111111111', 'child', 'Tre', 'basilico', '2020-01-01'),
  ('11111111-1111-4111-8111-111111111111', 'child', 'Quattro', 'cannella', '2020-01-01');
select is(
  (select count(*)::integer from public.household_members m where m.household_id = '11111111-1111-4111-8111-111111111111'),
  10,
  'Casa D''Angelo has 10 members'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  pg_temp.error_of($$ select public.add_household_member('Undici', 'child', 'pomodoro', '2020-01-01') $$),
  '{"state": "P0001", "message": "household member limit reached", "detail": "", "hint": ""}'::jsonb,
  'CA-13: the eleventh member: P0001 «household member limit reached», as before'
);
reset role;

-- ---------------------------------------------------------------------------
-- The other functions named by #706 keep code and message; a sample with forced constraints
-- ---------------------------------------------------------------------------
-- create_household() by Chiara (no household): households, household_members.
alter table public.households add constraint t706_forced check (false) not valid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select set_config('test.nest', pg_temp.error_of(
  $$ select public.create_household('Casa Riservata 706', 'family_with_children', 'Chiara', 'cobalto') $$)::text, true);
select is(
  current_setting('test.nest')::jsonb - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'create_household: forced constraint on households: 23514, no detail'
);
select ok(strpos(current_setting('test.nest'), 'Riservata') = 0, 'create_household: the name of the household does not appear');
reset role;
alter table public.households drop constraint t706_forced;

-- invite_adult() by Marco: invitations (token). Two places are freed first (as the owner).
delete from public.household_members m
where m.household_id = '11111111-1111-4111-8111-111111111111' and m.name in ('Tre', 'Quattro');
alter table public.invitations add constraint t706_forced check (false) not valid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  pg_temp.error_of($$ select * from public.invite_adult('Ilaria Riservata', 'basilico') $$) - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'invite_adult: forced constraint on invitations: 23514, no detail'
);
reset role;
alter table public.invitations drop constraint t706_forced;

-- add_shopping_items(): its own handler of shopping_items_to_buy_name_unique still works
-- (it reads the constraint name of the original error, before the outer handler).
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select is(
  pg_temp.error_of($$ select * from public.add_shopping_items('[{"name":"Latte"}]'::jsonb, array[]::uuid[]) $$),
  '{}'::jsonb,
  'add_shopping_items: a thing already to buy is skipped as before (no error)'
);
reset role;
alter table public.shopping_items add constraint t706_forced check (false) not valid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.shop', pg_temp.error_of(
  $$ select * from public.add_shopping_items('[{"name":"Zucchero di canna 706","quantity":"2 kg"}]'::jsonb, array[]::uuid[]) $$)::text, true);
select is(
  current_setting('test.shop')::jsonb - 'message',
  '{"state": "23514", "detail": "", "hint": ""}'::jsonb,
  'add_shopping_items: forced constraint on shopping_items: 23514, no detail'
);
select ok(strpos(current_setting('test.shop'), 'Zucchero') = 0, 'add_shopping_items: the name of the thing does not appear');
reset role;
alter table public.shopping_items drop constraint t706_forced;

-- run_scheduled_wishlist_cleanup(), now in plpgsql: same result.
select ok(
  private.run_scheduled_wishlist_cleanup() >= 0,
  'run_scheduled_wishlist_cleanup still returns the number of rows'
);

select * from finish();
rollback;
