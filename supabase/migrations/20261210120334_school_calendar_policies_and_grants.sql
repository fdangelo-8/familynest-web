-- Issue #520 (DB-10 «Calendario scolastico e settimana tipo», R11): policies and privileges.
--
-- Who sees what:
-- - school_calendar_years, school_calendar_periods: the official rows to every signed-in
--   user (they are ours and public, but only with a login); the manual rows only to the
--   adults with an account of their household. Never to anon. No direct write: the official
--   rows only from a migration, the manual ones only from save_manual_school_year() and
--   delete_manual_school_year().
-- - child_school_day_times, school_closures, school_closure_members, school_rides,
--   typical_week_runs: the adults with an account of the household. Writes only from the
--   functions, except «Elimina» of a closure (direct delete; its children go with it).
-- - child_profiles.school_region: readable as the rest of the profile, written only by
--   set_child_school_region().
-- - events.recurrence_until_school_end, events.skip_school_days_off: written by the app as
--   the other fields of an event (update only: create_event() writes them after the
--   members). typical_week_year and copied_from_event_id are written only by
--   apply_typical_week().
-- - The helpers of the helpers (DB-21 #531) do not exist yet: when they come, they must not
--   read these tables (to be written in DB-21).
-- Every policy is `to authenticated`; anon has no privilege at all.

-- ===========================================================================
-- Tables
-- ===========================================================================
revoke all on table public.school_calendar_years from anon, authenticated;
revoke all on table public.school_calendar_periods from anon, authenticated;
revoke all on table public.child_school_day_times from anon, authenticated;
revoke all on table public.school_closures from anon, authenticated;
revoke all on table public.school_closure_members from anon, authenticated;
revoke all on table public.school_rides from anon, authenticated;
revoke all on table public.typical_week_runs from anon, authenticated;

grant select on table public.school_calendar_years to authenticated;
grant select on table public.school_calendar_periods to authenticated;
grant select on table public.child_school_day_times to authenticated;
grant select, delete on table public.school_closures to authenticated;
grant select on table public.school_closure_members to authenticated;
grant select on table public.school_rides to authenticated;
grant select on table public.typical_week_runs to authenticated;

-- school_calendar_years
drop policy if exists school_calendar_years_select on public.school_calendar_years;
create policy school_calendar_years_select on public.school_calendar_years
  for select to authenticated
  using (household_id is null or household_id = (select public.current_household_id()));

drop policy if exists school_calendar_years_insert on public.school_calendar_years;
create policy school_calendar_years_insert on public.school_calendar_years
  for insert to authenticated
  with check (false);

drop policy if exists school_calendar_years_update on public.school_calendar_years;
create policy school_calendar_years_update on public.school_calendar_years
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists school_calendar_years_delete on public.school_calendar_years;
create policy school_calendar_years_delete on public.school_calendar_years
  for delete to authenticated
  using (false);

-- school_calendar_periods
drop policy if exists school_calendar_periods_select on public.school_calendar_periods;
create policy school_calendar_periods_select on public.school_calendar_periods
  for select to authenticated
  using (household_id is null or household_id = (select public.current_household_id()));

drop policy if exists school_calendar_periods_insert on public.school_calendar_periods;
create policy school_calendar_periods_insert on public.school_calendar_periods
  for insert to authenticated
  with check (false);

drop policy if exists school_calendar_periods_update on public.school_calendar_periods;
create policy school_calendar_periods_update on public.school_calendar_periods
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists school_calendar_periods_delete on public.school_calendar_periods;
create policy school_calendar_periods_delete on public.school_calendar_periods
  for delete to authenticated
  using (false);

-- child_school_day_times
drop policy if exists child_school_day_times_select on public.child_school_day_times;
create policy child_school_day_times_select on public.child_school_day_times
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists child_school_day_times_insert on public.child_school_day_times;
create policy child_school_day_times_insert on public.child_school_day_times
  for insert to authenticated
  with check (false);

drop policy if exists child_school_day_times_update on public.child_school_day_times;
create policy child_school_day_times_update on public.child_school_day_times
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists child_school_day_times_delete on public.child_school_day_times;
create policy child_school_day_times_delete on public.child_school_day_times
  for delete to authenticated
  using (false);

-- school_closures
drop policy if exists school_closures_select on public.school_closures;
create policy school_closures_select on public.school_closures
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists school_closures_insert on public.school_closures;
create policy school_closures_insert on public.school_closures
  for insert to authenticated
  with check (false);

drop policy if exists school_closures_update on public.school_closures;
create policy school_closures_update on public.school_closures
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists school_closures_delete on public.school_closures;
create policy school_closures_delete on public.school_closures
  for delete to authenticated
  using (household_id = (select public.current_household_id()));

-- school_closure_members
drop policy if exists school_closure_members_select on public.school_closure_members;
create policy school_closure_members_select on public.school_closure_members
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists school_closure_members_insert on public.school_closure_members;
create policy school_closure_members_insert on public.school_closure_members
  for insert to authenticated
  with check (false);

drop policy if exists school_closure_members_update on public.school_closure_members;
create policy school_closure_members_update on public.school_closure_members
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists school_closure_members_delete on public.school_closure_members;
create policy school_closure_members_delete on public.school_closure_members
  for delete to authenticated
  using (false);

-- school_rides
drop policy if exists school_rides_select on public.school_rides;
create policy school_rides_select on public.school_rides
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists school_rides_insert on public.school_rides;
create policy school_rides_insert on public.school_rides
  for insert to authenticated
  with check (false);

drop policy if exists school_rides_update on public.school_rides;
create policy school_rides_update on public.school_rides
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists school_rides_delete on public.school_rides;
create policy school_rides_delete on public.school_rides
  for delete to authenticated
  using (false);

-- typical_week_runs
drop policy if exists typical_week_runs_select on public.typical_week_runs;
create policy typical_week_runs_select on public.typical_week_runs
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists typical_week_runs_insert on public.typical_week_runs;
create policy typical_week_runs_insert on public.typical_week_runs
  for insert to authenticated
  with check (false);

drop policy if exists typical_week_runs_update on public.typical_week_runs;
create policy typical_week_runs_update on public.typical_week_runs
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists typical_week_runs_delete on public.typical_week_runs;
create policy typical_week_runs_delete on public.typical_week_runs
  for delete to authenticated
  using (false);

-- ===========================================================================
-- New columns of existing tables
-- ===========================================================================
grant update (recurrence_until_school_end, skip_school_days_off) on table public.events to authenticated;
grant select (school_region, school_year) on table public.notifications to authenticated;
grant insert (school_calendar), update (school_calendar) on table public.notification_preferences to authenticated;

-- ===========================================================================
-- Functions
-- ===========================================================================

-- Helpers only for the functions of the owner.
revoke execute on function private.school_year_of(date)
  from public, anon, authenticated, service_role;
revoke execute on function private.effective_school_year_id(uuid, public.school_region, integer)
  from public, anon, authenticated, service_role;
revoke execute on function private.school_day_off(uuid, date)
  from public, anon, authenticated, service_role;
revoke execute on function private.refresh_school_end_until(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.notifications_school_year(timestamptz, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.push_content(uuid)
  from public, anon, authenticated, service_role;

-- Helpers called by functions and triggers that run with the permissions of the caller
-- (the expansion of the events, the trigger events_school_flags): read-only, security
-- definer.
revoke execute on function private.event_skips_school_day(uuid, date) from public, anon, service_role;
grant execute on function private.event_skips_school_day(uuid, date) to authenticated;
revoke execute on function private.event_has_child_member(uuid) from public, anon, service_role;
grant execute on function private.event_has_child_member(uuid) to authenticated;
revoke execute on function private.school_end_until(uuid, timestamptz) from public, anon, service_role;
grant execute on function private.school_end_until(uuid, timestamptz) to authenticated;

-- Trigger functions: nobody executes them directly.
revoke execute on function private.school_calendar_periods_before_write()
  from public, anon, authenticated, service_role;
revoke execute on function private.school_calendar_years_before_update()
  from public, anon, authenticated, service_role;
revoke execute on function private.school_calendar_years_after_insert()
  from public, anon, authenticated, service_role;
revoke execute on function private.child_profiles_after_write()
  from public, anon, authenticated, service_role;
revoke execute on function private.school_closure_members_after_delete()
  from public, anon, authenticated, service_role;
revoke execute on function private.events_school_flags()
  from public, anon, authenticated, service_role;
revoke execute on function private.event_members_school_flags()
  from public, anon, authenticated, service_role;

-- RPC of the pages.
revoke execute on function public.set_child_school_region(uuid[], public.school_region) from public, anon;
grant execute on function public.set_child_school_region(uuid[], public.school_region) to authenticated;

revoke execute on function public.save_child_school_week(uuid, smallint[], time, time, jsonb) from public, anon;
grant execute on function public.save_child_school_week(uuid, smallint[], time, time, jsonb) to authenticated;

revoke execute on function public.save_manual_school_year(public.school_region, integer, date, date, jsonb)
  from public, anon;
grant execute on function public.save_manual_school_year(public.school_region, integer, date, date, jsonb)
  to authenticated;

revoke execute on function public.delete_manual_school_year(public.school_region, integer) from public, anon;
grant execute on function public.delete_manual_school_year(public.school_region, integer) to authenticated;

revoke execute on function public.save_school_closure(
  uuid, uuid[], date, date, public.school_closure_kind, time, text
) from public, anon;
grant execute on function public.save_school_closure(
  uuid, uuid[], date, date, public.school_closure_kind, time, text
) to authenticated;

revoke execute on function public.save_school_rides(jsonb) from public, anon;
grant execute on function public.save_school_rides(jsonb) to authenticated;

revoke execute on function public.list_school_days_off(date, date) from public, anon;
grant execute on function public.list_school_days_off(date, date) to authenticated;

revoke execute on function public.apply_typical_week(integer, uuid[]) from public, anon;
grant execute on function public.apply_typical_week(integer, uuid[]) to authenticated;

-- Functions dropped and created again: the same privileges as before.
revoke execute on function public.create_event(
  text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence,
  smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[],
  uuid, uuid, boolean, boolean
) from public, anon;
grant execute on function public.create_event(
  text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid, public.event_recurrence,
  smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, public.event_field[], uuid[],
  uuid, uuid, boolean, boolean
) to authenticated, service_role;

revoke execute on function public.update_event(
  uuid, date, text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid,
  public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, uuid[],
  uuid, boolean, boolean
) from public, anon;
grant execute on function public.update_event(
  uuid, date, text, timestamptz, timestamptz, public.event_visibility, uuid[], text, uuid,
  public.event_recurrence, smallint[], date, text, boolean, uuid, boolean, boolean, integer, boolean, uuid[],
  uuid, boolean, boolean
) to authenticated, service_role;

revoke execute on function public.list_calendar_events(timestamptz, timestamptz) from public, anon;
grant execute on function public.list_calendar_events(timestamptz, timestamptz) to authenticated, service_role;

revoke execute on function public.get_event_occurrence(uuid, date) from public, anon;
grant execute on function public.get_event_occurrence(uuid, date) to authenticated, service_role;

revoke execute on function public.get_notification_preferences() from public, anon;
grant execute on function public.get_notification_preferences() to authenticated, service_role;

revoke execute on function public.get_push_content(uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_push_content(uuid, uuid) to service_role;
