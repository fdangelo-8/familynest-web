-- Issue #520 (DB-10, R7): the job of the end of the school year (9:00, Europe/Rome), for
-- public.run_notification_job(). Only the value here, in a migration of its own: the
-- function that uses it comes in the next migrations.

alter type public.notification_job add value if not exists 'school_year';
