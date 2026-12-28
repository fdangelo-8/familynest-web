-- Issue #1112 (for #545 §7 point 2, CA-2): the app can no longer ask FamilyNest to write on
-- a linked calendar.
--
-- - external_calendars: the privileges do not change. The app keeps the update of
--   is_enabled, visibility, counts_for_free_time, weekdays_only and direction (the policy
--   external_calendars_update does not change: only the adult of the calendar, 0 rows for
--   everybody else). The column grant on direction stays on purpose: the page of today
--   saves the four choices of a calendar in one update that always names direction
--   (saveCalendarChoices), and revoking it would refuse with 42501 also the save of
--   visibility, «Liberi insieme» and «Solo giorni feriali». The direction still cannot
--   change: the check external_calendars_direction_incoming of
--   linked_calendars_read_only_constraints refuses every value but 'incoming' (23514) for
--   every role, so the app can only write the value it already has (CA-2). When the pages
--   stop naming the column (#545 §6), a new migration can revoke it;
-- - set_new_events_calendar(uuid) («Dove vanno i nuovi impegni») and
--   set_event_also_on(uuid, boolean) («Anche su»): execute revoked from every API role
--   (authenticated, and service_role, which no part of the app uses for them; anon and
--   public never had it). The functions stay, owned by the database owner only, until the
--   pages stop calling them (#545 §6): a call through the Data API is refused with 42501
--   before the body runs. get_event_calendar_link() and count_imported_events() keep their
--   grants.
--
-- No policy is created or changed. calendar_outbox, event_external_links and
-- calendar_credential_revocations keep no privilege for the API roles.

revoke execute on function public.set_new_events_calendar(uuid)
  from public, anon, authenticated, service_role;
revoke execute on function public.set_event_also_on(uuid, boolean)
  from public, anon, authenticated, service_role;
