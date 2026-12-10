-- Issue #529 (DB-19 «Contatti»): the teachers of the children become contacts.
--
-- 1. Every row of the table child_teachers becomes a row of contacts with the same id,
--    household, child, name, phone and times; sort_order becomes teacher_order, subject
--    becomes role; category school_sports; mail, note and author empty. Nothing is lost and
--    nothing is invented: the migration stops if the rows do not match one by one.
-- 2. The table child_teachers is replaced by the view public.child_teachers, so that the
--    profile of the child (src/components/figli/useChildProfile.ts), A14 (#547) and the
--    fixtures of tests/ keep working without changes:
--    - same columns, same names, same order, same SQL types. PostgreSQL marks every
--      column of a view as nullable, so in the generated types they become `| null`;
--    - `security_invoker = true`: the rows are those of contacts that the caller may read
--      (RLS of contacts): the teachers of the caller's household, nothing for the others;
--    - the same privileges as the table (grants migration): select; insert of member_id,
--      sort_order, name, subject, phone; update of sort_order, name, subject, phone;
--      delete; nothing for anon;
--    - the same answers: 42501 for a child of another household or without household,
--      23503 for an adult or a pet, 23514 for a value not allowed, FN004 for the sixth
--      teacher, 23505 for a place already taken, 23502 for a missing name or place;
--    - an empty subject or phone becomes null, as in the table (unlike contacts, where an
--      empty text is refused).
--    The writes go through the INSTEAD OF trigger child_teachers_write: a teacher's place
--    (teacher_order) has no privilege on contacts for the app, so the trigger writes it with
--    private.write_child_teacher() (security definer), which takes the household and the
--    author from the session, as the table did. The view is declared `with cascaded check
--    option`; PostgreSQL applies it only to the views it updates by itself, so the same
--    rule (only teachers) is enforced by the trigger: it always writes teacher_order, and
--    updates or deletes only rows with teacher_order.
-- 3. save_child_profile() (same signature): every teacher of p_teachers may carry its "id".
--    A teacher kept keeps its row (mail, note, author, creation time); one removed from
--    the list is deleted; places 1 … n in the order of the list, in one transaction.
--
-- Concurrency: lock, copy, check and drop of the table run in one statement (the DO block
-- below), so no write can come between the copy and the drop.

-- ---------------------------------------------------------------------------
-- The copy of the teachers into contacts. A function (instead of a single statement) so
-- that the pgTAP test of CA-10 runs the same code on teachers written in the shape of the
-- old table. p_source: a table with the columns of child_teachers before #529. Runs as the
-- database owner (trusted trigger of contacts: the given household, child, times and id
-- are kept; normalisation and limits apply). Never executed by the API roles.
-- ---------------------------------------------------------------------------
create or replace function private.copy_child_teachers_into_contacts(p_source regclass)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_rows integer;
begin
  execute format(
    $sql$
      insert into public.contacts (
        id, household_id, name, category, role, phone, for_member_id, for_member_kind,
        teacher_order, created_at, updated_at
      )
      select t.id, t.household_id, t.name, 'school_sports', t.subject, t.phone, t.member_id,
             t.member_kind, t.sort_order, t.created_at, t.updated_at
      from %s t
      order by t.household_id, t.member_id, t.sort_order
    $sql$,
    p_source
  );
  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

-- The table goes with its policies, index and triggers (and then its trigger function).
do $$
declare
  v_copied integer;
begin
  lock table public.child_teachers in access exclusive mode;

  v_copied := private.copy_child_teachers_into_contacts('public.child_teachers'::regclass);

  if v_copied <> (select count(*) from public.child_teachers)
     or exists (
       select t.id, t.household_id, t.member_id, t.sort_order, t.name, t.subject, t.phone,
              t.created_at, t.updated_at
       from public.child_teachers t
       except
       select c.id, c.household_id, c.for_member_id, c.teacher_order, c.name, c.role, c.phone,
              c.created_at, c.updated_at
       from public.contacts c
       where c.category = 'school_sports'
         and c.email is null
         and c.note is null
         and c.created_by_member_id is null
     ) then
    raise exception 'the teachers were not copied one by one into contacts';
  end if;

  drop table public.child_teachers;
end;
$$;

drop function private.child_teachers_before_write();

-- ---------------------------------------------------------------------------
-- The view of the teachers, with the columns of the old table.
-- ---------------------------------------------------------------------------
create view public.child_teachers
with (security_invoker = true)
as
select
  c.id,
  c.household_id,
  c.for_member_id as member_id,
  c.for_member_kind as member_kind,
  c.teacher_order as sort_order,
  c.name,
  c.role as subject,
  c.phone,
  c.created_at,
  c.updated_at
from public.contacts c
where c.teacher_order is not null
with cascaded check option;

comment on view public.child_teachers is
  'The teachers of the children (contacts with teacher_order), with the columns of the table child_teachers before #529.';

-- The defaults of the old table: an insert that omits them behaves the same.
alter view public.child_teachers alter column id set default gen_random_uuid();
alter view public.child_teachers alter column household_id set default public.current_household_id();
alter view public.child_teachers alter column member_kind set default 'child';
alter view public.child_teachers alter column created_at set default now();
alter view public.child_teachers alter column updated_at set default now();

-- Nothing for the API roles until the contacts_policies_and_grants migration (the default
-- privileges of the schema would give them everything).
revoke all on table public.child_teachers from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Writes of a teacher through the view by a signed-in user (called only by the trigger
-- child_teachers_write, for the Data API roles). Security definer: the place of a teacher
-- has no privilege on contacts for the app. The household is always the caller's:
-- - INSERT: the child must be a member of the caller's household (42501 otherwise, before
--   any limit: same answer whether it exists elsewhere or not; an adult or a pet of the
--   household gets 23503 from the foreign key); the author is the caller;
-- - UPDATE and DELETE: only a teacher of the caller's household (the view gave the row
--   through RLS; checked again here). Only place, name, subject and phone change: mail,
--   note, author and creation time stay.
-- An empty subject or phone becomes null (as in the table before #529). Name, limits and
-- formats are checked by the trusted trigger of contacts. Returns the row written, or null
-- when there is none.
-- ---------------------------------------------------------------------------
create or replace function private.write_child_teacher(
  p_op text,
  p_id uuid,
  p_member_id uuid,
  p_sort_order smallint,
  p_name text,
  p_subject text,
  p_phone text
)
returns public.contacts
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_row public.contacts;
begin
  v_household_id := (select public.current_household_id());
  if v_household_id is null then
    raise exception 'new row violates row-level security policy for table "child_teachers"'
      using errcode = '42501';
  end if;

  if p_op = 'INSERT' then
    if not exists (
      select 1
      from public.household_members m
      where m.id = p_member_id
        and m.household_id = v_household_id
    ) then
      raise exception 'new row violates row-level security policy for table "child_teachers"'
        using errcode = '42501';
    end if;

    insert into public.contacts (
      household_id, name, category, role, phone, for_member_id, teacher_order, created_by_member_id
    )
    values (
      v_household_id,
      p_name,
      'school_sports',
      nullif(btrim(regexp_replace(p_subject, '\s+', ' ', 'g')), ''),
      nullif(btrim(regexp_replace(p_phone, '\s+', ' ', 'g')), ''),
      p_member_id,
      p_sort_order,
      (select private.current_member_id())
    )
    returning * into v_row;
  elsif p_op = 'UPDATE' then
    update public.contacts c
    set teacher_order = p_sort_order,
        name = p_name,
        role = nullif(btrim(regexp_replace(p_subject, '\s+', ' ', 'g')), ''),
        phone = nullif(btrim(regexp_replace(p_phone, '\s+', ' ', 'g')), '')
    where c.id = p_id
      and c.household_id = v_household_id
      and c.teacher_order is not null
    returning * into v_row;
  elsif p_op = 'DELETE' then
    delete from public.contacts c
    where c.id = p_id
      and c.household_id = v_household_id
      and c.teacher_order is not null
    returning * into v_row;
  else
    raise exception 'operation not valid' using errcode = '22023';
  end if;

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- INSTEAD OF insert, update and delete on the view. Security invoker: the role decides the
-- path, in a statement of its own (lesson of #275: service_role has no usage on the schema
-- private, so the statement that calls private.write_child_teacher() runs only for the
-- Data API roles).
-- - Data API roles: private.write_child_teacher() (see above);
-- - every other role (service_role, the database owner: seed, page tests with the admin
--   client): the row is written into contacts as given, as the table allowed, through the
--   trusted trigger of contacts (normalisation, teacher rules, limits).
-- The row returned (RETURNING, `Prefer: return=representation`) is the row written.
-- ---------------------------------------------------------------------------
create or replace function private.child_teachers_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_api boolean;
  v_row public.contacts;
begin
  v_api := current_user in ('authenticated', 'anon');

  -- The not null columns of the table before #529 (a view has no constraint of its own):
  -- without child, place or name a teacher would become a contact that is not a teacher.
  -- (A Data API insert without child gets 42501 from private.write_child_teacher(), as
  -- from the trigger of the table; the child never changes through the API.)
  if tg_op in ('INSERT', 'UPDATE') then
    if new.member_id is null and not v_api then
      raise exception 'null value in column "member_id" of relation "child_teachers" violates not-null constraint'
        using errcode = '23502';
    end if;
    if new.sort_order is null then
      raise exception 'null value in column "sort_order" of relation "child_teachers" violates not-null constraint'
        using errcode = '23502';
    end if;
    if new.name is null then
      raise exception 'null value in column "name" of relation "child_teachers" violates not-null constraint'
        using errcode = '23502';
    end if;
  end if;

  if v_api then
    if tg_op = 'INSERT' then
      v_row := private.write_child_teacher(
        'INSERT', null, new.member_id, new.sort_order, new.name, new.subject, new.phone
      );
    elsif tg_op = 'UPDATE' then
      v_row := private.write_child_teacher(
        'UPDATE', old.id, null, new.sort_order, new.name, new.subject, new.phone
      );
    else
      v_row := private.write_child_teacher('DELETE', old.id, null, null, null, null, null);
    end if;
  elsif tg_op = 'INSERT' then
    insert into public.contacts (
      id, household_id, name, category, role, phone, for_member_id, for_member_kind,
      teacher_order, created_at, updated_at
    )
    values (
      coalesce(new.id, gen_random_uuid()),
      new.household_id,
      new.name,
      'school_sports',
      nullif(btrim(regexp_replace(new.subject, '\s+', ' ', 'g')), ''),
      nullif(btrim(regexp_replace(new.phone, '\s+', ' ', 'g')), ''),
      new.member_id,
      coalesce(new.member_kind, 'child'),
      new.sort_order,
      coalesce(new.created_at, now()),
      coalesce(new.updated_at, now())
    )
    returning * into v_row;
  elsif tg_op = 'UPDATE' then
    update public.contacts c
    set id = new.id,
        household_id = new.household_id,
        name = new.name,
        role = nullif(btrim(regexp_replace(new.subject, '\s+', ' ', 'g')), ''),
        phone = nullif(btrim(regexp_replace(new.phone, '\s+', ' ', 'g')), ''),
        for_member_id = new.member_id,
        for_member_kind = new.member_kind,
        teacher_order = new.sort_order,
        created_at = new.created_at
    where c.id = old.id
      and c.teacher_order is not null
    returning * into v_row;
  else
    delete from public.contacts c
    where c.id = old.id
      and c.teacher_order is not null
    returning * into v_row;
  end if;

  if v_row.id is null then
    return null;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  new.id := v_row.id;
  new.household_id := v_row.household_id;
  new.member_id := v_row.for_member_id;
  new.member_kind := v_row.for_member_kind;
  new.sort_order := v_row.teacher_order;
  new.name := v_row.name;
  new.subject := v_row.role;
  new.phone := v_row.phone;
  new.created_at := v_row.created_at;
  new.updated_at := v_row.updated_at;
  return new;
end;
$$;

create trigger child_teachers_write
  instead of insert or update or delete on public.child_teachers
  for each row execute function private.child_teachers_write();

-- ---------------------------------------------------------------------------
-- RPC (write): saves the whole profile of a child in one transaction (the «Salva le
-- modifiche» of the edit sheet of page #31): name, colour and birth date of the member,
-- school, sizes and the complete list of teachers. Everything is saved or nothing is: any
-- error, also half way (for example a phone not valid after the school is written), leaves
-- every row as it was.
--
-- Arguments: only the id of the child, the values and, for each teacher, optionally the id
-- of its row. The household is the caller's (session); ids of household or author are never
-- received.
-- - p_member_id, p_name, p_color, p_teachers are required (22004 when null);
-- - p_birth_date and the school and size values are the full new state: null (or omitted)
--   means «empty», and what was saved before is cleared. Texts are normalised by the
--   triggers (an empty text is «empty»);
-- - p_school_days: ISO days 1 … 7. Ignored (saved empty) when there is no timetable (entry
--   and exit both empty); with a timetable at least one day is required;
-- - p_teachers: a JSON array, in the order of the page, of at most five objects with only
--   the keys "name" (text, required), "subject" and "phone" (text or null) and "id" (the id
--   of a teacher of this child, text or null; #529). Every other key is refused (23514).
--   It is the complete new list of the teachers of the child:
--   - with "id": that teacher (a teacher of this child, 23514 otherwise: same answer for an
--     id of another child, of another household, of a contact that is not a teacher, or
--     that does not exist) gets the new name, subject, phone and place, and keeps mail,
--     note, author and creation time (written from the contacts page);
--   - without "id": the teacher of this child with the same name (ignoring case and extra
--     spaces) not already in the list keeps her row in the same way; otherwise a new
--     contact «Scuola e sport» is created for the child, with the caller as author;
--   - the teachers of the child not in the list are deleted, also from the contacts
--     (question 1 of #529: one person, one row);
--   - places 1 … n in the order of the list.
-- When the school and the sizes are all empty the row of child_profiles is deleted.
--
-- Checks, in this order, before anything is written: the method (POST), the required
-- arguments, a household for the caller, a member of that household (42501 otherwise), a
-- child (23514), the shape of the teacher list (23514), its length (FN004), the ids
-- (23514). The writes then run as the caller, with RLS, column privileges and the triggers
-- of every table (the teachers through the view public.child_teachers): every adult with an
-- account of the household may do them, administrator or not.
-- Concurrency: two saves of the same child are serialised by the advisory lock of the
-- teachers of the child, taken before the teachers are read; the last one wins. The unique
-- places of the teachers are checked at the end of the save (deferred while the teachers
-- move to their new places).
-- ---------------------------------------------------------------------------
create or replace function public.save_child_profile(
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
  p_pajama_size text default null
)
returns void
language plpgsql
volatile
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

  -- 2. School and sizes: one row, or none when everything is empty.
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
     and nullif(btrim(regexp_replace(p_pajama_size, '\s+', ' ', 'g')), '') is null then
    delete from public.child_profiles p
    where p.member_id = p_member_id;
  else
    insert into public.child_profiles as p (
      member_id, school_name, school_class, school_starts_at, school_ends_at, school_days,
      school_note, shoe_size, clothing_size, pajama_size
    )
    values (
      p_member_id, p_school_name, p_school_class, p_school_starts_at, p_school_ends_at, v_days,
      p_school_note, p_shoe_size, p_clothing_size, p_pajama_size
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
        pajama_size = excluded.pajama_size;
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
