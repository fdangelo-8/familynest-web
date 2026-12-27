-- The list of the files to remove with a cursor (issue #846, part 1, CA-1 – CA-9):
-- public.list_document_files_to_remove(p_limit integer, p_after text default null).
-- A «file without a row» is a row of storage.objects in the bucket «documents» without a row
-- in public.documents, written here as Supabase Storage writes it; no real file.
-- Seed ids: Casa D'Angelo 1111… (SEED_HOME_A): Marco (aaaaaaaa…01, member a1…01).
-- Casa Bianchi 2222… (SEED_HOME_B): Giulia (bbbbbbbb…01, member b1…01).
-- The instants are relative to now() (LEZIONI). Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;

select plan(25);

-- ===========================================================================
-- CA-1, CA-2: the function and its privileges
-- ===========================================================================
select has_function(
  'public', 'list_document_files_to_remove', array['integer', 'text'],
  'CA-1: list_document_files_to_remove(integer, text) exists'
);
select hasnt_function(
  'public', 'list_document_files_to_remove', array['integer'],
  'CA-1: list_document_files_to_remove(integer) no longer exists'
);
select ok(
  has_function_privilege('service_role', 'public.list_document_files_to_remove(integer, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.list_document_files_to_remove(integer, text)', 'execute')
  and not has_function_privilege('anon', 'public.list_document_files_to_remove(integer, text)', 'execute')
  and not has_function_privilege('public', 'public.list_document_files_to_remove(integer, text)', 'execute'),
  'CA-2: only service_role executes it, not anon, authenticated or public'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p
   where p.oid = 'public.list_document_files_to_remove(integer, text)'::regprocedure),
  'CA-2: security definer with an empty search_path'
);

-- ===========================================================================
-- CA-9: a bucket without files without a row
-- ===========================================================================
-- Start from an empty bucket, whatever the local database holds (as the owner, as the
-- Storage API removes files).
set local storage.allow_delete_query to 'true';
delete from storage.objects o where o.bucket_id = 'documents';
set local storage.allow_delete_query to 'false';

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select lives_ok(
  $$ select * from public.list_document_files_to_remove(100) $$,
  'CA-9: an empty bucket gives no error'
);
select is_empty(
  $$ select * from public.list_document_files_to_remove(100) $$,
  'CA-9: an empty bucket gives 0 rows'
);
reset role;

-- ===========================================================================
-- Fixtures (as the owner). Three files without a row in Casa D'Angelo, a…, b…, c…, created
-- in reverse order of name (c… the oldest, CA-6). Two files with a row: one in Casa
-- D'Angelo between b… and c…, one in Casa Bianchi before all of them (CA-3, CA-8).
-- ===========================================================================
select set_config('test.pa', '11111111-1111-4111-8111-111111111111/a8460000-0000-4000-8000-000000000001', true);
select set_config('test.pb', '11111111-1111-4111-8111-111111111111/b8460000-0000-4000-8000-000000000002', true);
select set_config('test.pc', '11111111-1111-4111-8111-111111111111/c8460000-0000-4000-8000-000000000003', true);

insert into public.documents (id, household_id, title, topic, created_by_member_id, status, mime_type, size_bytes)
values
  ('b9460000-0000-4000-8000-0000000000d1', '11111111-1111-4111-8111-111111111111', 'Polizza', 'home',
   'a1000000-0000-4000-8000-000000000001', 'ready', 'application/pdf', 1000),
  ('08460000-0000-4000-8000-0000000000d2', '22222222-2222-4222-8222-222222222222', 'Bolletta', 'bills',
   'b1000000-0000-4000-8000-000000000001', 'ready', 'application/pdf', 1000);

insert into storage.objects (bucket_id, name, metadata, created_at)
values
  ('documents', current_setting('test.pc'), '{"size": 1000, "mimetype": "application/pdf"}', now() - interval '3 days'),
  ('documents', current_setting('test.pb'), '{"size": 1000, "mimetype": "application/pdf"}', now() - interval '2 days'),
  ('documents', current_setting('test.pa'), '{"size": 1000, "mimetype": "application/pdf"}', now() - interval '1 day'),
  ('documents', '11111111-1111-4111-8111-111111111111/b9460000-0000-4000-8000-0000000000d1',
   '{"size": 1000, "mimetype": "application/pdf"}', now() - interval '4 days'),
  ('documents', '22222222-2222-4222-8222-222222222222/08460000-0000-4000-8000-0000000000d2',
   '{"size": 1000, "mimetype": "application/pdf"}', now() - interval '4 days');

