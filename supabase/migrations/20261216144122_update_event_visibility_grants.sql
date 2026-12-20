-- Issue #825: privileges of public.update_event_visibility() (update_event_visibility_function
-- migration).
--
-- Only signed-in users: the function works only for the author of the event, a member with
-- an account. Never anon, never PUBLIC. No new table, column or policy: the function runs as
-- the caller under the RLS policies and the column privileges of events, event_viewers and
-- event_exceptions that already exist.

revoke execute on function public.update_event_visibility(uuid, date, public.event_visibility, uuid[])
  from public, anon, service_role;
grant execute on function public.update_event_visibility(uuid, date, public.event_visibility, uuid[])
  to authenticated;
