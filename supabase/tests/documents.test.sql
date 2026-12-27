-- «Documenti» (issue #527, DB-17, plan #501; page B17 #380): documents, the private bucket
-- «documents» and its policies, start_document_upload(), finish_document_upload(),
-- update_document(), get_document_space(), list_document_files_to_remove(),
-- run_documents_job(), the member that leaves and the household deleted.
-- Seed ids: Casa D'Angelo 1111…: Marco (aaaaaaaa…01, member a1…01), deadline a5…01.
-- Casa Bianchi 2222…: Giulia (bbbbbbbb…01, member b1…01), Paolo (bbbbbbbb…02, member b1…02),
-- deadline for the adults b5…01 (Giulia), «Solo io» deadline b5…02 (Paolo).
-- Chiara (cccccccc…01) has no household.
-- Files are rows of storage.objects written as Supabase Storage writes them (metadata size and
-- mimetype); no real file. The instants are relative to now() (LEZIONI).
begin;
create extension if not exists pgtap with schema extensions;

select plan(160);

-- The error of a statement as the caller receives it (code, message, detail, hint).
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

-- ===========================================================================
-- Schema, bucket and privileges
-- ===========================================================================
select columns_are(
  'public', 'documents',
  array['id', 'household_id', 'title', 'topic', 'is_private', 'created_by_member_id', 'deadline_id', 'status',
        'mime_type', 'size_bytes', 'page_count', 'object_path', 'created_at', 'updated_at'],
  'documents keeps only name, topic, «Solo io», author, deadline, state and the facts of the file'
);
select enum_has_labels(
  'public', 'document_topic', array['home', 'car', 'school', 'pets', 'warranties', 'bills'],
  'the six topics of the design, none about identity or health'
);
select enum_has_labels('public', 'document_status', array['uploading', 'ready'], 'document_status labels');
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.documents'::regclass)
  and (select c.relrowsecurity from pg_class c where c.oid = 'private.document_requests'::regclass),
  'RLS is enabled on documents and private.document_requests'
);
select results_eq(
  $$ select b.public, b.file_size_limit, b.allowed_mime_types from storage.buckets b where b.id = 'documents' $$,
  $$ values (false, 20971520::bigint, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']) $$,
  'the bucket documents is private, 20 MiB per file, PDF and images only'
);
select ok(
  not has_table_privilege('anon', 'public.documents', 'select')
  and not has_table_privilege('anon', 'public.documents', 'insert')
  and not has_table_privilege('anon', 'public.documents', 'update')
  and not has_table_privilege('anon', 'public.documents', 'delete'),
  'anon has no privilege on documents'
);
select ok(
  has_table_privilege('authenticated', 'public.documents', 'select')
  and has_table_privilege('authenticated', 'public.documents', 'delete')
  and not has_table_privilege('authenticated', 'public.documents', 'insert')
  and not has_any_column_privilege('authenticated', 'public.documents', 'update'),
  'the app reads and deletes documents; it never inserts or updates them directly'
);
select ok(
  has_table_privilege('service_role', 'public.documents', 'select, insert, update, delete'),
  'service_role keeps its privileges on documents (server and fixtures)'
);
select ok(
  not has_table_privilege('anon', 'private.document_requests', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'private.document_requests', 'select, insert, update, delete')
  and not has_table_privilege('service_role', 'private.document_requests', 'select, insert, update, delete'),
  'no API role reaches private.document_requests'
);
select ok(
  has_function_privilege('authenticated', 'public.start_document_upload(text, public.document_topic, boolean, uuid, text, bigint, smallint, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.finish_document_upload(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.update_document(uuid, text, public.document_topic, boolean, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.get_document_space()', 'execute'),
  'the four RPC of the page are for authenticated'
);
select ok(
  not has_function_privilege('anon', 'public.start_document_upload(text, public.document_topic, boolean, uuid, text, bigint, smallint, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.finish_document_upload(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.update_document(uuid, text, public.document_topic, boolean, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.get_document_space()', 'execute')
  and not has_function_privilege('service_role', 'public.start_document_upload(text, public.document_topic, boolean, uuid, text, bigint, smallint, uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.finish_document_upload(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.update_document(uuid, text, public.document_topic, boolean, uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.get_document_space()', 'execute'),
  'neither anon nor service_role executes the RPC of the page'
);
select ok(
  has_function_privilege('service_role', 'public.list_document_files_to_remove(integer, text)', 'execute')
  and has_function_privilege('service_role', 'public.run_documents_job(uuid, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.list_document_files_to_remove(integer, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.run_documents_job(uuid, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.list_document_files_to_remove(integer, text)', 'execute')
  and not has_function_privilege('anon', 'public.run_documents_job(uuid, timestamptz)', 'execute'),
  'the RPC of the server and of the job are for service_role only'
);
select ok(
  not has_function_privilege('authenticated', 'private.document_space_used(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.document_quota_bytes(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.purge_document_uploads(timestamptz, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.run_scheduled_documents_jobs(timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.purge_document_uploads(timestamptz, uuid)', 'execute'),
  'the helpers and the job are for the owner only'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'public.start_document_upload(text, public.document_topic, boolean, uuid, text, bigint, smallint, uuid)'::regprocedure,
     'public.finish_document_upload(uuid)'::regprocedure,
     'public.update_document(uuid, text, public.document_topic, boolean, uuid)'::regprocedure,
     'public.get_document_space()'::regprocedure,
     'public.list_document_files_to_remove(integer, text)'::regprocedure,
     'public.run_documents_job(uuid, timestamptz)'::regprocedure
   )),
  'the RPC are security definer with an empty search_path'
);
select results_eq(
  $$ select j.schedule, j.command from cron.job j where j.jobname = 'documents-jobs' $$,
  $$ values ('*/15 * * * *'::text, 'select private.run_scheduled_documents_jobs(now());'::text) $$,
  'the job of the expired uploads runs every 15 minutes'
);

