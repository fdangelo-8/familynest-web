-- Issue #527 (DB-17 «Documenti», plan #501; page B17 #380): the rules, the triggers, the RPC
-- of the pages, the RPC of the server and the job of the documents.
--
-- Conventions (same as the other migrations):
-- - every function has `set search_path = ''` and fully qualified names;
-- - helpers and trigger functions live in the schema private (not exposed by the Data API,
--   not in the generated types); nobody executes them directly unless written in the grants
--   migration;
-- - the RPC that write are `security definer`: the app has no insert or update privilege on
--   documents. They never take the household from the app: always the caller's (an adult
--   with an account). Like every function of the owner that writes, they raise the errors of
--   class 23 again without detail (private.raise_without_detail(), #706);
-- - P0001 'use POST': an RPC that writes, called through the Data API with a method other than
--   POST (lesson of #112), before anything is read.
--
-- HOW A DOCUMENT IS UPLOADED (three steps, the space checked once, atomically):
-- 1. start_document_upload(): under the lock of the documents of the household, the bytes
--    already used (private.document_space_used(): the real files under <household_id>/ in the
--    bucket, also those without a row until the server removes them, plus the bookings without
--    a file yet) plus the size of the new file must stay within the space of the household
--    (200 MB); otherwise FN020 and nothing is written. The row is saved as 'uploading' with the declared size: from now on
--    those bytes are reserved. Returns the id and the path of the file.
-- 2. The app uploads the file with the session of the author to documents/<object_path>
--    (Storage API, no upsert). The insert policy of the bucket accepts only that path, only
--    for the author, only while the row is 'uploading' and for one hour. The bucket refuses
--    files over 20 MiB and types other than PDF and images.
-- 3. finish_document_upload(): the file must be there with exactly the declared size and type
--    (otherwise 22023 and the row stays 'uploading'); the row becomes 'ready' and the adults
--    see it. A file bigger than booked can still reach the bucket (up to 20 MiB): it is never
--    finished, and its real size counts in the space until the server removes it.
-- An upload not finished within the hour is deleted by the job (every 15 minutes). A file whose
-- row is gone (document deleted, upload expired, household or account deleted) is listed for
-- the server by list_document_files_to_remove(): Storage removes a file only through its API.
--
-- WHO SEES WHAT, IN ONE PLACE: private.document_visible_to_member() (select and delete
-- policies of documents, the select policy of the bucket through them, the RPC):
-- - the author: their documents, «Solo io» and uploads in progress included;
-- - the other adults with an account of the household: the ready documents that are not
--   «Solo io»;
-- - nobody else (other households, anon, the helpers of DB-21, a link).
--
-- Errors (the page recognises them by code; the messages carry no name, title or id):
-- - 42501: no signed-in user, the caller is not an adult with an account of a household, a
--   document of another household, not visible to the caller or that does not exist (same
--   answer);
-- - 22023: a value not valid (details in each function);
-- - FN020 'document space full': the new file does not fit in the space of the household
--   (reserved on #527);
-- - FN021 'too many uploads open': the caller already has 5 uploads open (review of PR #763).
--
-- Lock order (household_lock_order migration): the caller (row of household_members, `for key
-- share`), then the lock of the documents of the household (`pg_advisory_xact_lock`, a key of
-- its own), then the row of the document. A member that leaves locks its own row first (the
-- delete), then their documents (trigger household_members_delete_documents): the same order.
-- A direct delete of a document («Elimina il documento») locks only its row.
--
-- Decisions taken (modifiable by Francesco, written in the PR):
-- - the space is 200 MB = 209715200 bytes per household for everybody (the «Base» plan, a
--   placeholder of the design: risposta 130), in one place, private.document_quota_bytes();
--   it counts every document of the household, «Solo io» of the others and uploads in progress
--   included, because they all take space;
-- - when the space is full what is there is still read and downloaded; only new uploads are
--   refused (cc1-28);
-- - one file at most 20 MiB = 20971520 bytes; PDF, JPEG, PNG and WebP only;
-- - at most 5 uploads open at the same time per adult (FN021); one finished, cancelled or
--   expired frees a place;
-- - «Solo io» exists (#380: «Visibili a tutti gli adulti del Nest; "Solo io" per i propri»);
--   the default of the table is «Gli adulti», as drawn (cc1-25, cc1-27), but the RPC wants
--   the value explicitly. Only the author changes it;
-- - any adult with an account who sees a document renames it, changes its topic and its
--   deadline, and deletes it (the design shows «Rinomina» and «Elimina il documento» to the
--   adults); a «Solo io» document only its author;
-- - a deadline is linked only when the caller sees it; a document for the adults only to a
--   deadline for the adults (otherwise the others would see a link to something hidden);
-- - a deadline that later becomes «Solo io» is unlinked from every document except the «Solo
--   io» documents of its own author (trigger deadlines_unlink_documents); the change of the
--   deadline is never blocked;
-- - the expiry («Scadenza collegata») is always a deadline of Scadenze: no date of its own in
--   the document; a deadline deleted leaves the document without the link;
-- - the shared documents of a member that leaves stay for the household without author; their
--   «Solo io» documents and their uploads in progress are deleted.

-- ===========================================================================
-- 1. The rules
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Who sees a document: the only rule (see the header). p_member_id is the member of the
-- caller (private.current_member_id()); null means nobody.
-- ---------------------------------------------------------------------------
create or replace function private.document_visible_to_member(
  p_status public.document_status,
  p_is_private boolean,
  p_created_by_member_id uuid,
  p_member_id uuid
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_member_id is not null
    and (
      p_created_by_member_id = p_member_id
      or (p_status = 'ready' and p_is_private = false)
    ),
    false
  );
$$;

comment on function private.document_visible_to_member(public.document_status, boolean, uuid, uuid) is
  'Who sees a document (DB-17 #527): the only rule, used by the policies and the RPC.';

-- ---------------------------------------------------------------------------
-- True while the file of an upload can still be sent: the row is 'uploading' and started less
-- than one hour before p_at. The only rule for the window (insert policy of the bucket,
-- finish_document_upload(), the job).
-- ---------------------------------------------------------------------------
create or replace function private.document_upload_open(
  p_status public.document_status,
  p_created_at timestamptz,
  p_at timestamptz
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(p_status = 'uploading' and p_created_at > p_at - interval '1 hour', false);
$$;

-- ---------------------------------------------------------------------------
-- The space of the documents of a household, in bytes: 200 MB for every household (the «Base»
-- plan of cc1-28; the paid plans will change only this function). Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.document_quota_bytes(p_household_id uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select case when p_household_id is null then null else 209715200::bigint end;
$$;

-- The real size of a file of Storage, from its metadata (written by the Storage API); null
-- when missing or not a number. Owner only.
create or replace function private.document_object_size(p_metadata jsonb)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(p_metadata ->> 'size', '') ~ '^[0-9]{1,18}$' then (p_metadata ->> 'size')::bigint
  end;
$$;

-- The bytes used by a household (review of PR #763): what is really in the bucket under
-- <household_id>/, until the server removes it, plus what is booked and not yet there.
-- - every row of documents: the larger of the bytes booked and the real size of its file
--   (a ready document: the same; an upload without file: the booking; an upload whose file
--   is bigger than booked: the file);
-- - every file under <household_id>/ without a row (a document deleted, an upload cancelled
--   or expired, a «Solo io» document of a member that left): its real size, until the server
--   removes it through the Storage API (list_document_files_to_remove()).
-- Owner only.
create or replace function private.document_space_used(p_household_id uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select (
    select coalesce(sum(greatest(d.size_bytes, coalesce(private.document_object_size(o.metadata), 0))), 0)
    from public.documents d
    left join storage.objects o
      on o.bucket_id = 'documents'
     and o.name = d.object_path
    where d.household_id = p_household_id
  )::bigint
  + (
    select coalesce(sum(coalesce(private.document_object_size(o.metadata), 0)), 0)
    from storage.objects o
    where o.bucket_id = 'documents'
      -- The names that start with '<household_id>/', as a range in the "C" collation (after
      -- '/' comes '0'): it uses the index (bucket_id, name COLLATE "C") of storage.objects,
      -- which a LIKE in the default collation does not.
      and o.name collate "C" >= p_household_id::text || '/'
      and o.name collate "C" < p_household_id::text || '0'
      and not exists (
        select 1
        from public.documents d
        where d.object_path = o.name
      )
  )::bigint;
$$;

-- ---------------------------------------------------------------------------
-- True when p_deadline_id can be the «Scadenza collegata» of a document of p_household_id
-- with «Solo io» p_is_private, chosen by p_member_id: no deadline; or a deadline of the
-- household that the member sees (private.deadline_open_to_member(), the rule of the
-- deadlines) and, for a document for the adults, a deadline for the adults. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.document_deadline_allowed(
  p_household_id uuid,
  p_member_id uuid,
  p_is_private boolean,
  p_deadline_id uuid
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_deadline_id is null
    or exists (
      select 1
      from public.deadlines d
      where d.id = p_deadline_id
        and d.household_id = p_household_id
        and private.deadline_open_to_member(d.is_private, d.created_by_member_id, p_member_id)
        and (p_is_private or not d.is_private)
    );
$$;

-- The name of a document as stored (as the deadlines): spaces collapsed and trimmed; null
-- when empty or longer than 80 characters. Owner only.
create or replace function private.document_title(p_title text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when char_length(t.title) between 1 and 80 then t.title
  end
  from (select btrim(regexp_replace(p_title, '\s+', ' ', 'g')) as title) t;
$$;

-- ===========================================================================
-- 2. Triggers
-- ===========================================================================

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- A member leaves the household (or is removed, or deletes the account): their «Solo io»
-- documents and their uploads in progress are deleted with them (nobody else could ever see
-- them); their documents for the adults stay for the household, without author (`set null`).
-- The files go to the list of the server (list_document_files_to_remove()).
-- Security definer: those documents are not visible to the caller (for example an organiser
-- removing an adult), and the cascade of an account can run as the auth service.
-- ---------------------------------------------------------------------------
create or replace function private.household_members_delete_documents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.documents d
  where d.created_by_member_id = old.id
    and (d.is_private or d.status = 'uploading');
  return old;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger household_members_delete_documents
  before delete on public.household_members
  for each row execute function private.household_members_delete_documents();

-- ---------------------------------------------------------------------------
-- A deadline becomes «Solo io» (update_deadline() or any other way): from now on only its
-- author sees it, so the link is removed from every document that is not a «Solo io»
-- document of that same author (the documents for the adults and the «Solo io» documents of
-- the others). The change of the deadline always goes through. The documents stay.
-- Lock order: the statement has locked the row of the deadline; the trigger then locks the
-- rows of the documents. update_document() locks a document and then only reads the deadline
-- (`for key share` of its foreign key, which does not conflict with an update of is_private).
-- Security definer: those documents can be invisible to the author of the deadline and the
-- app has no update privilege on documents.
-- ---------------------------------------------------------------------------
create or replace function private.deadlines_unlink_documents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.documents d
  set deadline_id = null
  where d.deadline_id = new.id
    and d.household_id = new.household_id
    and not (d.is_private and d.created_by_member_id is not distinct from new.created_by_member_id);
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger deadlines_unlink_documents
  after update of is_private on public.deadlines
  for each row
  when (new.is_private and not old.is_private)
  execute function private.deadlines_unlink_documents();

-- ===========================================================================
-- 3. RPC of the pages
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- «Carica un documento» (cc1-25), step 1: reserves the space and the row of the document.
-- Returns the id of the document and the path of its file in the bucket «documents»; the app
-- uploads the file there with the session of the caller and then calls
-- finish_document_upload(). The same p_client_request_id again (a retry): the same id and
-- path, before any other check, nothing reserved twice.
--
-- 42501: see the header.
-- 22023: p_client_request_id null; name null, empty or longer than 80 characters; topic null;
-- p_is_private null; type not PDF, JPEG, PNG or WebP; size null or not between 1 byte and
-- 20 MiB; pages not between 1 and 2000; a deadline not allowed (see
-- private.document_deadline_allowed()).
-- FN021: the caller already has 5 uploads open (checked before the space).
-- FN020: the file does not fit in the space of the household.
-- ---------------------------------------------------------------------------
create or replace function public.start_document_upload(
  p_title text,
  p_topic public.document_topic,
  p_is_private boolean,
  p_deadline_id uuid,
  p_mime_type text,
  p_size_bytes bigint,
  p_page_count smallint,
  p_client_request_id uuid
)
returns table (document_id uuid, object_path text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_title text;
  v_document_id uuid;
  v_object_path text;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function start_document_upload' using errcode = '42501';
  end if;

  -- The caller (step 2 of the lock order, `for key share` only).
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function start_document_upload' using errcode = '42501';
  end if;

  if p_client_request_id is null then
    raise exception 'a request id is required' using errcode = '22023';
  end if;

  -- One upload at a time per household: the space and the request ids.
  perform pg_advisory_xact_lock(hashtextextended('public.documents:' || v_household_id::text, 0));

  -- The same request again: already reserved.
  select d.id, d.object_path into v_document_id, v_object_path
  from private.document_requests r
  join public.documents d
    on d.id = r.document_id
  where r.member_id = v_member_id
    and r.client_request_id = p_client_request_id;

  if v_document_id is not null then
    document_id := v_document_id;
    object_path := v_object_path;
    return next;
    return;
  end if;

  v_title := private.document_title(p_title);
  if v_title is null then
    raise exception 'invalid name' using errcode = '22023';
  end if;

  if p_topic is null then
    raise exception 'choose a topic' using errcode = '22023';
  end if;

  if p_is_private is null then
    raise exception 'choose who sees it' using errcode = '22023';
  end if;

  if p_mime_type is null or p_mime_type not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then
    raise exception 'only PDF or images' using errcode = '22023';
  end if;

  if p_size_bytes is null or p_size_bytes not between 1 and 20971520 then
    raise exception 'the file is too big' using errcode = '22023';
  end if;

  if p_page_count is not null and p_page_count not between 1 and 2000 then
    raise exception 'invalid number of pages' using errcode = '22023';
  end if;

  if not private.document_deadline_allowed(v_household_id, v_member_id, p_is_private, p_deadline_id) then
    raise exception 'invalid deadline' using errcode = '22023';
  end if;

  -- At most 5 uploads open at the same time per adult (review of PR #763): the uploads of the
  -- caller still 'uploading' and within their hour. Counted under the lock of the documents
  -- of the household, after the retry above (a retry never counts twice).
  if (
    select count(*)
    from public.documents d
    where d.household_id = v_household_id
      and d.created_by_member_id = v_member_id
      and private.document_upload_open(d.status, d.created_at, now())
  ) >= 5 then
    raise exception 'too many uploads open' using errcode = 'FN021';
  end if;

  if private.document_space_used(v_household_id) + p_size_bytes > private.document_quota_bytes(v_household_id) then
    raise exception 'document space full' using errcode = 'FN020';
  end if;

  insert into public.documents (
    household_id, title, topic, is_private, created_by_member_id, deadline_id, status, mime_type,
    size_bytes, page_count
  )
  values (
    v_household_id, v_title, p_topic, p_is_private, v_member_id, p_deadline_id, 'uploading', p_mime_type,
    p_size_bytes, p_page_count
  )
  returning id, object_path into v_document_id, v_object_path;

  insert into private.document_requests (household_id, member_id, client_request_id, document_id)
  values (v_household_id, v_member_id, p_client_request_id, v_document_id);

  document_id := v_document_id;
  object_path := v_object_path;
  return next;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Carica un documento», step 3: the file is in the bucket; the document becomes ready and the
-- adults see it. Only the author, only within the hour of the upload. Calling it again on a
-- ready document of the author changes nothing (a retry).
--
-- 42501: see the header; a document of which the caller is not the author.
-- 22023: the hour of the upload is over (the job deletes the row); the file is not in the
-- bucket; the file has not exactly the size and the type declared at step 1 (the row stays
-- 'uploading': the app deletes it and starts again).
-- ---------------------------------------------------------------------------
create or replace function public.finish_document_upload(p_document_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_document public.documents;
  v_metadata jsonb;
  v_size bigint;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function finish_document_upload' using errcode = '42501';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function finish_document_upload' using errcode = '42501';
  end if;

  select d.* into v_document
  from public.documents d
  where d.id = p_document_id
    and d.household_id = v_household_id
    and d.created_by_member_id = v_member_id
  for update;

  if v_document.id is null then
    raise exception 'permission denied for function finish_document_upload' using errcode = '42501';
  end if;

  if v_document.status = 'ready' then
    return;
  end if;

  if not private.document_upload_open(v_document.status, v_document.created_at, now()) then
    raise exception 'the upload expired' using errcode = '22023';
  end if;

  select o.metadata into v_metadata
  from storage.objects o
  where o.bucket_id = 'documents'
    and o.name = v_document.object_path;

  if not found then
    raise exception 'the file is missing' using errcode = '22023';
  end if;

  v_size := private.document_object_size(v_metadata);

  if v_size is distinct from v_document.size_bytes
     or (v_metadata ->> 'mimetype') is distinct from v_document.mime_type then
    raise exception 'the file does not match' using errcode = '22023';
  end if;

  update public.documents d
  set status = 'ready'
  where d.id = v_document.id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Rinomina», «Argomento · Cambia», «Scadenza · Collega» and «Solo io» of a ready document:
-- saves the four values as they are (the same call again changes nothing more). Any adult
-- with an account who sees the document; «Solo io» changes only by its author.
--
-- 42501: see the header; a document not ready; p_is_private different from the saved value
-- and the caller is not the author.
-- 22023: name null, empty or longer than 80 characters; topic null; p_is_private null; a
-- deadline not allowed with the new «Solo io».
-- ---------------------------------------------------------------------------
create or replace function public.update_document(
  p_document_id uuid,
  p_title text,
  p_topic public.document_topic,
  p_is_private boolean,
  p_deadline_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_document public.documents;
  v_title text;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function update_document' using errcode = '42501';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function update_document' using errcode = '42501';
  end if;

  select d.* into v_document
  from public.documents d
  where d.id = p_document_id
    and d.household_id = v_household_id
    and d.status = 'ready'
    and private.document_visible_to_member(d.status, d.is_private, d.created_by_member_id, v_member_id)
  for update;

  if v_document.id is null then
    raise exception 'permission denied for function update_document' using errcode = '42501';
  end if;

  v_title := private.document_title(p_title);
  if v_title is null then
    raise exception 'invalid name' using errcode = '22023';
  end if;

  if p_topic is null then
    raise exception 'choose a topic' using errcode = '22023';
  end if;

  if p_is_private is null then
    raise exception 'choose who sees it' using errcode = '22023';
  end if;

  if p_is_private <> v_document.is_private
     and v_document.created_by_member_id is distinct from v_member_id then
    raise exception 'permission denied for function update_document' using errcode = '42501';
  end if;

  if not private.document_deadline_allowed(v_household_id, v_member_id, p_is_private, p_deadline_id) then
    raise exception 'invalid deadline' using errcode = '22023';
  end if;

  update public.documents d
  set title = v_title,
      topic = p_topic,
      is_private = p_is_private,
      deadline_id = p_deadline_id
  where d.id = v_document.id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Lo spazio dei documenti» (cc1-28): the bytes used by the household
-- (private.document_space_used(): the files in the bucket, also those waiting for the server,
-- and the bookings; «Solo io» of the others included: only the total, never which), the
-- space of the household and the limit of one file. The bytes per topic are read by the page
-- from the rows it sees. Read only.
-- 42501: see the header.
-- ---------------------------------------------------------------------------
create or replace function public.get_document_space()
returns table (used_bytes bigint, quota_bytes bigint, max_file_bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    raise exception 'permission denied for function get_document_space' using errcode = '42501';
  end if;

  used_bytes := private.document_space_used(v_household_id);
  quota_bytes := private.document_quota_bytes(v_household_id);
  max_file_bytes := 20971520;
  return next;
end;
$$;

-- ===========================================================================
-- 4. The server and the job
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- RPC for the server (service_role only): the files of the bucket «documents» without a row
-- in documents (a document deleted, an upload expired, a household or an account deleted),
-- the oldest first, at most p_limit (1 – 100, 22023 otherwise). The server removes them
-- through the Storage API; a removed file leaves the list by itself. Only POST through the
-- Data API.
-- ---------------------------------------------------------------------------
create or replace function public.list_document_files_to_remove(p_limit integer)
returns table (object_path text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_limit is null or p_limit not between 1 and 100 then
    raise exception 'the limit is from 1 to 100' using errcode = '22023';
  end if;

  return query
    select o.name
    from storage.objects o
    where o.bucket_id = 'documents'
      and not exists (
        select 1
        from public.documents d
        where d.object_path = o.name
      )
    order by o.created_at, o.name
    limit p_limit;
end;
$$;

-- The uploads not finished within the hour (as if the job ran at p_at), of one household or
-- of all (p_household_id null, only from the job). Their files, if any, go to the list of the
-- server. Returns how many rows it deleted.
create or replace function private.purge_document_uploads(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.documents d
  where d.status = 'uploading'
    and not private.document_upload_open(d.status, d.created_at, p_at)
    and (p_household_id is null or d.household_id = p_household_id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- As the other run_*_job(): the job for ONE household (p_household_id required: lesson of
-- #237) as if it ran at the instant p_at (default now). Nothing of the other households
-- changes. An instant in the future is refused (22023, DATABASE.md, #658). Executable only by
-- service_role and the database owner (grants). Security definer: service_role has no
-- privilege on the private schema. Only POST through the Data API. Returns how many uploads
-- it deleted.
create or replace function public.run_documents_job(p_household_id uuid, p_at timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;
  if p_household_id is null then
    raise exception 'the household is required' using errcode = '22023';
  end if;
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;
  if p_at > now() then
    raise exception 'the instant cannot be in the future' using errcode = '22023';
  end if;

  return private.purge_document_uploads(p_at, p_household_id);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- The entry point of pg_cron (every 15 minutes): the expired uploads of every household.
create or replace function private.run_scheduled_documents_jobs(p_at timestamptz default now())
returns integer
language plpgsql
volatile
set search_path = ''
as $$
begin
  return private.purge_document_uploads(p_at, null);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
