-- Issue #869 (DB-8 #517): the expired invitation and «Chiedi un link nuovo».
-- For A23 #556 (`/accesso/link-scaduto?tipo=invito`, points 1-3 of its richiesta-db) and
-- A22 #555 (R1, R2 of `docs/specifiche/555-invito-ricevuto.md` §7).
--
-- 0. private.invitation_expired_inviter(p_invitation_id): the one rule of «expired» (LEZIONI:
--    a rule of visibility lives in one function in private). It gives who invited when the
--    invitation is pending, expires_at <= now(), of an adult still without an account, and
--    who invited is still an adult with an account of the same household; null otherwise.
--    Both public functions below use it and nothing else to decide «expired».
-- 1. public.invitation_preview(p_token) (replaces 20261118002241; dropped and created again
--    because its output columns change, privileges in the next migration):
--    - R2: new output column inviter_color (after inviter_name), the colour of who invited,
--      for the dot of the page; null when who invited is no longer in the household;
--    - R1 / A23 point 1: new status 'expired' for a pending invitation with
--      expires_at <= now(), of an adult still without an account, when who invited is still
--      an adult with an account of the same household. With 'expired' the row carries ONLY
--      inviter_name (the name as saved in household_members.name); every other column is
--      null: nothing else of the household, not even the colour, the name of the household
--      or of the invited adult. Revoked, accepted, unknown, malformed, of a member who has
--      an account, or expired without who invited → 'invalid' with every other column null,
--      exactly as before: the caller cannot tell these cases apart.
--    - Everything else is unchanged: security definer, empty search_path, only POST through
--      the Data API, token filter of 64 lowercase hexadecimal characters, the rules of the
--      member names and of caller_is_member, one row, writes nothing.
-- 2. public.request_invitation_link(p_token) (A23 point 2): «Chiedi un link nuovo» from an
--    expired invitation. When the token is of an invitation that the preview calls
--    'expired', who invited receives one notification invitation_link_requested (the
--    invited adult as actor), within the limit: at most one notice every 24 hours and at
--    most 3 for the same invitation (private.invitation_link_requests, tables migration).
--    In every other case (limit reached, invitation valid, revoked, accepted, unknown,
--    malformed token, who invited gone) nothing is written and the answer is the same: no
--    value, no error. An error only for a technical problem. An unread notice of the same
--    invited adult to the same person is replaced, so the bell shows at most one.
--    Anonymous and signed-in callers (the page has no session), only POST through the
--    Data API. Lock order of 20261130001315: the invitation is read without a lock (who is
--    invited and who invited); then the two member rows, the invited adult and who invited
--    (2, `for key share`, in order of id); then the invitation (3, `for update`, read again
--    only if who invited is still the member locked); no household lock is needed (step 4
--    skipped); the notification last (5). Who invited is locked before the invitation
--    because her deletion (leaving the household, removed, account deleted) locks her row
--    first and then, by `on delete set null` of invitations.invited_by_member_id, updates
--    the invitation: taking the invitation first would invert that order (deadlock 40P01).
--    `for key share` does not conflict with the `for no key update` of step 5 of other
--    operations (#668). The rule of «expired» is checked again on the locked rows.
-- 3. private.notification_is_visible(): the new kind is visible while the invited adult is
--    still in the household without an account (once she joins the request is moot; the
--    cascade deletes the notification when she is removed).
-- 4. private.push_schedule(): the new kind stays in Notifiche of the app only, no push and no
--    evening digest, like recurring_todo_turn (decision of the architect, modifiable:
--    private.push_content() has no name for it yet).
--
-- Every function: `set search_path = ''`, fully qualified names. The new public function is
-- revoked here at once (default privileges); grants in the next migration.

-- ===========================================================================
-- 0. The rule of «expired», in one place
-- ===========================================================================
-- Who invited, when the invitation is expired and «Chiedi un link nuovo» can notify her;
-- null for every other invitation (valid, revoked, accepted, unknown, of a member with an
-- account, without who invited, who invited a child or of another household). Security
-- invoker: only the two security definer functions below call it, as their owner.
create function private.invitation_expired_inviter(p_invitation_id uuid)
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
    and invitee.kind = 'adult'
    and invitee.user_id is null
    and inviter.kind = 'adult'
    and inviter.user_id is not null;
$$;

revoke execute on function private.invitation_expired_inviter(uuid) from public, anon, authenticated, service_role;

-- ===========================================================================
-- 1. invitation_preview
-- ===========================================================================
drop function public.invitation_preview(text);

create function public.invitation_preview(p_token text)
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
      coalesce(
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
      ) as members,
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

revoke execute on function public.invitation_preview(text) from public, anon, authenticated, service_role;

-- ===========================================================================
-- 2. request_invitation_link
-- ===========================================================================
create or replace function public.request_invitation_link(p_token text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_invitation record;
  v_inviter_id uuid;
  v_count integer;
  v_last timestamptz;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  -- Same filter as the preview: any other token is like an unknown one, nothing is read.
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return;
  end if;

  -- Without a lock: who is invited and who invited (nobody invited: nobody to notify).
  select i.member_id, i.invited_by_member_id into v_member_id, v_inviter_id
  from public.invitations i
  where i.token = p_token;

  if not found or v_inviter_id is null then
    return;
  end if;

  -- Lock order (20261130001315): both member rows, the invited adult and who invited (2,
  -- `for key share`, in order of id), then the invitation (3, `for update`). Who invited is
  -- locked here, before the invitation, because her deletion locks her row and then
  -- updates the invitation (`on delete set null`): the same order, never inverted. While
  -- this transaction runs neither row can be deleted nor change its keys.
  perform 1
  from public.household_members m
  where m.id in (v_member_id, v_inviter_id)
  order by m.id
  for key share;

  -- Read again only if who is invited and who invited are still the members locked above
  -- (else as an unknown token).
  select i.id, i.household_id, i.member_id
  into v_invitation
  from public.invitations i
  where i.token = p_token
    and i.member_id = v_member_id
    and i.invited_by_member_id = v_inviter_id
  for update;

  if not found then
    return;
  end if;

  -- The rule of «expired», the same of the preview, on the locked rows: it gives who invited
  -- only if the invitation is still expired and pending, the invited adult still without an
  -- account, who invited still an adult with an account of the same household.
  if private.invitation_expired_inviter(v_invitation.id) is distinct from v_inviter_id then
    return;
  end if;

  -- The limit: at most one notice every 24 hours, at most 3 for the invitation. The rows of
  -- the invitation cannot change meanwhile: the invitation is locked above.
  select count(*)::integer, max(r.created_at) into v_count, v_last
  from private.invitation_link_requests r
  where r.invitation_id = v_invitation.id;

  if v_count >= 3 or v_last > now() - interval '24 hours' then
    return;
  end if;

  insert into private.invitation_link_requests (invitation_id, household_id)
  values (v_invitation.id, v_invitation.household_id);

  -- At most one unread notice of the same invited adult for who invited.
  delete from public.notifications n
  where n.household_id = v_invitation.household_id
    and n.recipient_member_id = v_inviter_id
    and n.kind = 'invitation_link_requested'
    and n.actor_member_id = v_invitation.member_id
    and n.read_at is null;

  insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id)
  values (v_invitation.household_id, v_inviter_id, 'invitation_link_requested', v_invitation.member_id);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

revoke execute on function public.request_invitation_link(text) from public, anon, authenticated, service_role;

-- ===========================================================================
-- 3. Who sees a notification
-- ===========================================================================
-- The branches of the recurring_todos_notifications_functions migration (DB-6, the last
-- one), unchanged, plus invitation_link_requested: visible while the invited adult is still
-- in the household without an account.
create or replace function private.notification_is_visible(p_notification_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.notifications n
    join public.household_members r
      on r.id = n.recipient_member_id
     and r.household_id = n.household_id
    where n.id = p_notification_id
      and r.kind = 'adult'
      and r.user_id is not null
      and ((select auth.uid()) is null or r.user_id = (select auth.uid()))
      and case n.kind
        when 'todo_assigned' then exists (
          select 1
          from public.todos t
          where t.id = n.todo_id
            and t.household_id = n.household_id
            and (not t.is_private or t.created_by_member_id = r.id)
        )
        when 'deadline_reminder' then exists (
          select 1
          from public.deadlines d
          where d.id = n.deadline_id
            and d.household_id = n.household_id
            and private.deadline_open_to_member(d.is_private, d.created_by_member_id, r.id)
        )
        when 'event_time_changed' then
          private.event_open_to_member(n.event_id, r.id)
          and (
            n.occurrence_date is null
            or exists (
              select 1
              from public.events e
              where e.id = n.event_id
                and e.recurrence <> 'none'
                and private.event_has_occurrence_on(
                  e.starts_at, e.recurrence, e.recurrence_weekdays, e.recurrence_until, n.occurrence_date
                )
                and not exists (
                  select 1
                  from public.event_exceptions x
                  where x.event_id = e.id
                    and x.occurrence_date = n.occurrence_date
                    and x.is_cancelled
                )
            )
          )
        when 'gift_taken' then exists (
          select 1
          from public.wishlist_reservations w
          where w.id = n.wishlist_reservation_id
            and w.household_id = n.household_id
        )
        when 'free_together' then true
        when 'shopping_added' then true
        when 'member_joined' then true
        when 'event_reminder' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        when 'ride_reminder' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        when 'ride_request' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        when 'overlap_tomorrow' then
          private.event_open_to_member(n.event_id, r.id)
          and private.event_open_to_member(n.other_event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
          and exists (select 1 from private.event_occurrence_on(n.other_event_id, n.other_occurrence_date))
        when 'household_handed_over' then true
        when 'data_export_ready' then true
        when 'occasion_reminder' then
          case
            when n.occasion_id is not null then exists (
              select 1
              from public.occasions o
              where o.id = n.occasion_id
                and o.household_id = n.household_id
                -- #716 RDB-1: the occasion still falls on the day of the notification.
                and private.occasion_date(extract(year from n.occasion_date)::integer, o.month, o.day)
                    = n.occasion_date
                and not (
                  o.kind = 'birthday'
                  and exists (
                    select 1
                    from public.occasion_members om
                    where om.occasion_id = o.id
                      and om.member_id = r.id
                  )
                )
            )
            else exists (
              select 1
              from public.household_members c
              where c.id = n.birthday_member_id
                and c.household_id = n.household_id
                and c.kind = 'child'
                and c.birth_date is not null
                -- #716 RDB-1: the birthday of the child still falls on the day of the
                -- notification.
                and n.occasion_date > c.birth_date
                and private.occasion_date(
                  extract(year from n.occasion_date)::integer,
                  extract(month from c.birth_date)::integer,
                  extract(day from c.birth_date)::integer
                ) = n.occasion_date
            )
          end
        when 'child_birthday_soon' then exists (
          select 1
          from public.household_members c
          where c.id = n.birthday_member_id
            and c.household_id = n.household_id
            and c.kind = 'child'
            and c.birth_date is not null
            -- #716 RDB-1: as above.
            and n.occasion_date > c.birth_date
            and private.occasion_date(
              extract(year from n.occasion_date)::integer,
              extract(month from c.birth_date)::integer,
              extract(day from c.birth_date)::integer
            ) = n.occasion_date
        )
        -- DB-10: the official calendar is still there.
        when 'school_calendar_published' then exists (
          select 1
          from public.school_calendar_years y
          where y.region = n.school_region
            and y.school_year = n.school_year
            and y.household_id is null
        )
        -- DB-10: the household still has the run of that school year.
        when 'typical_week_review' then exists (
          select 1
          from public.typical_week_runs w
          where w.household_id = n.household_id
            and w.school_year = n.school_year
        )
        -- DB-13: the event is still open to the recipient and the occurrence exists.
        when 'reusable_list_reminder' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        -- DB-12: as ride_request.
        when 'ride_assigned' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        -- DB-21: as ride_request.
        when 'helper_accepted' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        when 'helper_declined' then
          private.event_open_to_member(n.event_id, r.id)
          and exists (select 1 from private.event_occurrence_on(n.event_id, n.occurrence_date))
        -- DB-21: while the helper exists (cascade).
        when 'helper_expiring' then true
        when 'helper_link_requested' then true
        -- DB-6: while the thing exists in the household of the recipient.
        when 'recurring_todo_turn' then exists (
          select 1
          from public.recurring_todos t
          where t.id = n.recurring_todo_id
            and t.household_id = n.household_id
        )
        -- DB-8 (#869): while the invited adult is in the household without an account.
        when 'invitation_link_requested' then exists (
          select 1
          from public.household_members a
          where a.id = n.actor_member_id
            and a.household_id = n.household_id
            and a.kind = 'adult'
            and a.user_id is null
        )
        else false
      end
  );
$$;

-- ===========================================================================
-- 4. The phone never rings for the new kind
-- ===========================================================================
-- Same function as the recurring_todos_notifications_functions migration (DB-6, the last
-- one), with invitation_link_requested next to recurring_todo_turn in the first check: only in
-- Notifiche of the app, no single push and no row in the evening digest.
create or replace function private.push_schedule(p_notification_id uuid, p_urgent boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_note record;
  v_mode public.notification_delivery_mode;
  v_quiet boolean;
  v_now boolean;
  v_due timestamptz;
  v_moment timestamptz;
begin
  select n.id, n.kind, n.household_id, n.recipient_member_id, n.created_at, n.event_id, n.occurrence_date,
         n.ride_leg
  into v_note
  from public.notifications n
  where n.id = p_notification_id;
  if not found then
    return;
  end if;

  -- DB-6 (CA-L8) and DB-8 (#869): only in Notifiche, never on the phone.
  if v_note.kind in ('recurring_todo_turn', 'invitation_link_requested') then
    return;
  end if;

  if not exists (
    select 1 from public.push_subscriptions s where s.member_id = v_note.recipient_member_id
  ) then
    return;
  end if;

  select coalesce(p.delivery_mode, 'mine_now'), coalesce(p.quiet_hours, true)
  into v_mode, v_quiet
  from (select 1) one
  left join public.notification_preferences p on p.member_id = v_note.recipient_member_id;

  v_now := v_mode = 'each'
    or (
      v_mode = 'mine_now'
      and v_note.kind in (
        'todo_assigned', 'deadline_reminder', 'event_reminder', 'ride_reminder', 'ride_request', 'member_joined',
        'data_export_ready', 'occasion_reminder', 'child_birthday_soon', 'reusable_list_reminder',
        'ride_assigned', 'helper_accepted', 'helper_declined', 'helper_expiring', 'helper_link_requested'
      )
    )
    or (v_note.kind = 'event_time_changed' and coalesce(p_urgent, false))
    or v_note.kind = 'household_handed_over';

  if not v_now then
    if v_note.kind = 'overlap_tomorrow' and exists (
      select 1
      from private.push_deliveries x
      where x.recipient_member_id = v_note.recipient_member_id
        and x.kind = 'evening_digest'
        and x.digest_day = (v_note.created_at at time zone 'Europe/Rome')::date
    ) then
      return;
    end if;
    insert into private.push_digest_items (notification_id, household_id, recipient_member_id, created_at)
    values (v_note.id, v_note.household_id, v_note.recipient_member_id, v_note.created_at)
    on conflict do nothing;
    return;
  end if;

  v_due := private.push_ring_at(v_note.created_at, v_quiet or v_note.kind = 'member_joined');

  if v_note.kind = 'overlap_tomorrow'
     and v_due >= (((v_note.created_at at time zone 'Europe/Rome')::date + 1)::timestamp at time zone 'Europe/Rome') then
    return;
  end if;

  if v_due > v_note.created_at and v_note.kind in ('event_reminder', 'ride_reminder', 'reusable_list_reminder') then
    select case when v_note.ride_leg = 'pickup' then o.ends_at else o.starts_at end
    into v_moment
    from private.event_occurrence_on(v_note.event_id, v_note.occurrence_date) o
    limit 1;
    if v_moment is null or v_moment <= v_due then
      return;
    end if;
  end if;

  insert into private.push_deliveries (household_id, recipient_member_id, kind, notification_id, due_at)
  values (v_note.household_id, v_note.recipient_member_id, 'single', v_note.id, v_due)
  on conflict do nothing;
end;
$$;
