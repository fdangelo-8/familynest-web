-- Issue #522 (DB-12 «Turni», R9): policies and privileges.
--
-- Who sees what:
-- - event_ride_rotations, event_ride_rotation_members: the adults of the household who see
--   the event in full (private.can_read_event(), the same rule as the policies of the
--   events): who sees «Occupato» does not know of the rotation, nor who is in it. No write
--   from the API: only set_event_ride() and the triggers (42501 for a direct insert, update
--   or delete). Other households: 0 rows. anon: nothing.
-- - events: the people of a rotation see the event in full for the whole series, like the
--   escort and the pickup (select, update and delete, as #510). Insert unchanged.
-- - event_exceptions.escort_from_series, pickup_from_series: read and written like the other
--   columns of the rides of an occurrence (update_event_occurrence() is security invoker).
-- - ride_assigned: a row of notifications like the others (its select policy uses
--   private.notification_is_visible(): only the recipient, while he sees the event in full).
-- - The rotations never leave through calendar_outbox, the public wish list (D2), the
--   invitation preview or the linked calendars (no such function reads these tables). No
--   Realtime publication. The helpers of DB-21 (#531) do not exist yet: when they come, they
--   must not read the rotations (to be written in DB-21).
-- Every policy is `to authenticated`; no policy reads another table of DB-12 directly.

-- ===========================================================================
-- Tables
-- ===========================================================================
revoke all on table public.event_ride_rotations from anon, authenticated;
revoke all on table public.event_ride_rotation_members from anon, authenticated;

grant select on table public.event_ride_rotations to authenticated;
grant select on table public.event_ride_rotation_members to authenticated;

-- event_ride_rotations
drop policy if exists event_ride_rotations_select on public.event_ride_rotations;
create policy event_ride_rotations_select on public.event_ride_rotations
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and private.can_read_event(event_id)
  );

drop policy if exists event_ride_rotations_insert on public.event_ride_rotations;
create policy event_ride_rotations_insert on public.event_ride_rotations
  for insert to authenticated
  with check (false);

drop policy if exists event_ride_rotations_update on public.event_ride_rotations;
create policy event_ride_rotations_update on public.event_ride_rotations
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists event_ride_rotations_delete on public.event_ride_rotations;
create policy event_ride_rotations_delete on public.event_ride_rotations
  for delete to authenticated
  using (false);

-- event_ride_rotation_members
drop policy if exists event_ride_rotation_members_select on public.event_ride_rotation_members;
create policy event_ride_rotation_members_select on public.event_ride_rotation_members
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and private.can_read_event(event_id)
  );

drop policy if exists event_ride_rotation_members_insert on public.event_ride_rotation_members;
create policy event_ride_rotation_members_insert on public.event_ride_rotation_members
  for insert to authenticated
  with check (false);

drop policy if exists event_ride_rotation_members_update on public.event_ride_rotation_members;
create policy event_ride_rotation_members_update on public.event_ride_rotation_members
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists event_ride_rotation_members_delete on public.event_ride_rotation_members;
create policy event_ride_rotation_members_delete on public.event_ride_rotation_members
  for delete to authenticated
  using (false);

-- ===========================================================================
-- events: the people of a rotation see the event in full (same policies as #510, plus
-- private.is_ride_rotation_member())
-- ===========================================================================
drop policy if exists events_select on public.events;
create policy events_select on public.events
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (
      visibility = 'household'
      or author_member_id = (select private.current_member_id())
      or escort_member_id = (select private.current_member_id())
      or pickup_member_id = (select private.current_member_id())
      or private.is_event_participant(id)
      or (visibility = 'selected' and private.is_event_viewer(id))
      or private.is_ride_rotation_member(id)
    )
  );

drop policy if exists events_update on public.events;
create policy events_update on public.events
  for update to authenticated
  using (
    household_id = (select public.current_household_id())
    and (
      visibility = 'household'
      or author_member_id = (select private.current_member_id())
      or escort_member_id = (select private.current_member_id())
      or pickup_member_id = (select private.current_member_id())
      or private.is_event_participant(id)
      or (visibility = 'selected' and private.is_event_viewer(id))
      or private.is_ride_rotation_member(id)
    )
  )
  with check (
    household_id = (select public.current_household_id())
    and (
      visibility = 'household'
      or author_member_id = (select private.current_member_id())
      or escort_member_id = (select private.current_member_id())
      or pickup_member_id = (select private.current_member_id())
      or private.is_event_participant(id)
      or (visibility = 'selected' and private.is_event_viewer(id))
      or private.is_ride_rotation_member(id)
    )
  );

drop policy if exists events_delete on public.events;
create policy events_delete on public.events
  for delete to authenticated
  using (
    household_id = (select public.current_household_id())
    and (
      visibility = 'household'
      or author_member_id = (select private.current_member_id())
      or escort_member_id = (select private.current_member_id())
      or pickup_member_id = (select private.current_member_id())
      or private.is_event_participant(id)
      or (visibility = 'selected' and private.is_event_viewer(id))
      or private.is_ride_rotation_member(id)
    )
  );

