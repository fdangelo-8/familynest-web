-- Issue #527 (DB-17 «Documenti»): policies and privileges.
--
-- Who sees what («Lo vedono gli adulti. Gli aiutanti e chi apre un link no.», cc1-25):
-- - documents: the rule private.document_visible_to_member() within the caller's household
--   (public.current_household_id()): the author sees their documents («Solo io» and uploads in
--   progress included); the other adults with an account see the ready documents that are not
--   «Solo io». Other households: 0 rows. anon: no privilege.
-- - Writes: only start_document_upload(), finish_document_upload() and update_document()
--   (42501 for a direct insert or update). Direct delete («Elimina il documento») by who sees
--   the document, under the same rule; the file is then left to the server.
-- - private.document_requests: no API role (tables migration).
-- - storage, bucket «documents» (private, 20 MiB, PDF and images), path <household_id>/<id>:
--   - insert: only the author of a document still 'uploading', within its hour, at the exact
--     path of the document;
--   - select (download): only a ready document that the caller sees in documents;
--   - no update (no upsert: a file never changes once sent) and no delete from the app: the
--     server removes the files without a row through the Storage API (service_role).
--   The policies read documents with the permissions of the caller (its own rule); documents
--   never reads storage.objects in a policy, so the two never ask each other.
-- - The documents never leave through calendar_outbox, the public wish list (D2), the
--   invitation preview, the search (for now) or the pages of the helpers (DB-21): no such
--   function reads these tables. No Realtime publication.
-- service_role keeps the default privileges of Supabase on public.documents (administrative
-- key: the server and the fixtures of the tests). Every policy is `to authenticated`.

-- ===========================================================================
-- documents
-- ===========================================================================
revoke all on table public.documents from anon, authenticated;
grant select, delete on table public.documents to authenticated;

drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and private.document_visible_to_member(status, is_private, created_by_member_id, (select private.current_member_id()))
  );

drop policy if exists documents_insert on public.documents;
create policy documents_insert on public.documents
  for insert to authenticated
  with check (false);

drop policy if exists documents_update on public.documents;
create policy documents_update on public.documents
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists documents_delete on public.documents;
create policy documents_delete on public.documents
  for delete to authenticated
  using (
    household_id = (select public.current_household_id())
    and private.document_visible_to_member(status, is_private, created_by_member_id, (select private.current_member_id()))
  );

-- ===========================================================================
-- storage.objects, bucket «documents»
-- ===========================================================================
drop policy if exists documents_files_insert on storage.objects;
create policy documents_files_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and exists (
      select 1
      from public.documents d
      where d.object_path = objects.name
        and d.created_by_member_id = (select private.current_member_id())
        and private.document_upload_open(d.status, d.created_at, now())
    )
  );

drop policy if exists documents_files_select on storage.objects;
create policy documents_files_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and exists (
      select 1
      from public.documents d
      where d.object_path = objects.name
        and d.status = 'ready'
    )
  );

-- No update and no delete policy (see the header).

-- ===========================================================================
-- Functions
-- ===========================================================================

-- The two rules used by the policies: evaluated as the caller.
revoke execute on function private.document_visible_to_member(public.document_status, boolean, uuid, uuid)
  from public, anon, service_role;
grant execute on function private.document_visible_to_member(public.document_status, boolean, uuid, uuid)
  to authenticated;
revoke execute on function private.document_upload_open(public.document_status, timestamptz, timestamptz)
  from public, anon, service_role;
grant execute on function private.document_upload_open(public.document_status, timestamptz, timestamptz)
  to authenticated;

-- Helpers, the job and the trigger function: only the owner (the RPC are security definer).
revoke execute on function private.document_quota_bytes(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.document_space_used(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.document_deadline_allowed(uuid, uuid, boolean, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.document_title(text) from public, anon, authenticated, service_role;
revoke execute on function private.purge_document_uploads(timestamptz, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.run_scheduled_documents_jobs(timestamptz) from public, anon, authenticated, service_role;
revoke execute on function private.household_members_delete_documents() from public, anon, authenticated, service_role;
revoke execute on function private.deadlines_unlink_documents() from public, anon, authenticated, service_role;
revoke execute on function private.document_object_size(jsonb) from public, anon, authenticated, service_role;

-- RPC of the pages: only authenticated (never anon, nor service_role or public).
revoke execute on function public.start_document_upload(
  text, public.document_topic, boolean, uuid, text, bigint, smallint, uuid
) from public, anon, service_role;
grant execute on function public.start_document_upload(
  text, public.document_topic, boolean, uuid, text, bigint, smallint, uuid
) to authenticated;

revoke execute on function public.finish_document_upload(uuid) from public, anon, service_role;
grant execute on function public.finish_document_upload(uuid) to authenticated;

revoke execute on function public.update_document(uuid, text, public.document_topic, boolean, uuid)
  from public, anon, service_role;
grant execute on function public.update_document(uuid, text, public.document_topic, boolean, uuid)
  to authenticated;

revoke execute on function public.get_document_space() from public, anon, service_role;
grant execute on function public.get_document_space() to authenticated;

-- The server and the job of one household: only service_role and the owner.
revoke execute on function public.list_document_files_to_remove(integer) from public, anon, authenticated;
grant execute on function public.list_document_files_to_remove(integer) to service_role;

revoke execute on function public.run_documents_job(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.run_documents_job(uuid, timestamptz) to service_role;