-- ===========================================================================
-- Starting an upload (Giulia, Casa Bianchi)
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select set_config('request.method', 'GET', true);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', false, null, 'application/pdf', 1000, null,
                                                 'c5270000-0000-4000-8000-0000000000ff') $$,
  'P0001', 'use POST', 'start_document_upload: GET is refused before anything is read'
);
select set_config('request.method', 'PATCH', true);
select throws_ok(
  $$ select public.finish_document_upload('c5270000-0000-4000-8000-0000000000ff') $$,
  'P0001', 'use POST', 'finish_document_upload: any method other than POST is refused'
);
select throws_ok(
  $$ select public.update_document('c5270000-0000-4000-8000-0000000000ff', 'x', 'home', false, null) $$,
  'P0001', 'use POST', 'update_document: any method other than POST is refused'
);
select set_config('request.method', 'POST', true);

select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', false, null, 'application/pdf', 1000, null, null) $$,
  '22023', null, 'a request id is required'
);
select throws_ok(
  $$ select * from public.start_document_upload('   ', 'home', false, null, 'application/pdf', 1000, null,
                                                 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid name', 'an empty name is refused'
);
select throws_ok(
  format($$ select * from public.start_document_upload(%L, 'home', false, null, 'application/pdf', 1000, null,
                                                       'c5270000-0000-4000-8000-0000000000f1') $$, repeat('a', 81)),
  '22023', 'invalid name', 'a name of 81 characters is refused'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', null, false, null, 'application/pdf', 1000, null,
                                                 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', null, 'a topic is required'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', null, null, 'application/pdf', 1000, null,
                                                 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', null, '«Solo io» must be said'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', false, null, 'text/plain', 1000, null,
                                                 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', 'only PDF or images', 'only PDF or images'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', false, null, 'application/pdf', 0, null,
                                                 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', 'the file is too big', 'an empty file is refused'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', false, null, 'application/pdf', 20971521, null,
                                                 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', 'the file is too big', 'a file over 20 MiB is refused'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', false, null, 'application/pdf', 1000, 0::smallint,
                                                 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', null, '0 pages is refused'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', false, 'a5000000-0000-4000-8000-000000000001',
                                                 'application/pdf', 1000, null, 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid deadline', 'a deadline of another household is refused'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', true, 'b5000000-0000-4000-8000-000000000002',
                                                 'application/pdf', 1000, null, 'c5270000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid deadline', 'a «Solo io» deadline of another adult is refused, even for a «Solo io» document'
);
select is_empty(
  $$ select 1 from public.documents $$,
  'nothing was written by the refused calls'
);

select lives_ok(
  $$ select set_config('test.doc1', s.document_id::text, true)
     from public.start_document_upload('  Polizza   casa 2026 ', 'home', false, 'b5000000-0000-4000-8000-000000000001',
                                       'application/pdf', 2202010, 6::smallint, 'c5270000-0000-4000-8000-000000000001') s $$,
  'Giulia starts the upload of «Polizza casa 2026» linked to «Revisione della caldaia»'
);
select results_eq(
  $$ select s.document_id, s.object_path
     from public.start_document_upload('Polizza casa 2026', 'home', false, 'b5000000-0000-4000-8000-000000000001',
                                       'application/pdf', 2202010, 6::smallint, 'c5270000-0000-4000-8000-000000000001') s $$,
  format($$ values (%L::uuid, %L::text) $$, current_setting('test.doc1'),
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  'the same request again gives the same document and its path <household>/<id>'
);
select results_eq(
  $$ select d.title, d.topic::text, d.is_private, d.created_by_member_id, d.status::text, d.size_bytes, d.page_count
     from public.documents d $$,
  $$ values ('Polizza casa 2026'::text, 'home'::text, false, 'b1000000-0000-4000-8000-000000000001'::uuid,
             'uploading'::text, 2202010::bigint, 6::smallint) $$,
  'one row only, name normalised, author set by the database, still uploading'
);

-- The file is not there yet.
select throws_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc1')),
  '22023', 'the file is missing', 'finish without the file gives 22023'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, metadata)
     values ('documents', '22222222-2222-4222-8222-222222222222/c5270000-0000-4000-8000-00000000abcd',
             '{"size": 1000, "mimetype": "application/pdf"}') $$,
  '42501', null, 'a path without a document is refused'
);
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 2202010, "mimetype": "application/pdf"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1') || '.pdf'),
  '42501', null, 'any name other than the exact path is refused'
);

