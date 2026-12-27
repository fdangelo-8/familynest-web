-- Issue #884 (A20 #553, opinion L2 of legale-privacy): a new job of the account.
-- Only the new value of the enum in this migration (convenzioni-supabase, LEZIONI: ADD VALUE
-- apart from who uses it). Used by public.run_account_job() in the
-- consentless_accounts_purge_functions migration.
--   consentless_accounts  the accounts without the two required consents and without a
--                         Nest, 7 days after their creation

alter type public.account_job add value if not exists 'consentless_accounts';
