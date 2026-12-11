-- Issue #531 (DB-21 «Aiutanti», point 1 and 6): the four kinds of notification of the
-- helpers. Only the values here, in a migration of their own (a value added with ADD VALUE
-- cannot be used in the transaction that adds it): the columns, the constraints and the
-- functions that use them come in the next migrations.
--
-- - helper_accepted:       the helper answered «Ok, ci penso io» on an occurrence;
-- - helper_declined:       the helper answered «Non posso»;
-- - helper_expiring:       the last valid day of a helper is in 7 days (job);
-- - helper_link_requested: «Avvisa Marco e Laura» from a link closed by a renewal, a new
--                          link or the expiry.
--
-- Only additions in the future: the values are never renamed nor removed.

alter type public.notification_kind add value if not exists 'helper_accepted';
alter type public.notification_kind add value if not exists 'helper_declined';
alter type public.notification_kind add value if not exists 'helper_expiring';
alter type public.notification_kind add value if not exists 'helper_link_requested';
