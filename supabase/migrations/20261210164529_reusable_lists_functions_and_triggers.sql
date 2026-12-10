-- Issue #523 (DB-13 «Liste da riusare», R3 … R8): functions and triggers of the lists to use
-- more than once. The split of a series is in the reusable_lists_events_functions migration,
-- the reminder of the evening before in the reusable_lists_notifications_functions migration.
--
-- Conventions (same as the other migrations):
-- - every function has `set search_path = ''` and fully qualified names;
-- - helpers and trigger functions live in the schema private (not exposed by the Data API,
--   not in the generated types); nobody executes them directly unless written in the grants
--   migration;
-- - the RPC that write are `security definer`: the app has no insert or update privilege on
--   the new tables. They never take the household from the app: always the caller's (an
--   adult with an account). Like every function of the owner that writes, they raise the
--   errors of class 23 again without detail (#706);
-- - P0001 'use POST': an RPC that writes, called through the Data API with a method other
--   than POST (lesson of #112), before anything is read.
--
-- Texts (names of the lists and of the things, notes): normalised as shopping_items.name
-- (inner whitespace runs become one space, no leading or trailing whitespace). A name is
-- required (1 … 40 characters for a list, 1 … 80 for a thing); an empty note is no note
-- (1 … 60 characters). Never written to logs or errors: the messages carry no value.
--
-- «Today» is the day of Europe/Rome. The day of a use is its occurrence_date when it is for
-- an occurrence of an event, otherwise the day of Rome of its changed_at.
--
-- Errors (the page recognises them by code):
-- - 42501: no signed-in user, the caller is not an adult with an account of a household, a
--   list or a thing of another household or that does not exist (same answer), an event the
--   caller does not see in full;
-- - 22023: a value not valid (details in each function);
-- - FN017 'reusable list limit reached': 50 lists in a household or 100 things in a list
--   (reserved for DB-13 in the requirement).
--
-- Concurrency (lessons of #192 and of household_lock_order): every RPC takes first the row of
-- the caller (`for key share`, step 2 of household_lock_order); then, to count, a transaction
-- advisory lock (the lists of the household, or the things of a list); the RPC that touch the
-- use of a list lock the row of the list (`for no key update`) before the use and its checks,
-- and so does the job of 3:00. A direct delete of a list locks the row of the list too, so a
-- check never lands on a list being deleted.

-- ===========================================================================
-- Triggers
-- ===========================================================================

create trigger reusable_lists_set_updated_at
  before update on public.reusable_lists
  for each row execute function public.set_updated_at();

create trigger reusable_list_items_set_updated_at
  before update on public.reusable_list_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- The event of a use is deleted: the foreign key empties event_id (`on delete set null
-- (event_id)`), this trigger empties the day too, so the use stays without event and day
-- (CA-21) and the check «both or neither» holds. It only completes the row being written.
-- ---------------------------------------------------------------------------
create or replace function private.reusable_list_uses_event_gone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.event_id is null then
    new.occurrence_date := null;
  end if;
  return new;
end;
$$;

create trigger reusable_list_uses_event_gone
  before update of event_id on public.reusable_list_uses
  for each row
  when (new.event_id is null and old.event_id is not null)
  execute function private.reusable_list_uses_event_gone();

-- ---------------------------------------------------------------------------
-- A series continued by «Metti in calendario» (apply_typical_week() of DB-10 writes
-- copied_from_event_id, and only it) keeps the list of the series it continues: the same
-- «Cosa portare» the new school year. Owner only (apply_typical_week() is security definer);
-- nothing happens when the old series has no list.
-- ---------------------------------------------------------------------------
create or replace function private.events_copy_reusable_list()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.event_reusable_lists (event_id, household_id, list_id)
  select new.id, l.household_id, l.list_id
  from public.event_reusable_lists l
  where l.event_id = new.copied_from_event_id
    and l.household_id = new.household_id
  on conflict (event_id) do nothing;
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger events_copy_reusable_list
  after insert on public.events
  for each row
  when (new.copied_from_event_id is not null)
  execute function private.events_copy_reusable_list();

-- ===========================================================================
-- RPC (write): the lists
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- «Crea» (ls1-04). A list of the caller's household named p_name; with p_template_key, the
-- icon and the things of that ready list, in its order; otherwise the icon generic and no
-- thing. Everything or nothing. Returns the id.
-- 22023: name null, empty after normalisation or longer than 40 characters; a ready list that
-- does not exist. FN017: the household already has 50 lists.
-- ---------------------------------------------------------------------------
create or replace function public.create_reusable_list(p_name text, p_template_key text default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Maximum number of lists of a household (#523, question 7). The app has its own constant.
  c_max_lists constant integer := 50;
  v_member_id uuid;
  v_household_id uuid;
  v_name text;
  v_icon public.reusable_list_icon := 'generic';
  v_count integer;
  v_list_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function create_reusable_list' using errcode = '42501';
  end if;

  v_name := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'invalid name' using errcode = '22023';
  end if;

  if p_template_key is not null then
    select t.icon into v_icon
    from public.reusable_list_templates t
    where t.key = p_template_key;

    if not found then
      raise exception 'invalid ready list' using errcode = '22023';
    end if;
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function create_reusable_list' using errcode = '42501';
  end if;

  -- One creation at a time per household (limit).
  perform pg_advisory_xact_lock(hashtextextended('public.reusable_lists:' || v_household_id::text, 0));

  select count(*) into v_count
  from public.reusable_lists l
  where l.household_id = v_household_id;

  if v_count >= c_max_lists then
    raise exception 'reusable list limit reached' using errcode = 'FN017';
  end if;

  insert into public.reusable_lists (household_id, name, icon)
  values (v_household_id, v_name, v_icon)
  returning id into v_list_id;

  if p_template_key is not null then
    insert into public.reusable_list_items (household_id, list_id, name, note, position)
    select v_household_id, v_list_id, ti.name, ti.note,
           row_number() over (order by ti.position, ti.id)
    from public.reusable_list_template_items ti
    where ti.template_key = p_template_key
    order by ti.position, ti.id;
  end if;

  return v_list_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Modifica»: the new name of a list of the caller's household. 22023 for the name (as
-- create_reusable_list); 42501 for a list of another household or that does not exist.
-- ---------------------------------------------------------------------------
create or replace function public.rename_reusable_list(p_list_id uuid, p_name text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_name text;
  v_list_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function rename_reusable_list' using errcode = '42501';
  end if;

  v_name := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
  if v_name is null or char_length(v_name) not between 1 and 40 then
    raise exception 'invalid name' using errcode = '22023';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function rename_reusable_list' using errcode = '42501';
  end if;

  select l.id into v_list_id
  from public.reusable_lists l
  where l.id = p_list_id
    and l.household_id = v_household_id
  for no key update;

  if v_list_id is null then
    raise exception 'permission denied for function rename_reusable_list' using errcode = '42501';
  end if;

  update public.reusable_lists l
  set name = v_name
  where l.id = v_list_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Aggiungi una cosa» (p_item_id null: at the end of the list) or the change of a thing
-- (p_item_id set). Returns the id of the thing.
-- 42501: a list of another household or that does not exist. 22023: name null, empty or
-- longer than 80 characters; note longer than 60 (empty = none); p_item_id that is not a
-- thing of p_list_id. FN017: the list already has 100 things.
-- ---------------------------------------------------------------------------
create or replace function public.save_reusable_list_item(
  p_item_id uuid,
  p_list_id uuid,
  p_name text,
  p_note text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Maximum number of things of a list (#523, question 7). The app has its own constant.
  c_max_items constant integer := 100;
  v_member_id uuid;
  v_household_id uuid;
  v_name text;
  v_note text;
  v_list_id uuid;
  v_count integer;
  v_position integer;
  v_item_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function save_reusable_list_item' using errcode = '42501';
  end if;

  v_name := btrim(regexp_replace(p_name, '\s+', ' ', 'g'));
  if v_name is null or char_length(v_name) not between 1 and 80 then
    raise exception 'invalid name' using errcode = '22023';
  end if;

  v_note := nullif(btrim(regexp_replace(p_note, '\s+', ' ', 'g')), '');
  if char_length(v_note) > 60 then
    raise exception 'invalid note' using errcode = '22023';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function save_reusable_list_item' using errcode = '42501';
  end if;

  select l.id into v_list_id
  from public.reusable_lists l
  where l.id = p_list_id
    and l.household_id = v_household_id
  for key share;

  if v_list_id is null then
    raise exception 'permission denied for function save_reusable_list_item' using errcode = '42501';
  end if;

  if p_item_id is null then
    -- One addition at a time per list (limit and place at the end).
    perform pg_advisory_xact_lock(hashtextextended('public.reusable_list_items:' || v_list_id::text, 0));

    select count(*), coalesce(max(i.position), 0) + 1
    into v_count, v_position
    from public.reusable_list_items i
    where i.list_id = v_list_id;

    if v_count >= c_max_items then
      raise exception 'reusable list limit reached' using errcode = 'FN017';
    end if;

    insert into public.reusable_list_items (household_id, list_id, name, note, position)
    values (v_household_id, v_list_id, v_name, v_note, v_position)
    returning id into v_item_id;
  else
    update public.reusable_list_items i
    set name = v_name,
        note = v_note
    where i.id = p_item_id
      and i.list_id = v_list_id
    returning i.id into v_item_id;

    if v_item_id is null then
      raise exception 'invalid thing' using errcode = '22023';
    end if;
  end if;

  return v_item_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (write): the use of a list
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- The check of a thing (ls1-02): p_checked true puts it in the bag, false takes it out.
-- Without a use going on, a check starts one: for the occurrence p_occurrence_date of the
-- event p_event_id when both are given (the event must have this list attached, be seen in
-- full by the caller and have an occurrence that day: otherwise 22023), otherwise without
-- event. With a use going on the two arguments are ignored. Taking out a thing when there is
-- no use changes nothing. Every call with a use writes changed_at; the same check twice is
-- not an error and leaves one check.
-- 42501: a thing of another household or that does not exist. 22023: p_item_id or p_checked
-- null; only one of p_event_id and p_occurrence_date (when a use starts).
-- ---------------------------------------------------------------------------
create or replace function public.set_reusable_list_item_checked(
  p_item_id uuid,
  p_checked boolean,
  p_event_id uuid default null,
  p_occurrence_date date default null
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
  v_list_id uuid;
  v_item_id uuid;
  v_use_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function set_reusable_list_item_checked' using errcode = '42501';
  end if;

  if p_item_id is null or p_checked is null then
    raise exception 'invalid check' using errcode = '22023';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function set_reusable_list_item_checked' using errcode = '42501';
  end if;

  select i.list_id into v_list_id
  from public.reusable_list_items i
  where i.id = p_item_id
    and i.household_id = v_household_id;

  if v_list_id is not null then
    -- The list first, then the thing, the use and the checks.
    perform 1
    from public.reusable_lists l
    where l.id = v_list_id
    for no key update;

    select i.id into v_item_id
    from public.reusable_list_items i
    where i.id = p_item_id
      and i.list_id = v_list_id
    for key share;
  end if;

  if v_item_id is null then
    raise exception 'permission denied for function set_reusable_list_item_checked' using errcode = '42501';
  end if;

  select u.id into v_use_id
  from public.reusable_list_uses u
  where u.list_id = v_list_id
  for update;

  if v_use_id is null then
    if not p_checked then
      return;
    end if;

    if (p_event_id is null) <> (p_occurrence_date is null) then
      raise exception 'invalid event' using errcode = '22023';
    end if;

    if p_event_id is not null and not (
      exists (
        select 1
        from public.event_reusable_lists el
        where el.event_id = p_event_id
          and el.list_id = v_list_id
          and el.household_id = v_household_id
      )
      and private.can_read_event(p_event_id)
      and exists (select 1 from private.event_occurrence_on(p_event_id, p_occurrence_date))
    ) then
      raise exception 'invalid event' using errcode = '22023';
    end if;

    insert into public.reusable_list_uses (household_id, list_id, event_id, occurrence_date, changed_at)
    values (v_household_id, v_list_id, p_event_id, p_occurrence_date, now())
    returning id into v_use_id;
  end if;

  if p_checked then
    insert into public.reusable_list_checks (use_id, item_id, list_id, household_id)
    values (v_use_id, v_item_id, v_list_id, v_household_id)
    on conflict (use_id, item_id) do nothing;
  else
    delete from public.reusable_list_checks c
    where c.use_id = v_use_id
      and c.item_id = v_item_id;
  end if;

  update public.reusable_list_uses u
  set changed_at = now()
  where u.id = v_use_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Ricomincia da capo»: the use going on and its checks are deleted; last_used_on does not
-- change. Without a use, nothing. 42501: a list of another household or that does not exist.
-- ---------------------------------------------------------------------------
create or replace function public.restart_reusable_list(p_list_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_list_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function restart_reusable_list' using errcode = '42501';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function restart_reusable_list' using errcode = '42501';
  end if;

  select l.id into v_list_id
  from public.reusable_lists l
  where l.id = p_list_id
    and l.household_id = v_household_id
  for no key update;

  if v_list_id is null then
    raise exception 'permission denied for function restart_reusable_list' using errcode = '42501';
  end if;

  -- The checks go with the use (cascade).
  delete from public.reusable_list_uses u
  where u.list_id = v_list_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Fatto»: with a use going on, finished_on and the last_used_on of the list become today
-- (Europe/Rome) and changed_at now; the checks stay until the job of 3:00. Without a use,
-- nothing. 42501: a list of another household or that does not exist.
-- ---------------------------------------------------------------------------
create or replace function public.finish_reusable_list(p_list_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_list_id uuid;
  v_use_id uuid;
  v_today date := (now() at time zone 'Europe/Rome')::date;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function finish_reusable_list' using errcode = '42501';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function finish_reusable_list' using errcode = '42501';
  end if;

  select l.id into v_list_id
  from public.reusable_lists l
  where l.id = p_list_id
    and l.household_id = v_household_id
  for no key update;

  if v_list_id is null then
    raise exception 'permission denied for function finish_reusable_list' using errcode = '42501';
  end if;

  update public.reusable_list_uses u
  set finished_on = v_today,
      changed_at = now()
  where u.list_id = v_list_id
  returning u.id into v_use_id;

  if v_use_id is not null then
    update public.reusable_lists l
    set last_used_on = v_today
    where l.id = v_list_id;
  end if;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- RPC (read): the uses going on
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- The uses going on of the lists of the caller's household (ls1-01, ls1-02): one row per list
-- with a use. event_id and occurrence_date only when the caller sees that event in full
-- (private.can_read_event(), the rule of event_reusable_lists): a bag prepared by another
-- adult for an event «Solo io», «Solo alcune persone» or «Occupato» shows its list and its
-- checks (reusable_list_checks), never the event nor its day (privacy review of PR #735).
-- The app cannot select those two columns of reusable_list_uses directly (grants
-- migration): it reads them only here.
-- 42501 without a signed-in user. A signed-in user without household gets no row.
-- ---------------------------------------------------------------------------
create or replace function public.list_reusable_list_uses()
returns table (
  id uuid,
  list_id uuid,
  event_id uuid,
  occurrence_date date,
  finished_on date,
  changed_at timestamptz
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
    raise exception 'permission denied for function list_reusable_list_uses' using errcode = '42501';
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
    select u.id,
           u.list_id,
           case when s.seen then u.event_id end,
           case when s.seen then u.occurrence_date end,
           u.finished_on,
           u.changed_at
    from public.reusable_list_uses u
    cross join lateral (
      select u.event_id is not null and private.can_read_event(u.event_id) as seen
    ) s
    where u.household_id = v_household_id
    order by u.list_id;
end;
$$;

-- ===========================================================================
-- RPC (write): «Cosa portare»
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- «Usa per un impegno», «Cosa portare» (ls1-03, ap1-37): attaches p_list_id to the event
-- p_event_id, or replaces its list; p_list_id null takes the list away. The row of the event
-- is never written: no calendar_outbox, updated_at unchanged. Imported events too.
-- 22023: p_event_id null. 42501: an event the caller does not see in full (also «Occupato»,
-- another household or one that does not exist), a list of another household or that does
-- not exist.
-- ---------------------------------------------------------------------------
create or replace function public.set_event_reusable_list(p_event_id uuid, p_list_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_event_id uuid;
  v_list_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function set_event_reusable_list' using errcode = '42501';
  end if;

  if p_event_id is null then
    raise exception 'invalid event' using errcode = '22023';
  end if;

  select m.id, m.household_id
  into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult'
  for key share;

  if v_member_id is null or not private.can_read_event(p_event_id) then
    raise exception 'permission denied for function set_event_reusable_list' using errcode = '42501';
  end if;

  -- Keeps the event from being deleted meanwhile; its row is not written.
  select e.id into v_event_id
  from public.events e
  where e.id = p_event_id
    and e.household_id = v_household_id
  for key share;

  if v_event_id is null then
    raise exception 'permission denied for function set_event_reusable_list' using errcode = '42501';
  end if;

  if p_list_id is null then
    delete from public.event_reusable_lists el
    where el.event_id = v_event_id;
    return;
  end if;

  select l.id into v_list_id
  from public.reusable_lists l
  where l.id = p_list_id
    and l.household_id = v_household_id
  for key share;

  if v_list_id is null then
    raise exception 'permission denied for function set_event_reusable_list' using errcode = '42501';
  end if;

  -- A replaced list keeps created_at: the column says when the event got «Cosa portare».
  insert into public.event_reusable_lists (event_id, household_id, list_id)
  values (v_event_id, v_household_id, v_list_id)
  on conflict (event_id) do update
  set list_id = excluded.list_id
  where public.event_reusable_lists.list_id is distinct from excluded.list_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- The job of 3:00: the archive of the uses (R8)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- At the instant p_at (today = the day of Rome of p_at), every use whose day is before
-- today: when it has checks or «Fatto», last_used_on of its list becomes the latest of
-- last_used_on and the day of the use; then the use and its checks are deleted. The list
-- and its things stay. Idempotent: a run again finds nothing. p_household_id null = every
-- household (only from the pg_cron job). Returns how many uses it deleted. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.archive_reusable_list_uses(p_at timestamptz, p_household_id uuid)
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

  -- The lists first, then their uses (the order of the RPC).
  perform 1
  from public.reusable_lists l
  where l.id in (
    select u.list_id
    from public.reusable_list_uses u
    where (p_household_id is null or u.household_id = p_household_id)
      and coalesce(u.occurrence_date, (u.changed_at at time zone 'Europe/Rome')::date) < v_today
  )
  order by l.id
  for no key update of l;

  update public.reusable_lists l
  set last_used_on = greatest(l.last_used_on, d.used_on)
  from (
    select u.list_id, coalesce(u.occurrence_date, (u.changed_at at time zone 'Europe/Rome')::date) as used_on
    from public.reusable_list_uses u
    where (p_household_id is null or u.household_id = p_household_id)
      and coalesce(u.occurrence_date, (u.changed_at at time zone 'Europe/Rome')::date) < v_today
      and (
        u.finished_on is not null
        or exists (select 1 from public.reusable_list_checks c where c.use_id = u.id)
      )
  ) d
  where l.id = d.list_id
    and l.last_used_on is distinct from greatest(l.last_used_on, d.used_on);

  -- The checks go with the use (cascade).
  delete from public.reusable_list_uses u
  where (p_household_id is null or u.household_id = p_household_id)
    and coalesce(u.occurrence_date, (u.changed_at at time zone 'Europe/Rome')::date) < v_today;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC for the tests (as run_today_job): runs the archive for ONE household (p_household_id
-- required: lesson of #237) as if it ran at the instant p_at (default now). Nothing of the
-- other households changes. An instant in the future is refused (22023, DATABASE.md, #658):
-- passed by mistake it would delete at once the checks of the household. Executable only by
-- service_role and the database owner (grants). Security definer: service_role has no
-- privilege on the private schema. Only POST through the Data API.
-- ---------------------------------------------------------------------------
create or replace function public.run_reusable_lists_job(p_household_id uuid, p_at timestamptz default now())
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
  if p_at > now() then
    raise exception 'the instant cannot be in the future' using errcode = '22023';
  end if;

  return private.archive_reusable_list_uses(p_at, p_household_id);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- Entry point of pg_cron (every hour, schedule_reusable_lists_job migration): the archive of
-- every household runs only in the hour of 3 of Rome (so at 3:00 with summer and winter
-- time). Returns how many uses it deleted (0 in the other hours).
-- ---------------------------------------------------------------------------
create or replace function private.run_scheduled_reusable_lists_jobs(p_at timestamptz default now())
returns integer
language plpgsql
volatile
set search_path = ''
as $$
begin
  if extract(hour from (p_at at time zone 'Europe/Rome'))::integer <> 3 then
    return 0;
  end if;

  return private.archive_reusable_list_uses(p_at, null);
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
