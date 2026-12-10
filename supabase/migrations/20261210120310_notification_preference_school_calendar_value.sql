-- Issue #520 (DB-10, R7): the switch «Calendario scolastico» («Avvisami quando esce», cc1-11),
-- for set_notification_preference(). Only the value here, in a migration of its own (a value
-- added with ADD VALUE cannot be used in the transaction that adds it): the column
-- notification_preferences.school_calendar and the functions come in the next migrations.

alter type public.notification_preference add value if not exists 'school_calendar';