-- Paolo, the other adult of Casa Bianchi, while Giulia uploads.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  format('select 1 from public.documents d where d.id = %L', current_setting('test.doc1')),
  'the other adult does not see an upload in progress'
);
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 2202010, "mimetype": "application/pdf"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  '42501', null, 'the other adult cannot upload the file of Giulia'
);
select throws_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc1')),
  '42501', null, 'nor finish her upload'
);

-- Marco, Casa D'Angelo.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 2202010, "mimetype": "application/pdf"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  '42501', null, 'another household cannot upload in the path of Casa Bianchi'
);
select throws_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc1')),
  '42501', null, 'nor finish the upload'
);

-- Giulia uploads the file and finishes.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 2202010, "mimetype": "application/pdf"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  'Giulia uploads the file at the path of the document'
);
select is_empty(
  format($$ select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = %L $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  'before finish nobody downloads it, not even the author'
);
select lives_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc1')),
  'finish: the file is there with the declared size and type'
);
select is(
  (select d.status::text from public.documents d where d.id = current_setting('test.doc1')::uuid),
  'ready', 'the document is ready'
);
select lives_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc1')),
  'finish again changes nothing (a retry)'
);
select isnt_empty(
  format($$ select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = %L $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  'the author downloads the ready file'
);
select is_empty(
  format($$ with u as (update storage.objects set metadata = '{}' where bucket_id = 'documents' and name = %L returning 1)
            select * from u $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  'nobody overwrites a file once sent (no update policy)'
);
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 2202010, "mimetype": "application/pdf"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  '42501', null, 'nor uploads it again once ready'
);

-- A file that does not match what was declared.
select lives_ok(
  $$ select set_config('test.doc2', s.document_id::text, true)
     from public.start_document_upload('Garanzia lavatrice', 'warranties', false, null, 'image/jpeg', 1000, 1::smallint,
                                       'c5270000-0000-4000-8000-000000000002') s $$,
  'Giulia starts a second upload (1000 bytes, JPEG)'
);
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 1001, "mimetype": "image/jpeg"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc2')),
  'the file sent is bigger than declared'
);
select throws_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc2')),
  '22023', 'the file does not match', 'finish refuses a file bigger than declared (the space was reserved for 1000 bytes)'
);
select lives_ok(
  $$ select set_config('test.doc3', s.document_id::text, true)
     from public.start_document_upload('Bolletta', 'bills', false, null, 'image/jpeg', 1000, null,
                                       'c5270000-0000-4000-8000-000000000003') s $$,
  'a third upload (1000 bytes, JPEG)'
);
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 1000, "mimetype": "image/png"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc3')),
  'the file sent is a PNG'
);
select throws_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc3')),
  '22023', 'the file does not match', 'finish refuses a type other than declared'
);
select is(
  (select count(*)::integer from public.documents d where d.status = 'uploading'),
  2, 'both stay uploading, visible only to their author'
);

