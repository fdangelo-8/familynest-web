-- Issue #752 («Chi organizza»: one save for the roles, from A18 #551 and PR #750), part 2
-- of 3: public.set_household_organizers().
--
-- Before: the page wrote is_admin with one update per member (who enters first, then who
-- leaves, the caller last). A failure in the middle left the roles half changed. Now the
-- whole set of organisers is saved in one transaction: all or nothing (decision 2 of
-- 11/12 on #551). The page reads the roles again afterwards with a separate query (no
-- reading back after a write).
--
-- p_member_ids is the WHOLE set of who organises after the save: the adults with an
-- account of the caller's household in the list organise, every other member does not.
-- Duplicates count once. The list may leave out the caller (who steps down), as the page
-- does today, as long as somebody organises.
--
-- Checks, in this order (errors without names, ids or other data of a household):
--   1. P0001 'use POST': a Data API method other than POST, before reading anything;
--   2. 42501: no signed-in user, or a user who is not a member of a household;
--   3. 22023: p_client_request_id null;
--   4. the same p_client_request_id again from the same member: the save is already done,
--      nothing changes and nothing is checked again (DATABASE.md, «Retry idempotenti»:
--      before every check of state; the caller may have stepped down in that very save);
--   5. 42501: the caller does not organise (read again after the lock of the household);
--   6. 22023: p_member_ids null, empty, with a null, or with more than 10 ids (a household
--      has at most 10 members): «at least one organiser» is never broken;
--   7. 42501: an id that is not a member of the caller's household (unknown or of another
--      household: the same answer, so nobody learns whether an id exists);
--   8. 22023: a member of the household that is not an adult with an account (a child, a
--      pet, an adult invited or not yet in);
--   9. 42501: in a couple (private.household_is_couple: exactly two members, both adults
--      with an account) both must stay in the list (decision A of 30/11 on #617 and
--      decision 1 of 11/12 on #551; same message as household_members_couple_guard).
-- Then the roles are written: first true for who enters, then false for who leaves, so
-- household_members_guard_update («a household needs at least one administrator») always
-- finds an organiser. The writes run as the owner: the guard triggers of the API roles
-- trust them, and the checks above do their job.
--
-- Lock order (household_lock_order migration): the row of the caller with `for key share`
-- (step 2), the lock of the household (step 4), then the other rows of the household
-- (step 5: the updates of is_admin, the caller's row included, only after step 4).
--
-- Returns nothing: the page reads the roles again.
--
-- Errors of class 23 are raised again without detail (private.raise_without_detail, #706).
-- The privileges are set in the household_organizers_grants migration; the ones given by
-- default are revoked here at once.

create or replace function public.set_household_organizers(
  p_member_ids uuid[],
  p_client_request_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_ids uuid[];
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function set_household_organizers' using errcode = '42501';
  end if;

  -- Step 2: the caller, `for key share` only (see the household_lock_order migration).
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
  for key share;

  if not found then
    raise exception 'permission denied for function set_household_organizers' using errcode = '42501';
  end if;

  if p_client_request_id is null then
    raise exception 'a request id is required' using errcode = '22023';
  end if;

  -- Step 4: the household, same lock as every role rule of household_members.
  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));

  -- The same request again: already saved.
  if exists (
    select 1
    from private.household_organizer_requests r
    where r.member_id = v_member_id
      and r.client_request_id = p_client_request_id
  ) then
    return;
  end if;

  -- The role, read again after the lock.
  if not exists (
    select 1
    from public.household_members m
    where m.id = v_member_id
      and m.is_admin
  ) then
    raise exception 'permission denied for function set_household_organizers' using errcode = '42501';
  end if;

  if p_member_ids is null
     or cardinality(p_member_ids) = 0
     or cardinality(p_member_ids) > 10
     or array_position(p_member_ids, null) is not null then
    raise exception 'from 1 to 10 organisers are required' using errcode = '22023';
  end if;

  v_ids := array(select distinct u.id from unnest(p_member_ids) as u (id));

  if exists (
    select 1
    from unnest(v_ids) as u (id)
    where not exists (
      select 1
      from public.household_members m
      where m.id = u.id
        and m.household_id = v_household_id
    )
  ) then
    raise exception 'permission denied for function set_household_organizers' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.household_members m
    where m.id = any (v_ids)
      and (m.kind <> 'adult' or m.user_id is null)
  ) then
    raise exception 'only adults with an account can organise' using errcode = '22023';
  end if;

  if private.household_is_couple(v_household_id) and exists (
    select 1
    from public.household_members m
    where m.household_id = v_household_id
      and not (m.id = any (v_ids))
  ) then
    raise exception 'in a couple the other adult cannot be removed and roles cannot be taken away'
      using errcode = '42501';
  end if;

  -- Step 5. Who enters first, then who leaves.
  update public.household_members m
  set is_admin = true
  where m.household_id = v_household_id
    and m.id = any (v_ids)
    and not m.is_admin;

  update public.household_members m
  set is_admin = false
  where m.household_id = v_household_id
    and m.is_admin
    and not (m.id = any (v_ids));

  insert into private.household_organizer_requests (household_id, member_id, client_request_id)
  values (v_household_id, v_member_id, p_client_request_id);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function public.set_household_organizers(uuid[], uuid)
  from public, anon, authenticated, service_role;
