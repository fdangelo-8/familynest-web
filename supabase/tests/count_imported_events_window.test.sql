-- count_imported_events() with an end (issue #1111, for #554 A21 Primo avvio, R1): the
-- window p_from <= starts_at < p_to (CA-1), p_to not finite or not after p_from refused
-- with 22023 (CA-2), without p_to the same answer as before (CA-3), isolation between two
-- households and between two adults of the same household (CA-4), anon.
-- Seed ids: Marco (Casa D'Angelo, a1…01), Giulia (Casa Bianchi, admin, b1…01), Paolo
-- (Casa Bianchi, not admin, b1…02, fake Google account e1…01 with «Personale» e2…01
-- switched on), Chiara (no household).
-- Here: Giulia links a fake Google account and Marco a fake Outlook account, each with a
-- main calendar «Personale» (switched on). The synchronisations happen on Tuesday
-- 1 December 2026, 9:00 in Rome (in the past: the test never depends on today).
-- The window of «le prossime quattro settimane» used below: from Monday 4 January 2027,
-- 0:00 in Rome, to Monday 1 February 2027, 0:00 in Rome (excluded).
begin;
create extension if not exists pgtap with schema extensions;

select plan(27);

-- ---------------------------------------------------------------------------
-- Catalogue: one function only, same rules as before, signed-in users only
-- ---------------------------------------------------------------------------
select ok(
  to_regprocedure('public.count_imported_events(timestamptz)') is null,
  'the old one-argument function is gone (no ambiguous call with p_from only)'
);
select ok(
  exists (
    select 1
    from pg_proc p
    where p.oid = to_regprocedure('public.count_imported_events(timestamptz, timestamptz)')
      and p.prosecdef
      and p.provolatile = 's'
      and p.proconfig @> array['search_path=""']
  ),
  'count_imported_events(timestamptz, timestamptz): stable, security definer, empty search_path'
);
select ok(
  (select p.pronargdefaults from pg_proc p
   where p.oid = to_regprocedure('public.count_imported_events(timestamptz, timestamptz)')) = 1,
  'p_to has a default: the callers with p_from only keep working'
);
select ok(
  has_function_privilege('authenticated', 'public.count_imported_events(timestamptz, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.count_imported_events(timestamptz, timestamptz)', 'execute')
  and not exists (
    select 1
    from pg_proc p
    cross join lateral aclexplode(p.proacl) x
    where p.oid = to_regprocedure('public.count_imported_events(timestamptz, timestamptz)')
      and x.grantee = 0
      and x.privilege_type = 'EXECUTE'
  ),
  'executable by authenticated, not by anon nor public'
);

-- ---------------------------------------------------------------------------
-- Setup: accounts and calendars of Giulia and Marco (synchronisation service)
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
do $$
begin
  perform set_config(
    'test.giulia_account',
    (select s.account_id::text from public.save_calendar_account(
       'bbbbbbbb-0000-4000-8000-000000000001', 'google', 'fake-window-giulia', 'giulia.finto@example.test',
       'v1:test.placeholder.not.a.credential.win001', true) s),
    true
  );
  perform set_config(
    'test.marco_account',
    (select s.account_id::text from public.save_calendar_account(
       'aaaaaaaa-0000-4000-8000-000000000001', 'outlook', 'fake-window-marco', 'marco.finto@example.test',
       'v1:test.placeholder.not.a.credential.win002', true) s),
    true
  );
  perform public.save_external_calendars(
    current_setting('test.giulia_account')::uuid,
    '[{"id":"cal-giulia","name":"Personale","is_primary":true,"is_read_only":false}]'::jsonb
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
    'test.giulia_calendar',
    (select c.id::text from public.external_calendars c
     where c.account_id = current_setting('test.giulia_account')::uuid and c.is_enabled),
    true
  );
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

-- Paolo: the edges of the window.
select results_eq(
  $$ select * from public.sync_external_calendar_events(
       'e2000000-0000-4000-8000-000000000001',
       jsonb_build_array(
         jsonb_build_object('id', 'p-before', 'title', 'Prima', 'starts_at', '2027-01-03 23:30+01', 'ends_at', '2027-01-04 00:30+01'),
         jsonb_build_object('id', 'p-start', 'title', 'Inizio', 'starts_at', '2027-01-04 00:00+01', 'ends_at', '2027-01-04 01:00+01'),
         jsonb_build_object('id', 'p-mid', 'title', 'Mezzo', 'starts_at', '2027-01-20 10:00+01', 'ends_at', '2027-01-20 11:00+01'),
         jsonb_build_object('id', 'p-last', 'title', 'Ultimo', 'starts_at', '2027-01-31 23:59+01', 'ends_at', '2027-02-01 00:59+01'),
         jsonb_build_object('id', 'p-end', 'title', 'Fine', 'starts_at', '2027-02-01 00:00+01', 'ends_at', '2027-02-01 01:00+01'),
         jsonb_build_object('id', 'p-later', 'title', 'Dopo', 'starts_at', '2027-03-01 10:00+01', 'ends_at', '2027-03-01 11:00+01')
       ),
       true, 'cursor-window-p', '2026-12-01 09:00+01') $$,
  $$ values (6, 0) $$,
  'Paolo: six imported events around the window'
);
-- Giulia (same household as Paolo): two in the window, one after.
select results_eq(
  $$ select * from public.sync_external_calendar_events(
       current_setting('test.giulia_calendar')::uuid,
       jsonb_build_array(
         jsonb_build_object('id', 'g-1', 'title', 'Uno', 'starts_at', '2027-01-10 10:00+01', 'ends_at', '2027-01-10 11:00+01'),
         jsonb_build_object('id', 'g-2', 'title', 'Due', 'starts_at', '2027-01-11 10:00+01', 'ends_at', '2027-01-11 11:00+01'),
         jsonb_build_object('id', 'g-after', 'title', 'Dopo', 'starts_at', '2027-02-15 10:00+01', 'ends_at', '2027-02-15 11:00+01')
       ),
       true, 'cursor-window-g', '2026-12-01 09:00+01') $$,
  $$ values (3, 0) $$,
  'Giulia: three imported events'
);
-- Marco (other household): one in the window, one after.
select results_eq(
  $$ select * from public.sync_external_calendar_events(
       current_setting('test.marco_calendar')::uuid,
       jsonb_build_array(
         jsonb_build_object('id', 'm-1', 'title', 'Uno', 'starts_at', '2027-01-15 10:00+01', 'ends_at', '2027-01-15 11:00+01'),
         jsonb_build_object('id', 'm-after', 'title', 'Dopo', 'starts_at', '2027-02-10 10:00+01', 'ends_at', '2027-02-10 11:00+01')
       ),
       true, 'cursor-window-m', '2026-12-01 09:00+01') $$,
  $$ values (2, 0) $$,
  'Marco: two imported events'
);

-- ---------------------------------------------------------------------------
-- Paolo: the window (CA-1), without p_to (CA-3), the errors (CA-2)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';

select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-02-01 00:00+01') $$,
  $$ values ('google'::public.calendar_provider, 3) $$,
  'CA-1: four weeks: the start is counted, the end is not, before and after are not'
);
select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-01-04 00:00:00.000001+01') $$,
  $$ values ('google'::public.calendar_provider, 1) $$,
  'CA-1: an event exactly at p_from is in the window'
);
select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-02-01 00:00:00.000001+01') $$,
  $$ values ('google'::public.calendar_provider, 4) $$,
  'CA-1: an event exactly at p_to is out; one microsecond later it is in'
);
select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01') $$,
  $$ values ('google'::public.calendar_provider, 5) $$,
  'CA-3: without p_to every imported event from p_from on, as before'
);
select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', null) $$,
  $$ select * from public.count_imported_events(p_from => '2027-01-04 00:00+01') $$,
  'CA-3: p_to null is the same as no p_to (named argument, as the page calls it)'
);
select throws_ok(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-01-04 00:00+01') $$,
  '22023', 'invalid instant',
  'CA-2: p_to equal to p_from'
);
select throws_ok(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-01-03 00:00+01') $$,
  '22023', 'invalid instant',
  'CA-2: p_to before p_from'
);
select throws_ok(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', 'infinity') $$,
  '22023', 'invalid instant',
  'CA-2: p_to infinite'
);
select throws_ok(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '-infinity') $$,
  '22023', 'invalid instant',
  'CA-2: p_to minus infinite'
);
select throws_ok(
  $$ select * from public.count_imported_events(null, '2027-02-01 00:00+01') $$,
  '22023', 'invalid instant',
  'p_from is still required, also with p_to'
);
select throws_ok(
  $$ select * from public.count_imported_events('infinity') $$,
  '22023', 'invalid instant',
  'CA-3: p_from infinite is refused, as before'
);