-- ===========================================================================
-- The other adult of the household (Paolo)
-- ===========================================================================
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select d.id from public.documents d $$,
  format($$ values (%L::uuid) $$, current_setting('test.doc1')),
  'Paolo sees the ready document for the adults, not the uploads of Giulia'
);
select isnt_empty(
  format($$ select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = %L $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  'Paolo downloads its file'
);
select is_empty(
  $$ select 1 from storage.objects o where o.bucket_id = 'documents'
       and o.name <> '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1') $$,
  'and no other file of the bucket'
);
select throws_ok(
  $$ insert into public.documents (household_id, title, topic, mime_type, size_bytes, status)
     values ('22222222-2222-4222-8222-222222222222', 'Diretto', 'home', 'application/pdf', 1, 'ready') $$,
  '42501', null, 'no direct insert into documents'
);
select throws_ok(
  $$ update public.documents set size_bytes = 1 $$,
  '42501', null, 'no direct update of documents (the size never shrinks)'
);
set local storage.allow_delete_query to 'true';
select is_empty(
  format($$ with d as (delete from storage.objects where bucket_id = 'documents' and name = %L returning 1)
            select * from d $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  'nobody deletes a file from the app (no delete policy)'
);
set local storage.allow_delete_query to 'false';

select lives_ok(
  format($$ select public.update_document(%L, '  Polizza casa  2027', 'home', false, 'b5000000-0000-4000-8000-000000000001') $$,
         current_setting('test.doc1')),
  '«Rinomina»: the other adult renames a document for the adults'
);
select is(
  (select d.title from public.documents d where d.id = current_setting('test.doc1')::uuid),
  'Polizza casa 2027', 'the name is saved normalised'
);
select throws_ok(
  format($$ select public.update_document(%L, 'Polizza casa 2027', 'home', true, null) $$, current_setting('test.doc1')),
  '42501', null, 'only the author makes a document «Solo io»'
);
select throws_ok(
  format($$ select public.update_document(%L, 'Polizza casa 2027', 'home', false, 'b5000000-0000-4000-8000-000000000002') $$,
         current_setting('test.doc1')),
  '22023', 'invalid deadline', 'a document for the adults cannot link a «Solo io» deadline'
);
select throws_ok(
  format($$ select public.update_document(%L, '', 'home', false, null) $$, current_setting('test.doc1')),
  '22023', 'invalid name', 'an empty name is refused'
);
select throws_ok(
  format($$ select public.update_document(%L, 'Garanzia', 'warranties', false, null) $$, current_setting('test.doc2')),
  '42501', null, 'an upload of somebody else cannot be changed'
);
select throws_ok(
  $$ select * from public.start_document_upload('Polizza', 'home', false, 'b5000000-0000-4000-8000-000000000002',
                                                 'application/pdf', 1000, null, 'c5270000-0000-4000-8000-0000000000f2') $$,
  '22023', 'invalid deadline', 'Paolo cannot link his «Solo io» deadline to a document for the adults'
);

-- Paolo: one document «Solo io» with his «Solo io» deadline, one for the adults.
select lives_ok(
  $$ select set_config('test.doc5', s.document_id::text, true)
     from public.start_document_upload('Passaporto rinnovo, ricevuta', 'home', true, 'b5000000-0000-4000-8000-000000000002',
                                       'application/pdf', 3000, 1::smallint, 'c5270000-0000-4000-8000-000000000005') s $$,
  'a «Solo io» document can link the «Solo io» deadline of its author'
);
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 3000, "mimetype": "application/pdf"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc5')),
  'Paolo uploads it'
);
select lives_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc5')),
  'and finishes'
);
select lives_ok(
  $$ select set_config('test.doc7', s.document_id::text, true)
     from public.start_document_upload('Libretto della caldaia', 'home', false, null,
                                       'application/pdf', 4000, 14::smallint, 'c5270000-0000-4000-8000-000000000007') s $$,
  'Paolo starts a document for the adults'
);
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 4000, "mimetype": "application/pdf"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc7')),
  'uploads it'
);
select lives_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc7')),
  'and finishes'
);

