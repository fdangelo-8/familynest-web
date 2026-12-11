-- Issue #528 (DB-18 «Conti»): policies and privileges.
--
-- Who sees what («I conti li vedono solo gli adulti», cc1-33):
-- - expenses: the rule private.expense_visible_to_member() within the caller's household
--   (public.current_household_id()): the author sees their expenses («Solo io» included); the
--   other adults with an account see the shared ones. Other households: 0 rows. anon: no
--   privilege.
-- - expense_settlements, expense_settlement_transfers: every adult with an account of the
--   household («Già saldati»). They hold no «Solo io» expense.
-- - Writes: only create_expense(), update_expense(), settle_expenses() and
--   undo_expense_settlement() (42501 for a direct insert or update). Direct delete of an
--   expense («Elimina») by who sees it, only while it is open (settlement_id null).
-- - private.expense_participants, private.expense_requests: no API role (tables migration).
-- - The expenses never leave through calendar_outbox, the public wish list (D2), the
--   invitation preview, the search, notifications or the pages of the helpers (DB-21): no
--   such function reads these tables. No Realtime publication.
-- service_role keeps the default privileges of Supabase on the three tables of public
-- (administrative key: the fixtures of the tests). Every policy is `to authenticated`.

-- ===========================================================================
-- expenses
-- ===========================================================================
revoke all on table public.expenses from anon, authenticated;
grant select, delete on table public.expenses to authenticated;

drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and private.expense_visible_to_member(is_private, created_by_member_id, (select private.current_member_id()))
  );

drop policy if exists expenses_insert on public.expenses;
create policy expenses_insert on public.expenses
  for insert to authenticated
  with check (false);

drop policy if exists expenses_update on public.expenses;
create policy expenses_update on public.expenses
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists expenses_delete on public.expenses;
create policy expenses_delete on public.expenses
  for delete to authenticated
  using (
    household_id = (select public.current_household_id())
    and settlement_id is null
    and private.expense_visible_to_member(is_private, created_by_member_id, (select private.current_member_id()))
  );

-- ===========================================================================
-- expense_settlements
-- ===========================================================================
revoke all on table public.expense_settlements from anon, authenticated;
grant select on table public.expense_settlements to authenticated;

drop policy if exists expense_settlements_select on public.expense_settlements;
create policy expense_settlements_select on public.expense_settlements
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists expense_settlements_insert on public.expense_settlements;
create policy expense_settlements_insert on public.expense_settlements
  for insert to authenticated
  with check (false);

drop policy if exists expense_settlements_update on public.expense_settlements;
create policy expense_settlements_update on public.expense_settlements
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists expense_settlements_delete on public.expense_settlements;
create policy expense_settlements_delete on public.expense_settlements
  for delete to authenticated
  using (false);

-- ===========================================================================
-- expense_settlement_transfers
-- ===========================================================================
revoke all on table public.expense_settlement_transfers from anon, authenticated;
grant select on table public.expense_settlement_transfers to authenticated;

drop policy if exists expense_settlement_transfers_select on public.expense_settlement_transfers;
create policy expense_settlement_transfers_select on public.expense_settlement_transfers
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists expense_settlement_transfers_insert on public.expense_settlement_transfers;
create policy expense_settlement_transfers_insert on public.expense_settlement_transfers
  for insert to authenticated
  with check (false);

drop policy if exists expense_settlement_transfers_update on public.expense_settlement_transfers;
create policy expense_settlement_transfers_update on public.expense_settlement_transfers
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists expense_settlement_transfers_delete on public.expense_settlement_transfers;
create policy expense_settlement_transfers_delete on public.expense_settlement_transfers
  for delete to authenticated
  using (false);

-- ===========================================================================
-- Functions
-- ===========================================================================

-- The rule used by the policies: evaluated as the caller.
revoke execute on function private.expense_visible_to_member(boolean, uuid, uuid)
  from public, anon, service_role;
grant execute on function private.expense_visible_to_member(boolean, uuid, uuid) to authenticated;

-- Helpers and trigger functions: only the owner (the RPC are security definer).
revoke execute on function private.expense_open_balances(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.expense_open_transfers(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.expense_description(text) from public, anon, authenticated, service_role;
revoke execute on function private.expense_member_has_account(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.expense_lock_adults(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.expenses_sync_participants() from public, anon, authenticated, service_role;
revoke execute on function private.household_members_delete_expenses() from public, anon, authenticated, service_role;

-- RPC of the pages: only authenticated (never anon, nor service_role or public).
revoke execute on function public.create_expense(
  integer, date, text, public.expense_category, uuid, boolean, uuid
) from public, anon, service_role;
grant execute on function public.create_expense(
  integer, date, text, public.expense_category, uuid, boolean, uuid
) to authenticated;

revoke execute on function public.update_expense(
  uuid, integer, date, text, public.expense_category, uuid, boolean
) from public, anon, service_role;
grant execute on function public.update_expense(
  uuid, integer, date, text, public.expense_category, uuid, boolean
) to authenticated;

revoke execute on function public.get_expense_balance() from public, anon, service_role;
grant execute on function public.get_expense_balance() to authenticated;

revoke execute on function public.get_expense_transfers() from public, anon, service_role;
grant execute on function public.get_expense_transfers() to authenticated;

revoke execute on function public.settle_expenses(uuid[], uuid) from public, anon, service_role;
grant execute on function public.settle_expenses(uuid[], uuid) to authenticated;

revoke execute on function public.undo_expense_settlement(uuid) from public, anon, service_role;
grant execute on function public.undo_expense_settlement(uuid) to authenticated;
