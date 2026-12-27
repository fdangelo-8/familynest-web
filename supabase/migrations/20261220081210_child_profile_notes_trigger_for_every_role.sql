-- Issue #859, review of PR #863: the administrative key (service_role) got 42501
-- «permission denied for schema private» on every insert or update of child_profiles.
--
-- Cause: child_profiles_before_write (child_profile_notes_functions migration) is security
-- invoker and called private.child_notes_normalized() for every role. PL/pgSQL resolves the
-- names of a statement with the privileges of the caller, and service_role has no usage on
-- the schema private (same case as #275, 20261105140606).
--
-- Fix: the same trigger, with the normalisation of the notes written inline (the same
-- expression as private.child_notes_normalized()). The only private call left,
-- private.current_member_id(), is in a statement reached only by the Data API roles, which
-- have the privileges. The check constraint child_profiles_notes_normalized still calls the
-- helper: a constraint refers to the function by its oid (no lookup in the schema), and
-- service_role has execute on it, as for private.child_school_days_valid(). If the inline
-- expression and the helper ever differed, the check would refuse the row (23514).
-- No privilege is added to service_role. Rules unchanged.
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
  -- #859: same expression as private.child_notes_normalized() (line breaks kept, every
  -- line trimmed, inner whitespace runs joined, at most one empty line, empty → null).
  new.notes := nullif(
    btrim(
      regexp_replace(
        (
          select string_agg(btrim(regexp_replace(l.line, '\s+', ' ', 'g')), E'\n' order by l.n)
          from regexp_split_to_table(regexp_replace(new.notes, E'\r\n?', E'\n', 'g'), E'\n')
            with ordinality as l (line, n)
        ),
        E'\n{3,}', E'\n\n', 'g'
      ),
      E'\n'
    ),
    ''
  );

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