-- Giulia does not see the «Solo io» document of Paolo.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  format('select 1 from public.documents d where d.id = %L', current_setting('test.doc5')),
  '«Solo io»: the other adult does not see the row'
);
select is_empty(
  format($$ select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = %L $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc5')),
  '«Solo io»: nor downloads the file'
);
select is_empty(
  format($$ with d as (delete from public.documents where id = %L returning 1) select * from d $$, current_setting('test.doc5')),
  '«Solo io»: nor deletes it (0 rows)'
);
select throws_ok(
  format($$ select public.update_document(%L, 'x', 'home', true, null) $$, current_setting('test.doc5')),
  '42501', null, '«Solo io»: nor changes it'
);
select isnt_empty(
  format('select 1 from public.documents d where d.id = %L', current_setting('test.doc7')),
  'Giulia sees the document for the adults of Paolo'
);

-- Giulia makes her document «Solo io» and back.
select lives_ok(
  format($$ select public.update_document(%L, 'Polizza casa 2027', 'home', true, null) $$, current_setting('test.doc1')),
  'the author makes her document «Solo io»'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  format('select 1 from public.documents d where d.id = %L', current_setting('test.doc1')),
  'Paolo no longer sees it'
);
select is_empty(
  format($$ select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = %L $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc1')),
  'nor its file'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  format($$ select public.update_document(%L, 'Polizza casa 2027', 'home', false, 'b5000000-0000-4000-8000-000000000001') $$,
         current_setting('test.doc1')),
  'and back to «Gli adulti», with the deadline for the adults'
);

-- ===========================================================================
-- A linked deadline that later becomes «Solo io»
-- ===========================================================================
reset role;
-- Fixtures as the owner: a «Solo io» document of Giulia and one of Paolo, both linked to the
-- deadline for the adults of Giulia (b5…01), as doc1.
insert into public.documents (id, household_id, title, topic, is_private, created_by_member_id, deadline_id, status,
                              mime_type, size_bytes)
values
  ('c5270000-0000-4000-8000-0000000000e1', '22222222-2222-4222-8222-222222222222', 'Ricevuta caldaia', 'home', true,
   'b1000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001', 'ready', 'application/pdf', 1),
  ('c5270000-0000-4000-8000-0000000000e2', '22222222-2222-4222-8222-222222222222', 'Preventivo caldaia', 'home', true,
   'b1000000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-000000000001', 'ready', 'application/pdf', 1);

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.update_deadline(
       p_deadline_id => 'b5000000-0000-4000-8000-000000000001',
       p_title => 'Revisione della caldaia',
       p_due_date => (now() at time zone 'Europe/Rome')::date + 20,
       p_assignee_member_ids => array[]::uuid[],
       p_note => null,
       p_for_member_id => null,
       p_is_private => true,
       p_reminder_days => array[7]::smallint[]) $$,
  'Giulia makes her deadline «Solo io»: the documents linked to it never block the change'
);
reset role;
select results_eq(
  $$ select d.id, d.deadline_id from public.documents d
     where d.id in (current_setting('test.doc1')::uuid, 'c5270000-0000-4000-8000-0000000000e1',
                    'c5270000-0000-4000-8000-0000000000e2')
     order by d.id $$,
  format($$ values ('c5270000-0000-4000-8000-0000000000e1'::uuid, 'b5000000-0000-4000-8000-000000000001'::uuid),
                   ('c5270000-0000-4000-8000-0000000000e2'::uuid, null::uuid),
                   (%L::uuid, null::uuid)
            order by 1 $$, current_setting('test.doc1')),
  'the link stays only on the «Solo io» document of the author; the document for the adults and the «Solo io» of Paolo lose it'
);
select is(
  (select d.is_private from public.deadlines d where d.id = 'b5000000-0000-4000-8000-000000000001'),
  true, 'the deadline is «Solo io»'
);

-- ===========================================================================
-- Another household (Marco, Casa D'Angelo): isolation in both directions
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.documents $$, 'Marco sees 0 documents of Casa Bianchi');
select is_empty(
  $$ select 1 from storage.objects o where o.bucket_id = 'documents' $$,
  'Marco downloads no file of Casa Bianchi'
);
select is_empty(
  format($$ with d as (delete from public.documents where id = %L returning 1) select * from d $$, current_setting('test.doc1')),
  'Marco deletes nothing of Casa Bianchi (0 rows)'
);
select throws_ok(
  format($$ select public.update_document(%L, 'Mio', 'home', false, null) $$, current_setting('test.doc1')),
  '42501', null, 'Marco cannot change a document of Casa Bianchi'
);
select results_eq(
  $$ select s.used_bytes from public.get_document_space() s $$,
  $$ values (0::bigint) $$,
  'the space of Casa D''Angelo does not count the documents of Casa Bianchi'
);
select lives_ok(
  $$ select set_config('test.docA', s.document_id::text, true)
     from public.start_document_upload('Assicurazione dell''auto', 'car', false, 'a5000000-0000-4000-8000-000000000001',
                                       'application/pdf', 5000, 6::smallint, 'c5270000-0000-4000-8000-00000000000a') s $$,
  'Marco starts an upload in his household, linked to his deadline'
);
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 5000, "mimetype": "application/pdf"}') $$,
         '11111111-1111-4111-8111-111111111111/' || current_setting('test.docA')),
  'and uploads its file'
);
select lives_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.docA')),
  'and finishes'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  format('select 1 from public.documents d where d.id = %L', current_setting('test.docA')),
  'Giulia sees 0 documents of Casa D''Angelo'
);
select is_empty(
  format($$ select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = %L $$,
         '11111111-1111-4111-8111-111111111111/' || current_setting('test.docA')),
  'nor downloads its file'
);
select is_empty(
  format($$ with d as (delete from public.documents where id = %L returning 1) select * from d $$, current_setting('test.docA')),
  'nor deletes it (0 rows)'
);
select throws_ok(
  format($$ select public.update_document(%L, 'Mio', 'car', false, null) $$, current_setting('test.docA')),
  '42501', null, 'nor changes it'
);
select throws_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.docA')),
  '42501', null, 'nor calls finish on it'
);

-- ===========================================================================
-- The space of the household (200 MB) and FN020
-- ===========================================================================
reset role;
-- Fixture as the owner: documents of Casa Bianchi up to 1000 bytes from the limit.
insert into public.documents (household_id, title, topic, created_by_member_id, status, mime_type, size_bytes)
select '22222222-2222-4222-8222-222222222222', 'Archivio', 'home', 'b1000000-0000-4000-8000-000000000001', 'ready',
       'application/pdf', least(20971520, r.rest - (g.n - 1) * 20971520)
