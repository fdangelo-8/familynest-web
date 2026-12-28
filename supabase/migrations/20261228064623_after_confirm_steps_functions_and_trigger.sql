-- Issue #1105 (richiesta-db of A20 #553, CA-S14b): the step after the confirmation of the
-- address, kept on the server.
--
-- 1. The trigger on auth.users that turns the step on ('password') when the address of an
--    account with mail and password is confirmed: private.start_after_confirm_step().
-- 2. get_after_confirm_step(): the step of the current account, for the session guards
--    (requireUser, loadNestFrame) and resolveDestination.
-- 3. advance_after_confirm_step(): 'password' → 'consents', after «Salva la password».
-- 4. finish_after_confirm_step(): 'consents' → 'none', after «Continua» of the consents.
--
-- Where the step starts: a trigger, not the app. Supabase Auth writes email_confirmed_at
-- (null → an instant) in the same transaction in every way an address gets confirmed: the
-- POST of /auth/confirm (verifyOtp with token_hash), the return to /auth/callback with a
-- code (PKCE), and any other future entry point. The step starts only when, at that moment,
-- the account has an identity of the provider «email» and a password: so never for Apple
-- and Google (Supabase Auth removes the email identity and the password of an unconfirmed
-- account before it confirms it through a provider, and an account created by a provider
-- has neither), and never for the accounts created already confirmed (seed, tests with
-- the administrative key: an insert, not an update). Every existing account stays 'none'.
--
-- The rules of the step, always on the account of the verified session (auth.uid()), never
-- on an id from the client:
-- - only forward: 'password' → 'consents' → 'none'. 'consents' cannot be skipped:
--   finish_after_confirm_step() with the step at 'password' changes nothing;
-- - advance_after_confirm_step() moves on only in a session opened from a link sent to the
--   address (amr of the verified token: 'otp', 'email/signup', 'magiclink' or 'recovery').
--   In any other session (for example opened with mail and password, or with a provider)
--   it changes nothing and returns 'password': the page then offers «Password dimenticata»,
--   whose link opens such a session;
-- - both write RPCs are idempotent: called again they return the current step.
--
-- Conventions: `set search_path = ''`, fully qualified names. The write RPCs refuse any Data
-- API method other than POST before reading anything (P0001). Errors: 42501 without a
-- session; class 23 raised again without detail (#706). Execute grants are in the
-- after_confirm_steps_grants migration.

-- ===========================================================================
-- Helper: the verified session was opened from a link sent to the address
-- ===========================================================================
-- Reads the amr claim of the verified token (auth.jwt()). Each element is an object with
-- «method» (Supabase Auth) or, in older tokens, a string. false without a token or amr.
-- Security invoker: it runs as its callers (the RPCs below, owner postgres); no API role
-- can execute it (grants migration).
create or replace function private.session_opened_from_mail_link()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select bool_or(
        coalesce(
          case jsonb_typeof(a.entry)
            when 'object' then a.entry ->> 'method'
            when 'string' then a.entry #>> '{}'
          end,
          ''
        ) in ('otp', 'email/signup', 'magiclink', 'recovery')
      )
      from jsonb_array_elements(
        case
          when jsonb_typeof((select auth.jwt()) -> 'amr') = 'array' then (select auth.jwt()) -> 'amr'
          else '[]'::jsonb
        end
      ) as a (entry)
    ),
    false
  );
$$;

revoke execute on function private.session_opened_from_mail_link()
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 1. Trigger (after the confirmation of the address on auth.users)
-- ===========================================================================
-- Security definer (owner: postgres): the auth service has no privilege on the private
-- schema. It does not swallow errors: if the step cannot be written, the confirmation fails
-- and the link can be used again, rather than confirming without the step.
create or replace function private.start_after_confirm_step()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.encrypted_password, '') = ''
     or not exists (
       select 1
       from auth.identities i
       where i.user_id = new.id
         and i.provider = 'email'
     ) then
    return null;
  end if;

  insert into private.after_confirm_steps as s (user_id, step)
  values (new.id, 'password')
  on conflict (user_id) do update
    set step = 'password',
        updated_at = now();

  return null;
exception
  -- #706: no detail (it would carry the id of the account) on a failed write.
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function private.start_after_confirm_step()
  from public, anon, authenticated, service_role;

create trigger on_auth_user_email_confirmed_after_confirm_step
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.start_after_confirm_step();

-- ===========================================================================
-- 2. RPC (read): the step of the current account
-- ===========================================================================
-- 'none', 'password' or 'consents'; never null. 42501 without a session.
-- Security definer (owner: postgres): the API roles have no privilege on the private table.
create or replace function public.get_after_confirm_step()
returns public.after_confirm_step
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_step public.after_confirm_step;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select s.step into v_step
  from private.after_confirm_steps s
  where s.user_id = v_uid;

  return coalesce(v_step, 'none');
end;
$$;

revoke execute on function public.get_after_confirm_step()
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 3. RPC (write): the password is chosen
-- ===========================================================================
-- 'password' → 'consents' only in a session opened from a link sent to the address
-- (private.session_opened_from_mail_link()); otherwise nothing changes. Returns the step
-- after the call: 'consents' when it moved on (or was already there), 'password' when it
-- could not, 'none' when there is no step.
create or replace function public.advance_after_confirm_step()
returns public.after_confirm_step
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_step public.after_confirm_step;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select s.step into v_step
  from private.after_confirm_steps s
  where s.user_id = v_uid
  for update;

  if v_step is null then
    return 'none';
  end if;

  if v_step = 'password' and private.session_opened_from_mail_link() then
    update private.after_confirm_steps s
    set step = 'consents',
        updated_at = now()
    where s.user_id = v_uid;
    v_step := 'consents';
  end if;

  return v_step;
exception
  -- #706: no detail on a failed write.
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function public.advance_after_confirm_step()
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 4. RPC (write): name and consents are reviewed, the step is over
-- ===========================================================================
-- 'consents' → 'none' (the row is deleted). With 'password' nothing changes: the password
-- comes first. Returns the step after the call.
create or replace function public.finish_after_confirm_step()
returns public.after_confirm_step
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_step public.after_confirm_step;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select s.step into v_step
  from private.after_confirm_steps s
  where s.user_id = v_uid
  for update;

  if v_step is null then
    return 'none';
  end if;

  if v_step = 'consents' then
    delete from private.after_confirm_steps s
    where s.user_id = v_uid;
    return 'none';
  end if;

  return v_step;
exception
  -- #706: no detail on a failed write.
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function public.finish_after_confirm_step()
  from public, anon, authenticated, service_role;
