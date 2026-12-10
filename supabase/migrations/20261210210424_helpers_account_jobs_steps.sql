-- Issue #531 (DB-21 «Aiutanti», points 3 and 6, file §6): the cleanup of the helpers and
-- helper_expiring, as two more steps of the hourly job account-jobs, so the existing
-- monitoring sees their errors (#662: private.account_job_runs.errors and
-- public.get_account_jobs_health()).
--
-- 1. private.purge_household_helpers(p_now): deletes
--    - the helpers expired more than 30 days before p_now, with their ways, answers and
--      notifications (cascade);
--    - the links closed more than 30 days before p_now, and the links left without helper
--      that are not revoked (the helpers just deleted: their token gives «unknown»);
--    - the rows of private.helper_link_writes older than one hour;
--    - the answers of occurrences past by more than 30 days (open question 8, default).
--    Runs as its owner only: no grant to any role, service_role included (only the job).
-- 2. private.notify_expiring_helpers(p_now): one helper_expiring for every adult with an
--    account of the household when the last valid day of a helper is within 7 days of today
--    (Europe/Rome) and the access has not expired. Idempotent (one per recipient, helper and
--    expiry: notifications_helper_expiring_key): it can run every hour; after a renewal it
--    comes again for the new expiry; a new link (same expiry) does not repeat it. If the job
--    could not run on the day that is 7 days before, it comes on the first run after.
-- 3. private.run_scheduled_account_jobs(): same signature, steps, record and result, plus the
--    two steps above, each in its own sub-block that counts an error and leaves a warning
--    with the SQLSTATE only, before the record of the run.
--
-- `set search_path = ''`, fully qualified names; plpgsql with the block of the errors without
-- detail (#706). run_scheduled_account_jobs() keeps its privileges (`create or replace`).

-- ===========================================================================
-- 1. The cleanup
-- ===========================================================================
create or replace function private.purge_household_helpers(p_now timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_deleted integer := 0;
  v_rows integer;
begin
  if p_now is null or not isfinite(p_now) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  delete from public.household_helpers h
  where h.expires_at < p_now - interval '30 days';
  get diagnostics v_rows = row_count;
  v_deleted := v_deleted + v_rows;

  delete from private.helper_links l
  where (l.closed_at is not null and l.closed_at < p_now - interval '30 days')
     or (l.helper_id is null and l.closed_reason is distinct from 'revoked');
  get diagnostics v_rows = row_count;
  v_deleted := v_deleted + v_rows;

  delete from private.helper_link_writes w
  where w.created_at < p_now - interval '1 hour';
  get diagnostics v_rows = row_count;
  v_deleted := v_deleted + v_rows;

  delete from public.helper_responses r
  where r.occurrence_date < (p_now at time zone 'Europe/Rome')::date - 30;
  get diagnostics v_rows = row_count;
  v_deleted := v_deleted + v_rows;

  return v_deleted;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function private.purge_household_helpers(timestamptz) from public, anon, authenticated, service_role;

-- ===========================================================================
-- 2. helper_expiring
-- ===========================================================================
create or replace function private.notify_expiring_helpers(p_now timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_created integer;
begin
  if p_now is null or not isfinite(p_now) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  insert into public.notifications (household_id, recipient_member_id, kind, helper_id, helper_expires_at)
  select h.household_id, m.id, 'helper_expiring', h.id, h.expires_at
  from public.household_helpers h
  join public.household_members m
    on m.household_id = h.household_id
   and m.kind = 'adult'
   and m.user_id is not null
  where h.expires_at > p_now
    and private.helper_last_valid_day(h.expires_at) <= (p_now at time zone 'Europe/Rome')::date + 7
  order by h.id, m.id
  on conflict do nothing;
  get diagnostics v_created = row_count;

  return v_created;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function private.notify_expiring_helpers(timestamptz) from public, anon, authenticated, service_role;

-- ===========================================================================
-- 3. The hourly job
-- ===========================================================================

-- run_scheduled_account_jobs() of the account_jobs_monitoring_functions migration (#662),
-- same signature, steps, record and result, plus the two steps of the helpers. Owner only.
create or replace function private.run_scheduled_account_jobs(p_at timestamptz default now())
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_errors integer := 0;
  v_failed integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  begin
    select d.failed into v_failed from private.account_deletions(p_at) d;
    v_errors := v_errors + coalesce(v_failed, 0);
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job deletions failed (SQLSTATE %)', sqlstate;
  end;

  begin
    perform private.data_exports_cleanup(p_at);
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job exports failed (SQLSTATE %)', sqlstate;
  end;

  begin
    perform private.purge_account_deletion_mails(p_at);
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job mail_purge failed (SQLSTATE %)', sqlstate;
  end;

  begin
    perform private.purge_consent_evidence(p_at);
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job evidence_purge failed (SQLSTATE %)', sqlstate;
  end;

  -- DB-21: the helpers expired more than 30 days ago, the old links and answers.
  begin
    perform private.purge_household_helpers(p_at);
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job helpers_purge failed (SQLSTATE %)', sqlstate;
  end;

  -- DB-21: helper_expiring, 7 days before the last valid day.
  begin
    perform private.notify_expiring_helpers(p_at);
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job helpers_expiring failed (SQLSTATE %)', sqlstate;
  end;

  begin
    insert into private.account_job_runs (ran_at, errors, has_key)
    values (now(), v_errors, public.has_consent_evidence_key());

    delete from private.account_job_runs r
    where r.ran_at < now() - interval '30 days';
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job record failed (SQLSTATE %)', sqlstate;
  end;

  if v_errors > 0 then
    raise warning 'account jobs: % error(s)', v_errors;
  end if;

  return v_errors;
end;
$$;