from (
  select 209715200 - 1000 - private.document_space_used('22222222-2222-4222-8222-222222222222') as rest
) r
cross join lateral generate_series(1, ceil(r.rest / 20971520.0)::integer) as g (n);

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.used_bytes, s.quota_bytes, s.max_file_bytes from public.get_document_space() s $$,
  $$ values (209714200::bigint, 209715200::bigint, 20971520::bigint) $$,
  'the space counts every document of the household, «Solo io» of the others and uploads in progress included'
);
select throws_ok(
  $$ select * from public.start_document_upload('Troppo', 'home', false, null, 'application/pdf', 1001, null,
                                                 'c5270000-0000-4000-8000-000000000020') $$,
  'FN020', 'document space full', 'FN020: one byte too many'
);
select is(
  pg_temp.error_of(
    $$ select * from public.start_document_upload('Troppo', 'home', false, null, 'application/pdf', 1001, null,
                                                   'c5270000-0000-4000-8000-000000000020') $$
  ) - 'state' - 'message',
  '{"detail": "", "hint": ""}'::jsonb,
  'FN020 carries no detail and no hint'
);
select lives_ok(
  $$ select set_config('test.doc8', s.document_id::text, true)
     from public.start_document_upload('Giusto', 'home', false, null, 'application/pdf', 1000, null,
                                       'c5270000-0000-4000-8000-000000000008') s $$,
  'a file that fills the space exactly is accepted'
);
select results_eq(
  $$ select s.document_id from public.start_document_upload('Giusto', 'home', false, null, 'application/pdf', 1000, null,
                                                            'c5270000-0000-4000-8000-000000000008') s $$,
  format($$ values (%L::uuid) $$, current_setting('test.doc8')),
  'with the space full, a retry of a request already done gives its document (before the check of the space)'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select * from public.start_document_upload('Uno', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-000000000021') $$,
  'FN020', 'document space full', 'the upload in progress of Giulia already counts for Paolo'
);
select throws_ok(
  $$ select * from public.start_document_upload('Uno', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-000000000008') $$,
  'FN020', 'document space full', 'a request id of another adult is not a retry for Paolo'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select * from public.start_document_upload('Libretto', 'car', false, null, 'application/pdf', 20971520, null,
                                                 'c5270000-0000-4000-8000-00000000000b') $$,
  'a full Casa Bianchi does not limit Casa D''Angelo'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  format($$ with d as (delete from public.documents where id = %L returning 1) select count(*)::integer from d $$,
         current_setting('test.doc8')),
  $$ values (1) $$,
  'the author deletes her upload in progress («Annulla»)'
);
select lives_ok(
  $$ select set_config('test.doc9', s.document_id::text, true)
     from public.start_document_upload('Uno', 'home', false, null, 'application/pdf', 1, null,
                                       'c5270000-0000-4000-8000-000000000022') s $$,
  'its bytes are free again'
);

-- ===========================================================================
-- The hour of the upload and the job
-- ===========================================================================
reset role;
update public.documents
set created_at = now() - interval '61 minutes'
where id in (current_setting('test.doc2')::uuid, current_setting('test.doc3')::uuid, current_setting('test.docA')::uuid)
   or (household_id = '11111111-1111-4111-8111-111111111111' and status = 'uploading');

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.doc2')),
  '22023', 'the upload expired', 'after one hour finish is refused'
);
select lives_ok(
  $$ select set_config('test.doc10', s.document_id::text, true)
     from public.start_document_upload('Tardi', 'home', false, null, 'application/pdf', 1, null,
                                       'c5270000-0000-4000-8000-000000000010') s $$,
  'another upload of Giulia, that will expire before its file is sent'
);
reset role;
update public.documents set created_at = now() - interval '61 minutes' where id = current_setting('test.doc10')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 1, "mimetype": "application/pdf"}') $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc10')),
  '42501', null, 'after one hour the file cannot be uploaded any more'
);
select throws_ok(
  $$ select public.run_documents_job('22222222-2222-4222-8222-222222222222') $$,
  '42501', null, 'authenticated cannot run the job'
);

