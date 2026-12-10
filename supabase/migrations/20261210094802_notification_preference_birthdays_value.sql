-- Issue #521 (DB-11 «Compleanni e ricorrenze», R6): the switch «Compleanni» of cb1-45, for
-- set_notification_preference(). Only the value here, in a migration of its own: the column
-- notification_preferences.birthdays and the functions come in the next migrations.

alter type public.notification_preference add value if not exists 'birthdays';
