-- Issue #1109, second review of PR #1110 (decision of the coordinator, modifiable by
-- Francesco): the step after the confirmation of the address does not depend on the version
-- of Supabase Auth.
--
-- Versions: the local stack and the CI run Supabase Auth v2.197.0 (from the CLI of
-- package.json); the version of the hosted project is still to be verified (#1116).
-- From v2.198.0 (supabase/auth PR #2887) Auth empties the password of an unconfirmed account
-- when it is confirmed with a magic or recovery link, and already when a magic link is
-- requested. With the rule of after_confirm_step_mail_links (email identity and a password)
-- such a confirmation would give no step on those versions.
--
-- The rule now: for a confirmation with a link that arrived by mail (confirmation, magic or
-- recovery, as in after_confirm_step_mail_links) the email identity is enough, with or
-- without a password. The person chooses the password in the step, which is what the step is
-- for. Unchanged:
-- - Apple and Google never get the step: Supabase Auth removes the email identity of an
--   unconfirmed account before confirming it through a provider, and an account created by a
--   provider has none;
-- - the administrative API with «email_confirm: true» prepares no mail and uses no code: no
--   step (CA-1 of #1109);
-- - on an error the confirmation fails and is rolled back (PR #1106); class 23 is raised
--   again without detail (#706).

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

  -- The email identity is enough, with or without a password: never Apple or Google.
  if not exists (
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
  'Trigger of the confirmation of the address (#1105, #1109): starts the step at password only when the address is confirmed with a link that arrived by mail (confirmation, magic or recovery: the instant of the mail and its code), for an account with an email identity, with or without a password. Never for Apple or Google, never for an account confirmed with the administrative API. On any error the confirmation fails and is rolled back (decision of the coordinator on PR #1106). Class 23 is raised again without detail (#706). Auth: v2.197.0 in CI, hosted project to verify (#1116).';
