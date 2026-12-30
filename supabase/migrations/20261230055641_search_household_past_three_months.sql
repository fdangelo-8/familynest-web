-- Issue #1130 (R-DB-1 of #544, A11 Ricerca, spec docs/specifiche/544-ricerca.md §5):
-- the search also finds the events and deadlines of the last 3 months.
--
-- New version of public.search_household(). It replaces the version of migration
-- deadlines_single_private_rule_functions (#487). Arguments, returned columns, checks
-- (only POST, 42501, 22023), masking, the rules of «Solo io» and «Occupato» and the limits
-- stay the same. What changes:
--
-- 1. The window starts 3 months ago, at 00:00 of Rome of the same day three months before
--    today (c_past_months, v_floor_day). Example: on 17/11/2027 the floor is 17/08/2027.
-- 2. Events without a period: from the floor (no longer from now()) to now() + 365 days.
-- 3. Events and deadlines with a period: a start before the floor is moved to the floor,
--    without error; a period that ends before the floor gives no row of that kind. The
--    limit of 400 days is checked on the values received, as before.
-- 4. Deadlines without a period: only those due on the floor or later (before: all).
-- 5. Things to do and shopping: unchanged (only open ones, no date limit).
-- 6. Order of the events, also for the 3 occurrences per series and the 20 rows: first the
--    ones not finished (ends_at >= now(), also those in progress) from the nearest
--    (starts_at, ends_at), then the finished ones from the most recent (starts_at
--    descending), then event_id. sort_index follows this order.
--
-- No table, column or policy. Same signature, so the generated types do not change.
-- `create or replace` keeps owner, grants (authenticated only, nothing for anon and
-- PUBLIC) and security definer with search_path = ''.

create or replace function public.search_household(
  p_text text default null,
  p_member_id uuid default null,
  p_from date default null,
  p_to date default null,
  p_kinds public.search_result_kind[] default null
)
returns table (
  kind public.search_result_kind,
  sort_index integer,
  id uuid,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  occurrence_day date,
  visibility public.event_visibility,
  is_masked boolean,
  author_member_id uuid,
  member_ids uuid[],
  escort_member_id uuid,
  location text,
  recurrence public.event_recurrence,
  recurrence_weekdays smallint[],
  series_starts_on date,
  due_date date,
  is_private boolean,
  assignee_member_id uuid,
  for_member_id uuid,
  quantity text,
  source_provider public.calendar_provider,
  assignee_member_ids uuid[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  -- Limits of issue #40 (§6 and domanda 7).
  c_max_rows constant integer := 20;
  c_max_per_series constant integer := 3;
  c_max_text_length constant integer := 100;
  c_min_text_length constant integer := 2;
  c_max_period_days constant integer := 400;
  c_default_days constant interval := interval '365 days';
  -- Window of the past events and deadlines (#544 §6, risposta 26 of decisioni-fable).
  c_past_months constant interval := interval '3 months';
  v_member_id uuid;
  v_household_id uuid;
  v_words text[];
  v_has_text boolean;
  v_has_period boolean;
  v_kinds public.search_result_kind[];
  v_floor_day date;
  v_from timestamptz;
  v_to timestamptz;
begin
  -- Before reading anything (the text must never travel in a URL).
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null then
    raise exception 'permission denied for function search_household' using errcode = '42501';
  end if;

  -- Arguments. The messages never contain what the user wrote.
  if p_text is not null and char_length(p_text) > c_max_text_length then
    raise exception 'the text cannot be longer than 100 characters' using errcode = '22023';
  end if;
  v_words := array(
    select w.word
    from regexp_split_to_table(private.search_normalize(p_text), '\s+') as w (word)
    where w.word <> ''
  );
  v_has_text := cardinality(v_words) > 0;
  if v_has_text and char_length(array_to_string(v_words, '')) < c_min_text_length then
    raise exception 'the text needs at least 2 characters' using errcode = '22023';
  end if;

  if (p_from is null) <> (p_to is null) then
    raise exception 'the period needs a start and an end' using errcode = '22023';
  end if;
  v_has_period := p_from is not null;
  if v_has_period then
    if not isfinite(p_from) or not isfinite(p_to) or p_to < p_from then
      raise exception 'invalid period' using errcode = '22023';
    end if;
    -- On the values received, before the cut at the floor.
    if p_to - p_from + 1 > c_max_period_days then
      raise exception 'the period cannot last more than 400 days' using errcode = '22023';
    end if;
  end if;

  if not v_has_text and p_member_id is null and not v_has_period then
    raise exception 'nothing to search' using errcode = '22023';
  end if;

  if p_kinds is not null and array_position(p_kinds, null) is not null then
    raise exception 'kinds cannot be null' using errcode = '22023';
  end if;
  v_kinds := coalesce(p_kinds, enum_range(null::public.search_result_kind));

  -- First day of the window: the same day three months ago, in Rome.
  v_floor_day := ((now() at time zone 'Europe/Rome')::date - c_past_months)::date;

  -- The household is always the caller's (one household per account).
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid());

  if v_household_id is null then
    return;
  end if;

  -- A person who is not a member of the caller's household: no rows, no error.
  if p_member_id is not null and not exists (
    select 1
    from public.household_members m
    where m.id = p_member_id
      and m.household_id = v_household_id
  ) then
    return;
  end if;

  -- -------------------------------------------------------------------------
  -- Events: from the floor; a period entirely before the floor gives no event.
  -- -------------------------------------------------------------------------
  if 'event' = any (v_kinds) and (not v_has_period or p_to >= v_floor_day) then
    if v_has_period then
      v_from := greatest(p_from, v_floor_day)::timestamp at time zone 'Europe/Rome';
      v_to := (p_to + 1)::timestamp at time zone 'Europe/Rome';
    else
      v_from := v_floor_day::timestamp at time zone 'Europe/Rome';
      v_to := now() + c_default_days;
    end if;

    return query
      with base as (
        -- The rows of the calendar as the caller sees it: the visibility rules live only in
        -- private.household_event_rows_for_member(), shared with list_household_events()
        -- and the notifications. Masked rows arrive there already without title, place,
        -- participants, escort, pickup and repetition. With a text they are dropped here,
        -- before any comparison, any limit and any count.
        select r.*
        from private.household_event_rows_for_member(v_member_id, v_from, v_to) as r
        where not (v_has_text and r.is_masked)
      ),
      matched as (
        select b.*
        from base b
        where (
            not v_has_text
            or case
              when b.is_masked then false
              else private.search_matches(b.title, v_words)
            end
          )
          and (
            p_member_id is null
            or b.author_member_id = p_member_id
            or (
              not b.is_masked
              and (
                b.escort_member_id = p_member_id
                or b.pickup_member_id = p_member_id
                or p_member_id = any (b.member_ids)
              )
            )
          )
      ),
      per_series as (
        -- Not finished first, from the nearest; then finished, from the most recent.
        select
          m.*,
          row_number() over (
            partition by m.event_id
            order by
              (m.ends_at < now()),
              case when m.ends_at >= now() then m.starts_at end,
              case when m.ends_at >= now() then m.ends_at end,
              case when m.ends_at < now() then m.starts_at end desc
          ) as series_rank
        from matched m
      ),
      ranked as (
        select
          p.*,
          row_number() over (
            order by
              (p.ends_at < now()),
              case when p.ends_at >= now() then p.starts_at end,
              case when p.ends_at >= now() then p.ends_at end,
              case when p.ends_at < now() then p.starts_at end desc,
              p.event_id
          ) as rank_in_kind
        from per_series p
        where p.series_rank <= c_max_per_series
      )
      select
        'event'::public.search_result_kind,
        r.rank_in_kind::integer,
        r.id,
        r.title,
        r.starts_at,
        r.ends_at,
        (r.starts_at at time zone 'Europe/Rome')::date,
        -- Masked rows: only start, end, day and author (and is_masked).
        case when r.is_masked then null else r.visibility end,
        r.is_masked,
        r.author_member_id,
        r.member_ids,
        r.escort_member_id,
        r.location,
        r.recurrence,
        r.recurrence_weekdays,
        (r.series_starts_at at time zone 'Europe/Rome')::date,
        null::date,
        null::boolean,
        null::uuid,
        null::uuid,
        null::text,
        -- Only for the author (already null for everybody else in the rows).
        r.source_provider,
        null::uuid[]
      from ranked r
      where r.rank_in_kind <= c_max_rows
      order by r.rank_in_kind;
  end if;

  -- -------------------------------------------------------------------------
  -- Deadlines: from the floor on (also with a period: the part before the floor is cut);
  -- «Solo io» only of the caller, with the single rule private.deadline_open_to_member()
  -- (#487).
  -- -------------------------------------------------------------------------
  if 'deadline' = any (v_kinds) then
    return query
      select
        'deadline'::public.search_result_kind,
        (row_number() over (order by d.due_date, d.created_at, d.id))::integer,
        d.id,
        d.title,
        null::timestamptz,
        null::timestamptz,
        null::date,
        null::public.event_visibility,
        false,
        d.created_by_member_id,
        null::uuid[],
        null::uuid,
        null::text,
        null::public.event_recurrence,
        null::smallint[],
        null::date,
        d.due_date,
        d.is_private,
        d.assignee_member_id,
        d.for_member_id,
        null::text,
        null::public.calendar_provider,
        coalesce(
          (
            select array_agg(a.member_id order by a.created_at, m.created_at, m.id)
            from public.deadline_assignees a
            join public.household_members m on m.id = a.member_id
            where a.deadline_id = d.id
          ),
          array[]::uuid[]
        )
      from public.deadlines d
      where d.household_id = v_household_id
        and private.deadline_open_to_member(d.is_private, d.created_by_member_id, v_member_id)
        and d.due_date >= v_floor_day
        and (not v_has_period or d.due_date between p_from and p_to)
        and (
          p_member_id is null
          or d.for_member_id = p_member_id
          or exists (
            select 1
            from public.deadline_assignees a
            where a.deadline_id = d.id
              and a.member_id = p_member_id
          )
        )
        and (not v_has_text or private.search_matches(d.title, v_words))
      order by d.due_date, d.created_at, d.id
      limit c_max_rows;
  end if;

  -- -------------------------------------------------------------------------
  -- Things to do: only to do; «Solo io» only of the caller.
  -- -------------------------------------------------------------------------
  if 'todo' = any (v_kinds) then
    return query
      select
        'todo'::public.search_result_kind,
        (row_number() over (order by t.due_date nulls last, t.created_at, t.id))::integer,
        t.id,
        t.title,
        null::timestamptz,
        null::timestamptz,
        null::date,
        null::public.event_visibility,
        false,
        t.created_by_member_id,
        null::uuid[],
        null::uuid,
        null::text,
        null::public.event_recurrence,
        null::smallint[],
        null::date,
        t.due_date,
        t.is_private,
        t.assignee_member_id,
        t.for_member_id,
        null::text,
        null::public.calendar_provider,
        coalesce(
          (
            select array_agg(a.member_id order by a.created_at, m.created_at, m.id)
            from public.todo_assignees a
            join public.household_members m on m.id = a.member_id
            where a.todo_id = t.id
          ),
          array[]::uuid[]
        )
      from public.todos t
      where t.household_id = v_household_id
        and t.done_at is null
        and (not t.is_private or t.created_by_member_id = v_member_id)
        and (not v_has_period or t.due_date between p_from and p_to)
        and (
          p_member_id is null
          or t.for_member_id = p_member_id
          or exists (
            select 1
            from public.todo_assignees a
            where a.todo_id = t.id
              and a.member_id = p_member_id
          )
        )
        and (not v_has_text or private.search_matches(t.title, v_words))
      order by t.due_date nulls last, t.created_at, t.id
      limit c_max_rows;
  end if;

  -- -------------------------------------------------------------------------
  -- Shopping items: only to buy; never with a person or a period.
  -- -------------------------------------------------------------------------
  if 'shopping_item' = any (v_kinds) and p_member_id is null and not v_has_period then
    return query
      select
        'shopping_item'::public.search_result_kind,
        (row_number() over (order by s.created_at, s.id))::integer,
        s.id,
        s.name,
        null::timestamptz,
        null::timestamptz,
        null::date,
        null::public.event_visibility,
        false,
        null::uuid,
        null::uuid[],
        null::uuid,
        null::text,
        null::public.event_recurrence,
        null::smallint[],
        null::date,
        null::date,
        null::boolean,
        null::uuid,
        null::uuid,
        s.quantity,
        null::public.calendar_provider,
        coalesce(
          (
            select array_agg(a.member_id order by a.created_at, m.created_at, m.id)
            from public.shopping_item_assignees a
            join public.household_members m on m.id = a.member_id
            where a.shopping_item_id = s.id
          ),
          array[]::uuid[]
        )
      from public.shopping_items s
      where s.household_id = v_household_id
        and s.checked_at is null
        and private.search_matches(s.name, v_words)
      order by s.created_at, s.id
      limit c_max_rows;
  end if;
end;
$$;
