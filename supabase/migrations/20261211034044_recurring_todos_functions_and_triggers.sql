-- Issue #515 (DB-6 «Animali parte B: cose di ogni giorno a turno», requirement #460 part B):
-- the engine of the turn, the trigger of the member that leaves, the RPC of the pages and the
-- job of 3:00. The reminder «tocca a te» is in the recurring_todos_notifications_functions
-- migration.
--
-- Conventions (same as the other migrations):
-- - every function has `set search_path = ''` and fully qualified names;
-- - helpers and trigger functions live in the schema private (not exposed by the Data API,
--   not in the generated types); nobody executes them directly unless written in the grants
--   migration;
-- - the RPC that write are `security definer`: the app has no insert or update privilege on
--   the new tables. They never take the household from the app: always the caller's (an
--   adult with an account). Like every function of the owner that writes, they raise the
--   errors of class 23 again without detail (private.raise_without_detail(), #706);
-- - P0001 'use POST': an RPC that writes, called through the Data API with a method other
--   than POST (lesson of #112), before anything is read.
--
-- «Today» is the day of Europe/Rome. Mattina = 08:00, Sera = 19:00 (open question 5 of #460).
--
-- THE TURN, IN ONE PLACE (requirement #460 B, «calcolato in un solo punto del database»):
-- private.recurring_todo_turn() says who is on turn on a day; every reader (the list of the
-- pages, the preview of the sheet, the reminder) calls it. It reuses the engine of DB-12
-- (#522), which came first (ride_rotations_engine_functions migration), as it is:
-- - «A turno»: the k-th day of the repetition counted from starts_on (k = 0, 1, …; negative
--   before it) goes to the person k modulo n: private.ride_rotation_index() with the rule
--   'weekly' on the days of the thing (the seven days for «Ogni giorno»), then
--   private.rotation_turn(). Counted by formula, never scanned day by day;
-- - «Per giorno della settimana»: the person of that day of the week;
-- - «Chi è libero»: nobody.
-- A save that changes people, order, days or mode sets starts_on to today: the turn starts
-- again from today with the first person (CA-25).
--
-- Errors (the page recognises them by code; the messages carry no title, name or id):
-- - 42501: no signed-in user, the caller is not an adult with an account of a household, a
--   thing of another household or that does not exist (same answer);
-- - 22023: a value not valid (details in each function);
-- - FN016 'at most 6 people in a turn': the seventh person (the same rule and code as DB-12);
-- - FN019 'recurring todo limit reached': the 31st thing of a household (reserved on #515).
--
-- Lock order (household_lock_order migration): the caller and the people chosen (rows of
-- household_members, `for key share`, in the order of their ids), then the lock of the things
-- of the household (`pg_advisory_xact_lock`, a key of its own), then the row of the thing. A
-- member that leaves locks its own row first (the delete), then the things of the turn
-- (trigger household_members_leave_recurring_todos): the same order. A direct delete of a
-- thing («Elimina») locks only its row.
--
-- Decisions taken (modifiable by Francesco, written in the PR):
-- - a member of a turn that leaves: «A turno» starts again from today with the first of the
--   people left; «Per giorno della settimana» leaves that day to «Chi è libero»; when nobody
--   is left the thing becomes «Chi è libero» (CA-26);
-- - «Fatto» can be removed by any adult with an account of the household, not only by who
--   touched it (requirement: «ritoccando la casella si toglie»);
-- - a thing appears from the day it was created on (Europe/Rome), never before;
-- - the checks older than 7 days are deleted: on day D the job of 3:00 keeps D-6 … D;
-- - with «Ogni giorno» the days sent by the app are ignored (the seven days); with a «Quando»
--   other than «Alle» the time sent is ignored.

-- ===========================================================================
-- The engine
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Who is on turn on p_day: the only rule. p_people is
-- - «A turno»: the people in order (no null);
-- - «Per giorno della settimana»: seven elements, the person of each day of the week (ISO,
--   element 1 = Monday), null for a day without a person;
-- - «Chi è libero»: ignored.
-- Null when p_day is not a day of the repetition, with «Chi è libero», or for a day without a
-- person.
-- ---------------------------------------------------------------------------
create or replace function private.recurring_todo_turn(
  p_rotation public.recurring_todo_rotation,
  p_weekdays smallint[],
  p_starts_on date,
  p_people uuid[],
  p_day date
)
returns uuid
language sql
stable
set search_path = ''
as $$
  select case
    when p_day is null or p_weekdays is null or p_rotation is null
         or not (extract(isodow from p_day)::smallint = any (p_weekdays)) then null
    when p_rotation = 'rotation' then private.rotation_turn(
      p_people,
      private.ride_rotation_index(
        p_starts_on::timestamp at time zone 'Europe/Rome',
        'weekly',
        p_weekdays,
        p_starts_on,
        p_day
      )
    )
    when p_rotation = 'weekday' then p_people[extract(isodow from p_day)::integer]
  end;
$$;

comment on function private.recurring_todo_turn(public.recurring_todo_rotation, smallint[], date, uuid[], date) is
  'Who is on turn on a day for a thing of every day (DB-6 #515): the only rule, on the engine of DB-12.';

-- The people of a saved thing, in the shape private.recurring_todo_turn() wants.
create or replace function private.recurring_todo_people(p_todo_id uuid, p_rotation public.recurring_todo_rotation)
returns uuid[]
language sql
stable
set search_path = ''
as $$
  select case p_rotation
    when 'rotation' then array(
      select m.member_id
      from public.recurring_todo_members m
      where m.todo_id = p_todo_id
        and m.position is not null
      order by m.position
    )
    when 'weekday' then array(
      select (
        select m.member_id
        from public.recurring_todo_members m
        where m.todo_id = p_todo_id
          and m.weekday = d
      )
      from generate_series(1, 7) as d
      order by d
    )
    else array[]::uuid[]
  end;
$$;

-- Who is on turn on p_day for a saved thing (null: nobody in particular, or not a day of it).
create or replace function private.recurring_todo_turn_on(p_todo_id uuid, p_day date)
returns uuid
language sql
stable
set search_path = ''
as $$
  select private.recurring_todo_turn(
    t.rotation,
    t.weekdays,
    t.starts_on,
    private.recurring_todo_people(t.id, t.rotation),
    p_day
  )
  from public.recurring_todos t
  where t.id = p_todo_id;
$$;

-- The time of a «Quando», for the order and the reminder: Mattina 08:00, Sera 19:00, «Alle»
-- its time, «In qualsiasi momento» none.
create or replace function private.recurring_todo_clock(p_slot public.recurring_todo_time, p_at_time time)
returns time
language sql
immutable
set search_path = ''
as $$
  select case p_slot
    when 'morning' then time '08:00'
    when 'evening' then time '19:00'
    when 'at' then p_at_time
  end;
$$;

-- ---------------------------------------------------------------------------
-- The days and the people of a save or of a preview, checked and normalised (owner only).
-- weekdays: the seven days for «Ogni giorno», otherwise the days sent, sorted. people: the
-- shape of private.recurring_todo_turn(). The people must be adults (with or without an
-- account) or children of p_household_id, never a pet.
-- 22023: no repetition or mode; «Giorni scelti» without days, or with a day out of 1 … 7;
-- «A turno» without people, with a null or twice the same person; «Per giorno della
-- settimana» without exactly one person for each day of the repetition (seven elements, null
-- on the other days); «Chi è libero» with people; a person who is not an adult or a child of
-- the household (unknown, of another household or a pet: the same answer).
-- FN016: more than 6 people.
-- ---------------------------------------------------------------------------
create or replace function private.recurring_todo_checked(
  p_household_id uuid,
  p_repeat public.recurring_todo_repeat,
  p_weekdays smallint[],
  p_rotation public.recurring_todo_rotation,
  p_member_ids uuid[],
  out weekdays smallint[],
  out people uuid[]
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if p_repeat is null or p_rotation is null then
    raise exception 'a repetition and a mode are required' using errcode = '22023';
  end if;

  if p_repeat = 'daily' then
    weekdays := '{1,2,3,4,5,6,7}'::smallint[];
  else
    if p_weekdays is null
       or array_position(p_weekdays, null) is not null
       or exists (select 1 from unnest(p_weekdays) as d where d not between 1 and 7) then
      raise exception 'choose at least one day' using errcode = '22023';
    end if;
    weekdays := array(select distinct d from unnest(p_weekdays) as d order by d);
    if cardinality(weekdays) = 0 then
      raise exception 'choose at least one day' using errcode = '22023';
    end if;
  end if;

  -- The elements in order, from 1 (whatever the lower bound sent).
  v_ids := array(select u.id from unnest(p_member_ids) with ordinality as u (id, ord) order by u.ord);

  if p_rotation = 'anyone' then
    if exists (select 1 from unnest(v_ids) as u (id) where u.id is not null) then
      raise exception 'no people with this mode' using errcode = '22023';
    end if;
    people := array[]::uuid[];
    return;
  end if;

  if p_rotation = 'rotation' then
    if cardinality(v_ids) = 0
       or array_position(v_ids, null) is not null
       or cardinality(v_ids) <> (select count(distinct u.id) from unnest(v_ids) as u (id)) then
      raise exception 'choose who does the turn' using errcode = '22023';
    end if;
  else
    -- 'weekday': one person for each day of the repetition, none on the other days.
    if cardinality(v_ids) <> 7 or exists (
      select 1
      from generate_series(1, 7) as d
      where (v_ids[d] is not null) <> (d::smallint = any (weekdays))
    ) then
      raise exception 'choose who does each day' using errcode = '22023';
    end if;
  end if;

  if (select count(distinct u.id) from unnest(v_ids) as u (id) where u.id is not null) > 6 then
    raise exception 'at most 6 people in a turn' using errcode = 'FN016';
  end if;

  if exists (
    select 1
    from unnest(v_ids) as u (id)
    where u.id is not null
      and not exists (
        select 1
        from public.household_members m
        where m.id = u.id
          and m.household_id = p_household_id
          and m.kind in ('adult', 'child')
      )
  ) then
    raise exception 'only adults and children of the household can be in a turn' using errcode = '22023';
  end if;

  people := v_ids;
end;
$$;

-- ===========================================================================
-- Trigger: a member leaves the household
-- ===========================================================================

-- Before the cascade removes its rows: «A turno» starts again from today with the first of
-- the people left; «Per giorno della settimana» leaves that day without a person («Chi è
-- libero» that day); with nobody left the thing becomes «Chi è libero» (CA-26). «Per chi è»
-- and «Fatto da» become null by their foreign keys. When the whole household goes, nothing
-- to do: the cascade removes everything.
create or replace function private.household_members_leave_recurring_todos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_todo record;
  v_left uuid[];
  v_today date := (now() at time zone 'Europe/Rome')::date;
begin
  if not exists (select 1 from public.households h where h.id = old.household_id) then
    return old;
  end if;

  for v_todo in
    select t.id, t.rotation
    from public.recurring_todos t
    where t.household_id = old.household_id
      and exists (
        select 1
        from public.recurring_todo_members m
        where m.todo_id = t.id
          and m.member_id = old.id
      )
    order by t.id
    for update
  loop
    select coalesce(array_agg(m.member_id order by m.position, m.weekday), array[]::uuid[]) into v_left
    from public.recurring_todo_members m
    where m.todo_id = v_todo.id
      and m.member_id <> old.id;

    delete from public.recurring_todo_members m
    where m.todo_id = v_todo.id
      and (m.member_id = old.id or v_todo.rotation = 'rotation');

    if cardinality(v_left) = 0 then
      update public.recurring_todos t
      set rotation = 'anyone',
          starts_on = v_today
      where t.id = v_todo.id;
    elsif v_todo.rotation = 'rotation' then
      -- Positions packed again from 0, in the same order.
      insert into public.recurring_todo_members (household_id, todo_id, member_id, position)
      select old.household_id, v_todo.id, p.member_id, (p.ord - 1)::smallint
      from unnest(v_left) with ordinality as p (member_id, ord);

      update public.recurring_todos t
      set starts_on = v_today
      where t.id = v_todo.id;
    end if;
  end loop;

  return old;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger household_members_leave_recurring_todos
  before delete on public.household_members
  for each row execute function private.household_members_leave_recurring_todos();

-- ===========================================================================
-- RPC (write)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- «Salva» of the sheet Da fare with a repetition (4-5-*): a new thing (p_todo_id null) or the
-- change of a saved one. Everything or nothing. Returns the id of the thing.
--
-- p_member_ids: «A turno» the people in order (1 … 6); «Per giorno della settimana» seven
-- elements, the person of each day of the week (element 1 = Monday), null on the days that are
-- not chosen; «Chi è libero» null or empty.
--
-- p_client_request_id (required): the same value again from the same adult gives the id saved
-- the first time and changes nothing, before every other check (DATABASE.md, «Retry
-- idempotenti»).
--
-- A change of people, order, days or mode sets starts_on to today: the turn starts again
-- from today with the first person (CA-25). A change of the title, «Per chi è», «Quando» or the
-- reminder only keeps the turn. The checks already made stay.
--
-- 42501: see the header; p_todo_id of another household or that does not exist.
-- 22023: p_client_request_id null; title null, empty after normalisation or longer than 80
-- characters; «Per chi è» not a member of the household; «Quando» null or «Alle» without a
-- time or not in steps of 5 minutes; p_notify null, or true with «In qualsiasi momento»; the
-- days and the people (private.recurring_todo_checked()).
-- FN016: the seventh person. FN019: the household already has 30 things (new thing only).
-- ---------------------------------------------------------------------------
create or replace function public.save_recurring_todo(
  p_todo_id uuid,
  p_title text,
  p_for_member_id uuid,
  p_repeat public.recurring_todo_repeat,
  p_weekdays smallint[],
  p_time_slot public.recurring_todo_time,
  p_at_time time,
  p_rotation public.recurring_todo_rotation,
  p_member_ids uuid[],
  p_notify boolean,
  p_client_request_id uuid
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Maximum number of things of every day of a household (#460, CA-31). The app has its own
  -- constant.
  c_max_todos constant integer := 30;
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_today date := (now() at time zone 'Europe/Rome')::date;
  v_todo_id uuid;
  v_title text;
  v_at_time time;
  v_checked record;
  v_old public.recurring_todos;
  v_turn_changed boolean;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function save_recurring_todo' using errcode = '42501';
  end if;

  -- The caller (step 2 of the lock order, `for key share` only).
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_recurring_todo' using errcode = '42501';
  end if;

  if p_client_request_id is null then
    raise exception 'a request id is required' using errcode = '22023';
  end if;

  -- The people chosen and «Per chi è», in the order of their ids (members of other households
  -- are not locked: they are refused below).
  perform 1
  from public.household_members m
  where m.household_id = v_household_id
    and m.id <> v_member_id
    and (m.id = any (p_member_ids) or m.id = p_for_member_id)
  order by m.id
  for key share;

  -- One save at a time per household (the limit, the request ids).
  perform pg_advisory_xact_lock(hashtextextended('public.recurring_todos:' || v_household_id::text, 0));

  -- The same request again: already saved.
  select r.todo_id into v_todo_id
  from private.recurring_todo_requests r
  where r.member_id = v_member_id
    and r.client_request_id = p_client_request_id;

  if v_todo_id is not null then
    return v_todo_id;
  end if;

  v_title := btrim(regexp_replace(p_title, '\s+', ' ', 'g'));
  if v_title is null or char_length(v_title) not between 1 and 80 then
    raise exception 'invalid title' using errcode = '22023';
  end if;

  if p_for_member_id is not null and not exists (
    select 1
    from public.household_members m
    where m.id = p_for_member_id
      and m.household_id = v_household_id
  ) then
    raise exception 'invalid member' using errcode = '22023';
  end if;

  if p_time_slot is null then
    raise exception 'choose when' using errcode = '22023';
  end if;
  if p_time_slot = 'at' then
    if p_at_time is null
       or extract(second from p_at_time) <> 0
       or extract(minute from p_at_time)::integer % 5 <> 0 then
      raise exception 'choose the time' using errcode = '22023';
    end if;
    v_at_time := p_at_time;
  end if;

  if p_notify is null or (p_notify and p_time_slot = 'anytime') then
    raise exception 'a reminder needs a time' using errcode = '22023';
  end if;

  select c.weekdays, c.people into v_checked
  from private.recurring_todo_checked(v_household_id, p_repeat, p_weekdays, p_rotation, p_member_ids) c;

  if p_todo_id is null then
    if (select count(*) from public.recurring_todos t where t.household_id = v_household_id) >= c_max_todos then
      raise exception 'recurring todo limit reached' using errcode = 'FN019';
    end if;

    insert into public.recurring_todos (
      household_id, title, for_member_id, repeat, weekdays, time_slot, at_time, rotation, starts_on, notify
    )
    values (
      v_household_id, v_title, p_for_member_id, p_repeat, v_checked.weekdays, p_time_slot, v_at_time, p_rotation,
      v_today, p_notify
    )
    returning id into v_todo_id;

    v_turn_changed := true;
  else
    select t.* into v_old
    from public.recurring_todos t
    where t.id = p_todo_id
      and t.household_id = v_household_id
    for update;

    if v_old.id is null then
      raise exception 'permission denied for function save_recurring_todo' using errcode = '42501';
    end if;

    v_todo_id := v_old.id;
    v_turn_changed := v_old.rotation <> p_rotation
      or v_old.weekdays <> v_checked.weekdays
      or private.recurring_todo_people(v_old.id, v_old.rotation) is distinct from v_checked.people;

    update public.recurring_todos t
    set title = v_title,
        for_member_id = p_for_member_id,
        repeat = p_repeat,
        weekdays = v_checked.weekdays,
        time_slot = p_time_slot,
        at_time = v_at_time,
        rotation = p_rotation,
        starts_on = case when v_turn_changed then v_today else t.starts_on end,
        notify = p_notify
    where t.id = v_todo_id;

    if v_turn_changed then
      delete from public.recurring_todo_members m
      where m.todo_id = v_todo_id;
    end if;
  end if;

  if v_turn_changed then
    if p_rotation = 'rotation' then
      insert into public.recurring_todo_members (household_id, todo_id, member_id, position)
      select v_household_id, v_todo_id, p.member_id, (p.ord - 1)::smallint
      from unnest(v_checked.people) with ordinality as p (member_id, ord);
    elsif p_rotation = 'weekday' then
      insert into public.recurring_todo_members (household_id, todo_id, member_id, weekday)
      select v_household_id, v_todo_id, p.member_id, p.ord::smallint
      from unnest(v_checked.people) with ordinality as p (member_id, ord)
      where p.member_id is not null;
    end if;
  end if;

  insert into private.recurring_todo_requests (household_id, member_id, client_request_id, todo_id)
  values (v_household_id, v_member_id, p_client_request_id, v_todo_id);

  return v_todo_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Fatto» (4-6-*): p_done true puts today's check of the thing (who touches it and now),
-- false removes it («Annulla», or the box touched again). Any adult with an account of the
-- household, also out of turn. Only for today, and only when today is a day of the thing:
-- no arrears (CA-23). The same call twice changes nothing more (idempotent by its result: no
-- request id needed); the first check of the day stays with its author and its time.
-- 42501: see the header. 22023: p_done null; today is not a day of the thing.
-- ---------------------------------------------------------------------------
create or replace function public.set_recurring_todo_done(p_todo_id uuid, p_done boolean)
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
  v_today date := (now() at time zone 'Europe/Rome')::date;
  v_todo record;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function set_recurring_todo_done' using errcode = '42501';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function set_recurring_todo_done' using errcode = '42501';
  end if;

  select t.id, t.weekdays, t.created_at into v_todo
  from public.recurring_todos t
  where t.id = p_todo_id
    and t.household_id = v_household_id
  for key share;

  if v_todo.id is null then
    raise exception 'permission denied for function set_recurring_todo_done' using errcode = '42501';
  end if;

  if p_done is null then
    raise exception 'invalid value' using errcode = '22023';
  end if;

  if not (extract(isodow from v_today)::smallint = any (v_todo.weekdays))
     or v_today < (v_todo.created_at at time zone 'Europe/Rome')::date then
    raise exception 'not a day of this thing' using errcode = '22023';
  end if;

  if p_done then
    insert into public.recurring_todo_checks (household_id, todo_id, done_on, done_by_member_id, done_at)
    values (v_household_id, v_todo.id, v_today, v_member_id, now())
    on conflict (todo_id, done_on) do nothing;
  else
    delete from public.recurring_todo_checks c
    where c.todo_id = v_todo.id
      and c.done_on = v_today;
  end if;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (read)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- The things of every day of the caller's household, one row per thing and day of
-- [p_from, p_to] (at most 31 days) that is a day of its repetition, from the day it was
-- created on: who is on turn (member_id; null = «Chi è libero» or a day without a person),
-- the check of that day (done_at, done_by_member_id; null = to do). For Oggi, Casa · Da fare
-- and the profile of the pet. Order: day, time (Mattina = 08:00, Sera = 19:00; without time
-- last), title.
-- 42501: see the header. 22023: a day null, p_to before p_from, more than 31 days.
-- ---------------------------------------------------------------------------
create or replace function public.list_recurring_todos(p_from date, p_to date)
returns table (
  todo_id uuid,
  day date,
  title text,
  for_member_id uuid,
  time_slot public.recurring_todo_time,
  at_time time,
  clock time,
  rotation public.recurring_todo_rotation,
  member_id uuid,
  done_at timestamptz,
  done_by_member_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_household_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'permission denied for function list_recurring_todos' using errcode = '42501';
  end if;

  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    raise exception 'permission denied for function list_recurring_todos' using errcode = '42501';
  end if;

  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 30 then
    raise exception 'invalid range' using errcode = '22023';
  end if;

  return query
    select
      t.id,
      d.day::date,
      t.title,
      t.for_member_id,
      t.time_slot,
      t.at_time,
      private.recurring_todo_clock(t.time_slot, t.at_time),
      t.rotation,
      private.recurring_todo_turn(t.rotation, t.weekdays, t.starts_on, p.people, d.day::date),
      c.done_at,
      c.done_by_member_id
    from public.recurring_todos t
    cross join lateral (select private.recurring_todo_people(t.id, t.rotation) as people) p
    cross join lateral generate_series(
      greatest(p_from, (t.created_at at time zone 'Europe/Rome')::date)::timestamp,
      p_to::timestamp,
      interval '1 day'
    ) as d (day)
    left join public.recurring_todo_checks c
      on c.todo_id = t.id
     and c.done_on = d.day::date
    where t.household_id = v_household_id
      and extract(isodow from d.day)::smallint = any (t.weekdays)
    order by d.day, private.recurring_todo_clock(t.time_slot, t.at_time) nulls last, t.title, t.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- «I prossimi 7 giorni» of the sheet (4-5-*): who would be on turn on each day of the
-- repetition from today to today + 6 if the thing were saved now with these values. Nothing
-- is written. With p_todo_id (a saved thing of the household), the turn goes on from its
-- starts_on when people, order, days and mode do not change; otherwise it starts again from
-- today, and turn_restarts is true («Il turno riparte da oggi con Sofia»; always false for a
-- new thing). Same checks and errors as save_recurring_todo() for the days and the people;
-- 42501 for p_todo_id of another household or that does not exist.
-- ---------------------------------------------------------------------------
create or replace function public.preview_recurring_todo(
  p_todo_id uuid,
  p_repeat public.recurring_todo_repeat,
  p_weekdays smallint[],
  p_rotation public.recurring_todo_rotation,
  p_member_ids uuid[]
)
returns table (day date, member_id uuid, turn_restarts boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_household_id uuid;
  v_today date := (now() at time zone 'Europe/Rome')::date;
  v_checked record;
  v_old public.recurring_todos;
  v_starts_on date;
  v_restarts boolean := false;
begin
  if (select auth.uid()) is null then
    raise exception 'permission denied for function preview_recurring_todo' using errcode = '42501';
  end if;

  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    raise exception 'permission denied for function preview_recurring_todo' using errcode = '42501';
  end if;

  v_starts_on := v_today;

  if p_todo_id is not null then
    select t.* into v_old
    from public.recurring_todos t
    where t.id = p_todo_id
      and t.household_id = v_household_id;

    if v_old.id is null then
      raise exception 'permission denied for function preview_recurring_todo' using errcode = '42501';
    end if;
  end if;

  select c.weekdays, c.people into v_checked
  from private.recurring_todo_checked(v_household_id, p_repeat, p_weekdays, p_rotation, p_member_ids) c;

  if v_old.id is not null then
    v_restarts := v_old.rotation <> p_rotation
      or v_old.weekdays <> v_checked.weekdays
      or private.recurring_todo_people(v_old.id, v_old.rotation) is distinct from v_checked.people;
    if not v_restarts then
      v_starts_on := v_old.starts_on;
    end if;
  end if;

  return query
    select
      d.day::date,
      private.recurring_todo_turn(p_rotation, v_checked.weekdays, v_starts_on, v_checked.people, d.day::date),
      v_restarts
    from generate_series(v_today::timestamp, (v_today + 6)::timestamp, interval '1 day') as d (day)
    where extract(isodow from d.day)::smallint = any (v_checked.weekdays)
    order by d.day;
end;
$$;

-- ===========================================================================
-- The job of 3:00: the checks older than 7 days
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- At the instant p_at (today = the day of Rome of p_at): deletes the checks of 7 days ago or
-- before (on day D the checks of D-6 … D stay: «Spunte cancellate dopo 7 giorni», CA-24) and
-- the request ids older than 7 days. Idempotent. p_household_id null = every household (only
-- from the pg_cron job). Returns how many checks it deleted. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.purge_recurring_todo_checks(p_at timestamptz, p_household_id uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_today date;
  v_deleted integer;
begin
  if p_at is null or not isfinite(p_at) then
    raise exception 'invalid instant' using errcode = '22023';
  end if;

  v_today := (p_at at time zone 'Europe/Rome')::date;

  delete from public.recurring_todo_checks c
  where (p_household_id is null or c.household_id = p_household_id)
    and c.done_on <= v_today - 7;

  get diagnostics v_deleted = row_count;

  delete from private.recurring_todo_requests r
  where (p_household_id is null or r.household_id = p_household_id)
    and r.created_at < p_at - interval '7 days';

  return v_deleted;
end;
$$;
