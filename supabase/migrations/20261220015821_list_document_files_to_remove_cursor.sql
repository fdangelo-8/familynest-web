-- Issue #846 (part 1, «Database»): a cursor for the list of the files to remove.
--
-- The server (POST /api/storage-cleanup, #764) asks for the files of the bucket «documents»
-- without a row in documents, at most 100 at a time. With the old version, ordered by age
-- and without a cursor, 100 files that Storage never removes stopped every run on the same
-- page. Now the list is ordered by name in the "C" collation and the server, within one run,
-- asks for the next page from the last path it saw (p_after): a file that cannot be removed
-- never hides the others. The database keeps no state: no table, no log of the failures.
--
-- public.list_document_files_to_remove(p_limit integer, p_after text default null):
-- - the object_path (storage.objects.name) of the files of the bucket «documents» without a
--   row in public.documents, ordered by name collate "C", ascending;
-- - with p_after not null, only the names greater than p_after (collate "C"); with p_after
--   null, from the start; at most p_limit rows (1 – 100, 22023 otherwise);
-- - the filter and the order use the index (bucket_id, name COLLATE "C") of storage.objects,
--   as private.document_space_used(): every name is greater than '' in the "C" collation,
--   so a null p_after becomes '' and the plan is one range scan;
-- - only POST through the Data API (P0001); security definer with an empty search_path;
--   executable only by service_role (and the owner).
--
-- The version (integer) is dropped, not kept beside the new one: a call with p_limit only
-- would be ambiguous between the two. The calls with p_limit only (PR #843) keep working
-- through the default of p_after. Nothing in the database calls the old version.

drop function if exists public.list_document_files_to_remove(integer);

create function public.list_document_files_to_remove(p_limit integer, p_after text default null)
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
      and o.name collate "C" > coalesce(p_after, '')
      and not exists (
        select 1
        from public.documents d
        where d.object_path = o.name
      )
    order by o.name collate "C"
    limit p_limit;
end;
$$;

comment on function public.list_document_files_to_remove(integer, text) is
  'Server only (service_role): the files of the bucket documents without a row in documents, '
  'ordered by name (collate "C"), after p_after when not null, at most p_limit (1 - 100). '
  'The paths never go to logs or answers.';

-- The server only: service_role and the owner.
revoke execute on function public.list_document_files_to_remove(integer, text) from public, anon, authenticated;
grant execute on function public.list_document_files_to_remove(integer, text) to service_role;
