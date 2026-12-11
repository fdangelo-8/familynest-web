-- Issue #527 (DB-17 «Documenti», plan #501; page B17 #380): the tables of the documents of
-- the household.
--
-- - documents: one document of the household («Polizza casa 2026»): name, «Argomento», «Solo
--   io», the linked deadline («Scadenza collegata»), type, size and pages of the file, who
--   uploaded it and when. The file itself is in the private Storage bucket «documents» (next
--   migration), at the path object_path = <household_id>/<id>: never in the database.
-- - private.document_requests: the p_client_request_id of the uploads already started (a random
--   uuid of the app, not personal data), so that the same request sent again reserves nothing
--   twice (DATABASE.md, «Retry idempotenti»). Deleted with the document and with the member.
--
-- A file whose row is gone (a document deleted, an upload expired, a household or an account
-- deleted) stays in the bucket until the server removes it through the Storage API: Storage
-- does not remove a file when SQL deletes its row. No table keeps them: the server reads them
-- from the bucket itself (list_document_files_to_remove(), next migrations). Nobody can
-- download them in the meantime: the select policy of the bucket asks for a ready document
-- visible to the caller.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants are
-- in the documents_policies_and_grants migration: until then RLS denies every row to the API
-- roles, and the privileges given by default to anon and authenticated are revoked below
-- (service_role keeps them, for the fixtures of the tests and the server).
--
-- Same-household rule without triggers: every reference goes through a composite foreign key
-- that includes household_id. No composite primary key (LEZIONI, PostgREST).
--
-- Deletions (no soft delete): household deleted → every row (`on delete cascade`), the files
-- are left to the server (see above). Member that leaves (also the account deleted): their
-- «Solo io» documents and their uploads not finished are deleted with them (trigger, next
-- migration); their documents for the adults stay for the household without author (`set
-- null`), as the deadlines. Deadline deleted: the document stays, without the link.
--
-- Stored personal data (privacy skill): a name written by the adults, a topic, references to
-- a member and a deadline already in the household, type, size and pages of the file. The
-- content of the file is never read by the database. No identity or health topic (D1): the
-- design warns before every upload. Names are never written to logs, errors, notifications or
-- URLs (the object path has only ids).

-- ---------------------------------------------------------------------------
-- documents
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- «Nome».
  title text not null,
  -- «Argomento».
  topic public.document_topic not null,
  -- «Solo io»: only the author sees it and touches it (as the deadlines).
  is_private boolean not null default false,
  -- The adult with an account who uploaded it, set by the database. Null only for a document
  -- for the adults whose author left the household.
  created_by_member_id uuid,
  -- «Scadenza collegata», optional.
  deadline_id uuid,
  status public.document_status not null default 'uploading',
  -- The type of the file: PDF or an image («PDF o immagine, fino a 20 MB»).
  mime_type text not null,
  -- The size of the file in bytes: the one declared when the upload starts, checked against
  -- the file by finish_document_upload(). At most 20 MiB.
  size_bytes bigint not null,
  -- «6 pagine», «1 foto»: optional, told by the app.
  page_count smallint,
  -- Where the file is in the bucket «documents». Only ids: no name of the document.
  object_path text not null generated always as (household_id::text || '/' || id::text) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint documents_id_household_key unique (id, household_id),
  constraint documents_object_path_key unique (object_path),
  constraint documents_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),
  constraint documents_deadline_fkey foreign key (deadline_id, household_id)
    references public.deadlines (id, household_id) on delete set null (deadline_id),
  -- Stored normalised as deadlines.title.
  constraint documents_title_normalized check (title = btrim(regexp_replace(title, '\s+', ' ', 'g'))),
  constraint documents_title_length check (char_length(title) between 1 and 80),
  constraint documents_mime_type_allowed check (
    mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
  ),
  -- 20 MiB = 20971520 bytes, the same limit as the bucket.
  constraint documents_size_bytes_range check (size_bytes between 1 and 20971520),
  constraint documents_page_count_range check (page_count between 1 and 2000)
);

-- Foreign key towards households (cascade), RLS policies, the space of the household.
create index documents_household_id_idx on public.documents (household_id, created_at);
-- Foreign key towards household_members (set null) and the member that leaves.
create index documents_created_by_member_id_idx
  on public.documents (created_by_member_id) where created_by_member_id is not null;
-- Foreign key towards deadlines (set null).
create index documents_deadline_id_idx on public.documents (deadline_id) where deadline_id is not null;
-- The job of the expired uploads.
create index documents_uploading_created_at_idx on public.documents (created_at) where status = 'uploading';

alter table public.documents enable row level security;

revoke all on table public.documents from anon, authenticated;

-- ---------------------------------------------------------------------------
-- private.document_requests: the uploads already started (idempotency)
-- ---------------------------------------------------------------------------
-- In the private schema, with row level security on and no policy, and no privilege for any
-- API role: only start_document_upload() (owner: postgres) reads and writes it.
create table private.document_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  client_request_id uuid not null,
  document_id uuid not null,
  created_at timestamptz not null default now(),

  constraint document_requests_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  constraint document_requests_document_fkey foreign key (document_id, household_id)
    references public.documents (id, household_id) on delete cascade,
  -- Also the index of the foreign key towards the member (leading column).
  constraint document_requests_member_request_key unique (member_id, client_request_id)
);

create index document_requests_household_id_idx on private.document_requests (household_id);
create index document_requests_document_id_idx on private.document_requests (document_id);

alter table private.document_requests enable row level security;

revoke all on table private.document_requests from public, anon, authenticated, service_role;
