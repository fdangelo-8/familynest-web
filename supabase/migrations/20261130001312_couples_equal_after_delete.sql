-- Decision A of Francesco (comment on #617, 30/11): when a household becomes «in coppia»
-- (private.household_is_couple: exactly two members, both adults with an account), the
-- database makes both of them organisers, by itself.
--
-- A household becomes a couple in two ways:
-- - somebody enters (accept_invitation_with_color, R5 of #617): it now calls the same
--   function as below (household_lock_order migration);
-- - a member goes: the third adult leaves («Esci dalla casa») or is removed («Togli»), an
--   adult without account (invited or not) is removed, a child or a pet is removed, or the
--   account of the third adult is deleted (the member row goes with it, on delete cascade).
--   Every one of these is a delete on public.household_members, so one AFTER DELETE
--   trigger covers them all.
-- Giving the role is never blocked by the «in coppia» rules of #652 (only taking it away
-- is), and the writes here run as the owner (security definer), so the guard triggers of
-- household_members trust them.
--
-- Lock order: see the household_lock_order migration. The trigger fires after the row of
-- the member is locked and deleted (step 2), then takes the advisory lock of the household
-- (step 4), then changes the other rows of the household (step 5).
--
-- Execute grants are in the couple_lock_order_grants migration; the new functions are
-- revoked here at once.

-- Makes both adults of a couple organisers; nothing when the household is not a couple or
-- both already organise. The caller must hold the advisory lock of the household. Security
-- invoker: it is called by the security definer trigger below and by
-- accept_invitation_with_color (owner: postgres), so private.household_is_couple() sees
-- every member. Owner only.
create or replace function private.household_make_couple_equal(p_household_id uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  if private.household_is_couple(p_household_id) then
    update public.household_members m
    set is_admin = true
    where m.household_id = p_household_id
      and not m.is_admin;
  end if;
end;
$$;

revoke execute on function private.household_make_couple_equal(uuid)
  from public, anon, authenticated, service_role;

-- After a member goes, if the household is now a couple, both organise. A household being
-- deleted (cascade from households, or deleted by household_members_after_delete when no
-- adult with an account is left) is skipped. Security definer (owner: postgres): the person
-- who leaves is no longer a member and could not change the other rows; the update is
-- trusted by household_members_guard_update.
create or replace function private.household_members_couple_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Step 4 of the lock order: the household (same advisory lock as every role rule).
  perform pg_advisory_xact_lock(hashtextextended(old.household_id::text, 0));

  if not exists (select 1 from public.households h where h.id = old.household_id) then
    return null;
  end if;

  perform private.household_make_couple_equal(old.household_id);
  return null;
end;
$$;

revoke execute on function private.household_members_couple_after_delete()
  from public, anon, authenticated, service_role;

-- Named so that it fires after household_members_after_delete (alphabetical order of the
-- AFTER triggers): the household is already handed over, or deleted, when it runs.
create trigger household_members_couple_after_delete
  after delete on public.household_members
  for each row execute function private.household_members_couple_after_delete();
