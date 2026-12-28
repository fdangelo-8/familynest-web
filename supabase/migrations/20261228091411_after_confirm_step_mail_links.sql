-- Issue #1109, review of PR #1110 (decision of the coordinator, option A, modifiable by
-- Francesco): the step after the confirmation of the address starts when the address is
-- confirmed with any link that arrived by mail: the confirmation link, a magic link or a
-- recovery link.
--
-- How Supabase Auth (v2.197.0, local stack) confirms an unconfirmed account with a magic link
-- or a recovery link (verify with type email, magiclink or recovery, or PKCE): in one
-- transaction,
--   1. an UPDATE empties recovery_token (recovery_sent_at stays) and the one-time token of
--      type recovery_token is deleted from auth.one_time_tokens;
--   2. then the UPDATE that writes email_confirmed_at.
-- So when the confirmation trigger runs, the code of the link is already gone from the row
-- and from auth.one_time_tokens: only recovery_sent_at is left, which alone is not enough
-- (#1109). The code is caught when it is used instead: two triggers write, for the rest of
-- the transaction only (set_config with is_local), that a mail code of recovery of this
-- account has just been used. The confirmation trigger then reads it.
--
-- The rule of private.start_after_confirm_step(), before the UPDATE that confirms:
-- - a confirmation mail: confirmation_sent_at, and confirmation_token or a one-time token of
--   type confirmation_token (as in after_confirm_step_only_from_mail); or
-- - a magic or recovery mail: recovery_sent_at, and recovery_token, or a one-time token of
--   type recovery_token, or the code of that mail used earlier in the same transaction.
-- The administrative API with «email_confirm: true» prepares no mail and uses no code: no
-- step (CA-1 of #1109). Unchanged: email identity and password (never Apple or Google), and
-- the behaviour on an error (the confirmation fails and is rolled back, PR #1106).
-- Note: newer versions of Supabase Auth empty the password of an unconfirmed account before
-- confirming it with a magic or recovery link; with them such a confirmation gives no step
-- (no password), and the pre-registration password no longer works.

-- ===========================================================================
-- The code of a magic or recovery mail has just been used (transaction only)
-- ===========================================================================
-- Security definer (owner: postgres): it runs inside the transactions of Supabase Auth.
-- It only writes a setting of the current transaction, never a table.
create or replace function private.note_after_confirm_mail_code_used()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'users' then
    perform set_config('familynest.after_confirm_mail_code_user', new.id::text, true);
  else
    perform set_config('familynest.after_confirm_mail_code_user', old.user_id::text, true);
  end if;
  return null;
end;
$$;

revoke execute on function private.note_after_confirm_mail_code_used()
  from public, anon, authenticated, service_role;

create trigger on_auth_user_recovery_code_used_after_confirm_step
  after update of recovery_token on auth.users
  for each row
  when (coalesce(old.recovery_token, '') <> '' and coalesce(new.recovery_token, '') = '')
  execute function private.note_after_confirm_mail_code_used();

create trigger on_auth_recovery_one_time_token_used_after_confirm_step
  after delete on auth.one_time_tokens
  for each row
  when (old.token_type = 'recovery_token')
  execute function private.note_after_confirm_mail_code_used();

-- ===========================================================================
-- The confirmation trigger
-- ===========================================================================
create or replace function private.start_after_confirm_step()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from_confirmation_mail boolean;
  v_from_recovery_mail boolean;
begin
  v_from_confirmation_mail :=
    old.confirmation_sent_at is not null
    and (
      coalesce(old.confirmation_token, '') <> ''
      or exists (
        select 1
        from auth.one_time_tokens t
        where t.user_id = new.id
          and t.token_type = 'confirmation_token'
      )
    );

  v_from_recovery_mail :=
    old.recovery_sent_at is not null
    and (
      coalesce(old.recovery_token, '') <> ''
      or exists (
        select 1
        from auth.one_time_tokens t
        where t.user_id = new.id
          and t.token_type = 'recovery_token'
      )
      or coalesce(current_setting('familynest.after_confirm_mail_code_user', true), '') = new.id::text
    );

  -- Only a confirmation with a link that arrived by mail: never the administrative API.
  if not (v_from_confirmation_mail or v_from_recovery_mail) then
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
  'Trigger of the confirmation of the address (#1105, #1109): starts the step at password only when the address is confirmed with a link that arrived by mail (confirmation, magic or recovery: the instant of the mail and its code), for an account with an email identity and a password. Never for an account confirmed with the administrative API. On any error the confirmation fails and is rolled back (decision of the coordinator on PR #1106). Class 23 is raised again without detail (#706).';

comment on function private.note_after_confirm_mail_code_used() is
  'Triggers of #1109: the code of a magic or recovery mail of this account has just been used. Writes only a setting of the current transaction, read by start_after_confirm_step().';
