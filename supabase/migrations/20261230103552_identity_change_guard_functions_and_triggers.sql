-- Issue #1161 (point 1): server-side protection for changes to the identities of the account.
--
-- 1. private.session_recently_verified(): the verified session was opened a few minutes ago
--    with the password, or with a provider for an account without a password.
-- 2. public.allow_identity_change(): gives the account of the session a short, single-use
--    permission to link one provider or to unlink one of its identities.
-- 3. Triggers on auth.identities:
--    - before insert: private.guard_identity_insert();
--    - before delete: private.guard_identity_delete();
--    - before update: private.guard_identity_update().
-- 4. private.purge_identity_change_grants(): deletes the expired permissions (pg_cron job in
--    the schedule_identity_change_grants_purge migration).
--
-- What each trigger lets through, with Supabase Auth v2.200.0 (the version of the hosted
-- project and of the local stack, supabase/.temp/gotrue-version):
--
-- Insert of an identity:
--   a. the first identity of the account (sign-up with the mail, with Google or Apple);
--   b. an account not yet confirmed, with the same address as the new identity: Auth then
--      removes the other identities of the account in the same transaction (confirmation of
--      the address with Google or Apple, sign-up with the mail again);
--   c. a confirmed account, with the same address as the new identity, verified by the
--      provider (identity_data.email_verified = true): the automatic linking of Auth;
--   d. the identity «email» that Auth creates when a change of address is confirmed, for an
--      account without one: its address is users.email_change, still on the row;
--   e. a valid permission of the account for the action 'link' and that provider: the
--      permission is deleted.
-- Delete of an identity:
--   a. the deletion of the account (cascade from auth.users: the row of the account is
--      already gone): delete_own_account(), the purges, the administrative API;
--   b. an account not yet confirmed (Auth removes its other identities, see insert b);
--   c. a valid permission of the account for the action 'unlink' and that identity: the
--      permission is deleted.
-- Update of an identity: identity_data, last_sign_in_at and updated_at may change (sign-in
-- with a provider, change of address). id, user_id, provider and provider_id never change.
--
-- Everything else is refused with 42501 and a message without detail (#706): no address,
-- no id. The functions of the triggers do not use auth.uid(): Auth writes auth.identities
-- outside of any session of the Data API. auth.users gets no new trigger.
--
-- Conventions: `set search_path = ''`, fully qualified names. The write RPC refuses any Data
-- API method other than POST before reading anything (P0001). Execute grants are in the
-- identity_change_guard_grants migration.

-- ===========================================================================
-- 1. Helper: the verified session was opened a few minutes ago with a strong method
-- ===========================================================================
-- Reads the amr claim of the verified token (auth.jwt()), as
-- private.session_opened_from_mail_link(). Each element is an object with «method» and
-- «timestamp» (seconds, the instant of that sign-in). A refresh of the token keeps the
-- elements and their instants. True only for an element, at most 5 minutes old, with:
-- - «password»;
-- - «oauth», when the account has no password.
-- Every other method ('otp', 'magiclink', 'recovery', 'email/signup', 'token_refresh', ...)
-- and every older element give false. false without a token or amr.
-- Security invoker: it runs as its caller (the RPC below, owner postgres); no API role can
-- execute it (grants migration).
create or replace function private.session_recently_verified(p_user_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select bool_or(
        case a.entry ->> 'method'
          when 'password' then true
          when 'oauth' then exists (
            select 1
            from auth.users u
            where u.id = p_user_id
              and coalesce(u.encrypted_password, '') = ''
          )
          else false
        end
        and (a.entry ->> 'timestamp')::numeric
              between extract(epoch from now() - interval '5 minutes')::numeric
                  and extract(epoch from now() + interval '1 minute')::numeric
      )
      from jsonb_array_elements(
        case
          when jsonb_typeof((select auth.jwt()) -> 'amr') = 'array' then (select auth.jwt()) -> 'amr'
          else '[]'::jsonb
        end
      ) as a (entry)
      where jsonb_typeof(a.entry) = 'object'
        and jsonb_typeof(a.entry -> 'timestamp') = 'number'
    ),
    false
  );
$$;

