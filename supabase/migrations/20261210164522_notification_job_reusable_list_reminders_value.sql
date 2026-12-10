-- Issue #523 (DB-13 «Liste da riusare», R9): the job of the reminders of the lists (every five
-- minutes, with the other reminders), for public.run_notification_job(). Only the value here,
-- in a migration of its own: the function that uses it comes in the next migrations.

alter type public.notification_job add value if not exists 'reusable_list_reminders';
