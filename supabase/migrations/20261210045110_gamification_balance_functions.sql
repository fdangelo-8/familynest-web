-- Issue #532 (DB-22 «Gamification», R6): balance, «Chi si occupa di cosa», only with the yes
-- of every adult. Same conventions and errors as the gamification_thanks_and_tally_functions
-- migration. «Adult» = kind 'adult' with an account (R0). Every writer takes the member row
-- of the caller (step 2) and the household (step 4): whether the balance is on depends on
-- all the adults of the household.

create trigger balance_consents_set_updated_at
  before update on public.balance_consents
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- True only when the household has at least 2 adults with an account and all of them said
-- yes. An adult who joins later (or says «Non ora», or whose yes was cleared by «Spegni»)
-- turns it off until they say yes. Security definer (owner postgres): used by the select
-- policy of balance_area_owners, it reads household_members and balance_consents without
-- their policies (no recursion). It returns only a boolean.
-- ---------------------------------------------------------------------------
create or replace function private.balance_is_active(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) >= 2 and bool_and(c.said_yes_at is not null)
  from public.household_members m
  left join public.balance_consents c on c.member_id = m.id
  where m.household_id = p_household_id
    and m.kind = 'adult'
    and m.user_id is not null;
$$;

-- ---------------------------------------------------------------------------
-- RPC (write): the answer of the caller. Yes → said_yes_at. «Non ora» → not_now_at,
-- not_now_count + 1 and no yes (a yes given before is taken back: the balance turns off).
-- - 42501: the caller is not an adult with an account;
-- - 22023: no answer (null).
-- ---------------------------------------------------------------------------
create or replace function public.answer_balance(p_yes boolean)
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
    raise exception 'permission denied for function answer_balance' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function answer_balance' using errcode = '42501';
  end if;

  if p_yes is null then
    raise exception 'the answer is required' using errcode = '22023';
  end if;

  -- Step 4: the household.
  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));

  if p_yes then
    insert into public.balance_consents as c (household_id, member_id, said_yes_at)
    values (v_household_id, v_member_id, now())
    on conflict (member_id) do update
      set said_yes_at = coalesce(c.said_yes_at, now());
  else
    insert into public.balance_consents as c (household_id, member_id, not_now_at, not_now_count)
    values (v_household_id, v_member_id, now(), 1)
    on conflict (member_id) do update
      set said_yes_at = null,
          not_now_at = now(),
          not_now_count = least(c.not_now_count + 1, 32767);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC (read): the state of the balance for the caller, one row:
-- - is_active: private.balance_is_active() of the household;
-- - my_answer: 'yes', 'not_now' or null (never answered, or cleared by «Spegni»);
-- - yes_member_ids: the adults with an account who said yes (in the order of their yes);
-- - offer_sheet: the window «Chi si occupa di cosa» is to be offered: the caller has not
--   said yes and never said «Non ora», or said it once more than 7 days ago («la ripropone
--   una volta sola, dopo una settimana»). Never after a second «Non ora».
-- No row when the caller is not an adult with an account. Security invoker: it reads only
-- what the policies already show to the caller.
-- ---------------------------------------------------------------------------
create or replace function public.get_balance_state()
returns table (
  is_active boolean,
  my_answer public.balance_answer,
  yes_member_ids uuid[],
  offer_sheet boolean
)
language sql
stable
set search_path = ''
as $$
  with me as (
    select m.id, m.household_id
    from public.household_members m
    where m.id = (select private.current_adult_member_id())
  ),
  mine as (
    select c.said_yes_at, c.not_now_at, c.not_now_count
    from me
    join public.balance_consents c on c.member_id = me.id
  )
  select
    private.balance_is_active(me.household_id),
    case
      when (select x.said_yes_at from mine x) is not null then 'yes'::public.balance_answer
      when (select x.not_now_at from mine x) is not null then 'not_now'::public.balance_answer
    end,
    coalesce(
      (
        select array_agg(c.member_id order by c.said_yes_at, c.member_id)
        from public.balance_consents c
        join public.household_members m
          on m.id = c.member_id
         and m.household_id = c.household_id
        where c.household_id = me.household_id
          and c.said_yes_at is not null
          and m.kind = 'adult'
          and m.user_id is not null
      ),
      array[]::uuid[]
    ),
    (select x.said_yes_at from mine x) is null
      and (
        coalesce((select x.not_now_count from mine x), 0) = 0
        or (
          (select x.not_now_count from mine x) = 1
          and (select x.not_now_at from mine x) < now() - interval '7 days'
        )
      )
  from me;
$$;

-- ---------------------------------------------------------------------------
-- RPC (write): who takes care of an area. Replaces the adults of the area.
-- - 42501: the caller is not an adult with an account;
-- - 55000: the balance is off;
-- - 22023: no area, an empty list, a list with more than one dimension or an empty value, a
--   member that is not an adult with an account of the household (a child, another
--   household, an id that does not exist). An id that appears twice counts once.
-- ---------------------------------------------------------------------------
create or replace function public.set_balance_area_owners(p_area public.balance_area, p_member_ids uuid[])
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
    raise exception 'permission denied for function set_balance_area_owners' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function set_balance_area_owners' using errcode = '42501';
  end if;

  -- Step 4: the household.
  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));

  if not private.balance_is_active(v_household_id) then
    raise exception 'the balance is off' using errcode = '55000';
  end if;

  if p_area is null
     or p_member_ids is null
     or coalesce(array_ndims(p_member_ids), 0) <> 1
     or cardinality(p_member_ids) = 0
     or array_position(p_member_ids, null) is not null then
    raise exception 'an area and one or more adults are required' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_member_ids) as x
    where not exists (
      select 1
      from public.household_members m
      where m.id = x
        and m.household_id = v_household_id
        and m.kind = 'adult'
        and m.user_id is not null
    )
  ) then
    raise exception 'invalid member' using errcode = '22023';
  end if;

  delete from public.balance_area_owners o
  where o.household_id = v_household_id
    and o.area = p_area;

  insert into public.balance_area_owners (household_id, area, member_id)
  select distinct v_household_id, p_area, x
  from unnest(p_member_ids) as x;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC (write): «Spegni» (answer 117: anyone, for everybody). Clears the yes of every adult
-- of the household and deletes every assignment (question 6 of #532: the more protective
-- choice). The «Non ora» already given stay. To turn it on again, every adult says yes
-- again. 42501 when the caller is not an adult with an account. Called again, it changes
-- nothing and gives no error.
-- ---------------------------------------------------------------------------
create or replace function public.turn_off_balance()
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
    raise exception 'permission denied for function turn_off_balance' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function turn_off_balance' using errcode = '42501';
  end if;

  -- Step 4: the household.
  perform pg_advisory_xact_lock(hashtextextended(v_household_id::text, 0));

  delete from public.balance_area_owners o
  where o.household_id = v_household_id;

  update public.balance_consents c
  set said_yes_at = null
  where c.household_id = v_household_id
    and c.said_yes_at is not null;
end;
$$;
