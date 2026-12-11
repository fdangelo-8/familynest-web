-- Issue #515 (DB-6 «Animali parte B: cose di ogni giorno a turno»): policies and privileges.
--
-- Who sees what (requirement #460 B: «Niente Solo io», the things of every day are of the
-- whole household):
-- - recurring_todos, recurring_todo_members, recurring_todo_checks: the adults with an account
--   of the household (public.current_household_id()). Other households: 0 rows. anon: nothing.
-- - Writes: only save_recurring_todo() and set_recurring_todo_done() (42501 for a direct
--   insert or update), except the direct delete of a thing («Elimina») by an adult of the
--   household; its people and checks go with it (cascade). The people and the checks are never
--   deleted directly (42501).
-- - private.recurring_todo_requests: no API role (tables migration).
-- - notifications.recurring_todo_id: readable as the other columns of a notification (its
--   select policy uses private.notification_is_visible(): only the recipient, while the thing
--   exists).
-- - The things of every day never leave through calendar_outbox, the public wish list (D2),
--   the invitation preview or the pages of the helpers (DB-21): no such function reads these
--   tables. No Realtime publication (open question 4 of #460: the pages read again when they
--   open and when the user comes back).
-- Every policy is `to authenticated`; no policy reads another table of DB-6.

-- ===========================================================================
-- Tables
-- ===========================================================================
revoke all on table public.recurring_todos from anon, authenticated;
revoke all on table public.recurring_todo_members from anon, authenticated;
revoke all on table public.recurring_todo_checks from anon, authenticated;

grant select, delete on table public.recurring_todos to authenticated;
grant select on table public.recurring_todo_members to authenticated;
grant select on table public.recurring_todo_checks to authenticated;

-- recurring_todos
drop policy if exists recurring_todos_select on public.recurring_todos;
create policy recurring_todos_select on public.recurring_todos
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists recurring_todos_insert on public.recurring_todos;
create policy recurring_todos_insert on public.recurring_todos
  for insert to authenticated
  with check (false);

drop policy if exists recurring_todos_update on public.recurring_todos;
create policy recurring_todos_update on public.recurring_todos
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists recurring_todos_delete on public.recurring_todos;
create policy recurring_todos_delete on public.recurring_todos
  for delete to authenticated
  using (household_id = (select public.current_household_id()));

-- recurring_todo_members
drop policy if exists recurring_todo_members_select on public.recurring_todo_members;
create policy recurring_todo_members_select on public.recurring_todo_members
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists recurring_todo_members_insert on public.recurring_todo_members;
create policy recurring_todo_members_insert on public.recurring_todo_members
  for insert to authenticated
  with check (false);

drop policy if exists recurring_todo_members_update on public.recurring_todo_members;
create policy recurring_todo_members_update on public.recurring_todo_members
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists recurring_todo_members_delete on public.recurring_todo_members;
create policy recurring_todo_members_delete on public.recurring_todo_members
  for delete to authenticated
  using (false);

-- recurring_todo_checks
drop policy if exists recurring_todo_checks_select on public.recurring_todo_checks;
create policy recurring_todo_checks_select on public.recurring_todo_checks
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists recurring_todo_checks_insert on public.recurring_todo_checks;
create policy recurring_todo_checks_insert on public.recurring_todo_checks
  for insert to authenticated
  with check (false);

drop policy if exists recurring_todo_checks_update on public.recurring_todo_checks;
create policy recurring_todo_checks_update on public.recurring_todo_checks
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists recurring_todo_checks_delete on public.recurring_todo_checks;
create policy recurring_todo_checks_delete on public.recurring_todo_checks
  for delete to authenticated
  using (false);

-- ===========================================================================
-- New column of an existing table
-- ===========================================================================
grant select (recurring_todo_id) on table public.notifications to authenticated;

-- ===========================================================================
-- Functions
-- ===========================================================================

-- Helpers and the engine: only the owner (the RPC are security definer).
revoke execute on function private.recurring_todo_turn(public.recurring_todo_rotation, smallint[], date, uuid[], date)
  from public, anon, authenticated, service_role;
revoke execute on function private.recurring_todo_people(uuid, public.recurring_todo_rotation)
  from public, anon, authenticated, service_role;
revoke execute on function private.recurring_todo_turn_on(uuid, date)
  from public, anon, authenticated, service_role;
revoke execute on function private.recurring_todo_clock(public.recurring_todo_time, time)
  from public, anon, authenticated, service_role;
revoke execute on function private.recurring_todo_checked(
  uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_rotation, uuid[]
) from public, anon, authenticated, service_role;
revoke execute on function private.purge_recurring_todo_checks(timestamptz, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.notifications_recurring_todo_turns(timestamptz, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.run_scheduled_recurring_todos_jobs(timestamptz)
  from public, anon, authenticated, service_role;

-- Trigger function: nobody executes it directly.
revoke execute on function private.household_members_leave_recurring_todos()
  from public, anon, authenticated, service_role;

-- Replaced with `create or replace`: privileges unchanged, set again here.
revoke execute on function private.notification_is_visible(uuid) from public, anon, service_role;
grant execute on function private.notification_is_visible(uuid) to authenticated;
revoke execute on function private.push_schedule(uuid, boolean) from public, anon, authenticated, service_role;

-- RPC of the pages: only authenticated (never anon, nor service_role or public).
revoke execute on function public.save_recurring_todo(
  uuid, text, uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_time, time,
  public.recurring_todo_rotation, uuid[], boolean, uuid
) from public, anon, service_role;
grant execute on function public.save_recurring_todo(
  uuid, text, uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_time, time,
  public.recurring_todo_rotation, uuid[], boolean, uuid
) to authenticated;

revoke execute on function public.set_recurring_todo_done(uuid, boolean) from public, anon, service_role;
grant execute on function public.set_recurring_todo_done(uuid, boolean) to authenticated;

revoke execute on function public.list_recurring_todos(date, date) from public, anon, service_role;
grant execute on function public.list_recurring_todos(date, date) to authenticated;

revoke execute on function public.preview_recurring_todo(
  uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_rotation, uuid[]
) from public, anon, service_role;
grant execute on function public.preview_recurring_todo(
  uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_rotation, uuid[]
) to authenticated;

-- The jobs of one household: only service_role (tests) and the owner.
revoke execute on function public.run_recurring_todos_job(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.run_recurring_todos_job(uuid, timestamptz) to service_role;
