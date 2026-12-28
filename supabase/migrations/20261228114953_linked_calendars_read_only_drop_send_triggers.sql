-- Issue #1112 (for #545 §6 and §7): nothing is queued for the providers any more.
--
-- The three triggers on events and event_exceptions that queued in calendar_outbox the
-- changes and the deletions of the events sent with «Anche su» are dropped, with their
-- functions and the helper they shared:
-- - events_queue_sent_update          (private.events_queue_sent_update());
-- - event_exceptions_queue_sent_update (private.event_exceptions_queue_sent_update());
-- - events_queue_sent_delete          (private.events_queue_sent_delete());
-- - private.queue_sent_event_update(uuid).
-- linked_calendars_read_only_data already emptied calendar_outbox and removed the links
-- «sent»; set_event_also_on() is executable by no API role (linked_calendars_read_only_grants).
-- So no write on an event, by any role, can add a row to the outbox again.
--
-- The functions of the synchronisation service on the outbox (claim_calendar_outbox_items,
-- complete_calendar_outbox_item, fail_calendar_outbox_item) stay, for service_role only:
-- with an empty outbox they find nothing. Nothing else changes; no personal data is read.

drop trigger if exists events_queue_sent_update on public.events;
drop trigger if exists event_exceptions_queue_sent_update on public.event_exceptions;
drop trigger if exists events_queue_sent_delete on public.events;

drop function if exists private.events_queue_sent_update();
drop function if exists private.event_exceptions_queue_sent_update();
drop function if exists private.events_queue_sent_delete();
drop function if exists private.queue_sent_event_update(uuid);