revoke execute on function private.session_recently_verified(uuid)
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 2. RPC (write): the permission to link a provider or to unlink an identity
-- ===========================================================================
-- Always for the account of the verified session (auth.uid()); no account id is accepted.
-- - p_action 'link': p_provider 'google' or 'apple', p_identity_id null;
-- - p_action 'unlink': p_identity_id the id of an identity of the account, p_provider null.
-- Other combinations: 22023. 42501 without a session.
-- Returns true when the permission is written (it replaces the previous one of the same
-- action and lasts 10 minutes); false, writing nothing, when the session was not opened a
-- few minutes ago with a strong method (private.session_recently_verified()) or the
-- identity is not of the account. Every call deletes the expired permissions.
create or replace function public.allow_identity_change(
  p_action text,
  p_provider text default null,
  p_identity_id uuid default null
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not coalesce(
    (p_action = 'link' and p_provider in ('google', 'apple') and p_identity_id is null)
    or (p_action = 'unlink' and p_provider is null and p_identity_id is not null),
    false
  ) then
    raise exception 'invalid parameters' using errcode = '22023';
  end if;

  delete from private.identity_change_grants g
  where g.expires_at <= now();

  if not private.session_recently_verified(v_uid) then
    return false;
  end if;

  if p_action = 'unlink' and not exists (
    select 1
    from auth.identities i
    where i.id = p_identity_id
      and i.user_id = v_uid
  ) then
    return false;
  end if;

  insert into private.identity_change_grants as g (user_id, action, provider, identity_id, expires_at)
  values (v_uid, p_action, p_provider, p_identity_id, now() + interval '10 minutes')
  on conflict (user_id, action) do update
    set provider = excluded.provider,
        identity_id = excluded.identity_id,
        expires_at = excluded.expires_at,
        created_at = now();

  return true;
exception
  -- #706: no detail on a failed write.
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function public.allow_identity_change(text, text, uuid)
  from public, anon, authenticated, service_role;

-- ===========================================================================
-- 3a. Trigger: insert of an identity
-- ===========================================================================
-- Security definer (owner: postgres): the auth service has no privilege on the private
-- schema. The cases are listed at the top of this migration.
create or replace function private.guard_identity_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_identity_email text := lower(coalesce(new.identity_data ->> 'email', ''));
  v_verified boolean := coalesce(new.identity_data ->> 'email_verified', '') = 'true';
  v_email text;
  v_email_change text;
  v_confirmed_at timestamptz;
begin
  -- a. The first identity of the account.
  if not exists (
    select 1
    from auth.identities i
    where i.user_id = new.user_id
  ) then
    return new;
  end if;

  select lower(coalesce(u.email, '')), lower(coalesce(u.email_change, '')), u.email_confirmed_at
    into v_email, v_email_change, v_confirmed_at
  from auth.users u
  where u.id = new.user_id;

  if found and v_identity_email <> '' then
    -- b. Account not yet confirmed, same address.
    if v_confirmed_at is null and v_identity_email = v_email then
      return new;
    end if;

    -- c. Confirmed account, same address verified by the provider.
    if v_confirmed_at is not null and v_verified and v_identity_email = v_email then
      return new;
    end if;

    -- d. The identity «email» of a confirmed change of address.
    if new.provider = 'email'
       and new.provider_id = new.user_id::text
       and v_verified
       and v_email_change <> ''
       and v_identity_email = v_email_change then
      return new;
    end if;
  end if;

  -- e. A valid permission to link this provider: used once.
  delete from private.identity_change_grants g
  where g.user_id = new.user_id
    and g.action = 'link'
    and g.provider = new.provider
    and g.expires_at > now();
  if found then
    return new;
  end if;

  raise exception 'not allowed' using errcode = '42501';
end;
$$;

revoke execute on function private.guard_identity_insert()
  from public, anon, authenticated, service_role;

create trigger on_auth_identity_insert_guard
  before insert on auth.identities
  for each row
  execute function private.guard_identity_insert();

-- ===========================================================================
-- 3b. Trigger: delete of an identity
-- ===========================================================================
create or replace function private.guard_identity_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_confirmed_at timestamptz;
begin
  select u.email_confirmed_at
    into v_confirmed_at
  from auth.users u
  where u.id = old.user_id;

  -- a. The account is being deleted (cascade from auth.users).
  if not found then
    return old;
  end if;

  -- b. Account not yet confirmed.
  if v_confirmed_at is null then
    return old;
  end if;

  -- c. A valid permission to unlink this identity: used once.
  delete from private.identity_change_grants g
  where g.user_id = old.user_id
    and g.action = 'unlink'
    and g.identity_id = old.id
    and g.expires_at > now();
  if found then
    return old;
  end if;

  raise exception 'not allowed' using errcode = '42501';
end;
$$;

revoke execute on function private.guard_identity_delete()
  from public, anon, authenticated, service_role;

create trigger on_auth_identity_delete_guard
  before delete on auth.identities
  for each row
  execute function private.guard_identity_delete();

-- ===========================================================================
-- 3c. Trigger: update of an identity
-- ===========================================================================
create or replace function private.guard_identity_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.provider is distinct from old.provider
     or new.provider_id is distinct from old.provider_id then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke execute on function private.guard_identity_update()
  from public, anon, authenticated, service_role;

create trigger on_auth_identity_update_guard
  before update on auth.identities
  for each row
  execute function private.guard_identity_update();

-- ===========================================================================
-- 4. Purge of the expired permissions
-- ===========================================================================
-- Run by the pg_cron job (as postgres). Returns the number of deleted rows.
create or replace function private.purge_identity_change_grants(p_now timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from private.identity_change_grants g
  where g.expires_at <= p_now;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function private.purge_identity_change_grants(timestamptz)
  from public, anon, authenticated, service_role;