-- The space counts the files in the bucket, also without their row (review of PR #763).
reset role;
select set_config('test.used', private.document_space_used('22222222-2222-4222-8222-222222222222')::text, true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  format($$ with d as (delete from public.documents where id = %L returning 1) select count(*)::integer from d $$,
         current_setting('test.doc3')),
  $$ values (1) $$,
  '«Annulla»: Giulia cancels an upload whose file is already in the bucket'
);
select results_eq(
  $$ select s.used_bytes from public.get_document_space() s $$,
  format($$ values (%s::bigint) $$, current_setting('test.used')),
  'the cancelled upload still counts with its file until the server removes it'
);

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok(
  $$ select public.run_documents_job('22222222-2222-4222-8222-222222222222', now() + interval '1 hour') $$,
  '22023', null, 'the job refuses an instant in the future'
);
select throws_ok(
  $$ select public.run_documents_job(null) $$,
  '22023', null, 'the job wants the household'
);
select is(
  public.run_documents_job('22222222-2222-4222-8222-222222222222'),
  2, 'the job deletes the two expired uploads of Casa Bianchi'
);
reset role;
select is(
  private.document_space_used('22222222-2222-4222-8222-222222222222'),
  current_setting('test.used')::bigint - 1,
  'the expired upload with a file still counts its file; the one without a file frees its booking (1 byte)'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select s.quota_bytes - s.used_bytes from public.get_document_space() s $$,
  $$ values (999::bigint) $$,
  '999 bytes are free, counting the files without a row (the rows alone would leave 3000)'
);
select throws_ok(
  $$ select * from public.start_document_upload('Mille', 'home', false, null, 'application/pdf', 1000, null,
                                                 'c5270000-0000-4000-8000-000000000030') $$,
  'FN020', 'document space full', 'FN020: the files of the cancelled and of the expired upload still take space'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select results_eq(
  $$ select d.id from public.documents d
     where d.household_id = '22222222-2222-4222-8222-222222222222' and d.status = 'uploading' $$,
  format($$ values (%L::uuid) $$, current_setting('test.doc9')),
  'the recent upload stays'
);
select is(
  (select count(*)::integer from public.documents d
   where d.household_id = '11111111-1111-4111-8111-111111111111' and d.status = 'uploading'),
  1, 'the expired upload of Casa D''Angelo is not touched by the job of Casa Bianchi'
);
select is(
  (select d.status::text from public.documents d where d.id = current_setting('test.docA')::uuid),
  'ready', 'a ready document never expires'
);

-- ===========================================================================
-- Files without a row: the list of the server
-- ===========================================================================
select throws_ok(
  $$ select * from public.list_document_files_to_remove(0) $$,
  '22023', null, 'the limit is from 1 to 100'
);
select results_eq(
  $$ select f.object_path from public.list_document_files_to_remove(100) f order by 1 $$,
  format($$ values (%L::text), (%L::text) order by 1 $$,
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc2'),
         '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc3')),
  'the files of the expired uploads are listed for the server; the files of the documents are not'
);
select lives_ok(
  $$ insert into public.documents (household_id, title, topic, created_by_member_id, status, mime_type, size_bytes)
     values ('11111111-1111-4111-8111-111111111111', 'Fixture', 'home', 'a1000000-0000-4000-8000-000000000001',
             'ready', 'application/pdf', 1) $$,
  'service_role still writes fixtures in documents'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select * from public.list_document_files_to_remove(10) $$,
  '42501', null, 'authenticated cannot read the list of the server'
);
select results_eq(
  format($$ with d as (delete from public.documents where id = %L returning 1) select count(*)::integer from d $$,
         current_setting('test.doc7')),
  $$ values (1) $$,
  '«Elimina il documento»: an adult deletes a document for the adults of another adult'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select ok(
  '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc7')
    in (select f.object_path from public.list_document_files_to_remove(100) f),
  'its file goes to the list of the server'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select * from public.start_document_upload('Mille', 'home', false, null, 'application/pdf', 1000, null,
                                                 'c5270000-0000-4000-8000-000000000030') $$,
  'FN020', 'document space full', 'FN020: the file of the deleted document still takes space'
);

-- The server removes the three files (as the Storage API does: the rows of storage.objects go).
reset role;
set local storage.allow_delete_query to 'true';
delete from storage.objects o
where o.bucket_id = 'documents'
  and o.name in (
    '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc2'),
    '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc3'),
    '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc7')
  );
set local storage.allow_delete_query to 'false';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select * from public.start_document_upload('Mille', 'home', false, null, 'application/pdf', 1000, null,
                                                 'c5270000-0000-4000-8000-000000000030') $$,
  'once the server has removed the files, their space is free again'
);

-- ===========================================================================
-- A member that leaves; the household deleted
-- ===========================================================================
reset role;
-- Fixtures as the owner: a document for the adults and an upload in progress of Paolo.
insert into public.documents (id, household_id, title, topic, created_by_member_id, status, mime_type, size_bytes)
values
  ('c5270000-0000-4000-8000-0000000000d1', '22222222-2222-4222-8222-222222222222', 'Contratto della luce', 'bills',
   'b1000000-0000-4000-8000-000000000002', 'ready', 'application/pdf', 1),
  ('c5270000-0000-4000-8000-0000000000d2', '22222222-2222-4222-8222-222222222222', 'Bollo', 'car',
   'b1000000-0000-4000-8000-000000000002', 'uploading', 'application/pdf', 1);
delete from public.household_members where id = 'b1000000-0000-4000-8000-000000000002';
select is_empty(
  format('select 1 from public.documents d where d.id = %L', current_setting('test.doc5')),
  'the «Solo io» document of the member that leaves is deleted with them'
);
select is_empty(
  $$ select 1 from public.documents d where d.id = 'c5270000-0000-4000-8000-0000000000d2' $$,
  'so is their upload in progress'
);
select results_eq(
  $$ select d.created_by_member_id from public.documents d where d.id = 'c5270000-0000-4000-8000-0000000000d1' $$,
  $$ values (null::uuid) $$,
  'their document for the adults stays for the household, without author'
);
select ok(
  '22222222-2222-4222-8222-222222222222/' || current_setting('test.doc5')
    in (select f.object_path from public.list_document_files_to_remove(100) f),
  'the file of the «Solo io» document goes to the list of the server'
);
delete from public.households where id = '22222222-2222-4222-8222-222222222222';
select is_empty(
  $$ select 1 from public.documents d where d.household_id = '22222222-2222-4222-8222-222222222222' $$,
  'the household deleted takes every document with it'
);
select is(
  (select count(*)::integer from public.list_document_files_to_remove(100) f
   where f.object_path like '22222222-2222-4222-8222-222222222222/%'),
  2, 'every file of the deleted household still in the bucket (2) goes to the list of the server'
);

