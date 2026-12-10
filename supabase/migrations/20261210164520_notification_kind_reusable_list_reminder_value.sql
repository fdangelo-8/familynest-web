-- Issue #523 (DB-13 «Liste da riusare», R9): reusable_list_reminder, «te la ricordiamo la sera
-- prima» (ls1-03). Created at 20:00 (Europe/Rome) of the day before an occurrence of an event
-- with a list attached. Only the value here, in a migration of its own (a value added with
-- ADD VALUE cannot be used in the transaction that adds it): the constraints and the
-- functions that use it come in the next migrations.

alter type public.notification_kind add value if not exists 'reusable_list_reminder';
