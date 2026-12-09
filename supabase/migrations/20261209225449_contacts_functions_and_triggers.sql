-- Issue #529 (DB-19 «Contatti»): functions and triggers of the contacts of a household.
--
-- Conventions (same as child_profiles, todos and the trusted writes of #288):
-- - every function has `set search_path = ''` and fully qualified names, and lives in the
--   schema private (not exposed by the Data API, not in the generated types);
-- - the trigger functions are security definer (owner postgres): they only validate and
--   complete the row being written, return nothing to the caller and read no input other
--   than the row. Which checks depend on the caller is decided by the WHEN condition of the
--   trigger (evaluated as the role that runs the statement, lesson of #275 and #288), not
--   inside the function: the Data API roles (authenticated, anon) get the trigger
--   contacts_before_write, every other role (service_role, the database owner, foreign key
--   actions, the seed, the functions of the view public.child_teachers) gets
--   contacts_before_write_trusted. Normalisation, the teacher rules and both limits apply
--   to every role;
-- - nobody executes these functions directly (grants migration).
--
-- Errors (the page recognises them by code; the messages never contain the values):
-- - 42501: no signed-in user, no household, a child of another household (same answer
--   whether it exists or not), or a field that the app never writes;
-- - 23514: a value not allowed (empty or too long text, phone not valid or missing for a
--   contact that is not a teacher, mail not valid) or, from the contacts page, a teacher
--   whose category or child would change;
-- - 23503: «Per chi» is an adult or a pet (composite foreign key, only children);
-- - FN004 'teacher limit reached': more than five teachers for a child (as before #529);
-- - FN011 'contact limit reached': more than 200 contacts in a household (first free code
--   after FN010; the page shows its own message).

-- ---------------------------------------------------------------------------
-- Before insert or update of contacts. tg_argv[0] is 'api' (Data API roles) or 'trusted'.
-- - API roles, insert: the household is always the caller's, «Per chi» a member of it
--   (42501 otherwise, before the limits: nothing leaks); the author is the caller; never a
--   teacher (teacher_order has no privilege either); the row times are set here;
-- - API roles, update: id, household, kind, place, author and creation time never change
--   (42501, also without column privilege); a teacher keeps its category and its child
--   (23514, «dal profilo di Sofia»): a teacher is moved only from the profile;
-- - every role: texts normalised (inner whitespace runs become one space, no leading or
--   trailing whitespace; an empty text stays empty and is refused by the length checks:
--   the page sends null); mail in lower case without spaces; a teacher is always in
--   «Scuola e sport»;
-- - every role: at most five teachers per child (FN004) and 200 contacts per household
--   (FN011).
--
-- Concurrency (lesson of #192): the two counts are serialised by transaction advisory
-- locks taken before counting, so two requests close together cannot pass a limit. The
-- lock of the teachers of a child is the same as before #529 ('public.child_teachers:' ||
-- child), also taken by save_child_profile(); it always comes before the lock of the
-- household ('public.contacts:' || household), so the two are never taken in opposite
-- orders. The function is volatile: in `read committed` the count after the lock sees the
-- rows committed by the transaction that held it.
-- ---------------------------------------------------------------------------
create or replace function private.contacts_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Maximum number of contacts of a household (#529, question 5) and of teachers of a
  -- child (#31; also in save_child_profile() and, as the range of teacher_order, in the
  -- table). The app has its own constants.
  c_max_contacts constant integer := 200;
  c_max_teachers constant integer := 5;
  v_api constant boolean := tg_argv[0] = 'api';
  v_household_id uuid;
  v_count integer;
begin
  if v_api then
    if tg_op = 'INSERT' then
      v_household_id := (select public.current_household_id());
      if v_household_id is null or (
        new.for_member_id is not null and not exists (
          select 1
          from public.household_members m
          where m.id = new.for_member_id
            and m.household_id = v_household_id
        )
      ) then
        raise exception 'new row violates row-level security policy for table "contacts"'
          using errcode = '42501';
      end if;
      new.household_id := v_household_id;
      new.for_member_kind := 'child';
      new.teacher_order := null;
      new.created_by_member_id := (select private.current_member_id());
      new.created_at := now();
      new.updated_at := now();
    else
      if new.id is distinct from old.id
         or new.household_id is distinct from old.household_id
         or new.for_member_kind is distinct from old.for_member_kind
         or new.teacher_order is distinct from old.teacher_order
         or new.created_by_member_id is distinct from old.created_by_member_id
         or new.created_at is distinct from old.created_at then
        raise exception 'this field of a contact cannot be changed' using errcode = '42501';
      end if;

      if old.teacher_order is not null
         and (new.category is distinct from old.category
              or new.for_member_id is distinct from old.for_member_id) then
        raise exception 'a teacher keeps its category and its child' using errcode = '23514';
      end if;

      if new.for_member_id is not null
         and new.for_member_id is distinct from old.for_member_id
         and not exists (
           select 1
           from public.household_members m
           where m.id = new.for_member_id
             and m.household_id = old.household_id
         ) then
        raise exception 'new row violates row-level security policy for table "contacts"'
          using errcode = '42501';
      end if;
    end if;
  end if;

  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.role := btrim(regexp_replace(new.role, '\s+', ' ', 'g'));
  new.phone := btrim(regexp_replace(new.phone, '\s+', ' ', 'g'));
  new.note := btrim(regexp_replace(new.note, '\s+', ' ', 'g'));
  new.email := lower(regexp_replace(new.email, '\s', '', 'g'));

  -- A new teacher (or a contact that becomes one) is always in «Scuola e sport».
  if new.teacher_order is not null and (tg_op = 'INSERT' or old.teacher_order is null) then
    new.category := 'school_sports';
  end if;

  -- Five teachers per child: a new teacher, or a teacher given to another child.
  if new.teacher_order is not null
     and new.for_member_id is not null
     and (tg_op = 'INSERT'
          or old.teacher_order is null
          or new.for_member_id is distinct from old.for_member_id) then
    perform pg_advisory_xact_lock(hashtextextended('public.child_teachers:' || new.for_member_id::text, 0));

    select count(*) into v_count
    from public.contacts c
    where c.for_member_id = new.for_member_id
      and c.teacher_order is not null
      and c.id <> new.id;

    if v_count >= c_max_teachers then
      raise exception 'teacher limit reached' using errcode = 'FN004';
    end if;
  end if;

  -- 200 contacts per household (teachers included).
  if tg_op = 'INSERT' and new.household_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('public.contacts:' || new.household_id::text, 0));

    select count(*) into v_count
    from public.contacts c
    where c.household_id = new.household_id;

    if v_count >= c_max_contacts then
      raise exception 'contact limit reached' using errcode = 'FN011';
    end if;
  end if;

  return new;
end;
$$;

create trigger contacts_before_write
  before insert or update on public.contacts
  for each row
  when (current_user in ('authenticated', 'anon'))
  execute function private.contacts_before_write('api');

create trigger contacts_before_write_trusted
  before insert or update on public.contacts
  for each row
  when (current_user not in ('authenticated', 'anon'))
  execute function private.contacts_before_write('trusted');

create trigger contacts_set_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- A child is removed from the household (or the household is deleted): his teachers go
-- with him, as before #529. His other contacts stay for the household, «Tutta la casa»
-- (foreign key `on delete set null (for_member_id)`, which runs after this trigger).
-- Security definer: the caller may be an administrator removing the child, or the deletion
-- of an account; the rows to delete are chosen only by the member being deleted.
-- ---------------------------------------------------------------------------
create or replace function private.household_members_delete_teachers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.contacts c
  where c.for_member_id = old.id
    and c.teacher_order is not null;
  return old;
end;
$$;

-- Alphabetical order of the BEFORE triggers: after household_members_couple_guard_delete
-- (a refused removal deletes nothing).
create trigger household_members_delete_teachers
  before delete on public.household_members
  for each row execute function private.household_members_delete_teachers();
