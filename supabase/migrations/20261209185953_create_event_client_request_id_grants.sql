-- Issue #692 (DB-24): privileges of events.client_request_id and of the new signature of
-- create_event().
--
-- - create_event() is security invoker: signed-in users need to write the column on
--   insert. Never on update: the value of an event does not change. anon gets nothing.
-- - Reading: the column follows the select privilege of the table and the RLS policies of
--   events (only who sees the event in full). The calendar functions never return it.
-- - create_event(): signed-in users only, never anon (same as #510).

grant insert (client_request_id) on table public.events to authenticated;

revoke execute on function public.create_event(
  text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid,
  public.event_recurrence, smallint[], date, text,
  boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid
) from public, anon;
grant execute on function public.create_event(
  text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid,
  public.event_recurrence, smallint[], date, text,
  boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[], uuid
) to authenticated;
