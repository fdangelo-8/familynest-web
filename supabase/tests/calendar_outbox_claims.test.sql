-- The outbox of the linked calendars after #1149. Since #1112 the linked calendars are read
-- only and nothing queues rows any more; #1149 drops the three functions of the
-- synchronisation service on the outbox (claim_calendar_outbox_items,
-- complete_calendar_outbox_item, fail_calendar_outbox_item), which nobody calls. The table
-- calendar_outbox, its type and its constraints stay (their removal is #1318).
-- This test proves that:
-- - the three functions are gone, with every overload;
-- - the table is still closed to the app and to anon (both households), claim columns
--   included, and its claim constraints still hold;
-- - a change of an event queues nothing and touches no row of the outbox.
-- Seed ids: A = Marco (Casa D'Angelo, member a1…01), B2 = Paolo (Casa Bianchi, b1…02, fake
-- account e1…01 with «Personale» e2…01).
begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

-- ---------------------------------------------------------------------------
-- The functions of the queue are gone
-- ---------------------------------------------------------------------------
select ok(
  to_regprocedure('public.claim_calendar_outbox_items(integer, boolean, uuid, timestamptz)') is null,
  '#1149: claim_calendar_outbox_items() is gone'
);
select ok(
  to_regprocedure('public.complete_calendar_outbox_item(uuid, text, text, uuid)') is null,
  '#1149: complete_calendar_outbox_item() is gone'
);
select ok(
  to_regprocedure('public.fail_calendar_outbox_item(uuid, timestamptz, uuid)') is null,
  '#1149: fail_calendar_outbox_item() is gone'
);
select is(
  (select count(*)::integer from pg_proc p
   where p.proname in ('claim_calendar_outbox_items', 'complete_calendar_outbox_item', 'fail_calendar_outbox_item')),
  0,
  '#1149: no overload of the three functions is left, in any schema'
);

-- ---------------------------------------------------------------------------
-- The table stays, closed to the app and to anon
-- ---------------------------------------------------------------------------
select has_table('public', 'calendar_outbox', 'calendar_outbox stays (its removal is #1318)');
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.calendar_outbox'::regclass),
  'RLS stays enabled on the outbox'
);
select ok(
  not has_table_privilege('anon', 'public.calendar_outbox', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'public.calendar_outbox', 'select, insert, update, delete')
  and not has_any_column_privilege('authenticated', 'public.calendar_outbox', 'select, insert, update')
  and not has_any_column_privilege('anon', 'public.calendar_outbox', 'select, insert, update'),
  'still no privilege on the outbox for the app and anon (claim columns included)'
);

-- A row written by the database owner, as before #1112 a run of the service would find it.
delete from public.calendar_outbox;
insert into public.calendar_outbox (id, household_id, calendar_id, action, provider_event_id)
values
  ('9c000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
   'e2000000-0000-4000-8000-000000000001', 'delete', 'g-paolo-1');
select throws_ok(
  $$ update public.calendar_outbox set changed_while_claimed = true where id = '9c000000-0000-4000-8000-000000000001' $$,
  '23514', null,
  'a free row still cannot be marked'
);
select throws_ok(
  $$ update public.calendar_outbox set claim_token = gen_random_uuid() where id = '9c000000-0000-4000-8000-000000000001' $$,
  '23514', null,
  'a claim token still goes only with a claim'
);

set local role authenticated;
set local request.method to 'POST';
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select 1 from public.calendar_outbox $$,
  '42501', null,
  'Paolo cannot read the outbox, not even the rows of his household'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select 1 from public.calendar_outbox $$,
  '42501', null,
  'Marco (other household) cannot read the outbox'
);
select throws_ok(
  $$ delete from public.calendar_outbox $$,
  '42501', null,
  'Marco cannot delete rows of the outbox'
);
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.calendar_outbox $$, '42501', null, 'anon cannot read the outbox');
reset role;
select is(
  (select count(*)::integer from public.calendar_outbox o where o.id = '9c000000-0000-4000-8000-000000000001'),
  1,
  'the refused calls changed nothing'
);

-- ---------------------------------------------------------------------------
-- A change of an event queues nothing and touches no row
-- ---------------------------------------------------------------------------
delete from public.calendar_outbox;
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.create_event('Corsa', '2027-03-17 07:00+01', '2027-03-17 08:00+01', 'busy', array[]::uuid[]) $$,
  'Paolo creates «Corsa»'
);
reset role;
-- The event is linked to a copy left from before #1112, written by the owner, with a row of
-- the outbox that a change used to update.
insert into public.event_external_links (household_id, event_id, calendar_id, origin, provider_event_id)
select e.household_id, e.id, 'e2000000-0000-4000-8000-000000000001', 'sent', 'g-corsa'
from public.events e where e.title = 'Corsa';
insert into public.calendar_outbox (household_id, calendar_id, action, event_id, provider_event_id)
select l.household_id, l.calendar_id, 'update', l.event_id, l.provider_event_id
from public.event_external_links l
join public.events e on e.id = l.event_id
where e.title = 'Corsa' and l.origin = 'sent';
-- The update of a row is recorded by a trigger of this test (rolled back with everything
-- else).
create table public.test_outbox_touched (outbox_id uuid not null);
create function public.test_note_outbox_touched()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.test_outbox_touched (outbox_id) values (new.id);
  return null;
end;
$$;
create trigger test_note_outbox_touched
  after insert or update on public.calendar_outbox
  for each row execute function public.test_note_outbox_touched();
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ update public.events set title = 'Corsa al parco', location = 'Parco Nord' where title = 'Corsa' $$,
  'Paolo changes title and place'
);
reset role;
select is_empty(
  $$ select t.outbox_id from public.test_outbox_touched t $$,
  'no row of the outbox is added or touched by the change'
);
drop trigger test_note_outbox_touched on public.calendar_outbox;

select * from finish();
rollback;
