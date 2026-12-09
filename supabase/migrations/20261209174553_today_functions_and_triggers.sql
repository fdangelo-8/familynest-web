-- Issue #514 (DB-5 «Oggi e benvenuto», plan #501): functions and triggers of the personal
-- layout of Oggi, of the cards that close and of the starter list of who joins.
--
-- Conventions (same as the other migrations):
-- - every function has `set search_path = ''` and fully qualified names;
-- - helpers and trigger functions live in the "private" schema (not exposed by the Data
--   API, not in the generated types);
-- - the readers (get_today_layout, get_my_join_steps) are `security invoker`: they read only
--   the rows of the caller, which RLS already allows;
-- - the writers (set_today_layout, dismiss_today_card, complete_join_step) are `security
--   definer`: the app has no write privilege on these tables (CA-5, CA-15). They never take
--   a member or a household from the app: always those of the caller;
-- - lock order of household_lock_order: the member row of the caller first (`for key
--   share`, step 2), then the lock of the member (none of these functions takes the lock
--   of the household).
-- Execute grants are set in the today_policies_and_grants migration.
--
-- Errors:
-- - 42501: no signed-in user, or the caller has no household (or no privilege);
-- - 22023: a list or a field that is not valid (details in each function);
-- - P0001 'use POST': a writer called through the Data API with a method other than POST
--   (lesson of #112).

-- ===========================================================================
-- Times
-- ===========================================================================

create trigger today_tiles_set_updated_at
  before update on public.today_tiles
  for each row execute function public.set_updated_at();

create trigger member_join_steps_set_updated_at
  before update on public.member_join_steps
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- member_join_steps, before insert or update: with the three steps done, completed_at is
-- the time of the write that did the last one (rule 6). Every role: the check constraint
-- member_join_steps_completed_iff_all_steps refuses a row that says otherwise.
-- ---------------------------------------------------------------------------
create or replace function private.member_join_steps_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.completed_at is null
     and new.calendar_at is not null
     and new.notifications_at is not null
     and new.week_at is not null then
    new.completed_at := now();
  end if;
  return new;
end;
$$;

create trigger member_join_steps_before_write
  before insert or update on public.member_join_steps
  for each row execute function private.member_join_steps_before_write();

-- ===========================================================================
-- Tiles of Oggi (rules 1–3)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- RPC (read): the layout of Oggi of the caller, one row per value of today_tile: tile,
-- enabled, position (null when off), size, updated_at. The tiles that are on first, in
-- their order; then the ones that are off, in the order of the enum.
-- Never saved (no row): the defaults, without writing anything (CA-1): day, my_things,
-- shopping, deadlines on in this order, expanded; pets off; updated_at null.
-- Saved: the rows of the caller; a tile without a row is off (a value added to the enum
-- later is off too). updated_at is the time of the last save, the same on every row: the
-- local copy of Oggi (F7 #148) knows from it when it is old.
-- A tile that is off has no size of its own: 'expanded'.
-- No row at all when the caller has no household.
-- ---------------------------------------------------------------------------
create or replace function public.get_today_layout()
returns table (
  tile public.today_tile,
  enabled boolean,
  -- Quoted: «position» is a keyword that cannot name a parameter unquoted.
  "position" smallint,
  size public.today_tile_size,
  updated_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  with me as (
    select private.current_member_id() as member_id
  ),
  saved as (
    select t.tile, t.position, t.size, t.updated_at
    from public.today_tiles t
    join me on t.member_id = me.member_id
  ),
  layout as (
    select
      exists (select 1 from saved) as is_saved,
      (select max(s.updated_at) from saved s) as saved_at
  ),
  defaults (tile, tile_position, tile_size) as (
    values
      ('day'::public.today_tile, 1::smallint, 'expanded'::public.today_tile_size),
      ('my_things'::public.today_tile, 2::smallint, 'expanded'::public.today_tile_size),
      ('shopping'::public.today_tile, 3::smallint, 'expanded'::public.today_tile_size),
      ('deadlines'::public.today_tile, 4::smallint, 'expanded'::public.today_tile_size)
  ),
  tiles as (
    select
      c.tile,
      c.ord,
      case when l.is_saved then s.position else d.tile_position end as tile_position,
      case when l.is_saved then s.size else d.tile_size end as tile_size,
      l.saved_at
    from me
    cross join layout l
    cross join unnest(enum_range(null::public.today_tile)) with ordinality as c (tile, ord)
    left join saved s on s.tile = c.tile
    left join defaults d on d.tile = c.tile
    where me.member_id is not null
  )
  select
    x.tile,
    x.tile_position is not null,
    x.tile_position,
    coalesce(x.tile_size, 'expanded'::public.today_tile_size),
    x.saved_at
  from tiles x
  order by x.tile_position is null, x.tile_position, x.ord;
$$;

-- ---------------------------------------------------------------------------
-- RPC (write): «Personalizza Oggi». Replaces the whole layout of the caller in one
-- transaction: the order of p_tiles is the order of Oggi, p_sizes the size of each tile
-- (same place), the tiles not in the list are off.
-- 22023 (and nothing changes) when:
-- - a list is null, empty, has more than one dimension or contains a null;
-- - the two lists have different lengths;
-- - the first tile is not 'day' («Sempre in cima»: only its size changes);
-- - a tile appears twice.
-- One save at a time per member (advisory lock of the member, after the member row).
-- ---------------------------------------------------------------------------
create or replace function public.set_today_layout(
  p_tiles public.today_tile[],
  p_sizes public.today_tile_size[]
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function set_today_layout' using errcode = '42501';
  end if;

  if p_tiles is null
     or p_sizes is null
     or coalesce(array_ndims(p_tiles), 0) <> 1
     or coalesce(array_ndims(p_sizes), 0) <> 1
     or cardinality(p_tiles) <> cardinality(p_sizes)
     or array_position(p_tiles, null) is not null
     or array_position(p_sizes, null) is not null then
    raise exception 'tiles and sizes must be two lists of the same length without empty values'
      using errcode = '22023';
  end if;

  if p_tiles[array_lower(p_tiles, 1)] <> 'day' then
    raise exception 'the first tile must be day' using errcode = '22023';
  end if;

  if (select count(distinct t) from unnest(p_tiles) as t) <> cardinality(p_tiles) then
    raise exception 'a tile cannot appear twice' using errcode = '22023';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function set_today_layout' using errcode = '42501';
  end if;

  -- One save at a time per member.
  perform pg_advisory_xact_lock(hashtextextended('public.today_tiles:' || v_member_id::text, 0));

  delete from public.today_tiles t
  where t.member_id = v_member_id;

  insert into public.today_tiles (household_id, member_id, tile, position, size)
  select v_household_id, v_member_id, x.tile, x.ord::smallint, x.size
  from unnest(p_tiles, p_sizes) with ordinality as x (tile, size, ord);
end;
$$;

-- ===========================================================================
-- Cards that close (rule 4)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- RPC (write): the X on a card of Oggi. Each card wants exactly its own fields (22023
-- 'invalid fields for this card' otherwise):
-- - morning_digest: p_day;
-- - welcome, household_empty: nothing;
-- - member_joined: p_subject_member_id, an adult with an account of the caller's household,
--   not the caller (22023 'invalid member' otherwise: the same for a child, the caller, a
--   member of another household or an id that does not exist);
-- - overlap: p_day, p_event_id < p_other_event_id (22023 otherwise), both events the caller
--   sees in full (private.event_open_to_member, the rule of the select policy of events);
--   otherwise 22023 'invalid event', the same as for an id that does not exist.
-- Closing twice gives no error and writes no second row. Returns nothing.
-- ---------------------------------------------------------------------------
create or replace function public.dismiss_today_card(
  p_card public.today_card,
  p_day date default null,
  p_subject_member_id uuid default null,
  p_event_id uuid default null,
  p_other_event_id uuid default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function dismiss_today_card' using errcode = '42501';
  end if;

  if p_card is null then
    raise exception 'the card is required' using errcode = '22023';
  end if;

  if not coalesce(
    case p_card
      when 'morning_digest' then
        p_day is not null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
      when 'welcome' then
        p_day is null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
      when 'household_empty' then
        p_day is null and p_subject_member_id is null and p_event_id is null and p_other_event_id is null
      when 'member_joined' then
        p_day is null and p_subject_member_id is not null and p_event_id is null and p_other_event_id is null
      when 'overlap' then
        p_day is not null and p_subject_member_id is null and p_event_id is not null and p_other_event_id is not null
      else false
    end,
    false
  ) then
    raise exception 'invalid fields for this card' using errcode = '22023';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function dismiss_today_card' using errcode = '42501';
  end if;

  if p_card = 'member_joined' and not exists (
    select 1
    from public.household_members m
    where m.id = p_subject_member_id
      and m.household_id = v_household_id
      and m.kind = 'adult'
      and m.user_id is not null
      and m.id <> v_member_id
  ) then
    raise exception 'invalid member' using errcode = '22023';
  end if;

  if p_card = 'overlap' then
    if p_event_id >= p_other_event_id then
      raise exception 'the first event must come before the other' using errcode = '22023';
    end if;

    if not private.event_open_to_member(p_event_id, v_member_id)
       or not private.event_open_to_member(p_other_event_id, v_member_id) then
      raise exception 'invalid event' using errcode = '22023';
    end if;
  end if;

  insert into public.today_card_dismissals (
    household_id, member_id, card, day, subject_member_id, event_id, other_event_id
  )
  values (
    v_household_id, v_member_id, p_card, p_day, p_subject_member_id, p_event_id, p_other_event_id
  )
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- The daily job: deletes the morning_digest, member_joined and overlap rows written more
-- than 7 days before p_at (no card needs them any more); welcome and household_empty stay
-- as long as the member. p_household_id null = every household (only from the pg_cron
-- job). Returns how many rows it deleted. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.purge_today_card_dismissals(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  delete from public.today_card_dismissals d
  where d.card in ('morning_digest', 'member_joined', 'overlap')
    and d.created_at < p_at - interval '7 days'
    and (p_household_id is null or d.household_id = p_household_id);

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC for the tests: runs the job for ONE household (p_household_id required: lesson of
-- #237) as if it ran at the instant p_at (default now). Nothing of the other households is
-- deleted. Returns how many rows it deleted. Executable only by service_role and the
-- database owner (grants). Security definer: service_role has no privilege on the private
-- schema. Only POST through the Data API.
-- ---------------------------------------------------------------------------
create or replace function public.run_today_job(p_household_id uuid, p_at timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;
  if p_household_id is null then
    raise exception 'the household is required' using errcode = '22023';
  end if;
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  return private.purge_today_card_dismissals(p_at, p_household_id);
end;
$$;

-- ===========================================================================
-- Starter list of who joins (rule 6)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- RPC (write): «Scegli quando avvisarti» (notifications) or «Guarda la settimana di tutti»
-- (week) done, from the page. 'calendar' gives 22023: the database writes it when the
-- first calendar account is linked. The first time stays (a second call changes nothing).
-- A caller without a list (who created the household, who was already in) writes nothing
-- and gets no error: no row is born here.
-- ---------------------------------------------------------------------------
create or replace function public.complete_join_step(p_step public.join_step)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function complete_join_step' using errcode = '42501';
  end if;

  if p_step is null or p_step not in ('notifications', 'week') then
    raise exception 'this step is not completed from the page' using errcode = '22023';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id into v_member_id
  from public.household_members m
  where m.user_id = (select auth.uid())
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function complete_join_step' using errcode = '42501';
  end if;

  update public.member_join_steps s
  set
    notifications_at = case when p_step = 'notifications' then now() else s.notifications_at end,
    week_at = case when p_step = 'week' then now() else s.week_at end
  where s.member_id = v_member_id
    and case when p_step = 'notifications' then s.notifications_at is null else s.week_at is null end;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC (read): the starter list of the caller, 0 or 1 row: calendar_done,
-- notifications_done, week_done, completed_at. No row when the caller has no list, or when
-- it was completed more than 24 hours ago («I tre passi restano spuntati per un giorno»).
-- ---------------------------------------------------------------------------
create or replace function public.get_my_join_steps()
returns table (
  calendar_done boolean,
  notifications_done boolean,
  week_done boolean,
  completed_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  select
    s.calendar_at is not null,
    s.notifications_at is not null,
    s.week_at is not null,
    s.completed_at
  from public.member_join_steps s
  where s.member_id = (select private.current_member_id())
    and (s.completed_at is null or s.completed_at > now() - interval '24 hours');
$$;

-- ---------------------------------------------------------------------------
-- After insert of a linked calendar account: the step «Collega il tuo calendario» of the
-- starter list of that adult, if they have one and it is not done yet. Unlinking the
-- account later changes nothing (no delete trigger). Every role (the accounts are written
-- by the synchronisation service). Security definer: the step is written for the adult of
-- the account, whatever role links it; it reads nothing of the account but its member.
-- ---------------------------------------------------------------------------
create or replace function private.record_calendar_join_step()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.member_join_steps s
  set calendar_at = now()
  where s.member_id = new.member_id
    and s.household_id = new.household_id
    and s.calendar_at is null;
  return null;
end;
$$;

create trigger calendar_accounts_record_join_step
  after insert on public.calendar_accounts
  for each row execute function private.record_calendar_join_step();

-- ===========================================================================
-- accept_invitation_with_color
-- ===========================================================================
-- Same function as 20261130001315 (household_lock_order): same signature, lock order,
-- checks, errors and member_joined notifications. One addition at the end: the starter
-- list of who joins (member_join_steps, rule 6), with the three steps not done. Only this
-- function creates it: never for who creates the household, nor for who was already in.
-- `create or replace` keeps owner and privileges (set again in the policies migration).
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

  -- #514 (DB-5): «Per cominciare · 3 passi» of who joins, with no step done.
  insert into public.member_join_steps (household_id, member_id)
  values (v_invitation.household_id, v_invitation.member_id)
  on conflict (member_id) do nothing;

  return v_invitation.household_id;
end;
$$;
