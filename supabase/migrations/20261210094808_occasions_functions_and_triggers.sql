-- Issue #521 (DB-11 «Compleanni e ricorrenze», R2–R5): functions and triggers of the
-- occasions of a household.
--
-- Conventions (same as the other migrations):
-- - every function has `set search_path = ''` and fully qualified names;
-- - helpers and trigger functions live in the schema private (not exposed by the Data API,
--   not in the generated types); nobody executes them directly (grants migration);
-- - save_occasion() is `security definer`: the app has no insert or update privilege on the
--   tables. It never takes the household or the author from the app: always the caller's.
--   Like every function of the owner that writes, it raises the errors of class 23 again
--   without detail (#706);
-- - list_occasions() is `security definer` and `stable`: it reads the birth dates of the
--   children (household_members) only to compute the day and the age, and never returns
--   them.
--
-- Dates: the days of the occasions are days of the calendar of Europe/Rome. 29 February, in
-- the years that are not leap years, falls on 28 February (same rule as
-- private.wishlist_next_birthday).
--
-- Errors (the page recognises them by code; the messages never contain the values):
-- - 42501: no signed-in user, the caller is not an adult of a household, or an occasion of
--   another household or that does not exist (same answer);
-- - 22023: a value not valid (details in each function);
-- - 23505: a second birthday of the same adult;
-- - FN013 'occasion limit reached': 300 occasions in the household (first free code after
--   FN012);
-- - P0001 'use POST': save_occasion() called through the Data API with a method other than
--   POST (lesson of #112).

-- ===========================================================================
-- Helpers
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- The day of an occasion (month, day) in a year. 29 February falls on 28 February in the
-- years that are not leap years.
-- ---------------------------------------------------------------------------
create or replace function private.occasion_date(p_year integer, p_month integer, p_day integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when p_month = 2 and p_day = 29
     and not (p_year % 4 = 0 and (p_year % 100 <> 0 or p_year % 400 = 0))
    then make_date(p_year, 2, 28)
    else make_date(p_year, p_month, p_day)
  end;
$$;

-- ---------------------------------------------------------------------------
-- The one source of the rows of the occasions of a household between p_from and p_to
-- (both included): one row per time an occasion falls in the period. Used by
-- list_occasions() and by the job of the birthdays: the same rules for the page and for the
-- notifications (LEZIONI: one source in private).
-- - source 'occasion': the rows of occasions; member_ids in the order of the members of the
--   household; age always null; years only for an anniversary with a year, when at least 1.
-- - source 'child_birthday': every child of the household with a birth date; title is his
--   name, member_ids {child}; age = year of the day − year of birth, only from the first
--   birthday on (never the day of birth itself). Adults and pets never come from birth_date.
-- No order: the callers sort. p_household_id is required (no row when null: never every
-- household at once).
-- ---------------------------------------------------------------------------
create or replace function private.occasion_rows(p_household_id uuid, p_from date, p_to date)
returns table (
  source text,
  occasion_id uuid,
  child_member_id uuid,
  kind public.occasion_kind,
  title text,
  member_ids uuid[],
  occurs_on date,
  age smallint,
  years smallint,
  remind_week_before boolean,
  remind_same_day boolean
)
language sql
stable
set search_path = ''
as $$
  with years as (
    select y::integer as y
    from generate_series(extract(year from p_from)::integer, extract(year from p_to)::integer) as y
    where p_household_id is not null and p_from is not null and p_to is not null
  ),
  occasion_days as (
    select
      'occasion'::text as row_source,
      o.id as row_occasion_id,
      null::uuid as row_child_member_id,
      o.kind as row_kind,
      o.title as row_title,
      coalesce(
        (select array_agg(om.member_id order by m.created_at, m.id)
         from public.occasion_members om
         join public.household_members m on m.id = om.member_id
         where om.occasion_id = o.id),
        '{}'::uuid[]
      ) as row_member_ids,
      private.occasion_date(y.y, o.month, o.day) as row_occurs_on,
      null::smallint as row_age,
      case
        when o.kind = 'anniversary' and o.year is not null and y.y - o.year >= 1 then (y.y - o.year)::smallint
      end as row_years,
      o.remind_week_before as row_remind_week_before,
      o.remind_same_day as row_remind_same_day
    from public.occasions o
    cross join years y
    where o.household_id = p_household_id
  ),
  child_days as (
    select
      'child_birthday'::text as row_source,
      null::uuid as row_occasion_id,
      m.id as row_child_member_id,
      'birthday'::public.occasion_kind as row_kind,
      m.name as row_title,
      array[m.id] as row_member_ids,
      d.day as row_occurs_on,
      (y.y - extract(year from m.birth_date)::integer)::smallint as row_age,
      null::smallint as row_years,
      true as row_remind_week_before,
      true as row_remind_same_day
    from public.household_members m
    cross join years y
    cross join lateral (
      select private.occasion_date(
        y.y, extract(month from m.birth_date)::integer, extract(day from m.birth_date)::integer
      ) as day
    ) d
    where m.household_id = p_household_id
      and m.kind = 'child'
      and m.birth_date is not null
      and d.day > m.birth_date
  ),
  all_days as (
    select * from occasion_days
    union all
    select * from child_days
  )
  select
    a.row_source, a.row_occasion_id, a.row_child_member_id, a.row_kind, a.row_title, a.row_member_ids,
    a.row_occurs_on, a.row_age, a.row_years, a.row_remind_week_before, a.row_remind_same_day
  from all_days a
  where a.row_occurs_on between p_from and p_to;
$$;

-- ===========================================================================
-- Triggers
-- ===========================================================================

create trigger occasions_set_updated_at
  before update on public.occasions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- A member leaves an occasion (R3): he was removed from the household, left it, deleted
-- the account (cascade of the foreign key), or save_occasion() changed the members. When
-- the occasion is left without members:
-- - without title, it is deleted (nobody would know whose it is);
-- - with a title, its year becomes null: no year stays tied to who no longer lives in the
--   household (answer 38).
-- A constraint trigger, deferrable but immediate by default: it runs at the end of the
-- statement that removed the member (also inside the cascade of a deleted member).
-- save_occasion() defers it while it replaces the members and makes it immediate again
-- before it returns, so it sees only the final members.
-- Security definer: the member who leaves (or the administrator who removes him) has no
-- privilege to change the occasions. The rows changed are chosen only by the deleted row.
-- When the occasion itself is being deleted, there is nothing left to do.
-- ---------------------------------------------------------------------------
create or replace function private.occasion_members_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.occasion_members om where om.occasion_id = old.occasion_id
  ) then
    delete from public.occasions o
    where o.id = old.occasion_id
      and o.title is null;

    update public.occasions o
    set year = null
    where o.id = old.occasion_id
      and o.year is not null;
  end if;
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create constraint trigger occasion_members_after_delete
  after delete on public.occasion_members
  deferrable initially immediate
  for each row execute function private.occasion_members_after_delete();

-- ===========================================================================
-- RPC (write): «Salva» of cc1-02 and cc1-03
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- p_occasion_id null creates an occasion of the caller's household, otherwise changes it
-- (42501 when it is of another household or does not exist). The members are replaced in
-- the same transaction; nothing is saved when anything is refused.
-- Only an adult with an account (the caller); the household and the author are the
-- caller's.
-- 22023 (nothing changes) when:
-- - kind, day, month or one of the reminders is null; the month is not 1 … 12; the day is
--   not a day of that month (29 February allowed);
-- - the title, normalised as contacts.name, is empty or longer than 60 characters;
-- - there is no member and no title;
-- - p_member_ids has more than one dimension or contains a null; a member is not an adult
--   or a child of the caller's household (a pet, a member of another household or an id
--   that does not exist: the same answer);
-- - a birthday has more than one member, or its member is a child (his birthday comes from
--   the profile);
-- - a year is given for an occasion that is not an anniversary, without members, before
--   1900 or after the current year (Europe/Rome).
-- 23505 when the adult already has another birthday; FN013 when the household already has
-- 300 occasions (only when creating).
-- Concurrency: the saves of a household are serialised by an advisory lock taken before
-- counting and before checking the birthdays (lesson of #192). Lock order: the row of the
-- caller and the rows of the members (`for key share`, step 2 of household_lock_order:
-- a member being removed is waited for, or waits), then the lock of the occasions of the
-- household, then the occasion.
-- ---------------------------------------------------------------------------
create or replace function public.save_occasion(
  p_occasion_id uuid default null,
  p_kind public.occasion_kind default null,
  p_title text default null,
  p_day integer default null,
  p_month integer default null,
  p_year integer default null,
  p_member_ids uuid[] default null,
  p_remind_week_before boolean default true,
  p_remind_same_day boolean default true
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Maximum number of occasions of a household (#521, question 11). The app has its own
  -- constant.
  c_max_occasions constant integer := 300;
  v_member_id uuid;
  v_household_id uuid;
  v_title text;
  v_members uuid[];
  v_found integer;
  v_count integer;
  v_occasion_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function save_occasion' using errcode = '42501';
  end if;

  -- Values that do not depend on the household.
  if p_kind is null or p_day is null or p_month is null
     or p_remind_week_before is null or p_remind_same_day is null then
    raise exception 'kind, day, month and reminders are required' using errcode = '22023';
  end if;

  if p_month not between 1 and 12
     or p_day not between 1 and (case when p_month = 2 then 29 when p_month in (4, 6, 9, 11) then 30 else 31 end) then
    raise exception 'invalid day or month' using errcode = '22023';
  end if;

  v_title := btrim(regexp_replace(p_title, '\s+', ' ', 'g'));
  if v_title is not null and char_length(v_title) not between 1 and 60 then
    raise exception 'invalid title' using errcode = '22023';
  end if;

  if p_member_ids is not null
     and (coalesce(array_ndims(p_member_ids), 1) <> 1 or array_position(p_member_ids, null) is not null) then
    raise exception 'invalid members' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x), '{}'::uuid[])
  into v_members
  from unnest(coalesce(p_member_ids, '{}'::uuid[])) as x;

  if v_title is null and cardinality(v_members) = 0 then
    raise exception 'an occasion without members needs a title' using errcode = '22023';
  end if;

  if p_kind = 'birthday' and cardinality(v_members) > 1 then
    raise exception 'a birthday has at most one member' using errcode = '22023';
  end if;

  if p_year is not null and (
    p_kind <> 'anniversary'
    or cardinality(v_members) = 0
    or p_year < 1900
    or p_year > extract(year from (now() at time zone 'Europe/Rome'))::integer
  ) then
    raise exception 'invalid year' using errcode = '22023';
  end if;

  -- Step 2 of the lock order: the row of the caller, then the rows of the members.
  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_occasion' using errcode = '42501';
  end if;

  select count(*)
  into v_found
  from (
    select m.id
    from public.household_members m
    where m.id = any (v_members)
      and m.household_id = v_household_id
      and m.kind in ('adult', 'child')
    order by m.id
    for key share
  ) s;

  -- One save at a time per household (limit and birthdays).
  perform pg_advisory_xact_lock(hashtextextended('public.occasions:' || v_household_id::text, 0));

  if p_occasion_id is not null then
    select o.id
    into v_occasion_id
    from public.occasions o
    where o.id = p_occasion_id
      and o.household_id = v_household_id
    for update;

    if v_occasion_id is null then
      raise exception 'permission denied for function save_occasion' using errcode = '42501';
    end if;
  end if;

  if v_found <> cardinality(v_members) then
    raise exception 'invalid members' using errcode = '22023';
  end if;

  if p_kind = 'birthday' and exists (
    select 1
    from public.household_members m
    where m.id = any (v_members)
      and m.kind <> 'adult'
  ) then
    raise exception 'the birthday of a child comes from the profile' using errcode = '22023';
  end if;

  if p_kind = 'birthday' and exists (
    select 1
    from public.occasion_members om
    where om.member_id = any (v_members)
      and om.occasion_kind = 'birthday'
      and om.occasion_id is distinct from v_occasion_id
  ) then
    raise exception 'duplicate key value violates unique constraint "occasion_members_birthday_member_key"'
      using errcode = '23505';
  end if;

  if v_occasion_id is null then
    select count(*)
    into v_count
    from public.occasions o
    where o.household_id = v_household_id;

    if v_count >= c_max_occasions then
      raise exception 'occasion limit reached' using errcode = 'FN013';
    end if;

    insert into public.occasions (
      household_id, kind, title, day, month, year, remind_week_before, remind_same_day, created_by_member_id
    )
    values (
      v_household_id, p_kind, v_title, p_day, p_month, p_year, p_remind_week_before, p_remind_same_day,
      v_member_id
    )
    returning id into v_occasion_id;
  else
    -- The trigger occasion_members_after_delete waits until the new members are in.
    set constraints public.occasion_members_after_delete deferred;

    delete from public.occasion_members om
    where om.occasion_id = v_occasion_id;

    update public.occasions o
    set kind = p_kind,
        title = v_title,
        day = p_day,
        month = p_month,
        year = p_year,
        remind_week_before = p_remind_week_before,
        remind_same_day = p_remind_same_day
    where o.id = v_occasion_id;
  end if;

  insert into public.occasion_members (occasion_id, member_id, household_id, occasion_kind, member_kind)
  select v_occasion_id, m.id, v_household_id, p_kind, m.kind
  from public.household_members m
  where m.id = any (v_members)
    and m.household_id = v_household_id
  order by m.id;

  -- The removed members are checked now, against the final members (nothing to do: the
  -- occasion has members or a title, and no year without members).
  set constraints public.occasion_members_after_delete immediate;

  return v_occasion_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (read): the occasions of a period (cc1-01, Calendario, Oggi)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- One row per time an occasion or the birthday of a child of the caller's household falls
-- between p_from and p_to (both included), in the order of the day, then of the title (rows
-- without title last). See private.occasion_rows() for the columns. Never birth_date, never
-- the year of birth.
-- 42501 without a signed-in user; 22023 when a date is null, p_to comes before p_from, or
-- the period is longer than 400 days. A signed-in user without household gets no row.
-- ---------------------------------------------------------------------------
create or replace function public.list_occasions(p_from date, p_to date)
returns table (
  source text,
  occasion_id uuid,
  child_member_id uuid,
  kind public.occasion_kind,
  title text,
  member_ids uuid[],
  occurs_on date,
  age smallint,
  years smallint,
  remind_week_before boolean,
  remind_same_day boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'permission denied for function list_occasions' using errcode = '42501';
  end if;

  if p_from is null or p_to is null or p_to < p_from or p_to - p_from >= 400 then
    raise exception 'invalid period' using errcode = '22023';
  end if;

  select m.household_id
  into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    return;
  end if;

  return query
    select r.source, r.occasion_id, r.child_member_id, r.kind, r.title, r.member_ids, r.occurs_on, r.age,
           r.years, r.remind_week_before, r.remind_same_day
    from private.occasion_rows(v_household_id, p_from, p_to) r
    order by r.occurs_on, r.title, r.source, coalesce(r.occasion_id, r.child_member_id);
end;
$$;
