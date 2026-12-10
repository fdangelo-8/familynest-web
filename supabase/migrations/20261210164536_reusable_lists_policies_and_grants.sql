-- Issue #523 (DB-13 «Liste da riusare», R2, R6, R7, R10): policies and privileges.
--
-- Who sees what:
-- - reusable_list_templates, reusable_list_template_items: the ready lists are ours and the
--   same for everybody: every signed-in user reads them, never anon. No write from the API:
--   only a migration.
-- - reusable_lists, reusable_list_items, reusable_list_uses, reusable_list_checks: every
--   adult with an account of the household (one account belongs to at most one household:
--   `household_id = (select public.current_household_id())`). Writes only from the functions,
--   except the direct delete of a list (its things, use, checks and attachments go with it)
--   and of a thing (its checks go with it).
-- - reusable_list_uses.event_id and occurrence_date: not readable directly (R5 restricted for
--   privacy in PR #735). They would tell another adult of the household that an event he does
--   not see in full exists, with its id and its day. The app reads them through
--   list_reusable_list_uses(), which empties both when the caller does not see the event in
--   full (private.can_read_event()); the list and its checks stay visible.
-- - event_reusable_lists: only who sees the event in full (private.can_read_event(), the same
--   rule as the policies of the events): who sees «Occupato» does not know of the list.
--   Writes only from set_event_reusable_list().
-- - notifications.reusable_list_id: readable as the other columns of a notification (its
--   select policy uses private.notification_is_visible()).
-- - Nothing for anon. The lists never leave through search_household(), the public wish list,
--   the invitation preview or the linked calendars (no such function reads these tables). No
--   Realtime publication. The helpers of DB-21 (#531) do not exist yet: when they come, they
--   must not read these tables (to be written in DB-21).
-- Every policy is `to authenticated`; no policy reads another table of DB-13.

-- ===========================================================================
-- Tables
-- ===========================================================================
revoke all on table public.reusable_list_templates from anon, authenticated;
revoke all on table public.reusable_list_template_items from anon, authenticated;
revoke all on table public.reusable_lists from anon, authenticated;
revoke all on table public.reusable_list_items from anon, authenticated;
revoke all on table public.reusable_list_uses from anon, authenticated;
revoke all on table public.reusable_list_checks from anon, authenticated;
revoke all on table public.event_reusable_lists from anon, authenticated;

grant select on table public.reusable_list_templates to authenticated;
grant select on table public.reusable_list_template_items to authenticated;
grant select, delete on table public.reusable_lists to authenticated;
grant select, delete on table public.reusable_list_items to authenticated;
-- Every column but event_id and occurrence_date (see above).
grant select (id, household_id, list_id, finished_on, changed_at, created_at)
  on table public.reusable_list_uses to authenticated;
grant select on table public.reusable_list_checks to authenticated;
grant select on table public.event_reusable_lists to authenticated;

-- reusable_list_templates (ours, not data of a household)
drop policy if exists reusable_list_templates_select on public.reusable_list_templates;
create policy reusable_list_templates_select on public.reusable_list_templates
  for select to authenticated
  using (true);

drop policy if exists reusable_list_templates_insert on public.reusable_list_templates;
create policy reusable_list_templates_insert on public.reusable_list_templates
  for insert to authenticated
  with check (false);

drop policy if exists reusable_list_templates_update on public.reusable_list_templates;
create policy reusable_list_templates_update on public.reusable_list_templates
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists reusable_list_templates_delete on public.reusable_list_templates;
create policy reusable_list_templates_delete on public.reusable_list_templates
  for delete to authenticated
  using (false);

-- reusable_list_template_items (ours, not data of a household)
drop policy if exists reusable_list_template_items_select on public.reusable_list_template_items;
create policy reusable_list_template_items_select on public.reusable_list_template_items
  for select to authenticated
  using (true);

drop policy if exists reusable_list_template_items_insert on public.reusable_list_template_items;
create policy reusable_list_template_items_insert on public.reusable_list_template_items
  for insert to authenticated
  with check (false);

drop policy if exists reusable_list_template_items_update on public.reusable_list_template_items;
create policy reusable_list_template_items_update on public.reusable_list_template_items
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists reusable_list_template_items_delete on public.reusable_list_template_items;
create policy reusable_list_template_items_delete on public.reusable_list_template_items
  for delete to authenticated
  using (false);

-- reusable_lists
drop policy if exists reusable_lists_select on public.reusable_lists;
create policy reusable_lists_select on public.reusable_lists
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists reusable_lists_insert on public.reusable_lists;
create policy reusable_lists_insert on public.reusable_lists
  for insert to authenticated
  with check (false);

drop policy if exists reusable_lists_update on public.reusable_lists;
create policy reusable_lists_update on public.reusable_lists
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists reusable_lists_delete on public.reusable_lists;
create policy reusable_lists_delete on public.reusable_lists
  for delete to authenticated
  using (household_id = (select public.current_household_id()));

-- reusable_list_items
drop policy if exists reusable_list_items_select on public.reusable_list_items;
create policy reusable_list_items_select on public.reusable_list_items
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists reusable_list_items_insert on public.reusable_list_items;
create policy reusable_list_items_insert on public.reusable_list_items
  for insert to authenticated
  with check (false);

drop policy if exists reusable_list_items_update on public.reusable_list_items;
create policy reusable_list_items_update on public.reusable_list_items
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists reusable_list_items_delete on public.reusable_list_items;
create policy reusable_list_items_delete on public.reusable_list_items
  for delete to authenticated
  using (household_id = (select public.current_household_id()));

-- reusable_list_uses
drop policy if exists reusable_list_uses_select on public.reusable_list_uses;
create policy reusable_list_uses_select on public.reusable_list_uses
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists reusable_list_uses_insert on public.reusable_list_uses;
create policy reusable_list_uses_insert on public.reusable_list_uses
  for insert to authenticated
  with check (false);

drop policy if exists reusable_list_uses_update on public.reusable_list_uses;
create policy reusable_list_uses_update on public.reusable_list_uses
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists reusable_list_uses_delete on public.reusable_list_uses;
create policy reusable_list_uses_delete on public.reusable_list_uses
  for delete to authenticated
  using (false);

-- reusable_list_checks
drop policy if exists reusable_list_checks_select on public.reusable_list_checks;
create policy reusable_list_checks_select on public.reusable_list_checks
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists reusable_list_checks_insert on public.reusable_list_checks;
create policy reusable_list_checks_insert on public.reusable_list_checks
  for insert to authenticated
  with check (false);

drop policy if exists reusable_list_checks_update on public.reusable_list_checks;
create policy reusable_list_checks_update on public.reusable_list_checks
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists reusable_list_checks_delete on public.reusable_list_checks;
create policy reusable_list_checks_delete on public.reusable_list_checks
  for delete to authenticated
  using (false);

-- event_reusable_lists: the household and who sees the event in full.
drop policy if exists event_reusable_lists_select on public.event_reusable_lists;
create policy event_reusable_lists_select on public.event_reusable_lists
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and private.can_read_event(event_id)
  );

drop policy if exists event_reusable_lists_insert on public.event_reusable_lists;
create policy event_reusable_lists_insert on public.event_reusable_lists
  for insert to authenticated
  with check (false);

drop policy if exists event_reusable_lists_update on public.event_reusable_lists;
create policy event_reusable_lists_update on public.event_reusable_lists
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists event_reusable_lists_delete on public.event_reusable_lists;
create policy event_reusable_lists_delete on public.event_reusable_lists
  for delete to authenticated
  using (false);

-- ===========================================================================
-- New column of an existing table
-- ===========================================================================
grant select (reusable_list_id) on table public.notifications to authenticated;

-- ===========================================================================
-- Functions
-- ===========================================================================

-- Helpers and jobs only for the owner.
revoke execute on function private.archive_reusable_list_uses(timestamptz, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.run_scheduled_reusable_lists_jobs(timestamptz)
  from public, anon, authenticated, service_role;
revoke execute on function private.notifications_reusable_list_reminders(timestamptz, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.push_content(uuid)
  from public, anon, authenticated, service_role;

-- Trigger functions: nobody executes them directly.
revoke execute on function private.reusable_list_uses_event_gone()
  from public, anon, authenticated, service_role;
revoke execute on function private.events_copy_reusable_list()
  from public, anon, authenticated, service_role;

-- RPC of the pages.
revoke execute on function public.create_reusable_list(text, text) from public, anon;
grant execute on function public.create_reusable_list(text, text) to authenticated;

revoke execute on function public.rename_reusable_list(uuid, text) from public, anon;
grant execute on function public.rename_reusable_list(uuid, text) to authenticated;

revoke execute on function public.save_reusable_list_item(uuid, uuid, text, text) from public, anon;
grant execute on function public.save_reusable_list_item(uuid, uuid, text, text) to authenticated;

revoke execute on function public.set_reusable_list_item_checked(uuid, boolean, uuid, date) from public, anon;
grant execute on function public.set_reusable_list_item_checked(uuid, boolean, uuid, date) to authenticated;

revoke execute on function public.restart_reusable_list(uuid) from public, anon;
grant execute on function public.restart_reusable_list(uuid) to authenticated;

revoke execute on function public.finish_reusable_list(uuid) from public, anon;
grant execute on function public.finish_reusable_list(uuid) to authenticated;

revoke execute on function public.list_reusable_list_uses() from public, anon;
grant execute on function public.list_reusable_list_uses() to authenticated;

revoke execute on function public.set_event_reusable_list(uuid, uuid) from public, anon;
grant execute on function public.set_event_reusable_list(uuid, uuid) to authenticated;

-- The job of one household: only service_role (tests) and the owner.
revoke execute on function public.run_reusable_lists_job(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.run_reusable_lists_job(uuid, timestamptz) to service_role;

-- Functions dropped and created again: the same privileges as before.
revoke execute on function public.get_push_content(uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_push_content(uuid, uuid) to service_role;
