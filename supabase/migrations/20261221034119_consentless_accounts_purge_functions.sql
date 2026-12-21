-- Issue #884 (A20 #553, opinion L2 of legale-privacy; art. 5(1)(e) GDPR): the accounts that
-- never gave the two required consents and have no Nest are deleted 7 days after their
-- creation. Mostly accounts made with Apple or Google whose owner left /accesso/consensi
-- without accepting: without this job their name, mail and the data of the provider would
-- stay forever. Decisions D1-D7 of the requirement: default answers (the provider does not
-- count, 7 days from auth.users.created_at, a pending invitation does not delay the
-- deletion, no mail).
--
-- 1. private.account_without_consents_is_due(p_user_id, p_now): the one source of the rule
--    (all conditions together):
--    - no row terms_and_privacy or no row adult in public.consent_records (the two rows are
--      always granted and never taken back, so it is enough that they exist; the optional
--      consents do not count; an old or null version of the documents counts as given);
--    - no row in public.household_members with this user_id (a member waiting for an
--      invitation has user_id null: it is not the Nest of who opens the invitation). A
--      member row without consents keeps the account: an automatic job never deletes data
--      of a Nest (same rule as #336);
--    - created more than 7 days before p_now;
--    - not left to purge_unconfirmed_accounts (#336): the mail is confirmed or the account
--      signed in at least once (always true for Apple and Google).
-- 2. private.purge_accounts_without_consents(p_now): at most 200 accounts per run, oldest
--    first (created_at, id). The rows of auth.users are locked skipping the ones locked by
--    another transaction (consents being saved, a Nest being joined: their foreign keys lock
--    the account), and the rule is checked again on the locked row just before the deletion.
--    Each account in its own sub-block: when its deletion fails only that account is undone,
--    it is counted in `failed` with a warning (step and SQLSTATE only) and the next run tries
--    again. The deletion is private.delete_account(), the one deletion of every account: Auth
--    rows (identities, sessions, tokens, flows, its log entries), profile, consents, exports
--    (files queued in private.data_export_leftovers), deletion request; the pseudonymous
--    proof of the consents it had, as for every deletion. Nothing in
--    private.account_deletion_mails (no mail, D5); no Nest, member, invitation or
--    notification of anybody else is written.
-- 3. public.run_account_job(): same signature, checks, errors and grants, plus the job
--    consentless_accounts (how many accounts it deleted).
-- 4. private.run_scheduled_account_jobs(): same signature, steps, record and result, plus the
--    step consentless_accounts after deletions, in its own sub-block; its failed accounts and
--    a failure of the step are counted in the errors of the run (private.account_job_runs,
--    public.get_account_jobs_health()). The job purge-unconfirmed-accounts of #336 stays as
--    it is.
--
-- Conventions: `set search_path = ''`, fully qualified names. The two new functions run as
-- their owner only (pg_cron as postgres, or run_account_job as its definer): no grant to any
-- API role, service_role included. The functions replaced with `create or replace` keep
-- their privileges, set again at the end.

-- ===========================================================================
-- 1. The rule, one source
-- ===========================================================================

-- True when the account p_user_id must be deleted at p_now because it has no required
-- consent and no Nest (see the head of this migration). False when the account does not
-- exist. Owner only.
create or replace function private.account_without_consents_is_due(p_user_id uuid, p_now timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = p_user_id
      and u.created_at < p_now - interval '7 days'
      and (u.email_confirmed_at is not null or u.last_sign_in_at is not null)
      and not exists (select 1 from public.household_members m where m.user_id = u.id)
      and not (
        exists (
          select 1 from public.consent_records c
          where c.user_id = u.id and c.kind = 'terms_and_privacy'
        )
        and exists (
          select 1 from public.consent_records c
          where c.user_id = u.id and c.kind = 'adult'
        )
      )
  );
$$;

revoke execute on function private.account_without_consents_is_due(uuid, timestamptz)
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 2. The purge, one account at a time
-- ===========================================================================

-- Deletes at most 200 accounts due at p_now (oldest first). Returns how many it deleted and
-- how many failed (undone alone, tried again at the next run). 22023 for a null or infinite
-- instant. Security invoker, owner only.
create or replace function private.purge_accounts_without_consents(
  p_now timestamptz,
  out deleted integer,
  out failed integer
)
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_user uuid;
begin
  deleted := 0;
  failed := 0;

  if p_now is null or not isfinite(p_now) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  for v_user in
    select u.id
    from auth.users u
    where private.account_without_consents_is_due(u.id, p_now)
    order by u.created_at, u.id
    limit 200
    for update of u skip locked
  loop
    begin
      -- The row is locked: the rule is checked again now, with what is committed now.
      if private.account_without_consents_is_due(v_user, p_now)
         and private.delete_account(v_user, p_now) then
        deleted := deleted + 1;
      end if;
    exception
      when others then
        failed := failed + 1;
        raise warning 'account job consentless_accounts: one account not deleted (SQLSTATE %)', sqlstate;
    end;
  end loop;
end;
$$;

revoke execute on function private.purge_accounts_without_consents(timestamptz)
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 3. The RPC, with the new job
-- ===========================================================================

-- run_account_job() of #658 (and #706: errors of class 23 without detail), same signature,
-- checks, errors and grants. New: consentless_accounts returns how many accounts it deleted
-- (an account that fails is undone alone, with a warning, and stays for the next run).
create or replace function public.run_account_job(
  p_job public.account_job,
  p_at timestamptz default now()
)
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

  if p_job is null or p_at is null or not isfinite(p_at) then
    raise exception 'invalid job or instant' using errcode = '22023';
  end if;

  if p_at > now() then
    raise exception 'the instant cannot be in the future' using errcode = '22023';
  end if;

  return case p_job
    when 'deletions' then (select d.deleted from private.account_deletions(p_at) d)
    when 'exports' then private.data_exports_cleanup(p_at)
    when 'mail_purge' then private.purge_account_deletion_mails(p_at)
    when 'evidence_purge' then private.purge_consent_evidence(p_at)
    when 'consentless_accounts' then (select c.deleted from private.purge_accounts_without_consents(p_at) c)
  end;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 4. The hourly job, with the new step
-- ===========================================================================

-- run_scheduled_account_jobs() of #531, same signature, steps, record and result, plus the
-- step consentless_accounts. Owner only.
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

-- ===========================================================================
-- Privileges
-- ===========================================================================

-- The new functions and the hourly job: the database owner only (pg_cron runs as postgres).
revoke execute on function private.account_without_consents_is_due(uuid, timestamptz)
  from public, anon, authenticated, service_role;
revoke execute on function private.purge_accounts_without_consents(timestamptz)
  from public, anon, authenticated, service_role;
revoke execute on function private.run_scheduled_account_jobs(timestamptz)
  from public, anon, authenticated, service_role;

-- The RPC: the server (administrative key) and the database owner, as before (rule 13).
revoke execute on function public.run_account_job(public.account_job, timestamptz) from public, anon, authenticated;
grant execute on function public.run_account_job(public.account_job, timestamptz) to service_role;