-- ===========================================================================
-- At most 5 uploads open per adult (FN021, review of PR #763). Marco: his only upload left
-- («Libretto») expired above, so he has none open.
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select set_config('test.u' || g.n, s.document_id::text, true)
     from generate_series(1, 4) as g (n)
     cross join lateral public.start_document_upload(
       'Aperto ' || g.n, 'home', false, null, 'application/pdf', 1, null,
       ('c5270000-0000-4000-8000-0000000001' || lpad(g.n::text, 2, '0'))::uuid) s $$,
  'Marco opens four uploads'
);
select lives_ok(
  $$ select set_config('test.u5', s.document_id::text, true)
     from public.start_document_upload('Aperto 5', 'home', false, null, 'application/pdf', 1, null,
                                       'c5270000-0000-4000-8000-000000000105') s $$,
  'the fifth upload open goes through'
);
select throws_ok(
  $$ select * from public.start_document_upload('Aperto 6', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-000000000106') $$,
  'FN021', 'too many uploads open', 'FN021: the sixth upload open is refused'
);
select is(
  pg_temp.error_of(
    $$ select * from public.start_document_upload('Aperto 6', 'home', false, null, 'application/pdf', 1, null,
                                                   'c5270000-0000-4000-8000-000000000106') $$
  ) - 'state' - 'message',
  '{"detail": "", "hint": ""}'::jsonb,
  'FN021 carries no detail and no hint'
);
select results_eq(
  $$ select s.document_id from public.start_document_upload('Aperto 5', 'home', false, null, 'application/pdf', 1, null,
                                                            'c5270000-0000-4000-8000-000000000105') s $$,
  format($$ values (%L::uuid) $$, current_setting('test.u5')),
  'a retry of the fifth (same request id) gives its document and does not count twice'
);
select is(
  (select count(*)::integer from public.documents d where d.status = 'uploading' and d.title like 'Aperto %'),
  5, 'five uploads open, no sixth row'
);

select lives_ok(
  format($$ insert into storage.objects (bucket_id, name, metadata)
            values ('documents', %L, '{"size": 1, "mimetype": "application/pdf"}') $$,
         '11111111-1111-4111-8111-111111111111/' || current_setting('test.u1')),
  'Marco uploads the file of the first'
);
select lives_ok(
  format('select public.finish_document_upload(%L)', current_setting('test.u1')),
  'and finishes it'
);
select lives_ok(
  $$ select * from public.start_document_upload('Aperto 6', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-000000000106') $$,
  'an upload finished frees a place'
);
select throws_ok(
  $$ select * from public.start_document_upload('Aperto 7', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-000000000107') $$,
  'FN021', 'too many uploads open', 'five open again: the next is refused'
);
reset role;
update public.documents set created_at = now() - interval '61 minutes' where id = current_setting('test.u2')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select * from public.start_document_upload('Aperto 7', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-000000000107') $$,
  'an upload expired frees a place, even before the job deletes it'
);
select results_eq(
  format($$ with d as (delete from public.documents where id = %L returning 1) select count(*)::integer from d $$,
         current_setting('test.u3')),
  $$ values (1) $$,
  '«Annulla» of another upload'
);
select lives_ok(
  $$ select * from public.start_document_upload('Aperto 8', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-000000000108') $$,
  'an upload cancelled frees a place'
);

-- ===========================================================================
-- anon and an account without a household
-- ===========================================================================
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.documents $$, '42501', null, 'anon cannot read documents');
select throws_ok(
  $$ select * from public.start_document_upload('x', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-0000000000aa') $$,
  '42501', null, 'anon cannot start an upload'
);
select throws_ok($$ select * from public.get_document_space() $$, '42501', null, 'anon cannot read the space');
select is_empty(
  $$ select 1 from storage.objects o where o.bucket_id = 'documents' $$,
  'anon downloads no file'
);
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name) values ('documents', %L) $$,
         '11111111-1111-4111-8111-111111111111/' || current_setting('test.docA')),
  '42501', null, 'anon uploads no file'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select * from public.start_document_upload('x', 'home', false, null, 'application/pdf', 1, null,
                                                 'c5270000-0000-4000-8000-0000000000cc') $$,
  '42501', null, 'an account without a household cannot start an upload'
);
select throws_ok($$ select * from public.get_document_space() $$, '42501', null, 'nor read a space');
select is_empty($$ select 1 from public.documents $$, 'and sees no document');

select * from finish();
rollback;