-- ---------------------------------------------------------------------------
-- Isolation (CA-4): each adult counts only their own events
-- ---------------------------------------------------------------------------
-- Giulia: same household as Paolo, her own account only.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-02-01 00:00+01') $$,
  $$ values ('google'::public.calendar_provider, 2) $$,
  'CA-4: Giulia counts her two events of the window, none of Paolo (same household)'
);
select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01') $$,
  $$ values ('google'::public.calendar_provider, 3) $$,
  'CA-4: Giulia without p_to: her three events, none of Paolo'
);

-- Marco: other household.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-02-01 00:00+01') $$,
  $$ values ('outlook'::public.calendar_provider, 1) $$,
  'CA-4: Marco counts his one event of the window, nothing of Casa Bianchi'
);
select results_eq(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01') $$,
  $$ values ('outlook'::public.calendar_provider, 2) $$,
  'CA-4: Marco without p_to: his two events, nothing of Casa Bianchi'
);

-- Paolo again, after the others: still only his own.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select * from public.count_imported_events('2027-01-01 00:00+01', '2027-12-31 00:00+01') $$,
  $$ values ('google'::public.calendar_provider, 6) $$,
  'CA-4: Paolo on a wide window: his six events, none of Giulia nor of Marco'
);

-- Chiara: no household.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-02-01 00:00+01') $$,
  'Chiara (no household) counts nothing, also with a window'
);

-- A session without a user.
set local request.jwt.claims to '{"role":"authenticated"}';
select throws_ok(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-02-01 00:00+01') $$,
  '42501', null,
  'without a user in the session: 42501'
);

-- ---------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01', '2027-02-01 00:00+01') $$,
  '42501', null,
  'anon cannot count, with a window'
);
select throws_ok(
  $$ select * from public.count_imported_events('2027-01-04 00:00+01') $$,
  '42501', null,
  'anon cannot count, without p_to'
);

select * from finish();
rollback;
