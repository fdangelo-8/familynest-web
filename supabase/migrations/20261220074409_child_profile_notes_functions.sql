-- Issue #859 (for page A14 #547): the notes of a child and the adult who last changed the
-- sizes, in the functions that write child_profiles.
--
-- 1. private.child_profiles_before_write(): same trigger as the child_profiles migration
--    (#219), plus:
--    - every role: the notes are normalised (private.child_notes_normalized(); empty → null);
--    - sizes_updated_by_member_id follows sizes_updated_at. API roles (authenticated, anon):
--      the caller's member (private.current_member_id()) when the row is created with sizes
--      or a size changes, otherwise unchanged; never what the statement sends (the app has
--      no column privilege anyway). Trusted roles (database owner, service_role: foreign key
--      actions, seed, page tests with the admin client) may set it explicitly; when they
--      change a size without setting it, it becomes null (author unknown);
--    - every role: null without sizes; when set or changed, an adult of the child's household
--      (23514 otherwise; the composite foreign key already keeps it in the household).
-- 2. public.save_child_profile(): a new last argument p_notes (null or omitted = «empty», as
--    every other value: the call sends the full new state). The row of the profile is
--    deleted only when school, sizes and notes are all empty and the child has no region.
--    The old signature (14 arguments) is dropped: PostgREST must not choose between two
--    functions with the same name. Everything else (checks, errors, lock, teachers) is the
--    same as the school_calendar_functions_and_triggers migration (#520).
-- 3. public.set_child_school_region() and public.save_child_school_week(): same functions as
--    the school_calendar_functions_and_triggers migration, with one difference: a profile is
--    deleted as «empty» only when it has no notes either (otherwise removing the region or
--    the hours would delete the notes).
--
-- Execute grants of the new save_child_profile() are in the child_profile_notes_grants
-- migration; `create or replace` keeps the grants of the other functions.

-- ===========================================================================
-- 1. Trigger of child_profiles
-- ===========================================================================
create or replace function private.child_profiles_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_api boolean := current_user in ('authenticated', 'anon');
begin
  if tg_op = 'INSERT' then
    if v_api then
      v_household_id := (select public.current_household_id());
      -- Checked before the row reaches the unique key: a member of another household gets
      -- the same answer whether it has a profile or not (nothing leaks).
      if v_household_id is null or not exists (
        select 1
        from public.household_members m
        where m.id = new.member_id
          and m.household_id = v_household_id
      ) then
        raise exception 'new row violates row-level security policy for table "child_profiles"'
          using errcode = '42501';
      end if;
      new.household_id := v_household_id;
      new.member_kind := 'child';
      new.sizes_updated_at := null;
      new.sizes_updated_by_member_id := null;
      new.created_at := now();
      new.updated_at := now();
    end if;
  elsif v_api and (
    new.id is distinct from old.id
    or new.household_id is distinct from old.household_id
    or new.member_id is distinct from old.member_id
    or new.member_kind is distinct from old.member_kind
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'this field of a child profile cannot be changed' using errcode = '42501';
  end if;

  new.school_name := nullif(btrim(regexp_replace(new.school_name, '\s+', ' ', 'g')), '');
  new.school_class := nullif(btrim(regexp_replace(new.school_class, '\s+', ' ', 'g')), '');
  new.school_note := nullif(btrim(regexp_replace(new.school_note, '\s+', ' ', 'g')), '');
  new.shoe_size := nullif(btrim(regexp_replace(new.shoe_size, '\s+', ' ', 'g')), '');
  new.clothing_size := nullif(btrim(regexp_replace(new.clothing_size, '\s+', ' ', 'g')), '');
  new.pajama_size := nullif(btrim(regexp_replace(new.pajama_size, '\s+', ' ', 'g')), '');
  -- #859: line breaks kept (see the child_profile_notes_columns migration).
  new.notes := private.child_notes_normalized(new.notes);

  if new.school_days is null then
    new.school_days := '{}'::smallint[];
  elsif coalesce(array_ndims(new.school_days), 1) = 1 then
    new.school_days := coalesce(
      (select array_agg(d.day order by d.day nulls last) from unnest(new.school_days) as d (day)),
      '{}'::smallint[]
    );
  end if;

  if new.shoe_size is null and new.clothing_size is null and new.pajama_size is null then
    new.sizes_updated_at := null;
    new.sizes_updated_by_member_id := null;
  elsif tg_op = 'INSERT' then
    if v_api or new.sizes_updated_at is null then
      new.sizes_updated_at := now();
    end if;
    if v_api then
      new.sizes_updated_by_member_id := (select private.current_member_id());
    end if;
  elsif new.shoe_size is distinct from old.shoe_size
     or new.clothing_size is distinct from old.clothing_size
     or new.pajama_size is distinct from old.pajama_size then
    if v_api or new.sizes_updated_at is not distinct from old.sizes_updated_at then
      new.sizes_updated_at := now();
    end if;
    if v_api then
      new.sizes_updated_by_member_id := (select private.current_member_id());
    elsif new.sizes_updated_by_member_id is not distinct from old.sizes_updated_by_member_id then
      new.sizes_updated_by_member_id := null;
    end if;
  else
    if v_api or new.sizes_updated_at is null then
      new.sizes_updated_at := old.sizes_updated_at;
    end if;
    -- Trusted roles keep what they set (also the null of the foreign key action when the
    -- adult is removed).
    if v_api then
      new.sizes_updated_by_member_id := old.sizes_updated_by_member_id;
    end if;
  end if;

  -- #859: the author of the sizes is an adult of the household of the child (for every role;
  -- read as the caller: the API roles read only their own household).
  if new.sizes_updated_by_member_id is not null
     and (tg_op = 'INSERT' or new.sizes_updated_by_member_id is distinct from old.sizes_updated_by_member_id)
     and not exists (
       select 1
       from public.household_members m
       where m.id = new.sizes_updated_by_member_id
         and m.household_id = new.household_id
         and m.kind = 'adult'
     ) then
    raise exception 'the sizes are changed by an adult of the household' using errcode = '23514';
  end if;

  return new;
end;
$$;

-- ===========================================================================
-- 2. save_child_profile(): the notes (#859)
-- ===========================================================================
drop function if exists public.save_child_profile(
  uuid, text, public.member_color, jsonb, date, text, text, time, time, smallint[], text, text, text, text
);

-- ---------------------------------------------------------------------------
-- RPC (write): saves the whole profile of a child in one transaction («Salva» of the sheet
-- «Modifica {nome}»): name, colour and birth date of the member, school, sizes, notes and
-- the complete list of teachers. Everything is saved or nothing is.
--
-- Arguments: as the child_profiles (#219) and contacts (#529) migrations, plus p_notes: the
-- full new state of the notes (null, omitted or only spaces = «empty», what was saved
-- before is cleared). The author of the sizes is never received: the trigger writes the
-- caller when a size changes, and keeps it when the sizes stay the same.
-- When school, sizes and notes are all empty the row of child_profiles is deleted, unless
-- the child has a region (#520): then the row stays, with all of them emptied.
--
-- Checks, errors, lock and teachers unchanged: P0001 'use POST'; 22004 a required argument
-- null; 42501 no household or a member that is not of the caller's household; 23514 not a
-- child, a teacher not valid, a value not allowed (notes longer than 300 characters
-- included); FN004 more than five teachers; 23505 colour already taken.
-- ---------------------------------------------------------------------------
create function public.save_child_profile(
  p_member_id uuid,
  p_name text,
  p_color public.member_color,
  p_teachers jsonb,
  p_birth_date date default null,
  p_school_name text default null,
  p_school_class text default null,
  p_school_starts_at time default null,
  p_school_ends_at time default null,
  p_school_days smallint[] default null,
  p_school_note text default null,
  p_shoe_size text default null,
  p_clothing_size text default null,
  p_pajama_size text default null,
  p_notes text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  c_max_teachers constant integer := 5;
  v_household_id uuid;
  v_kind public.member_kind;
  v_teacher jsonb;
  v_rows integer;
  v_days smallint[];
  v_count integer;
  -- For each place of the list (1 … n), the id of the teacher kept there; null = new.
  v_ids uuid[] := '{}';
  v_id uuid;
  v_n integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if p_member_id is null or p_name is null or p_color is null or p_teachers is null then
    raise exception 'member, name, colour and teachers are required' using errcode = '22004';
  end if;

  v_household_id := (select public.current_household_id());
  if v_household_id is null then
    raise exception 'permission denied for function save_child_profile' using errcode = '42501';
  end if;

  select m.kind into v_kind
  from public.household_members m
  where m.id = p_member_id
    and m.household_id = v_household_id;

  if not found then
    raise exception 'permission denied for function save_child_profile' using errcode = '42501';
  end if;

  if v_kind <> 'child' then
    raise exception 'only children have a school, sizes and teachers' using errcode = '23514';
  end if;

  if jsonb_typeof(p_teachers) <> 'array' then
    raise exception 'the teachers must be a list' using errcode = '23514';
  end if;

  v_count := jsonb_array_length(p_teachers);
  if v_count > c_max_teachers then
    raise exception 'teacher limit reached' using errcode = 'FN004';
  end if;

  for v_teacher in select t.value from jsonb_array_elements(p_teachers) as t (value) loop
    if jsonb_typeof(v_teacher) <> 'object'
       or exists (
         select 1
         from jsonb_object_keys(v_teacher) as k (key)
         where k.key not in ('id', 'name', 'subject', 'phone')
       )
       or jsonb_typeof(v_teacher -> 'name') is distinct from 'string'
       or coalesce(jsonb_typeof(v_teacher -> 'subject'), 'null') not in ('string', 'null')
       or coalesce(jsonb_typeof(v_teacher -> 'phone'), 'null') not in ('string', 'null')
       or coalesce(jsonb_typeof(v_teacher -> 'id'), 'null') not in ('string', 'null')
       or (jsonb_typeof(v_teacher -> 'id') = 'string'
           and (v_teacher ->> 'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
      raise exception 'a teacher is not valid' using errcode = '23514';
    end if;
  end loop;

  -- The same teacher twice in the list.
  if exists (
    select 1
    from jsonb_array_elements(p_teachers) as t (value)
    where t.value ->> 'id' is not null
    group by lower(t.value ->> 'id')
    having count(*) > 1
  ) then
    raise exception 'a teacher is not valid' using errcode = '23514';
  end if;

  -- Same lock as the trigger of contacts for the teachers of a child: taken before the
  -- teachers are read or anything is written, so that two saves of the same child never mix
  -- their teachers.
  perform pg_advisory_xact_lock(hashtextextended('public.child_teachers:' || p_member_id::text, 0));

  -- The teacher kept at each place, read as the caller (RLS): first the ids sent, then the
  -- names.
  for v_n in 1 .. v_count loop
    v_id := (p_teachers -> (v_n - 1) ->> 'id')::uuid;
    if v_id is not null and not exists (
      select 1
      from public.child_teachers t
      where t.id = v_id
        and t.member_id = p_member_id
    ) then
      raise exception 'a teacher is not valid' using errcode = '23514';
    end if;
    v_ids := array_append(v_ids, v_id);
  end loop;

  for v_n in 1 .. v_count loop
    if v_ids[v_n] is null then
      select t.id into v_id
      from public.child_teachers t
      where t.member_id = p_member_id
        and lower(t.name) = lower(btrim(regexp_replace(p_teachers -> (v_n - 1) ->> 'name', '\s+', ' ', 'g')))
        and not (t.id = any (array_remove(v_ids, null)))
      order by t.sort_order
      limit 1;

      if found then
        v_ids[v_n] := v_id;
      end if;
    end if;
  end loop;

  -- 1. The member (colour already taken: 23505; birth date in the future: 23514).
  update public.household_members m
  set name = p_name,
      color = p_color,
      birth_date = p_birth_date
  where m.id = p_member_id
    and m.household_id = v_household_id;

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'permission denied for function save_child_profile' using errcode = '42501';
  end if;

  -- 2. School, sizes and notes: one row, or none when everything is empty and the child has
  --    no region (#520: the region stays, with its row).
  if p_school_starts_at is null and p_school_ends_at is null then
    v_days := '{}'::smallint[];
  else
    v_days := coalesce(p_school_days, '{}'::smallint[]);
  end if;

  if nullif(btrim(regexp_replace(p_school_name, '\s+', ' ', 'g')), '') is null
     and nullif(btrim(regexp_replace(p_school_class, '\s+', ' ', 'g')), '') is null
     and p_school_starts_at is null
     and p_school_ends_at is null
     and nullif(btrim(regexp_replace(p_school_note, '\s+', ' ', 'g')), '') is null
     and nullif(btrim(regexp_replace(p_shoe_size, '\s+', ' ', 'g')), '') is null
     and nullif(btrim(regexp_replace(p_clothing_size, '\s+', ' ', 'g')), '') is null
     and nullif(btrim(regexp_replace(p_pajama_size, '\s+', ' ', 'g')), '') is null
     -- #859: only spaces and line breaks = no notes (as private.child_notes_normalized()).
     and nullif(btrim(regexp_replace(p_notes, '\s+', ' ', 'g')), '') is null then
    delete from public.child_profiles p
    where p.member_id = p_member_id
      and p.school_region is null;

    update public.child_profiles p
    set school_name = null,
        school_class = null,
        school_starts_at = null,
        school_ends_at = null,
        school_days = '{}'::smallint[],
        school_note = null,
        shoe_size = null,
        clothing_size = null,
        pajama_size = null,
        notes = null
    where p.member_id = p_member_id;
  else
    insert into public.child_profiles as p (
      member_id, school_name, school_class, school_starts_at, school_ends_at, school_days,
      school_note, shoe_size, clothing_size, pajama_size, notes
    )
    values (
      p_member_id, p_school_name, p_school_class, p_school_starts_at, p_school_ends_at, v_days,
      p_school_note, p_shoe_size, p_clothing_size, p_pajama_size, p_notes
    )
    on conflict (member_id) do update
    set school_name = excluded.school_name,
        school_class = excluded.school_class,
        school_starts_at = excluded.school_starts_at,
        school_ends_at = excluded.school_ends_at,
        school_days = excluded.school_days,
        school_note = excluded.school_note,
        shoe_size = excluded.shoe_size,
        clothing_size = excluded.clothing_size,
        pajama_size = excluded.pajama_size,
        notes = excluded.notes;
  end if;

  -- 3. Teachers: the list is the new state, in the given order. The places may be swapped
  --    while the rows move, so their uniqueness is checked at the end of the save.
  set constraints public.contacts_teacher_order_key deferred;

  delete from public.child_teachers t
  where t.member_id = p_member_id
    and not (t.id = any (array_remove(v_ids, null)));

  for v_n in 1 .. v_count loop
    if v_ids[v_n] is not null then
      update public.child_teachers t
      set sort_order = v_n,
          name = p_teachers -> (v_n - 1) ->> 'name',
          subject = p_teachers -> (v_n - 1) ->> 'subject',
          phone = p_teachers -> (v_n - 1) ->> 'phone'
      where t.id = v_ids[v_n];
    end if;
  end loop;

  for v_n in 1 .. v_count loop
    if v_ids[v_n] is null then
      insert into public.child_teachers (member_id, sort_order, name, subject, phone)
      values (
        p_member_id,
        v_n,
        p_teachers -> (v_n - 1) ->> 'name',
        p_teachers -> (v_n - 1) ->> 'subject',
        p_teachers -> (v_n - 1) ->> 'phone'
      );
    end if;
  end loop;

  set constraints public.contacts_teacher_order_key immediate;
end;
$$;

-- ===========================================================================
-- 3. set_child_school_region() and save_child_school_week(): the notes keep the row
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Same as the school_calendar_functions_and_triggers migration (#520): sets p_region (null
-- removes it) on every child of p_member_ids, creating the profile row when it is missing.
-- All or nothing: 22023 and nothing changes when the list is null, empty, has more than one
-- dimension or a null, or a member is not a child of the caller's household. A profile left
-- completely empty (school, sizes and, since #859, notes) without region is deleted. The
-- events «Fino a: Fine della scuola» get their end again.
-- Lock order: the row of the caller, then the rows of the children (`for key share`, step
-- 2 of household_lock_order).
-- ---------------------------------------------------------------------------
create or replace function public.set_child_school_region(
  p_member_ids uuid[],
  p_region public.school_region default null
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
  v_members uuid[];
  v_found integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function set_child_school_region' using errcode = '42501';
  end if;

  if p_member_ids is null
     or coalesce(array_ndims(p_member_ids), 1) <> 1
     or array_position(p_member_ids, null) is not null then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x order by x), '{}'::uuid[])
  into v_members
  from unnest(p_member_ids) as x;

  if cardinality(v_members) = 0 then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function set_child_school_region' using errcode = '42501';
  end if;

  select count(*)
  into v_found
  from (
    select m.id
    from public.household_members m
    where m.id = any (v_members)
      and m.household_id = v_household_id
      and m.kind = 'child'
    order by m.id
    for key share
  ) s;

  if v_found <> cardinality(v_members) then
    raise exception 'invalid children' using errcode = '22023';
  end if;

  if p_region is not null then
    insert into public.child_profiles as p (household_id, member_id, member_kind, school_region)
    select v_household_id, x, 'child', p_region
    from unnest(v_members) as x
    order by x
    on conflict (member_id) do update
    set school_region = excluded.school_region;
  else
    update public.child_profiles p
    set school_region = null
    where p.member_id = any (v_members)
      and p.household_id = v_household_id;

    delete from public.child_profiles p
    where p.member_id = any (v_members)
      and p.household_id = v_household_id
      and p.school_region is null
      and p.school_name is null
      and p.school_class is null
      and p.school_starts_at is null
      and p.school_note is null
      and p.shoe_size is null
      and p.clothing_size is null
      and p.pajama_size is null
      and p.notes is null;
  end if;

  perform private.refresh_school_end_until(v_household_id, null);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- Same as the school_calendar_functions_and_triggers migration (#520): the school week of
-- a child (days, hours and days with different hours). Creates the profile row when it is
-- missing. Without days and hours the different hours and the note of the hours are
-- removed, and a profile left empty (since #859 also without notes) without region is
-- deleted. Name, class, sizes and notes never change.
-- 42501 when the member is not a child of the caller's household (or does not exist).
-- 22023 (nothing changes) when the days, the hours or the different hours are not valid.
-- ---------------------------------------------------------------------------
create or replace function public.save_child_school_week(
  p_member_id uuid,
  p_days smallint[] default null,
  p_starts_at time default null,
  p_ends_at time default null,
  p_day_times jsonb default null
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
  v_child_id uuid;
  v_days smallint[];
  v_times jsonb := coalesce(p_day_times, '[]'::jsonb);
  v_item jsonb;
  v_weekday integer;
  v_starts time;
  v_ends time;
  v_rows jsonb := '[]'::jsonb;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function save_child_school_week' using errcode = '42501';
  end if;

  if p_member_id is null then
    raise exception 'the child is required' using errcode = '22023';
  end if;

  if p_days is not null
     and (coalesce(array_ndims(p_days), 1) <> 1 or array_position(p_days, null) is not null
          or not (p_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])) then
    raise exception 'invalid days' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct d order by d), '{}'::smallint[])
  into v_days
  from unnest(coalesce(p_days, '{}'::smallint[])) as d;

  if (p_starts_at is null) <> (p_ends_at is null)
     or (p_starts_at is null) <> (cardinality(v_days) = 0)
     or p_ends_at <= p_starts_at then
    raise exception 'invalid hours' using errcode = '22023';
  end if;

  if jsonb_typeof(v_times) <> 'array' or jsonb_array_length(v_times) > 7 then
    raise exception 'invalid different hours' using errcode = '22023';
  end if;

  for v_item in select t.value from jsonb_array_elements(v_times) as t (value) loop
    if jsonb_typeof(v_item) <> 'object'
       or exists (
         select 1 from jsonb_object_keys(v_item) as k (key)
         where k.key not in ('weekday', 'starts_at', 'ends_at')
       )
       or jsonb_typeof(v_item -> 'weekday') is distinct from 'number'
       or jsonb_typeof(v_item -> 'starts_at') is distinct from 'string'
       or jsonb_typeof(v_item -> 'ends_at') is distinct from 'string' then
      raise exception 'invalid different hours' using errcode = '22023';
    end if;

    begin
      v_weekday := (v_item ->> 'weekday')::integer;
      v_starts := (v_item ->> 'starts_at')::time;
      v_ends := (v_item ->> 'ends_at')::time;
    exception
      when others then
        raise exception 'invalid different hours' using errcode = '22023';
    end;

    if v_weekday is null or not (v_weekday = any (v_days)) or v_ends <= v_starts
       or (v_item ->> 'weekday') !~ '^[1-7]$'
       or exists (select 1 from jsonb_array_elements(v_rows) as r (value) where (r.value ->> 'weekday')::integer = v_weekday) then
      raise exception 'invalid different hours' using errcode = '22023';
    end if;

    v_rows := v_rows || jsonb_build_array(
      jsonb_build_object('weekday', v_weekday, 'starts_at', v_starts::text, 'ends_at', v_ends::text)
    );
  end loop;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_child_school_week' using errcode = '42501';
  end if;

  select m.id
  into v_child_id
  from public.household_members m
  where m.id = p_member_id
    and m.household_id = v_household_id
    and m.kind = 'child'
  for key share;

  if v_child_id is null then
    raise exception 'permission denied for function save_child_school_week' using errcode = '42501';
  end if;

  -- Same lock as save_child_profile() for the teachers of the child: one save of the child
  -- at a time.
  perform pg_advisory_xact_lock(hashtextextended('public.child_teachers:' || v_child_id::text, 0));

  if p_starts_at is not null or exists (
    select 1 from public.child_profiles p where p.member_id = v_child_id
  ) then
    insert into public.child_profiles as p (
      household_id, member_id, member_kind, school_starts_at, school_ends_at, school_days
    )
    values (v_household_id, v_child_id, 'child', p_starts_at, p_ends_at, v_days)
    on conflict (member_id) do update
    set school_starts_at = excluded.school_starts_at,
        school_ends_at = excluded.school_ends_at,
        school_days = excluded.school_days,
        school_note = case when excluded.school_starts_at is null then null else p.school_note end;
  end if;

  delete from public.child_school_day_times t
  where t.member_id = v_child_id;

  insert into public.child_school_day_times (household_id, member_id, member_kind, weekday, starts_at, ends_at)
  select v_household_id, v_child_id, 'child', (r.value ->> 'weekday')::smallint, (r.value ->> 'starts_at')::time,
         (r.value ->> 'ends_at')::time
  from jsonb_array_elements(v_rows) as r (value)
  order by (r.value ->> 'weekday')::integer;

  delete from public.child_profiles p
  where p.member_id = v_child_id
    and p.school_region is null
    and p.school_name is null
    and p.school_class is null
    and p.school_starts_at is null
    and p.school_note is null
    and p.shoe_size is null
    and p.clothing_size is null
    and p.pajama_size is null
    and p.notes is null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
