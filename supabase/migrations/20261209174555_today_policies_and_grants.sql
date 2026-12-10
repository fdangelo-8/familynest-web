-- Issue #514 (DB-5 «Oggi e benvenuto», plan #501): privileges and RLS policies of the
-- personal layout of Oggi, of the cards that close and of the starter list of who joins.
--
-- Who can see what (everything is personal, «Vale solo per te»):
-- - today_tiles, today_card_dismissals, member_join_steps: each adult reads only the rows
--   of their own member, in their own household. The other adults of the same household
--   (administrators included) and every other household read 0 rows. anon has no privilege
--   at all (42501).
-- - Nobody inserts, changes or deletes a row directly from the app (no privilege: 42501):
--   only set_today_layout(), dismiss_today_card(), complete_join_step(),
--   accept_invitation_with_color(), the trigger on calendar_accounts, the foreign keys and
--   the pg_cron job write them. The write policies refuse everything anyway, so that even
--   a privilege given by mistake would not open them.
-- service_role keeps the default privileges of Supabase (administrative key, server only).
-- Membership is checked with `household_id = (select public.current_household_id())` and
-- `member_id = (select private.current_member_id())`. No policy reads another table.

-- ---------------------------------------------------------------------------
-- Privileges on the tables
-- ---------------------------------------------------------------------------
revoke all on table public.today_tiles from anon, authenticated;
revoke all on table public.today_card_dismissals from anon, authenticated;
revoke all on table public.member_join_steps from anon, authenticated;
grant select on table public.today_tiles to authenticated;
grant select on table public.today_card_dismissals to authenticated;
grant select on table public.member_join_steps to authenticated;

-- ---------------------------------------------------------------------------
-- Privileges on functions
-- ---------------------------------------------------------------------------

-- Helpers, trigger functions and the job: the database owner only.
revoke execute on function private.member_join_steps_before_write() from public, anon, authenticated, service_role;
revoke execute on function private.record_calendar_join_step() from public, anon, authenticated, service_role;
revoke execute on function private.purge_today_card_dismissals(timestamptz, uuid) from public, anon, authenticated, service_role;

-- The page: signed-in users only.
revoke execute on function public.get_today_layout() from public, anon;
revoke execute on function public.set_today_layout(public.today_tile[], public.today_tile_size[]) from public, anon;
revoke execute on function public.dismiss_today_card(public.today_card, date, uuid, uuid, uuid) from public, anon;
revoke execute on function public.complete_join_step(public.join_step) from public, anon;
revoke execute on function public.get_my_join_steps() from public, anon;
grant execute on function public.get_today_layout() to authenticated;
grant execute on function public.set_today_layout(public.today_tile[], public.today_tile_size[]) to authenticated;
grant execute on function public.dismiss_today_card(public.today_card, date, uuid, uuid, uuid) to authenticated;
grant execute on function public.complete_join_step(public.join_step) to authenticated;
grant execute on function public.get_my_join_steps() to authenticated;

-- The job for the tests: the administrative key only.
revoke execute on function public.run_today_job(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.run_today_job(uuid, timestamptz) to service_role;

-- Replaced with the same signature: same privileges as before, set again.
revoke execute on function public.accept_invitation_with_color(text, public.member_color) from public, anon;
grant execute on function public.accept_invitation_with_color(text, public.member_color) to authenticated;

-- ---------------------------------------------------------------------------
-- today_tiles
-- ---------------------------------------------------------------------------
drop policy if exists today_tiles_select on public.today_tiles;
create policy today_tiles_select on public.today_tiles
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and member_id = (select private.current_member_id())
  );

drop policy if exists today_tiles_insert on public.today_tiles;
create policy today_tiles_insert on public.today_tiles
  for insert to authenticated
  with check (false);

drop policy if exists today_tiles_update on public.today_tiles;
create policy today_tiles_update on public.today_tiles
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists today_tiles_delete on public.today_tiles;
create policy today_tiles_delete on public.today_tiles
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- today_card_dismissals
-- ---------------------------------------------------------------------------
drop policy if exists today_card_dismissals_select on public.today_card_dismissals;
create policy today_card_dismissals_select on public.today_card_dismissals
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and member_id = (select private.current_member_id())
  );

drop policy if exists today_card_dismissals_insert on public.today_card_dismissals;
create policy today_card_dismissals_insert on public.today_card_dismissals
  for insert to authenticated
  with check (false);

drop policy if exists today_card_dismissals_update on public.today_card_dismissals;
create policy today_card_dismissals_update on public.today_card_dismissals
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists today_card_dismissals_delete on public.today_card_dismissals;
create policy today_card_dismissals_delete on public.today_card_dismissals
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- member_join_steps
-- ---------------------------------------------------------------------------
drop policy if exists member_join_steps_select on public.member_join_steps;
create policy member_join_steps_select on public.member_join_steps
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and member_id = (select private.current_member_id())
  );

drop policy if exists member_join_steps_insert on public.member_join_steps;
create policy member_join_steps_insert on public.member_join_steps
  for insert to authenticated
  with check (false);

drop policy if exists member_join_steps_update on public.member_join_steps;
create policy member_join_steps_update on public.member_join_steps
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists member_join_steps_delete on public.member_join_steps;
create policy member_join_steps_delete on public.member_join_steps
  for delete to authenticated
  using (false);
