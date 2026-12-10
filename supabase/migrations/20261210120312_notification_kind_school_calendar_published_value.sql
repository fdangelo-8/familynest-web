-- Issue #520 (DB-10, R7): school_calendar_published, «Il calendario della tua regione è
-- uscito» (cc1-11). Created when the official calendar of a region and school year is
-- inserted. Only the value here, in a migration of its own: the constraints and the
-- functions that use it come in the next migrations.

alter type public.notification_kind add value if not exists 'school_calendar_published';
