-- Issue #1117 (for A19 #552, opinion C3 of legale-privacy): the sign of the return, its
-- functions and its purge.
--
-- 1. private.auth_sessions_cancel_account_deletion() (trigger after insert on auth.sessions,
--    #513): same rule as before (every new sign-in takes the deletion request of the account
--    away, until its delete_on included; it never fails the sign-in). New: when it really
--    took a request away, it leaves the sign in private.account_deletion_cancellations
--    (cancelled_at = now(); a sign already there gets the new instant). The sign is written
--    in its own sub-block: when it cannot be written the request is taken away anyway (the
--    sign-in comes first) and nothing is told.
-- 2. public.take_my_account_deletion_cancelled(): «Hai annullato l'eliminazione del tuo
--    account.» (CA-37 of #552). Only POST, only a session. It deletes the sign of the caller
--    and returns true only when there was one, written less than 30 days ago, and no new
--    deletion request of the caller is pending; otherwise false. So a second call gives false
--    (CA-2 of #1117).
-- 3. cancel_account_deletion() («Ho cambiato idea» with the session still valid) does not
--    change and leaves no sign (CA-3 of #1117): the person just did it on the page.
-- 4. private.purge_account_deletion_cancellations(p_at): the signs written 30 days or more
--    before p_at. A step of the hourly job of the account
--    (private.run_scheduled_account_jobs(), same signature, steps, record and result as
--    #884, plus this step in its own sub-block, counted in the errors of the run).
--
-- Conventions: `set search_path = ''`, fully qualified names. The account is always the one
-- of the verified session (auth.uid()): no parameter names an account. The functions
-- replaced with `create or replace` keep their signature and their privileges; the new ones
-- are revoked here at once and get their grants in the account_deletion_cancellations_grants
-- migration. Nothing is written to a log but the step and the SQLSTATE.

-- ===========================================================================
-- 1. The trigger on auth.sessions leaves the sign
-- ===========================================================================

-- Security definer (owner: postgres): the auth service has no privilege on the private
-- tables. Any error is swallowed: the sign-in never fails because of this trigger.
create or replace function private.auth_sessions_cancel_account_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.account_deletion_requests r
  where r.user_id = new.user_id
    and r.delete_on >= (now() at time zone 'Europe/Rome')::date;

  if found then
    -- The sign of the return (#1117), in its own sub-block: a failure here undoes only the
    -- sign, never the cancellation of the request.
    begin
      begin
        insert into private.account_deletion_cancellations (user_id, cancelled_at)
        values (new.user_id, now())
        on conflict (user_id) do update
          set cancelled_at = excluded.cancelled_at;
      exception
        -- #706: no detail (it would carry the id of the account).
        when integrity_constraint_violation then
          perform private.raise_without_detail(sqlstate, sqlerrm);
      end;
    exception
      when others then
        null;
    end;
  end if;

  return null;
exception
  when others then
    return null;
end;
$$;

-- ===========================================================================
-- 2. The sign, read once
-- ===========================================================================

-- RPC (write): the sign of the caller, given once. True when a sign-in took the deletion
-- request of the caller away less than 30 days ago and no new request is pending; the sign
-- is deleted in the same call, whatever the answer. Two calls at the same time: the second
-- waits for the first and gets false.
-- Errors: P0001 'use POST' (any other method, before reading anything); 42501 'not
-- authenticated'.
-- Security definer (owner: postgres): the tables are private. Only the caller's own sign.
create or replace function public.take_my_account_deletion_cancelled()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_cancelled_at timestamptz;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  delete from private.account_deletion_cancellations c
  where c.user_id = v_uid
  returning c.cancelled_at into v_cancelled_at;

  return v_cancelled_at is not null
    and v_cancelled_at > now() - interval '30 days'
    and not exists (
      select 1
      from private.account_deletion_requests r
      where r.user_id = v_uid
    );
end;
$$;

revoke execute on function public.take_my_account_deletion_cancelled() from public, anon;

-- ===========================================================================
-- 4. The purge after 30 days
-- ===========================================================================

-- Deletes the signs written 30 days or more before p_at (the same limit as
-- take_my_account_deletion_cancelled()). Returns how many. 22023 for a null or infinite
-- instant. Owner only.
create or replace function private.purge_account_deletion_cancellations(p_at timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  delete from private.account_deletion_cancellations c
  where c.cancelled_at <= p_at - interval '30 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function private.purge_account_deletion_cancellations(timestamptz)
  from public, anon, authenticated, service_role;

-- run_scheduled_account_jobs() of #884, same signature, steps, record and result, plus the
-- step deletion_cancellations_purge (#1117) after evidence_purge. Owner only.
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

  -- #884: the accounts without the required consents and without a Nest, after 7 days.
  begin
    select c.failed into v_failed from private.purge_accounts_without_consents(p_at) c;
    v_errors := v_errors + coalesce(v_failed, 0);
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job consentless_accounts failed (SQLSTATE %)', sqlstate;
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

  -- #1117: the signs of the return older than 30 days.
  begin
    perform private.purge_account_deletion_cancellations(p_at);
  exception
    when others then
      v_errors := v_errors + 1;
      raise warning 'account job deletion_cancellations_purge failed (SQLSTATE %)', sqlstate;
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
