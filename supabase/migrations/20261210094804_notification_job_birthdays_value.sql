-- Issue #521 (DB-11 «Compleanni e ricorrenze», R6): the job of the birthdays and of the
-- occasions (9:00, Europe/Rome), for public.run_notification_job(). Only the value here, in
-- a migration of its own: the function that uses it comes in the next migrations.

alter type public.notification_job add value if not exists 'birthdays';
