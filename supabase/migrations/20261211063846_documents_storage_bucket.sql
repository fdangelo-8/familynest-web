-- Issue #527 (DB-17 «Documenti»): the private bucket of the documents. Data only. Files of at
-- most 20 MiB («PDF o immagine, fino a 20 MB», cc1-25), only PDF and images; never public
-- (the policies of storage.objects are in the documents_policies_and_grants migration). The
-- space of a household (200 MB) is not a setting of the bucket: start_document_upload()
-- reserves it. Idempotent: an existing bucket gets the same settings.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents', 'documents', false, 20971520,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
