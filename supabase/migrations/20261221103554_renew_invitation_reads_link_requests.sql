-- Issue #892 R2 (after #869): «Manda di nuovo» marks as read the notices «… chiede un link
-- nuovo» of that person.
--
-- public.renew_invitation(p_member_id) (replaces 20261127151323 as rewritten by
-- 20261210075431 with the handler of #706; same signature and return type, so `create or
-- replace` keeps its privileges, set again in the invitation_expiry_refinements_grants
-- migration). Everything of before is unchanged: only POST, only who organises, the member
-- an adult without account of the caller's household (42501 / 22023 as before), a valid
-- pending invitation → nothing changes, an expired one → revoked and a new one of 7 days,
-- none → a new one of 7 days. New, only when a new invitation is created, in the same
-- transaction:
-- - read_at = now() on every UNREAD notification invitation_link_requested of the household
--   of the caller whose actor is p_member_id, for any recipient (also when who sends again
--   is another adult who organises, not who invited);
-- - notices already read keep their read_at; nothing is deleted (the read notice stays in
--   Notifiche and purge_notifications removes it after 30 days);
-- - with a valid invitation the function returns before, and the notifications are not
--   touched.
-- Lock order of 20261130001315: the member (2), its pending invitation (3), no household
-- lock (4 skipped), the notifications last (5). Who asks for a new link
-- (request_invitation_link) takes the same member row before the invitation, so the two
-- never wait for each other in opposite order; once this transaction commits the old
-- invitation is revoked and a late request writes nothing.
-- Errors without personal data (#706): the outermost block ends with the handler of class 23.

create or replace function public.renew_invitation(p_member_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_caller_member_id uuid;
  v_member public.household_members%rowtype;
  v_invitation public.invitations%rowtype;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function renew_invitation' using errcode = '42501';
  end if;

  select m.household_id, m.id into v_household_id, v_caller_member_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.is_admin;

  if not found then
    raise exception 'permission denied for function renew_invitation' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member.
  select m.* into v_member
  from public.household_members m
  where m.id = p_member_id
    and m.household_id = v_household_id
  for update;

  if not found then
    raise exception 'permission denied for function renew_invitation' using errcode = '42501';
  end if;

  if v_member.kind <> 'adult' or v_member.user_id is not null then
    raise exception 'only an adult without account can be invited' using errcode = '22023';
  end if;

  -- Step 3: its pending invitation.
  select i.* into v_invitation
  from public.invitations i
  where i.member_id = v_member.id
    and i.status = 'pending'
  for update;

  if found then
    if v_invitation.expires_at > now() then
      -- Still valid: nothing changes, the notifications neither.
      return;
    end if;

    update public.invitations i
    set status = 'revoked'
    where i.id = v_invitation.id;
  end if;

  insert into public.invitations (household_id, member_id, invited_by_member_id)
  values (v_household_id, v_member.id, v_caller_member_id);

  -- #892 R2, step 5 (last): the request for a new link is answered. Only the unread ones of
  -- this person in this household, for every recipient.
  update public.notifications n
  set read_at = now()
  where n.household_id = v_household_id
    and n.kind = 'invitation_link_requested'
    and n.actor_member_id = v_member.id
    and n.read_at is null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