select ok(
  (select o.created_at from storage.objects o where o.bucket_id = 'documents' and o.name = current_setting('test.pc'))
  < (select o.created_at from storage.objects o where o.bucket_id = 'documents' and o.name = current_setting('test.pb'))
  and (select o.created_at from storage.objects o where o.bucket_id = 'documents' and o.name = current_setting('test.pb'))
  < (select o.created_at from storage.objects o where o.bucket_id = 'documents' and o.name = current_setting('test.pa')),
  'CA-6: the fixtures are older in reverse order of name (c… the oldest)'
);

-- ===========================================================================
-- CA-3 – CA-6: the order by name and the cursor (service_role, as the server)
-- ===========================================================================
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';

select results_eq(
  $$ select f.object_path from public.list_document_files_to_remove(100) f $$,
  format($$ values (%L::text), (%L::text), (%L::text) $$,
         current_setting('test.pa'), current_setting('test.pb'), current_setting('test.pc')),
  'CA-3, CA-6: exactly the three files without a row, by name (a…, b…, c…), not by age'
);
select results_eq(
  $$ select f.object_path from public.list_document_files_to_remove(100, null) f $$,
  format($$ values (%L::text), (%L::text), (%L::text) $$,
         current_setting('test.pa'), current_setting('test.pb'), current_setting('test.pc')),
  'a null p_after starts from the beginning'
);
select results_eq(
  $$ select f.object_path from public.list_document_files_to_remove(2) f $$,
  format($$ values (%L::text), (%L::text) $$, current_setting('test.pa'), current_setting('test.pb')),
  'CA-4: with p_limit 2, a… and b…'
);
select results_eq(
  format($$ select f.object_path from public.list_document_files_to_remove(100, %L) f $$, current_setting('test.pb')),
  format($$ values (%L::text) $$, current_setting('test.pc')),
  'CA-4: after b…, only c… (the file with a row between them is skipped)'
);
select results_eq(
  format($$ select f.object_path from public.list_document_files_to_remove(1, %L) f $$, current_setting('test.pa')),
  format($$ values (%L::text) $$, current_setting('test.pb')),
  'after a… with p_limit 1, only b…'
);
select is_empty(
  format($$ select * from public.list_document_files_to_remove(100, %L) $$, current_setting('test.pc')),
  'CA-5: after the last name (c…), 0 rows'
);
select is_empty(
  $$ select * from public.list_document_files_to_remove(100, 'z') $$,
  'CA-5: after a value greater than every name, 0 rows'
);
select is_empty(
  $$ select 1 from public.list_document_files_to_remove(100) f
     where f.object_path in (select d.object_path from public.documents d) $$,
  'CA-8: a file with a row in documents, of any household, is never in the list'
);

-- ===========================================================================
-- CA-7: errors
-- ===========================================================================
select throws_ok(
  $$ select * from public.list_document_files_to_remove(0) $$,
  '22023', 'the limit is from 1 to 100', 'CA-7: p_limit 0 gives 22023'
);
select throws_ok(
  $$ select * from public.list_document_files_to_remove(101, null) $$,
  '22023', 'the limit is from 1 to 100', 'CA-7: p_limit 101 gives 22023'
);
select throws_ok(
  $$ select * from public.list_document_files_to_remove(null) $$,
  '22023', 'the limit is from 1 to 100', 'CA-7: a null p_limit gives 22023'
);
select set_config('request.method', 'GET', true);
select throws_ok(
  $$ select * from public.list_document_files_to_remove(100) $$,
  'P0001', 'use POST', 'CA-7: GET gives P0001'
);
select set_config('request.method', 'PATCH', true);
select throws_ok(
  $$ select * from public.list_document_files_to_remove(100, null) $$,
  'P0001', 'use POST', 'any method other than POST gives P0001'
);
select set_config('request.method', 'POST', true);
select is(
  (select count(*)::integer from public.list_document_files_to_remove(100)),
  3, 'POST gives the list'
);

-- ===========================================================================
-- CA-8: nobody but service_role
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select * from public.list_document_files_to_remove(100) $$,
  '42501', null, 'CA-8: an adult of SEED_HOME_A gets 42501 and no path'
);
select throws_ok(
  format($$ select * from public.list_document_files_to_remove(100, %L) $$, current_setting('test.pa')),
  '42501', null, 'CA-8: also with a cursor'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select * from public.list_document_files_to_remove(100) $$,
  '42501', null, 'CA-8: an adult of SEED_HOME_B gets 42501 and no path'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select * from public.list_document_files_to_remove(100) $$,
  '42501', null, 'CA-8: anon gets 42501 and no path'
);
reset role;

select * from finish();
rollback;
