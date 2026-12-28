-- Issue #1109: removes the steps written by mistake by the trigger of #1105 for the accounts
-- confirmed with the administrative API (test users, seed script), before the correction of
-- the after_confirm_step_only_from_mail migration.
--
-- Which rows: the account never had a confirmation mail (confirmation_sent_at is null) and
-- was confirmed less than 5 seconds after its creation. Both conditions, because
-- confirmation_sent_at alone is not enough: Supabase Auth also empties it when the password
-- changes, so a person who confirmed with the link and then saved a password would match it.
-- No person confirms the link of a mail within 5 seconds of signing up, while the
-- administrative API confirms in the same transaction as the creation (milliseconds).
--
-- Where it matters: the hosted project has had the trigger only since the merge of PR #1106
-- and the app is not public yet, so the rows are those of the test users. On a database built
-- from zero (local, CI) it deletes nothing. It touches only private.after_confirm_steps:
-- accounts, profiles and consents stay as they are.

delete from private.after_confirm_steps s
using auth.users u
where u.id = s.user_id
  and u.confirmation_sent_at is null
  and u.email_confirmed_at is not null
  and u.email_confirmed_at < u.created_at + interval '5 seconds';
