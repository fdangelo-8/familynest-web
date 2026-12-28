-- Issue #1109 (follows #1105, PR #1106): the step after the confirmation of the address starts
-- only when the person confirms the address with the link of the mail.
--
-- Correction of the functions_and_trigger migration of #1105, whose comment says that the
-- accounts created already confirmed never get the step: that is not true. Supabase Auth
-- creates an account with the administrative API («email_confirm: true», as the test users
-- and the seed script) with an INSERT where email_confirmed_at is null, then confirms it with
-- an UPDATE in the same transaction: the trigger saw a confirmation (verified on the local
-- stack, #1109).
--
-- What tells the two apart, as Supabase Auth writes auth.users (verified on the local stack):
-- - sign-up (and the signup link of the administrative API): before the confirmation the
--   account has confirmation_sent_at, the confirmation_token and a one-time token of type
--   confirmation_token (auth.one_time_tokens). The confirmation (verify with token_hash, or
--   PKCE through /auth/callback) clears the token in the same UPDATE that writes
--   email_confirmed_at; the one-time token is deleted only after it;
-- - creation or update with the administrative API and «email_confirm: true»: no mail was
--   ever prepared, so confirmation_sent_at is null, the confirmation_token is empty and there
--   is no one-time token.
-- The step now starts only when, before the UPDATE, a confirmation mail had been prepared:
-- confirmation_sent_at not null, and the confirmation_token not empty or a one-time token of
-- type confirmation_token still there. Neither of the two alone is enough.
--
-- Unchanged: the trigger on_auth_user_email_confirmed_after_confirm_step (only on UPDATE,
-- when email_confirmed_at goes from null to an instant), the email identity and password
-- condition (never Apple or Google), and the behaviour on an error (decision of the
-- coordinator on PR #1106): if the step cannot be written, the confirmation fails and is
-- rolled back. Class 23 is raised again without detail (#706).

create or replace function private.start_after_confirm_step()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only a confirmation of the mail that was sent: never the administrative API.
  if old.confirmation_sent_at is null
     or (
       coalesce(old.confirmation_token, '') = ''
       and not exists (
         select 1
         from auth.one_time_tokens t
         where t.user_id = new.id
           and t.token_type = 'confirmation_token'
       )
     ) then
    return null;
  end if;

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

comment on function private.start_after_confirm_step() is
  'Trigger of the confirmation of the address (#1105, #1109): starts the step at password only when a confirmation mail had been prepared (confirmation_sent_at, and confirmation_token or a one-time token), for an account with an email identity and a password. Never for an account confirmed with the administrative API. On any error the confirmation fails and is rolled back (decision of the coordinator on PR #1106). Class 23 is raised again without detail (#706).';
