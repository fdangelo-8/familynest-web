-- Issue #521 (DB-11 «Compleanni e ricorrenze», R8): privileges and RLS policies of the
-- occasions, and the privileges of the functions of DB-11.
--
-- Who can see what:
-- - occasions and occasion_members: every adult with an account of the household reads
--   them, administrator or not; every other household reads 0 rows (also its
--   administrator); anon has no privilege at all (42501). The children have no account.
-- - Nobody inserts or changes a row directly from the app (no privilege: 42501): only
--   save_occasion() writes them. The adults of the household delete an occasion («Elimina»);
--   its members go with it (foreign key). The write policies of occasion_members refuse
--   everything, and those of occasions refuse insert and update, so that even a privilege
--   given by mistake would not open them.
-- - No other function reads these tables: not search_household(), not the public wish list
--   (D2), not the invitation preview, not the linked calendars (calendar_outbox: an
--   occasion is not an event and never leaves the app). The helpers of DB-21 (#531) will
--   have no access.
-- service_role keeps the default privileges of Supabase (administrative key, server only).
-- Membership is checked with `household_id = (select public.current_household_id())`: one
-- account belongs to at most one household, the subquery runs once per statement. No policy
-- reads another table.

-- ---------------------------------------------------------------------------
-- Privileges on the tables
-- ---------------------------------------------------------------------------
revoke all on table public.occasions from anon, authenticated;
revoke all on table public.occasion_members from anon, authenticated;
grant select, delete on table public.occasions to authenticated;
grant select on table public.occasion_members to authenticated;

-- The switch «Compleanni» (set_notification_preference() runs as the caller). The table
-- privilege of select already covers the new column.
grant insert (birthdays), update (birthdays) on table public.notification_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Privileges on the functions
-- ---------------------------------------------------------------------------

-- Helpers, trigger functions and the job: only the owner.
revoke execute on function private.occasion_date(integer, integer, integer)
  from public, anon, authenticated, service_role;
revoke execute on function private.occasion_rows(uuid, date, date)
  from public, anon, authenticated, service_role;
revoke execute on function private.occasion_members_after_delete()
  from public, anon, authenticated, service_role;
revoke execute on function private.notifications_birthdays(timestamptz, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.push_content(uuid)
  from public, anon, authenticated, service_role;

-- The pages (signed-in adults only).
revoke execute on function public.save_occasion(uuid, public.occasion_kind, text, integer, integer, integer, uuid[], boolean, boolean)
  from public, anon;
grant execute on function public.save_occasion(uuid, public.occasion_kind, text, integer, integer, integer, uuid[], boolean, boolean)
  to authenticated;
revoke execute on function public.list_occasions(date, date) from public, anon;
grant execute on function public.list_occasions(date, date) to authenticated;
revoke execute on function public.snooze_child_birthday_alert(uuid) from public, anon;
grant execute on function public.snooze_child_birthday_alert(uuid) to authenticated;

-- Created again (one column more): the privileges of before.
revoke execute on function public.get_notification_preferences() from public, anon;
grant execute on function public.get_notification_preferences() to authenticated, service_role;
revoke execute on function public.get_push_content(uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_push_content(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Policies of occasions
-- ---------------------------------------------------------------------------
drop policy if exists occasions_select on public.occasions;
create policy occasions_select on public.occasions
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists occasions_insert on public.occasions;
create policy occasions_insert on public.occasions
  for insert to authenticated
  with check (false);

drop policy if exists occasions_update on public.occasions;
create policy occasions_update on public.occasions
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists occasions_delete on public.occasions;
create policy occasions_delete on public.occasions
  for delete to authenticated
  using (household_id = (select public.current_household_id()));

-- ---------------------------------------------------------------------------
-- Policies of occasion_members
-- ---------------------------------------------------------------------------
drop policy if exists occasion_members_select on public.occasion_members;
create policy occasion_members_select on public.occasion_members
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists occasion_members_insert on public.occasion_members;
create policy occasion_members_insert on public.occasion_members
  for insert to authenticated
  with check (false);

drop policy if exists occasion_members_update on public.occasion_members;
create policy occasion_members_update on public.occasion_members
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists occasion_members_delete on public.occasion_members;
create policy occasion_members_delete on public.occasion_members
  for delete to authenticated
  using (false);
