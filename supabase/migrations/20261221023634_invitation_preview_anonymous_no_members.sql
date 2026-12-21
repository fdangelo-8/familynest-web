-- Issue #889 (R3 of A22, #555): no member of the household in the preview of an
-- invitation for who has not signed in.
--
-- public.invitation_preview(p_token) (replaces 20261220143145, same signature, so
-- `create or replace` keeps its privileges: anon, authenticated and service_role, never
-- PUBLIC, as set by 20261220143148):
-- - a caller without a user (anonymous visitor, a session without `sub`, the
--   administrative key) receives `members` as an empty array '{}' for a valid invitation:
--   no initial, no colour, no name of the other members leaves the database before
--   signing in. The public welcome page (07) gets nothing about them;
-- - a signed-in caller keeps exactly the behaviour of before: initial and colour of the
--   other members, and their names only for a caller who has no household yet (the colour
--   page of A22); a caller already in a household gets no names;
-- - everything else is unchanged: status 'valid' / 'expired' / 'invalid' and their columns,
--   security definer, empty search_path, only POST through the Data API, token filter of 64
--   lowercase hexadecimal characters, the rule of «expired» in
--   private.invitation_expired_inviter(), caller_is_member, one row, writes nothing.
--
-- No table, policy or privilege changes.

create or replace function public.invitation_preview(p_token text)
returns table (
  status public.invitation_preview_status,
  household_name text,
  inviter_name text,
  inviter_color public.member_color,
  message text,
  invitee_name text,
  invitee_color public.member_color,
  expires_at timestamptz,
  members public.invitation_preview_member[],
  caller_is_member boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  return query
  with caller as (
    select
      -- #889: without a user (not signed in) no member leaves at all.
      (select auth.uid()) is not null as signed_in,
      (select auth.uid()) is not null
      and not exists (
        select 1
        from public.household_members cm
        where cm.user_id = (select auth.uid())
      ) as with_names
  ),
  -- The pending invitation of an adult without account, valid or expired.
  invitation as (
    select i.id, i.household_id, i.member_id, i.invited_by_member_id, i.message, i.expires_at,
           i.expires_at > now() as is_open
    from public.invitations i
    join public.household_members invitee
      on invitee.id = i.member_id
     and invitee.household_id = i.household_id
    where p_token ~ '^[0-9a-f]{64}$'
      and i.token = p_token
      and i.status = 'pending'
      and invitee.kind = 'adult'
      and invitee.user_id is null
  ),
  preview as (
    select
      'valid'::public.invitation_preview_status as status,
      h.name as household_name,
      inviter.name as inviter_name,
      inviter.color as inviter_color,
      inv.message as message,
      invitee.name as invitee_name,
      invitee.color as invitee_color,
      inv.expires_at as expires_at,
      case
        when not c.signed_in then '{}'::public.invitation_preview_member[]
        else coalesce(
          (
            select array_agg(
              row(
                upper(left(o.name, 1)),
                o.color,
                case when c.with_names then o.name end
              )::public.invitation_preview_member
              order by o.created_at, o.id
            )
            from public.household_members o
            where o.household_id = inv.household_id
              and o.id <> inv.member_id
          ),
          '{}'::public.invitation_preview_member[]
        )
      end as members,
      -- false for anonymous callers: auth.uid() is null and matches no row.
      exists (
        select 1
        from public.household_members me
        where me.household_id = inv.household_id
          and me.user_id = (select auth.uid())
      ) as caller_is_member
    from invitation inv
    cross join caller c
    join public.households h on h.id = inv.household_id
    join public.household_members invitee on invitee.id = inv.member_id
    left join public.household_members inviter
      on inviter.id = inv.invited_by_member_id
     and inviter.household_id = inv.household_id
    where inv.is_open
  ),
  -- Expired: the one rule of private.invitation_expired_inviter() (who invited is still an
  -- adult with an account of the household, the person «Chiedi un link nuovo» notifies).
  -- Only the name leaves.
  expired as (
    select inviter.name as inviter_name
    from invitation inv
    join public.household_members inviter
      on inviter.id = private.invitation_expired_inviter(inv.id)
  )
  select p.status, p.household_name, p.inviter_name, p.inviter_color, p.message, p.invitee_name,
         p.invitee_color, p.expires_at, p.members, p.caller_is_member
  from preview p
  union all
  select 'expired'::public.invitation_preview_status, null::text, e.inviter_name, null::public.member_color,
         null::text, null::text, null::public.member_color, null::timestamptz,
         null::public.invitation_preview_member[], null::boolean
  from expired e
  union all
  select 'invalid'::public.invitation_preview_status, null::text, null::text, null::public.member_color,
         null::text, null::text, null::public.member_color, null::timestamptz,
         null::public.invitation_preview_member[], null::boolean
  where not exists (select 1 from preview)
    and not exists (select 1 from expired);
end;
$$;