-- ===========================================================================
-- New columns of an existing table
-- ===========================================================================
grant select (escort_from_series, pickup_from_series) on table public.event_exceptions to authenticated;
grant insert (escort_from_series, pickup_from_series) on table public.event_exceptions to authenticated;
grant update (escort_from_series, pickup_from_series) on table public.event_exceptions to authenticated;

-- ===========================================================================
-- Functions
-- ===========================================================================

-- The engine: also for the functions in security invoker that the app calls
-- (get_event_occurrence(), update_event_occurrence(), the triggers of event_exceptions), which
-- read the rotations under their RLS. They only read.
revoke execute on function private.rotation_turn(uuid[], integer) from public, anon, authenticated, service_role;
grant execute on function private.rotation_turn(uuid[], integer) to authenticated;
revoke execute on function private.recurrence_days_between(timestamptz, public.event_recurrence, smallint[], date, date)
  from public, anon, authenticated, service_role;
grant execute on function private.recurrence_days_between(timestamptz, public.event_recurrence, smallint[], date, date)
  to authenticated;
revoke execute on function private.ride_rotation_index(timestamptz, public.event_recurrence, smallint[], date, date)
  from public, anon, authenticated, service_role;
grant execute on function private.ride_rotation_index(timestamptz, public.event_recurrence, smallint[], date, date)
  to authenticated;
revoke execute on function private.event_series_ride(uuid, date, public.ride_leg)
  from public, anon, authenticated, service_role;
grant execute on function private.event_series_ride(uuid, date, public.ride_leg) to authenticated;
revoke execute on function private.event_ride_on(uuid, date, public.ride_leg)
  from public, anon, authenticated, service_role;
grant execute on function private.event_ride_on(uuid, date, public.ride_leg) to authenticated;

-- The helper of the policies of the events.
revoke execute on function private.is_ride_rotation_member(uuid) from public, anon, authenticated, service_role;
grant execute on function private.is_ride_rotation_member(uuid) to authenticated;

-- Helpers only for the owner.
revoke execute on function private.first_occurrence_on_or_after(timestamptz, public.event_recurrence, smallint[], date, date)
  from public, anon, authenticated, service_role;
revoke execute on function private.next_occurrence_days(uuid, date, integer)
  from public, anon, authenticated, service_role;
revoke execute on function private.rotation_starts_on(public.events)
  from public, anon, authenticated, service_role;
revoke execute on function private.event_exception_only_rides(public.event_exceptions)
  from public, anon, authenticated, service_role;
revoke execute on function private.ride_people_checked(uuid, public.ride_mode, uuid[])
  from public, anon, authenticated, service_role;
revoke execute on function private.ride_event_checked(uuid, uuid, public.ride_leg, uuid[])
  from public, anon, authenticated, service_role;
revoke execute on function private.ride_day_checked(public.events, date)
  from public, anon, authenticated, service_role;

-- Trigger functions: nobody executes them directly.
revoke execute on function private.events_ride_rotations_before_update()
  from public, anon, authenticated, service_role;
revoke execute on function private.events_ride_rotations_after_update()
  from public, anon, authenticated, service_role;
revoke execute on function private.household_members_leave_rotations()
  from public, anon, authenticated, service_role;
revoke execute on function private.events_ride_after_rotation_reset()
  from public, anon, authenticated, service_role;
revoke execute on function private.events_ride_copy_after_rotation()
  from public, anon, authenticated, service_role;
revoke execute on function private.events_copy_ride_rotations()
  from public, anon, authenticated, service_role;

-- RPC of the pages (the same privileges as request_ride() and list_calendar_events()).
revoke execute on function public.set_event_ride(uuid, public.ride_leg, public.ride_mode, uuid[]) from public, anon;
grant execute on function public.set_event_ride(uuid, public.ride_leg, public.ride_mode, uuid[]) to authenticated, service_role;

revoke execute on function public.preview_ride_rotation(uuid, public.ride_leg, uuid[], integer) from public, anon;
grant execute on function public.preview_ride_rotation(uuid, public.ride_leg, uuid[], integer) to authenticated, service_role;

revoke execute on function public.set_occurrence_ride(uuid, date, public.ride_leg, uuid, boolean) from public, anon;
grant execute on function public.set_occurrence_ride(uuid, date, public.ride_leg, uuid, boolean) to authenticated, service_role;

revoke execute on function public.reset_occurrence_ride(uuid, date, public.ride_leg) from public, anon;
grant execute on function public.reset_occurrence_ride(uuid, date, public.ride_leg) to authenticated, service_role;

revoke execute on function public.list_event_rides(uuid, date, integer) from public, anon;
grant execute on function public.list_event_rides(uuid, date, integer) to authenticated, service_role;

revoke execute on function public.list_rides(date, date) from public, anon;
grant execute on function public.list_rides(date, date) to authenticated, service_role;

-- Dropped and created again: the same privileges as before.
revoke execute on function public.get_event_occurrence(uuid, date) from public, anon;
grant execute on function public.get_event_occurrence(uuid, date) to authenticated, service_role;
