-- One lock order for every function and trigger that takes both a row of
-- public.household_members and the lock of its household (security recommendations of
-- #663). The «in coppia» rules (#652, decision A of 30/11) made more of them take the lock
-- of the household, and two of them took it in the opposite order.
--
-- ===========================================================================
-- THE LOCK ORDER (the one rule; every new function follows it)
-- ===========================================================================
--   1. the row of the account in auth.users (only the deletion of an account);
--   2. the row of public.household_members the operation is about: the caller, or the
--      member that the statement changes or removes;
--   3. the pending invitation of that member (public.invitations), when there is one;
--   4. the lock of the household:
--        pg_advisory_xact_lock(hashtextextended(<household_id>::text, 0));
--   5. only then the other rows of the household: the other members (heir, couple), the
--      household itself, the notifications.
-- Steps 2 and 3 come first because a plain delete or update of a member (the Data API:
-- «Togli», «Esci dalla casa», a change of role) always locks its row before any trigger
-- can run: no trigger can take the household before the row. So everything else takes the
-- row first too. Steps not needed are skipped; an order is never inverted.
--
-- THE STRENGTH OF STEP 2 (review of #668): at step 2 a function takes only `for key share`
-- on the row of the member. A stronger lock on that row (`for no key update`, `for
-- update`, an update or a delete of it) comes only after step 4. Why: step 5 of other
-- operations updates is_admin of another member (the heir, the couple made equal), which
-- takes `for no key update` on that row. `for key share` does not conflict with it, so a
-- function waiting at step 4 never holds a row that the holder of the household needs at
-- step 5. `for key share` still keeps the row from being deleted and its keys (id,
-- household_id) from changing, so after step 4 the function reads again what can have
-- changed (is_admin) and decides on that.
--
-- THE LIMIT (what no order avoids): a plain delete or update of a member from the Data
-- API («Esci dalla casa», «Togli», a change of role) takes the strong lock on its row by
-- itself, before any trigger. So two of them in the same household at the same moment can
-- still wait for each other, when step 5 of one (the heir, the couple made equal) updates
-- the very row the other has locked. For example the third adult leaves while one of the
-- two left leaves too. PostgreSQL then cancels one of the two transactions (40P01,
-- deadlock detected) after about one second: that one writes nothing, the other goes
-- through, and the person can try again. No data is damaged and no rule is broken.
--
-- Where each one is:
-- - household_members_guard_update, household_members_couple_guard (before triggers) and
--   household_members_after_delete, household_members_couple_after_delete (after
--   triggers): the statement has locked the row (2, strong: see the limit), the trigger
--   takes the household (4), then the heir or the couple (5). Unchanged, except the new
--   couple trigger.
-- - invite_adult (#663): the caller with `for key share` (2), the household (4), the role
--   read again, the new member and its invitation. Already in this order, unchanged.
-- - renew_invitation: the member (2), its invitation (3). Unchanged. Its `for update` is on
--   an adult without account, whom no step 5 ever updates.
-- - accept_invitation_with_color: before, `for update of i, m` locked the invitation
--   before the member (3 before 2, the opposite of renew_invitation). Now: the member (2),
--   the invitation (3), the household (4) before every check that reads the household,
--   then the couple and the notifications (5). Replaced below. Its `for update` at step 2
--   is on the invitee, an adult without account, whom no step 5 ever updates.
-- - delete_own_account: before, the household (4) and only then the account and the member
--   (deleted by private.delete_account, 1 and 2). Now: the account (1), the member
--   (2, `for key share`), the household (4), then the deletion. Replaced below.
-- - request_account_deletion: before, the household (4) and only then the member (2).
--   Now: the account (1, `for key share`, the request refers to it), the member (2, `for
--   key share`), the household (4), the role read again, then the heir (5). Replaced below.
-- - the job (private.account_deletions → private.delete_account): the account (1), the
--   member by the cascade (2, strong: see the limit), the household in the triggers (4).
--   Unchanged.
--
-- The three functions keep signature, return type, checks, errors and results, so
-- `create or replace` keeps their execute privileges (set again in the
-- couple_lock_order_grants migration).

-- ===========================================================================
-- accept_invitation_with_color
-- ===========================================================================
-- Same function as 20261127151323 (R5 of #617), with:
-- - the lock order above: the invitation is found without a lock, then the member row is
--   locked (`for update`), then the invitation (`for update`, every condition checked again
--   on the locked rows), then the household;
-- - in a couple, both organise (decision A of 30/11): private.household_make_couple_equal()
--   instead of the role given to who enters only. In a couple of two, who invited always
--   organises already, so the result is the same as before in every household where it
--   could happen.
-- Same errors: P0001 'use POST', 42501 'not authenticated', 22023 'color is required',
-- P0001 'user already belongs to a household', P0001 'invalid invitation', 23505 'color
-- already taken'; same member_joined notifications.
create or replace function public.accept_invitation_with_color(
  p_token text,
  p_color public.member_color
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invitation_id uuid;
  v_member_id uuid;
  v_invitation public.invitations%rowtype;
  v_current_color public.member_color;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_color is null then
    raise exception 'color is required' using errcode = '22023';
  end if;

  if exists (select 1 from public.household_members m where m.user_id = v_uid) then
    raise exception 'user already belongs to a household' using errcode = 'P0001';
  end if;

  -- Find the invitation, without locking anything yet.
  select i.id, i.member_id into v_invitation_id, v_member_id
  from public.invitations i
  join public.household_members m
    on m.id = i.member_id
   and m.household_id = i.household_id
  where p_token ~ '^[0-9a-f]{64}$'
    and i.token = p_token
    and i.status = 'pending'
    and i.expires_at > now()
    and m.kind = 'adult'
    and m.user_id is null;

  if not found then
    raise exception 'invalid invitation' using errcode = 'P0001';
  end if;

  -- Step 2: the member.
  select m.color into v_current_color
  from public.household_members m
  where m.id = v_member_id
    and m.kind = 'adult'
    and m.user_id is null
  for update;

  if not found then
    raise exception 'invalid invitation' using errcode = 'P0001';
  end if;

  -- Step 3: its invitation, every condition checked again on the locked row.
  select i.* into v_invitation
  from public.invitations i
  where i.id = v_invitation_id
    and i.member_id = v_member_id
    and i.token = p_token
    and i.status = 'pending'
    and i.expires_at > now()
  for update;

  if not found then
    raise exception 'invalid invitation' using errcode = 'P0001';
  end if;

  -- Step 4: the household, same lock as the other role rules.
  perform pg_advisory_xact_lock(hashtextextended(v_invitation.household_id::text, 0));

  if p_color <> v_current_color and exists (
    select 1
    from public.household_members o
    where o.household_id = v_invitation.household_id
      and o.id <> v_invitation.member_id
      and o.color = p_color
  ) then
    raise exception 'color already taken' using errcode = '23505';
  end if;

  update public.household_members m
  set user_id = v_uid,
      joined_at = now(),
      is_admin = false,
      color = p_color
  where m.id = v_invitation.member_id;

  -- Step 5. #617 R5 and decision A of 30/11: in a couple, both organise.
  perform private.household_make_couple_equal(v_invitation.household_id);

  update public.invitations i
  set status = 'accepted',
      accepted_at = now()
  where i.id = v_invitation.id;

  insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id)
  select v_invitation.household_id, m.id, 'member_joined', v_invitation.member_id
  from public.household_members m
  where m.household_id = v_invitation.household_id
    and m.id <> v_invitation.member_id
    and m.kind = 'adult'
    and m.user_id is not null
  order by m.id
  on conflict do nothing;

  return v_invitation.household_id;
end;
$$;

-- ===========================================================================
-- delete_own_account
-- ===========================================================================
-- Same function as 20261127191120 (#513): same signature, checks, errors (P0001, 42501,
-- 22004, FN003) and deletion through private.delete_account(). Only the lock order
-- changes: the account (1) and the member row (2, `for key share`) before the household
-- (4); the row is deleted (strong lock) only after step 4, by private.delete_account().
create or replace function public.delete_own_account(p_expect_household_deletion boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_household_id uuid;
  v_deletes_household boolean := false;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_expect_household_deletion is null then
    raise exception 'the expected outcome is required' using errcode = '22004';
  end if;

  -- Step 1: the account (private.delete_account() deletes it).
  perform 1
  from auth.users u
  where u.id = v_uid
  for update;

  -- Step 2: the member row (it goes with the account). Only `for key share`: it cannot be
  -- deleted nor move to another household meanwhile, and step 5 of another operation can
  -- still give it the role (see the strength of step 2 at the top).
  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = v_uid
  for key share;

  if v_household_id is not null then
    -- Step 4: same lock as household_members_after_delete: no other adult of the household
    -- leaves or deletes the account between this check and the deletion.
    perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));
    v_deletes_household := not exists (
      select 1
      from public.household_members m
      where m.household_id = v_household_id
        and m.user_id is not null
        and m.user_id <> v_uid
    );
  end if;

  if v_deletes_household is distinct from p_expect_household_deletion then
    raise exception 'account deletion outcome changed' using errcode = 'FN003';
  end if;

  perform private.delete_account(v_uid, now());
end;
$$;

-- ===========================================================================
-- request_account_deletion
-- ===========================================================================
-- Same function as 20261127191120 (#513): same signature, checks, errors (P0001, 42501,
-- 22004, FN003), handover, sessions and result. Only the lock order changes: the account
-- (1, `for key share`: the request refers to it) and the member row (2, `for key share`)
-- before the household (4); the role read again after it; the heir after that (5).
create or replace function public.request_account_deletion(p_expect_household_deletion boolean)
returns date
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_is_admin boolean := false;
  v_deletes_household boolean := false;
  v_heir uuid;
  v_delete_on date;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_expect_household_deletion is null then
    raise exception 'the expected outcome is required' using errcode = '22004';
  end if;

  -- Step 1: the account.
  perform 1
  from auth.users u
  where u.id = v_uid
  for key share;

  -- Step 2: the member row. Only `for key share` (see the strength of step 2 at the top):
  -- it cannot be deleted nor move to another household, but its role can still change
  -- until step 4, so it is read again after the lock of the household.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
  for key share;

  if v_household_id is not null then
    -- Step 4: same lock as delete_own_account() and the role rules of household_members.
    perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));

    -- The role, read again now: taking a role away and every step 5 of the household
    -- (heir, couple) wait for this lock. A role given meanwhile only adds an organiser.
    select m.is_admin into v_is_admin
    from public.household_members m
    where m.id = v_member_id;

    v_deletes_household := not exists (
      select 1
      from public.household_members m
      where m.household_id = v_household_id
        and m.user_id is not null
        and m.user_id <> v_uid
    );
  else
    v_is_admin := false;
  end if;

  if v_deletes_household is distinct from p_expect_household_deletion then
    raise exception 'account deletion outcome changed' using errcode = 'FN003';
  end if;

  -- One request per account: a second one (for example a second tap) changes nothing.
  perform pg_advisory_xact_lock(hashtextextended('private.account_deletion_requests:' || v_uid::text, 0));
  select r.delete_on into v_delete_on
  from private.account_deletion_requests r
  where r.user_id = v_uid;
  if found then
    return v_delete_on;
  end if;

  -- Step 5: the heir.
  if v_member_id is not null
     and not v_deletes_household
     and v_is_admin
     and not exists (
       select 1
       from public.household_members m
       where m.household_id = v_household_id
         and m.is_admin
         and m.id <> v_member_id
     ) then
    v_heir := private.household_heir(v_household_id, v_member_id);

    update public.household_members m
    set is_admin = true
    where m.id = v_heir;

    update public.household_members m
    set is_admin = false
    where m.id = v_member_id;

    insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id)
    values (v_household_id, v_heir, 'household_handed_over', v_member_id);
  end if;

  if v_member_id is not null then
    delete from public.push_subscriptions ps
    where ps.member_id = v_member_id;
  end if;

  delete from auth.refresh_tokens r
  where r.user_id = v_uid::text;

  delete from auth.sessions s
  where s.user_id = v_uid;

  v_delete_on := (now() at time zone 'Europe/Rome')::date + 14;

  insert into private.account_deletion_requests (user_id, household_id, delete_on, deletes_household)
  values (v_uid, v_household_id, v_delete_on, v_deletes_household);

  return v_delete_on;
end;
$$;
