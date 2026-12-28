-- Issue #1112 (for #545 §7 point 2, CA-2): the app can no longer ask FamilyNest to write on
-- a linked calendar.
--
-- - external_calendars: the app keeps the update of is_enabled, visibility,
--   counts_for_free_time and weekdays_only (the policy external_calendars_update does not
--   change: only the adult of the calendar, 0 rows for everybody else). The update of
--   direction is revoked: an update of the column by the app is refused with 42501 (and the
--   check of linked_calendars_read_only_constraints refuses 'two_way' for every role);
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

revoke update (direction) on table public.external_calendars from authenticated;

revoke execute on function public.set_new_events_calendar(uuid)
  from public, anon, authenticated, service_role;
revoke execute on function public.set_event_also_on(uuid, boolean)
  from public, anon, authenticated, service_role;
