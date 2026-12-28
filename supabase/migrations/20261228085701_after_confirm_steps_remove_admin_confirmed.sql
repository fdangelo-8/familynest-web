-- Issue #1109: removes the steps written by mistake by the trigger of #1105 for the accounts
-- confirmed with the administrative API (test users, seed script), before the correction of
-- the after_confirm_step_only_from_mail migration.
--
-- Which rows: the account never had a confirmation mail nor a magic or recovery mail
-- (confirmation_sent_at and recovery_sent_at are null) and was confirmed less than 5 seconds
-- after its creation. All the conditions, because the instants alone are not enough: Supabase
-- Auth also empties them when the password changes, so a person who confirmed with a link and
-- then saved a password would match them. No person confirms the link of a mail within 5
-- seconds of signing up, while the administrative API confirms in the same transaction as the
-- creation (milliseconds).
--
-- Where it matters: the hosted project has had the trigger only since the merge of PR #1106
-- and the app is not public yet, so the rows are those of the test users. On a database built
-- from zero (local, CI) it deletes nothing. It touches only private.after_confirm_steps:
-- accounts, profiles and consents stay as they are.
--
-- The rule is in private.remove_after_confirm_steps_without_mail(), so that pgTAP can run it
-- again on prepared rows. Security invoker, owner postgres; no API role can execute it.
-- Returns how many rows it deleted. It is not a job: this migration runs it once, and no
-- pg_cron job or trigger calls it.

create or replace function private.remove_after_confirm_steps_without_mail()
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from private.after_confirm_steps s
  using auth.users u
  where u.id = s.user_id
    and u.confirmation_sent_at is null
    and u.recovery_sent_at is null
    and u.email_confirmed_at is not null
    and u.email_confirmed_at < u.created_at + interval '5 seconds';

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke execute on function private.remove_after_confirm_steps_without_mail()
  from public, anon, authenticated, service_role;

select private.remove_after_confirm_steps_without_mail();
