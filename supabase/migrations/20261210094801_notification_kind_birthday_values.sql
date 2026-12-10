-- Issue #521 (DB-11 «Compleanni e ricorrenze», R6): the two new kinds of notification. Only
-- `alter type ... add value` in this migration (LEZIONI): a value added with ADD VALUE
-- cannot be used in the transaction that adds it, so the constraints and the functions that
-- use them come in the next migrations.
--
--   occasion_reminder    an occasion (or the birthday of a child) is in 7 days or today
--                        (job of 9:00, Europe/Rome)
--   child_birthday_soon  the birthday of a child is in 30 days (cc1-05), or in 23 days when
--                        the recipient chose «Dopo» on the alert of 30 days

alter type public.notification_kind add value if not exists 'occasion_reminder';
alter type public.notification_kind add value if not exists 'child_birthday_soon';
