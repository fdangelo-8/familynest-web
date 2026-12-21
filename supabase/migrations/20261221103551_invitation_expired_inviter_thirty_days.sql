-- Issue #892 R1 (after #869): the name of who invited is visible for 30 days after the
-- expiry, not forever.
--
-- private.invitation_expired_inviter(p_invitation_id) (replaces 20261220143145, same
-- signature and return type, so `create or replace` keeps its privileges, set again in the
-- invitation_expiry_refinements_grants migration): the one rule of «expired» gets one more
-- condition, expires_at > now() - 30 days, written here and nowhere else.
-- - Up to 30 days after expires_at nothing changes: public.invitation_preview() answers
--   'expired' with only inviter_name, public.request_invitation_link() can notify who
--   invited (with its limits).
-- - From 30 days after expires_at on the invitation counts as «not valid»: the preview
--   answers 'invalid' with every other column null, exactly as for an unknown token or a
--   revoked invitation; the request writes nothing and answers nothing.
-- - The row of the invitation is NOT deleted: in «Il tuo Nest» who organises still sees
--   «Invito scaduto» with «Manda di nuovo» and «Annulla l'invito» (#546).
-- The two public functions are unchanged: they already decide «expired» only through this
-- function. 30 days is the same as the life of the notifications (purge_notifications).
--
-- Every other condition is unchanged: pending, expires_at <= now(), of an adult still
-- without an account, who invited still an adult with an account of the same household.
-- Security invoker, empty search_path, fully qualified names; no API role runs it.

create or replace function private.invitation_expired_inviter(p_invitation_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select inviter.id
  from public.invitations i
  join public.household_members invitee
    on invitee.id = i.member_id
   and invitee.household_id = i.household_id
  join public.household_members inviter
    on inviter.id = i.invited_by_member_id
   and inviter.household_id = i.household_id
  where i.id = p_invitation_id
    and i.status = 'pending'
    and i.expires_at <= now()
    -- #892 R1: the name of who invited lasts 30 days after the expiry (the one place of
    -- this limit).
    and i.expires_at > now() - interval '30 days'
    and invitee.kind = 'adult'
    and invitee.user_id is null
    and inviter.kind = 'adult'
    and inviter.user_id is not null;
$$;
