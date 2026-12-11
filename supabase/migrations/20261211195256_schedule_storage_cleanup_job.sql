-- Issue #764 (part 3, «Pianificazione»): the job that asks the server to remove from Storage
-- the files without a row (bucket «documents»: deleted documents, expired uploads, «Solo io»
-- of who leaves, deleted households and accounts; listed by list_document_files_to_remove).
-- Storage does not delete a file when SQL deletes its row, and only the server can remove it
-- with the API of Storage: the database only calls the route POST /api/storage-cleanup.
--
-- private.run_scheduled_storage_cleanup():
-- - reads from the Vault of Supabase the address «storage_cleanup_url» and the secret
--   «storage_cleanup_secret» (bearer token of the route). Both are created by hand in the
--   Vault of the project, never in the repository;
-- - if one of them is missing or empty (local database, CI, before the route exists), it does
--   nothing and raises no error;
-- - otherwise it queues an HTTP POST with pg_net (asynchronous: the job does not wait for the
--   route, which answers 202 and works after the answer). The body carries no data.
-- Returns true when the call was queued. Same model as private.run_scheduled_calendar_jobs.
-- Not security definer: it runs as the role that schedules it (postgres, owner of the
-- function), never callable by the API roles. The secret never appears in cron.job, in the
-- source of the function or in an error raised here.
--
-- The job «storage-cleanup» runs every 15 minutes at 5, 20, 35 and 50: 5 minutes after
-- «documents-jobs», which deletes the expired uploads whose files this job then removes.
-- Idempotent: an existing job with the same name is replaced.

create or replace function private.run_scheduled_storage_cleanup()
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if to_regclass('vault.decrypted_secrets') is not null then
    select
      nullif(btrim(max(s.decrypted_secret) filter (where s.name = 'storage_cleanup_url')), ''),
      nullif(btrim(max(s.decrypted_secret) filter (where s.name = 'storage_cleanup_secret')), '')
    into v_url, v_secret
    from vault.decrypted_secrets s
    where s.name in ('storage_cleanup_url', 'storage_cleanup_secret');
  end if;

  if v_url is null or v_secret is null then
    return false;
  end if;

  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_secret
    ),
    timeout_milliseconds := 10000
  );
  return true;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function private.run_scheduled_storage_cleanup() from public, anon, authenticated, service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'storage-cleanup') then
    perform cron.unschedule('storage-cleanup');
  end if;
end;
$$;

select cron.schedule(
  'storage-cleanup',
  '5-59/15 * * * *',
  'select private.run_scheduled_storage_cleanup();'
);
