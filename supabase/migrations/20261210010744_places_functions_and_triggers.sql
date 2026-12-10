-- Issue #530 (DB-20 «Luoghi»): functions and triggers of the places of a household.
--
-- Conventions (same as contacts #529, child_profiles and the trusted writes of #288):
-- - every function has `set search_path = ''` and fully qualified names, and lives in the
--   schema private (not exposed by the Data API, not in the generated types);
-- - the trigger functions are security definer (owner postgres): they only validate and
--   complete the row being written, return nothing to the caller and read no input other
--   than the row. Which checks depend on the caller is decided by the WHEN condition of the
--   trigger (evaluated as the role that runs the statement, lessons of #275 and #288), not
--   inside the function: the Data API roles (authenticated, anon) get the trigger
--   places_before_write, every other role (service_role, the database owner, the seed)
--   gets places_before_write_trusted. Normalisation, the rules of the school, the
--   validations, the unique name and the limit apply to every role;
-- - nobody executes these functions directly (grants migration).
--
-- Errors (the page recognises them by code; the messages never contain names or
-- addresses):
-- - 42501: no signed-in user or no household, or a field that the app never writes (id,
--   household, times: also refused by the column privileges);
-- - 23514: a value not allowed: name empty or longer than 40 characters, address empty
--   (only spaces) or longer than 200 characters, minutes outside 1–600, minutes without the
--   way or the way without minutes, a school with an address (also when a place with an
--   address becomes a school: the page removes the address first);
-- - 23505: a name already used in the household (without differences of case), or a second
--   school;
-- - FN012 'place limit reached': more than 100 places in a household (first free code after
--   FN011 of the contacts #529; the page shows its own message).

-- ---------------------------------------------------------------------------
-- Before insert or update of places. tg_argv[0] is 'api' (Data API roles) or 'trusted'.
-- - API roles, insert: the household is always the caller's (42501 otherwise, before
--   anything else: nothing leaks); the row times are set here;
-- - API roles, update: id, household and creation time never change (42501, also without
--   column privilege);
-- - every role: texts normalised (inner whitespace runs become one space, no leading or
--   trailing whitespace; an empty text stays empty and is refused: the page sends null);
--   the school is always named «Scuola» (the name of the school is never saved, not even
--   as name) and has no address (23514);
-- - every role: the validations of the checks of the table, raised here first so that the
--   error never carries the row (the detail of a failed check contains every value);
-- - every role: one name per household without differences of case and at most one school
--   (23505), at most 100 places per household (FN012). The unique indexes stay as the last
--   guard.
--
-- Concurrency (lesson of #192): the count and the two uniqueness checks are serialised by a
-- transaction advisory lock of the household ('public.places:' || household), taken before
-- counting, on insert and on every update that changes the name or the category. No other
-- lock is taken here, so it never comes in the opposite order of another one. The function
-- is volatile: in `read committed` the count after the lock sees the rows committed by the
-- transaction that held it.
-- ---------------------------------------------------------------------------
create or replace function private.places_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Maximum number of places of a household (#530, question 6). The app has its own
  -- constant.
  c_max_places constant integer := 100;
  v_api constant boolean := tg_argv[0] = 'api';
  v_household_id uuid;
  v_count integer;
begin
  if v_api then
    if tg_op = 'INSERT' then
      v_household_id := (select public.current_household_id());
      if v_household_id is null or new.household_id is distinct from v_household_id then
        raise exception 'new row violates row-level security policy for table "places"'
          using errcode = '42501';
      end if;
      new.created_at := now();
      new.updated_at := now();
    elsif new.id is distinct from old.id
       or new.household_id is distinct from old.household_id
       or new.created_at is distinct from old.created_at then
      raise exception 'this field of a place cannot be changed' using errcode = '42501';
    end if;
  end if;

  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  new.address := btrim(regexp_replace(new.address, '\s+', ' ', 'g'));

  -- The school (answer 64 of decisioni-fable.md): only the word «Scuola», never an address.
  if new.category = 'school' then
    if new.address is not null then
      raise exception 'a school has no address' using errcode = '23514';
    end if;
    new.name := 'Scuola';
  end if;

  -- The checks of the table, without the values in the error. A null name is refused by
  -- `not null` (23502).
  if char_length(new.name) not between 1 and 40 then
    raise exception 'the name of a place has from 1 to 40 characters' using errcode = '23514';
  end if;
  if char_length(new.address) not between 1 and 200 then
    raise exception 'the address of a place has from 1 to 200 characters' using errcode = '23514';
  end if;
  if new.travel_minutes not between 1 and 600 then
    raise exception 'the travel time of a place is from 1 to 600 minutes' using errcode = '23514';
  end if;
  if (new.travel_minutes is null) <> (new.travel_mode is null) then
    raise exception 'the travel time of a place needs its way, and the way its time' using errcode = '23514';
  end if;

  if new.household_id is not null
     and (tg_op = 'INSERT'
          or new.name is distinct from old.name
          or new.category is distinct from old.category) then
    perform pg_advisory_xact_lock(hashtextextended('public.places:' || new.household_id::text, 0));

    if tg_op = 'INSERT' then
      select count(*) into v_count
      from public.places p
      where p.household_id = new.household_id;

      if v_count >= c_max_places then
        raise exception 'place limit reached' using errcode = 'FN012';
      end if;
    end if;

    -- The school first: a second school is always also a second «Scuola».
    if new.category = 'school' and exists (
      select 1
      from public.places p
      where p.household_id = new.household_id
        and p.category = 'school'
        and p.id <> new.id
    ) then
      raise exception 'the household already has a school' using errcode = '23505';
    end if;

    if exists (
      select 1
      from public.places p
      where p.household_id = new.household_id
        and lower(p.name) = lower(new.name)
        and p.id <> new.id
    ) then
      raise exception 'the household already has a place with this name' using errcode = '23505';
    end if;
  end if;

  return new;
end;
$$;

create trigger places_before_write
  before insert or update on public.places
  for each row
  when (current_user in ('authenticated', 'anon'))
  execute function private.places_before_write('api');

create trigger places_before_write_trusted
  before insert or update on public.places
  for each row
  when (current_user not in ('authenticated', 'anon'))
  execute function private.places_before_write('trusted');

create trigger places_set_updated_at
  before update on public.places
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- A place is renamed (also when it becomes the school, «Scuola»): the text «Dove» of the
-- events linked to it becomes the new name in the same transaction (rule 3 of the issue).
-- Only the name, never the address. The imported events are never linked.
-- Security definer: the place is seen by every adult of the household, the events linked
-- to it may be «Solo io» of another adult. The rows to change are chosen only by the place
-- being renamed (same id and household). The update runs as the owner: the trusted trigger
-- of the events normalises it and the outbox of «Anche su» gets the new name.
-- ---------------------------------------------------------------------------
create or replace function private.places_after_update_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.events e
  set location = new.name
  where e.place_id = new.id
    and e.household_id = new.household_id
    and e.location is distinct from new.name;
  return null;
end;
$$;

create trigger places_after_update_name
  after update on public.places
  for each row
  when (old.name is distinct from new.name)
  execute function private.places_after_update_name();
