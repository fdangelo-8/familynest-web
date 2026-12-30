-- Issue #1149 (after #1139, PR #1146): the three functions of the synchronisation service on
-- calendar_outbox are dropped. Since #1112 the linked calendars are read only, nothing queues
-- rows (linked_calendars_read_only_drop_send_triggers) and, since #1139, the service no
-- longer calls them:
-- - claim_calendar_outbox_items(integer, boolean, uuid, timestamptz);
-- - complete_calendar_outbox_item(uuid, text, text, uuid);
-- - fail_calendar_outbox_item(uuid, timestamptz, uuid).
-- The older overloads (complete with three arguments, fail with two) were already dropped by
-- calendar_outbox_claim_functions; they are dropped here too, with if exists, so that no
-- version is left on any database.
--
-- Dropping a function drops its privileges with it: the execute of service_role granted by
-- calendar_outbox_claim_grants goes away (the app and anon never had it). No policy refers to
-- these functions; no trigger, view or pg_cron job calls them.
--
-- The table calendar_outbox, the type calendar_outbox_action and the other functions that
-- still read the table (get_event_calendar_link, external_calendars_after_write,
-- set_event_also_on, set_new_events_calendar) stay: their removal is #1318. No personal
-- data is read or changed.

drop function if exists public.claim_calendar_outbox_items(integer, boolean, uuid, timestamptz);
drop function if exists public.complete_calendar_outbox_item(uuid, text, text, uuid);
drop function if exists public.fail_calendar_outbox_item(uuid, timestamptz, uuid);

drop function if exists public.complete_calendar_outbox_item(uuid, text, text);
drop function if exists public.fail_calendar_outbox_item(uuid, timestamptz);
