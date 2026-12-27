-- Issue #942 (after #892): retention of the invitations, including the message of who
-- invites. Decision of 21/12 on #942 (defaults of legale-privacy, modifiable by Francesco).
--
-- THE RULE (one job, private.purge_invitations(p_at), every hour; see the schedule
-- migration):
-- - R1 · message → null as soon as the invitation is no longer valid: accepted, revoked,
--   or pending with expires_at <= p_at. Within 24 hours (the job runs every hour).
-- - R2 · revoked invitation deleted 30 days after the revocation (revoked_at <= p_at -
--   30 days). Its rows of private.invitation_link_requests go with it (cascade). The clock
--   is revoked_at, never updated_at: emptying the message (R1) does not restart it (CA-6).
-- - R3 · pending invitation expired for 30 days or more (expires_at <= p_at - 30 days):
--   the row stays («Invito scaduto» and «Manda di nuovo» in Il tuo Nest, #546), but
--   invited_by_member_id → null, message → null and the token is replaced by a new random
--   one (same format as the column default). Household, person, status and dates stay.
--   This is exactly when the window of #892 R1 closes (private.invitation_expired_inviter:
--   expires_at > now() - 30 days), so before R3 the preview already answers 'invalid'.
-- - R4 · accepted invitation: the token is replaced (within 24 hours of the acceptance);
--   status, accepted_at, member_id and invited_by_member_id stay (Oggi reads the row).
-- - R5 · rows of private.invitation_link_requests deleted 30 days after created_at. A
--   request is written only inside the window of #892 R1 (after expires_at, before
--   expires_at + 30 days), so 30 days after it the limit of request_invitation_link no
--   longer needs it.
-- - A valid pending invitation (expires_at > p_at) is never touched.
-- Nothing else changes: household_members, households, notifications and
-- private.invitation_mails (48 hours, its own job) are not touched.
--
-- 1. private.invitation_retention(): the 30 days, the one place of this number. Also used
--    by private.invitation_expired_inviter() (#892 R1), replaced below with the same
--    behaviour, so that the window of «expired» and R3 can never drift apart.
-- 2. private.invitations_set_revoked_at() and the trigger invitations_set_revoked_at
--    (before insert or update): revoked_at = now() when a row becomes revoked (also from
--    renew_invitation and from «Annulla l'invito» of the app, through the Data API), kept
--    while it stays revoked, null for every other status. The same trigger keeps both new
--    columns out of reach of every API role (anon, authenticated and service_role, which
--    keeps the default privileges of Supabase on the whole table, review of #962): what they
--    write in revoked_at or token_replaced is ignored. On insert token_replaced is false and
--    revoked_at follows the rule; on update both keep their old value, except revoked_at =
--    now() when the row becomes revoked. Only the database owner (the job, the backfill,
--    the pgTAP fixtures) may write a revoked_at of its choice on a revoked row, or
--    token_replaced. authenticated has no column privilege on them anyway (42501), and
--    invitations_guard_update is unchanged.
--    The before update triggers run in name order: invitations_guard_update,
--    invitations_set_revoked_at, invitations_set_updated_at.
-- 3. private.purge_invitations(p_at): the rule above. Security invoker: only the pg_cron job
--    calls it, as the database owner (postgres). No API role can run it (grants migration).
--    It returns only counts: no message, token, name or id leaves it, and it writes no log
--    (CA-15). Its only `raise` is 22023 without data when p_at is null. Idempotent: a token is replaced once (token_replaced), and
--    every update touches only rows that still have something to clear, so a second run
--    with the same p_at changes no row and no updated_at (CA-13).
--    Locks: only rows of public.invitations (and, by cascade, their link requests). It
--    takes no member row nor the household lock, so it adds no step to the lock order of
--    20261130001315. Two statements touching the same invitations in a different order
--    (for example the deletion of a member, which sets invited_by_member_id to null) can
--    still make PostgreSQL cancel one of them (40P01): no data is damaged and the job
--    runs again the next hour.
--
-- Every function: `set search_path = ''`, fully qualified names. Privileges in the
-- invitations_retention_grants migration.

-- ===========================================================================
-- 1. The 30 days, in one place
-- ===========================================================================
create or replace function private.invitation_retention()
returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '30 days';
$$;

-- Same function as 20261221103551 (#892 R1), same signature and return type: the limit of
-- 30 days now comes from private.invitation_retention(). Behaviour unchanged.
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
    -- #892 R1: the name of who invited lasts for the retention period after the expiry;
    -- #942 R3 lightens the row when this window closes. The one place of the period:
    -- private.invitation_retention().
    and i.expires_at > now() - private.invitation_retention()
    and invitee.kind = 'adult'
    and invitee.user_id is null
    and inviter.kind = 'adult'
    and inviter.user_id is not null;
$$;

-- ===========================================================================
-- 2. revoked_at
-- ===========================================================================
create or replace function private.invitations_set_revoked_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- API roles (service_role included) never choose these two columns: their values are
  -- ignored. current_user is the caller: this function is security invoker, and inside a
  -- security definer function (renew_invitation) it is the owner.
  if current_user in ('anon', 'authenticated', 'service_role') then
    if tg_op = 'INSERT' then
      new.token_replaced := false;
      new.revoked_at := null;
    else
      new.token_replaced := old.token_replaced;
      new.revoked_at := old.revoked_at;
    end if;
  end if;

  if new.status <> 'revoked' then
    new.revoked_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'revoked' and new.revoked_at is null then
    -- Still revoked: the clock of R2 never restarts.
    new.revoked_at := old.revoked_at;
  end if;

  if new.status = 'revoked' and new.revoked_at is null then
    new.revoked_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists invitations_set_revoked_at on public.invitations;
create trigger invitations_set_revoked_at
  before insert or update on public.invitations
  for each row execute function private.invitations_set_revoked_at();

-- ===========================================================================
-- 3. The job
-- ===========================================================================
create or replace function private.purge_invitations(p_at timestamptz)
returns table (
  revoked_deleted integer,
  link_requests_deleted integer,
  expired_lightened integer,
  accepted_tokens_replaced integer,
  messages_cleared integer
)
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_cutoff timestamptz := p_at - private.invitation_retention();
  v_revoked_deleted integer;
  v_link_requests_deleted integer;
  v_expired_lightened integer;
  v_accepted_tokens_replaced integer;
  v_messages_cleared integer;
begin
  if p_at is null then
    raise exception 'p_at is required' using errcode = '22023';
  end if;

  -- R2: revoked for the retention period or more (their link requests go by cascade).
  delete from public.invitations i
  where i.status = 'revoked'
    and i.revoked_at <= v_cutoff;
  get diagnostics v_revoked_deleted = row_count;

  -- R5: requests for a new link older than the retention period.
  delete from private.invitation_link_requests r
  where r.created_at <= v_cutoff;
  get diagnostics v_link_requests_deleted = row_count;

  -- R3: pending, expired for the retention period or more, not lightened yet.
  update public.invitations i
  set invited_by_member_id = null,
      message = null,
      token = case when i.token_replaced then i.token else encode(extensions.gen_random_bytes(32), 'hex') end,
      token_replaced = true
  where i.status = 'pending'
    and i.expires_at <= v_cutoff
    and (not i.token_replaced or i.invited_by_member_id is not null or i.message is not null);
  get diagnostics v_expired_lightened = row_count;

  -- R4: accepted, token not replaced yet.
  update public.invitations i
  set token = encode(extensions.gen_random_bytes(32), 'hex'),
      token_replaced = true,
      message = null
  where i.status = 'accepted'
    and not i.token_replaced;
  get diagnostics v_accepted_tokens_replaced = row_count;

  -- R1: every other invitation no longer valid that still has a message.
  update public.invitations i
  set message = null
  where i.message is not null
    and (i.status in ('accepted', 'revoked') or i.expires_at <= p_at);
  get diagnostics v_messages_cleared = row_count;

  return query
  select v_revoked_deleted, v_link_requests_deleted, v_expired_lightened, v_accepted_tokens_replaced,
         v_messages_cleared;
end;
$$;

-- Default privileges give execute to PUBLIC: taken away at once, set in the grants migration.
revoke execute on function private.invitation_retention() from public, anon, authenticated, service_role;
revoke execute on function private.invitations_set_revoked_at() from public, anon, authenticated, service_role;
revoke execute on function private.purge_invitations(timestamptz) from public, anon, authenticated, service_role;
