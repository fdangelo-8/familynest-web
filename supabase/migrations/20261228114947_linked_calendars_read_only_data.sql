-- Issue #1112 (for #545, A12 Calendari collegati, §6 and §7 of the specification): the
-- linked calendars become read only. FamilyNest reads the events of Google and Outlook and
-- never writes there: no «Entrata e uscita», no «Dove vanno i nuovi impegni», no «Anche su».
--
-- This migration brings the existing rows to the new rule, before the constraints of
-- linked_calendars_read_only_constraints refuse any other value (that migration would fail
-- on a database with old rows otherwise):
-- 1. every calendar becomes «Solo in entrata» (direction = 'incoming'). The triggers of
--    external_calendars do what they already do for this change: before_write clears «Dove
--    vanno i nuovi impegni» (the calendar is no longer eligible), after_write drops the
--    links of the copies sent there with «Anche su» and the pending changes of the outbox.
--    The events of FamilyNest stay; the copies already at the provider stay there, as for
--    every calendar set to «Solo in entrata». Imported events, visibility and the other
--    choices do not change;
-- 2. no calendar is «Dove vanno i nuovi impegni» (already true after 1, repeated so that
--    the rule never depends on the trigger);
-- 3. no event is linked as «sent» any more (already true after 1 for the calendars that were
--    «Entrata e uscita»; repeated for any other row). Deleting the link of a sent event
--    deletes only the link (trigger event_external_links_after_delete): the event stays.
--    Without a «sent» link nothing can queue an update or a deletion in the outbox again;
-- 4. calendar_outbox is emptied: nothing is sent to the providers any more.
--
-- No table, column or function is created here; no personal data is read or copied. Runs
-- as the owner of the tables, so the guards of the app do not apply.

update public.external_calendars c
set direction = 'incoming'
where c.direction <> 'incoming';

update public.external_calendars c
set is_new_events_target = false
where c.is_new_events_target;

delete from public.event_external_links l
where l.origin = 'sent';

delete from public.calendar_outbox;
