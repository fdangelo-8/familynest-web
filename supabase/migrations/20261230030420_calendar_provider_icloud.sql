-- Issue #1227 (richiesta-db of #36, iCloud in read only, spec 36-calendari-icloud.md §7
-- point 1): iCloud becomes a provider of the linked calendars, after Google and Outlook.
--
-- A new value of an enum cannot be used in the transaction that adds it: this migration
-- only adds it, and nothing here or in the migrations of the same issue uses it.
--
-- calendar_accounts with provider = 'icloud': provider_account_id is the path of the
-- principal at Apple (not the mail), email is the Apple mail, credentials_ciphertext is the
-- mail and the app-specific password encrypted outside the database (as for Google and
-- Outlook, only the ciphertext is stored). save_calendar_account() and the other functions
-- of the linked calendars accept the new value with no change.
--
-- The revocation queue does not change: private.calendar_accounts_after_delete() queues
-- only 'google', so the credentials of an iCloud account are gone at once when the account
-- is deleted («Scollega», leaving the household, deleting the account). Apple has no
-- revocation service.

alter type public.calendar_provider add value if not exists 'icloud';
