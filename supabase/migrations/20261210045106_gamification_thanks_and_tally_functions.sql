-- Issue #532 (DB-22 «Gamification», R0–R4): the adult of the caller, thanks, the line
-- «grazie» of the morning digest, the counter of the household and the milestone of the
-- things done.
--
-- Conventions (same as the other migrations):
-- - every function has `set search_path = ''` and fully qualified names;
-- - helpers and trigger functions live in the "private" schema (not exposed by the Data
--   API, not in the generated types);
-- - the writers are `security definer`: the app has no write privilege on these tables.
--   They never take a member or a household from the app: always those of the caller;
-- - lock order of household_lock_order (20261130001315): the member row of the caller first
--   (`for key share`, step 2), the household (step 4) only where a limit or a rule of the
--   whole household is checked, then the other rows (step 5);
-- - free text (titles) never goes into an error message.
-- Execute grants are set in the gamification_policies_and_grants migration.
--
-- Errors:
-- - P0001 'use POST': a writer called through the Data API with a method other than POST,
--   checked before reading anything (lesson of #112);
-- - 42501: not available (no signed-in adult with an account, another household, a thing
--   «Solo io», a row of someone else);
-- - 22023: a value that is not valid;
-- - 55000: a state that does not allow it.

-- ===========================================================================
-- The adult of the caller (R0)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- The member id of the caller when it is an adult with an account; null otherwise (no
-- session, no household, or any other kind of member: the helpers of DB-21 #531 stay out
-- of everything in DB-22). The one source for every policy and function of DB-22.
-- Security definer: it reads household_members without going through its policies (no
-- recursion between policies).
-- ---------------------------------------------------------------------------
create or replace function private.current_adult_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.user_id is not null
    and m.kind = 'adult';
$$;

-- ===========================================================================
-- Thanks (R1)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- RPC (write): «Grazie» on a thing to do that is done. The recipient is who did it
-- (todos.done_by_member_id), never chosen by the app.
-- - 42501: the caller is not an adult with an account; the thing does not exist, is of
--   another household or is «Solo io» (the same error for all, so nothing is revealed);
-- - 55000: the thing is still to do, or whoever did it is not an adult with an account any
--   more (left the household);
-- - 22023: the caller did it.
-- A second thanks of the same person succeeds and adds no row (also for the queue without
-- network). The thing is locked (`for share`) until the end: it cannot go back to do in
-- between, so no thanks is left on a thing to do.
-- ---------------------------------------------------------------------------
create or replace function public.give_thanks(p_todo_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_done_at timestamptz;
  v_done_by uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function give_thanks' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function give_thanks' using errcode = '42501';
  end if;

  -- Step 5: the thing to do, only if the caller may see it as a thing of the household.
  select t.done_at, t.done_by_member_id into v_done_at, v_done_by
  from public.todos t
  where t.id = p_todo_id
    and t.household_id = v_household_id
    and not t.is_private
  for share;

  if not found then
    raise exception 'thing not available' using errcode = '42501';
  end if;

  if v_done_at is null then
    raise exception 'the thing is still to do' using errcode = '55000';
  end if;

  if v_done_by = v_member_id then
    raise exception 'nobody thanks themselves' using errcode = '22023';
  end if;

  if v_done_by is null or not exists (
    select 1
    from public.household_members m
    where m.id = v_done_by
      and m.household_id = v_household_id
      and m.kind = 'adult'
      and m.user_id is not null
  ) then
    raise exception 'nobody to thank' using errcode = '55000';
  end if;

  insert into public.todo_thanks (household_id, todo_id, giver_member_id, recipient_member_id)
  values (v_household_id, p_todo_id, v_member_id, v_done_by)
  on conflict (todo_id, giver_member_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC (write): the recipient closes a thanks in Oggi. Only the recipient (42501 for
-- everybody else, and for an id that does not exist). The first time stays; called again,
-- nothing changes and no error.
-- ---------------------------------------------------------------------------
create or replace function public.dismiss_thanks(p_thanks_id uuid)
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
    raise exception 'permission denied for function dismiss_thanks' using errcode = '42501';
  end if;

  -- Step 2 of the lock order: the member row of the caller.
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function dismiss_thanks' using errcode = '42501';
  end if;

  update public.todo_thanks t
  set recipient_dismissed_at = coalesce(t.recipient_dismissed_at, now())
  where t.id = p_thanks_id
    and t.household_id = v_household_id
    and t.recipient_member_id = v_member_id;

  if not found then
    raise exception 'thanks not available' using errcode = '42501';
  end if;
end;
$$;

-- ===========================================================================
-- The counter of the household (R3) and the thanks that go with their thing (R1)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Adds p_delta to the counter of a household, never below 0. Creates the row when it is
-- missing. Owner only (called by the triggers below).
-- ---------------------------------------------------------------------------
create or replace function private.add_to_household_tally(p_household_id uuid, p_delta integer)
returns void
language sql
volatile
set search_path = ''
as $$
  insert into public.household_tallies as t (household_id, things_done)
  values (p_household_id, greatest(p_delta, 0))
  on conflict (household_id) do update
    set things_done = greatest(t.things_done + p_delta, 0),
        updated_at = now();
$$;

-- ---------------------------------------------------------------------------
-- After update of todos (every role, once per statement):
-- - the counter: +1 for each thing that becomes «done and not Solo io», -1 for each one
--   that stops being so (back to do, or made «Solo io» while done). Things inserted or
--   deleted do not move it (the jobs delete done things: the counter must not go down);
-- - the thanks of a thing go when it goes back to do, when «fatto da» changes (also when
--   that adult leaves: the foreign key sets it to null), or when it becomes «Solo io» (the
--   giver would no longer see it).
-- Once per statement with transition tables: the counter row is locked once, after the rows
-- of the statement (no wait between two statements that change many things).
-- Security definer (owner postgres): the caller has no privilege on household_tallies and
-- todo_thanks; it reads only the rows of the statement.
-- ---------------------------------------------------------------------------
create or replace function private.todos_after_update_gamification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  delete from public.todo_thanks th
  using old_rows o
  join new_rows n on n.id = o.id
  where th.todo_id = n.id
    and (
      (o.done_at is not null and n.done_at is null)
      or n.done_by_member_id is distinct from o.done_by_member_id
      or (n.is_private and not o.is_private)
    );

  for r in
    select n.household_id,
           sum(
             (n.done_at is not null and not n.is_private)::integer
             - (o.done_at is not null and not o.is_private)::integer
           )::integer as delta
    from old_rows o
    join new_rows n on n.id = o.id
    group by n.household_id
    order by n.household_id
  loop
    if r.delta <> 0 then
      perform private.add_to_household_tally(r.household_id, r.delta);
    end if;
  end loop;

  return null;
end;
$$;

create trigger todos_after_update_gamification
  after update on public.todos
  referencing old table as old_rows new table as new_rows
  for each statement execute function private.todos_after_update_gamification();

-- ---------------------------------------------------------------------------
-- After update of shopping_items (every role, once per statement): +1 for each thing that
-- is taken, -1 for each one put back in the list. Things inserted (also the ones put back
-- by «Annulla» of the strappo) or deleted do not move it. Same reasons as above.
-- ---------------------------------------------------------------------------
create or replace function private.shopping_items_after_update_gamification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select n.household_id,
           sum((n.checked_at is not null)::integer - (o.checked_at is not null)::integer)::integer as delta
    from old_rows o
    join new_rows n on n.id = o.id
    group by n.household_id
    order by n.household_id
  loop
    if r.delta <> 0 then
      perform private.add_to_household_tally(r.household_id, r.delta);
    end if;
  end loop;

  return null;
end;
$$;

create trigger shopping_items_after_update_gamification
  after update on public.shopping_items
  referencing old table as old_rows new table as new_rows
  for each statement execute function private.shopping_items_after_update_gamification();

-- ---------------------------------------------------------------------------
-- After insert of a household: its counter, at 0 (one row per household from the start).
-- ---------------------------------------------------------------------------
create or replace function private.households_create_tally()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.household_tallies (household_id)
  values (new.id)
  on conflict (household_id) do nothing;
  return null;
end;
$$;

create trigger households_create_tally
  after insert on public.households
  for each row execute function private.households_create_tally();

-- ===========================================================================
-- The milestone of the things done (R4)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- After insert or update of household_tallies: when the counter reaches 100, the milestone
-- things_done 100. If it goes down and up again, the milestone stays one (unique index).
-- ---------------------------------------------------------------------------
create or replace function private.household_tallies_milestones()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.things_done >= 100
     and (tg_op = 'INSERT' or old.things_done < 100) then
    insert into public.household_milestones (household_id, kind, count_value)
    values (new.household_id, 'things_done', 100)
    on conflict do nothing;
  end if;
  return null;
end;
$$;

create trigger household_tallies_milestones
  after insert or update of things_done on public.household_tallies
  for each row execute function private.household_tallies_milestones();

create trigger household_tallies_set_updated_at
  before update on public.household_tallies
  for each row execute function public.set_updated_at();

-- ===========================================================================
-- The line «grazie» of the morning digest (R2)
-- ===========================================================================
-- Same function as 20261126142928 (part 2 of #511), same signature and lines, with one line
-- more at the end:
-- - thanks (with «Grazie» of «Che cosa c'è dentro», digest_thanks, on by default): the
--   thanks the member received the day before p_day (Europe/Rome); count, the title of the
--   thing of the most recent one and member_ids = {who gave the most recent one}.
-- `create or replace` keeps owner and privileges (owner only). private.push_content() reads
-- the lines of this function without listing them: unchanged.
create or replace function private.morning_digest(p_member_id uuid, p_day date)
returns table (
  line public.morning_digest_line,
  at timestamptz,
  count integer,
  event_id uuid,
  title text,
  leg public.ride_leg,
  driver_member_id uuid,
  member_ids uuid[]
)
language sql
stable
set search_path = ''
as $$
  with me as (
    select
      m.id,
      m.household_id,
      coalesce(p.digest_events, true) as with_events,
      coalesce(p.digest_rides, true) as with_rides,
      coalesce(p.digest_deadlines, true) as with_deadlines,
      coalesce(p.digest_shopping, false) as with_shopping,
      coalesce(p.digest_thanks, true) as with_thanks,
      (p_day::timestamp at time zone 'Europe/Rome') as day_from,
      ((p_day + 1)::timestamp at time zone 'Europe/Rome') as day_to,
      ((p_day - 1)::timestamp at time zone 'Europe/Rome') as yesterday_from
    from public.household_members m
    join public.profiles pr on pr.id = m.user_id
    left join public.notification_preferences p on p.member_id = m.id
    where m.id = p_member_id
      and m.kind = 'adult'
      and p_day is not null
      and coalesce(p.morning_digest, true)
      and extract(isodow from p_day)::smallint = any (pr.morning_digest_weekdays)
  ),
  seen as (
    select r.event_id, r.starts_at, r.ends_at, r.title, r.escort_member_id, r.pickup_member_id, r.member_ids
    from me
    cross join lateral private.household_event_rows_for_member(me.id, me.day_from, me.day_to) r
    where not r.is_masked
      and r.starts_at >= me.day_from
      and r.starts_at < me.day_to
  ),
  lines as (
    select
      'events'::public.morning_digest_line as line,
      f.starts_at as at,
      (select count(*)::integer from seen) as count,
      f.event_id as event_id,
      f.title as title,
      null::public.ride_leg as leg,
      null::uuid as driver_member_id,
      f.member_ids as member_ids,
      1 as sort_group,
      f.starts_at as sort_at
    from me
    cross join lateral (
      select s.* from seen s order by s.starts_at, s.ends_at, s.event_id limit 1
    ) f
    where me.with_events
    union all
    select
      'ride'::public.morning_digest_line, s.starts_at, 1, s.event_id, s.title, 'escort'::public.ride_leg,
      s.escort_member_id, s.member_ids, 2, s.starts_at
    from me
    cross join seen s
    where me.with_rides
      and s.escort_member_id is not null
    union all
    select
      'ride'::public.morning_digest_line, s.ends_at, 1, s.event_id, s.title, 'pickup'::public.ride_leg,
      s.pickup_member_id, s.member_ids, 2, s.ends_at
    from me
    cross join seen s
    where me.with_rides
      and s.pickup_member_id is not null
    union all
    select
      'todos'::public.morning_digest_line, me.day_from, count(*)::integer, null::uuid,
      (array_agg(t.title order by t.created_at, t.id))[1], null::public.ride_leg, null::uuid, null::uuid[],
      3, me.day_from
    from me
    join public.todo_assignees a on a.member_id = me.id
    join public.todos t
      on t.id = a.todo_id
     and t.household_id = me.household_id
    where t.done_at is null
      and t.due_date = p_day
      and (not t.is_private or t.created_by_member_id = me.id)
    group by me.day_from
    union all
    select
      'deadlines_today'::public.morning_digest_line, me.day_from, count(*)::integer, null::uuid,
      (array_agg(d.title order by d.created_at, d.id))[1], null::public.ride_leg, null::uuid, null::uuid[],
      4, me.day_from
    from me
    join public.deadlines d on d.household_id = me.household_id
    where me.with_deadlines
      and d.due_date = p_day
      and private.deadline_open_to_member(d.is_private, d.created_by_member_id, me.id)
    group by me.day_from
    union all
    select
      'deadlines_tomorrow'::public.morning_digest_line, me.day_to, count(*)::integer, null::uuid,
      (array_agg(d.title order by d.created_at, d.id))[1], null::public.ride_leg, null::uuid, null::uuid[],
      5, me.day_to
    from me
    join public.deadlines d on d.household_id = me.household_id
    where me.with_deadlines
      and d.due_date = p_day + 1
      and private.deadline_open_to_member(d.is_private, d.created_by_member_id, me.id)
    group by me.day_to
    union all
    select
      'shopping'::public.morning_digest_line, me.day_from, count(*)::integer, null::uuid, null::text,
      null::public.ride_leg, null::uuid, null::uuid[], 6, me.day_from
    from me
    join public.shopping_items s on s.household_id = me.household_id
    where me.with_shopping
      and s.checked_at is null
    group by me.day_from
    union all
    select
      'free_together'::public.morning_digest_line, w.free_from, null::integer, null::uuid, null::text,
      null::public.ride_leg, null::uuid, null::uuid[], 7, w.free_from
    from me
    cross join lateral (select private.free_together_start(me.id, p_day) as free_from) w
    where me.with_events
      and w.free_from is not null
    union all
    select
      'thanks'::public.morning_digest_line, me.day_from, count(*)::integer, null::uuid,
      (array_agg(t.title order by th.created_at desc, th.id desc))[1], null::public.ride_leg, null::uuid,
      array[(array_agg(th.giver_member_id order by th.created_at desc, th.id desc))[1]],
      8, me.day_from
    from me
    join public.todo_thanks th
      on th.recipient_member_id = me.id
     and th.household_id = me.household_id
    join public.todos t
      on t.id = th.todo_id
     and t.household_id = th.household_id
    where me.with_thanks
      and th.created_at >= me.yesterday_from
      and th.created_at < me.day_from
    group by me.day_from
  )
  select l.line, l.at, l.count, l.event_id, l.title, l.leg, l.driver_member_id, l.member_ids
  from lines l
  where exists (select 1 from lines x where x.line <> 'free_together')
  order by l.sort_group, l.sort_at, l.event_id, l.leg;
$$;
