-- search_household(): events and deadlines of the last 3 months (issue #1130, R-DB-1 of
-- #544, spec docs/specifiche/544-ricerca.md §5).
--
-- The floor is the same day three months ago, 00:00 of Rome. The cases of §5.7: an event
-- and a deadline the day before the floor are excluded, those of the floor included; a
-- period that starts before the floor is cut, a period all before the floor gives no event
-- and no deadline (things to do unchanged); the limit of 400 days on the values received;
-- the order (not finished first from the nearest, then finished from the most recent); a
-- series with 5 future and 2 past occurrences gives the 3 future; isolation between Casa
-- D'Angelo and Casa Bianchi and «Solo io» / «Occupato» of Laura, in both directions;
-- nothing for anonymous callers.
--
-- Seed ids: A = Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), Laura (a1…02,
-- account given here: user aaaaaaaa…02), Sofia (a1…03, child). B = Giulia (Casa Bianchi,
-- user bbbbbbbb…01, member b1…01). The database reads «now» from the real clock: every
-- time is counted from now() or from today in Rome. The word «origami» is not in the seed.
-- No health data (D1).
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.today', ((now() at time zone 'Europe/Rome')::date)::text, true);
select set_config(
  'test.floor', (((now() at time zone 'Europe/Rome')::date - interval '3 months')::date)::text, true
);
-- The first future occurrence of the series: in about one hour (day and time in Rome).
select set_config('test.d0', (((now() + interval '1 hour') at time zone 'Europe/Rome')::date)::text, true);
select set_config(
  'test.t0', (date_trunc('minute', (now() + interval '1 hour') at time zone 'Europe/Rome')::time)::text, true
);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
        'authenticated', 'utente-laura@example.com', '{"full_name":"Laura Test"}', now(), now());
update public.household_members
set user_id = 'aaaaaaaa-0000-4000-8000-000000000002', joined_at = now()
where id = 'a1000000-0000-4000-8000-000000000002';

-- Casa D'Angelo, single events.
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility)
select
  v.id::uuid, '11111111-1111-4111-8111-111111111111', v.author::uuid, v.title, v.starts_at, v.ends_at,
  v.visibility::public.event_visibility
from (
  values
    -- In progress: not finished.
    ('a9500000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Origami in corso',
     now() - interval '30 minutes', now() + interval '30 minutes', 'household'),
    -- In 20 days (like E2).
    ('a9500000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'Origami saggio',
     (current_setting('test.d0')::date + 20 + time '15:00') at time zone 'Europe/Rome',
     (current_setting('test.d0')::date + 20 + time '16:00') at time zone 'Europe/Rome', 'household'),
    -- Finished 18 days ago (like E3).
    ('a9500000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', 'Origami libero',
     (current_setting('test.today')::date - 18 + time '10:00') at time zone 'Europe/Rome',
     (current_setting('test.today')::date - 18 + time '11:00') at time zone 'Europe/Rome', 'household'),
    -- The day before the floor (like E4): excluded.
    ('a9500000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000001', 'Origami estivo',
     (current_setting('test.floor')::date - 1 + time '10:00') at time zone 'Europe/Rome',
     (current_setting('test.floor')::date - 1 + time '11:00') at time zone 'Europe/Rome', 'household'),
    -- The day of the floor (like E5): included.
    ('a9500000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000001', 'Origami agosto',
     (current_setting('test.floor')::date + time '10:00') at time zone 'Europe/Rome',
     (current_setting('test.floor')::date + time '11:00') at time zone 'Europe/Rome', 'household'),
    -- «Solo io» of Laura, finished 3 days ago (like E7, in the past).
    ('a9500000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000002', 'Origami Laura',
     (current_setting('test.today')::date - 3 + time '10:00') at time zone 'Europe/Rome',
     (current_setting('test.today')::date - 3 + time '11:00') at time zone 'Europe/Rome', 'private'),
    -- «Occupato» of Laura, finished 2 days ago.
    ('a9500000-0000-4000-8000-000000000007', 'a1000000-0000-4000-8000-000000000002', 'Origami occupato',
     (current_setting('test.today')::date - 2 + time '10:00') at time zone 'Europe/Rome',
     (current_setting('test.today')::date - 2 + time '11:00') at time zone 'Europe/Rome', 'busy')
) as v (id, author, title, starts_at, ends_at, visibility);

-- Casa D'Angelo, a weekly series of Sofia: 2 past occurrences (d0 - 14, d0 - 7) and 5
-- future ones (d0 … d0 + 28).
insert into public.events (
  id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence, recurrence_weekdays,
  recurrence_until
)
values (
  'a9500000-0000-4000-8000-000000000010', '11111111-1111-4111-8111-111111111111',
  'a1000000-0000-4000-8000-000000000001', 'Origami serie',
  (current_setting('test.d0')::date - 14 + current_setting('test.t0')::time) at time zone 'Europe/Rome',
  (current_setting('test.d0')::date - 14 + current_setting('test.t0')::time) at time zone 'Europe/Rome'
    + interval '1 hour',
  'household', 'weekly', array[extract(isodow from current_setting('test.d0')::date)::smallint],
  current_setting('test.d0')::date + 28
);
insert into public.event_members (event_id, member_id, household_id)
values ('a9500000-0000-4000-8000-000000000010', 'a1000000-0000-4000-8000-000000000003',
        '11111111-1111-4111-8111-111111111111');

-- Casa D'Angelo deadlines and a thing to do.
insert into public.deadlines (id, household_id, title, due_date, created_by_member_id, is_private, created_at)
values
  -- The day before the floor (like D1): excluded.
  ('a9600000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Origami rinnovo vecchio',
   current_setting('test.floor')::date - 1, 'a1000000-0000-4000-8000-000000000001', false, now() - interval '3 minutes'),
  -- The day of the floor (like D2): included.
  ('a9600000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Origami rinnovo',
   current_setting('test.floor')::date, 'a1000000-0000-4000-8000-000000000001', false, now() - interval '2 minutes'),
  -- «Solo io» of Laura, 10 days ago.
  ('a9600000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'Origami privata',
   current_setting('test.today')::date - 10, 'a1000000-0000-4000-8000-000000000002', true, now() - interval '1 minute');
insert into public.todos (id, household_id, title, created_by_member_id, due_date, created_at)
values ('a9700000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Origami da fare',
        'a1000000-0000-4000-8000-000000000001', current_setting('test.floor')::date - 5, now());

-- Casa Bianchi: a past event and a past deadline.
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility)
values (
  'b9500000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
  'b1000000-0000-4000-8000-000000000001', 'Origami Bianchi',
  (current_setting('test.today')::date - 5 + time '10:00') at time zone 'Europe/Rome',
  (current_setting('test.today')::date - 5 + time '11:00') at time zone 'Europe/Rome', 'household'
);
insert into public.deadlines (id, household_id, title, due_date, created_by_member_id, is_private, created_at)
values ('b9600000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Origami scadenza Bianchi',
        current_setting('test.today')::date - 5, 'b1000000-0000-4000-8000-000000000001', false, now());

-- ---------------------------------------------------------------------------
-- Anonymous: nothing
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
set local request.method to 'POST';
select throws_ok(
  $$ select * from public.search_household('origami') $$,
  '42501', null,
  'anonymous callers cannot search, also the past'
);
reset role;

-- ---------------------------------------------------------------------------
-- Marco: window, order, cut of the periods
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.method to 'POST';
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$
    select title, occurrence_day
    from public.search_household('origami', p_kinds => array['event']::public.search_result_kind[])
    order by sort_index
  $$,
  $$
    values
      ('Origami in corso'::text, ((now() - interval '30 minutes') at time zone 'Europe/Rome')::date),
      ('Origami serie', current_setting('test.d0')::date),
      ('Origami serie', current_setting('test.d0')::date + 7),
      ('Origami serie', current_setting('test.d0')::date + 14),
      ('Origami saggio', current_setting('test.d0')::date + 20),
      ('Origami libero', current_setting('test.today')::date - 18),
      ('Origami agosto', current_setting('test.floor')::date)
  $$,
  'order: not finished from the nearest (the one in progress too), then finished from the most recent; the floor day included, never the «Solo io» or «Occupato» of Laura'
);
select results_eq(
  $$
    select sort_index
    from public.search_household('origami', p_kinds => array['event']::public.search_result_kind[])
    order by sort_index
  $$,
  $$ select n::integer from generate_series(1, 7) as g (n) $$,
  'sort_index follows that order, from 1 without gaps'
);
select results_eq(
  $$
    select count(*)::integer, bool_and(ends_at >= now())
    from public.search_household('origami serie', p_kinds => array['event']::public.search_result_kind[])
  $$,
  $$ values (3, true) $$,
  'a series with 5 future and 2 past occurrences: the 3 future ones'
);
select is_empty(
  $$ select 1 from public.search_household('origami estivo') $$,
  'an event of the day before the floor is not found'
);
select results_eq(
  $$ select title, due_date from public.search_household('origami', p_kinds => array['deadline']::public.search_result_kind[]) $$,
  $$ values ('Origami rinnovo'::text, current_setting('test.floor')::date) $$,
  'deadlines without a period: the one of the floor day, not the one of the day before, never the «Solo io» of Laura'
);
select results_eq(
  $$
    select kind, title
    from public.search_household(
      'origami',
      p_from => current_setting('test.floor')::date - 10,
      p_to => current_setting('test.floor')::date + 5,
      p_kinds => array['event', 'deadline']::public.search_result_kind[])
    order by kind, sort_index
  $$,
  $$ values ('event'::public.search_result_kind, 'Origami agosto'::text), ('deadline', 'Origami rinnovo') $$,
  'a period that starts before the floor is cut at the floor, without error'
);
select results_eq(
  $$
    select kind, title
    from public.search_household(
      'origami',
      p_from => current_setting('test.floor')::date - 20,
      p_to => current_setting('test.floor')::date - 1)
    order by kind, sort_index
  $$,
  $$ values ('todo'::public.search_result_kind, 'Origami da fare'::text) $$,
  'a period all before the floor: no event, no deadline; things to do unchanged'
);
select is_empty(
  $$
    select 1
    from public.search_household(
      p_from => current_setting('test.floor')::date - 20,
      p_to => current_setting('test.floor')::date - 1,
      p_kinds => array['event', 'deadline']::public.search_result_kind[])
  $$,
  'a period all before the floor without a text: no event, no deadline'
);
select throws_ok(
  $$
    select * from public.search_household(
      p_from => current_setting('test.floor')::date - 300, p_to => current_setting('test.floor')::date + 100)
  $$,
  '22023', null,
  '401 days are refused on the values received, even if the cut would make them shorter'
);
select lives_ok(
  $$
    select * from public.search_household(
      p_from => current_setting('test.floor')::date - 300, p_to => current_setting('test.floor')::date + 99)
  $$,
  '400 days that start before the floor are accepted'
);
select results_eq(
  $$
    select title
    from public.search_household(
      p_member_id => 'a1000000-0000-4000-8000-000000000003',
      p_kinds => array['event']::public.search_result_kind[])
    order by sort_index
  $$,
  $$ values ('Origami serie'::text), ('Origami serie'), ('Origami serie') $$,
  'Sofia as the person, without a text: the 3 future occurrences of her series, not the past ones'
);

-- «Solo io» and «Occupato» of Laura, in the past.
select is_empty(
  $$
    select 1
    from public.search_household(
      'origami',
      p_from => current_setting('test.today')::date - 3,
      p_to => current_setting('test.today')::date - 2,
      p_kinds => array['event']::public.search_result_kind[])
  $$,
  'Marco with a text never finds the past «Solo io» and «Occupato» of Laura'
);
select results_eq(
  $$
    select is_masked, id, title, location, visibility, author_member_id, ends_at - starts_at
    from public.search_household(
      p_from => current_setting('test.today')::date - 3,
      p_to => current_setting('test.today')::date - 2,
      p_kinds => array['event']::public.search_result_kind[])
  $$,
  $$
    values (true, null::uuid, null::text, null::text, null::public.event_visibility,
            'a1000000-0000-4000-8000-000000000002'::uuid, interval '1 hour')
  $$,
  'Marco with a past period: the «Occupato» of Laura is only a masked row, her «Solo io» nothing'
);

-- Isolation: nothing of Casa Bianchi. Exact results, every kind: a row of Casa Bianchi
-- would be one more row, with or without an author (a shopping item has none).
select results_eq(
  $$ select kind::text, title from public.search_household('origami') order by 1, 2 $$,
  $$
    select v.kind, v.title
    from (
      values
        ('deadline'::text, 'Origami rinnovo'::text),
        ('event', 'Origami agosto'),
        ('event', 'Origami in corso'),
        ('event', 'Origami libero'),
        ('event', 'Origami saggio'),
        ('event', 'Origami serie'),
        ('event', 'Origami serie'),
        ('event', 'Origami serie'),
        ('todo', 'Origami da fare')
    ) as v (kind, title)
    order by 1, 2
  $$,
  'Marco never finds the past things of Casa Bianchi (exactly the rows of Casa D''Angelo)'
);
-- Without a text: also the masked rows. Nothing of the seed is in this period (its things
-- to do and deadlines are from today on, or without a date).
select results_eq(
  $$
    select kind::text, title, is_masked
    from public.search_household(
      p_from => current_setting('test.floor')::date - 10,
      p_to => current_setting('test.today')::date)
    order by 1, 2 nulls first
  $$,
  $$
    select v.kind, v.title, v.is_masked
    from (
      values
        ('deadline'::text, 'Origami rinnovo'::text, false),
        ('event', null, true),
        ('event', 'Origami agosto', false),
        ('event', 'Origami in corso', false),
        ('event', 'Origami libero', false),
        ('event', 'Origami serie', false),
        ('event', 'Origami serie', false),
        ('todo', 'Origami da fare', false)
    ) as v (kind, title, is_masked)
    union all
    -- The first future occurrence of the series, if it is still today (in the last hour
    -- of the day it is tomorrow, after the period).
    select 'event', 'Origami serie', false
    where current_setting('test.d0')::date = current_setting('test.today')::date
    order by 1, 2 nulls first
  $$,
  'Marco with a past period: exactly the rows of Casa D''Angelo (the «Occupato» of Laura masked), nothing of Casa Bianchi'
);

-- ---------------------------------------------------------------------------
-- Laura: her own «Solo io» and «Occupato» in the past
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$
    select title, is_masked
    from public.search_household('origami', p_kinds => array['event']::public.search_result_kind[])
    order by sort_index
  $$,
  $$
    values
      ('Origami in corso'::text, false),
      ('Origami serie', false),
      ('Origami serie', false),
      ('Origami serie', false),
      ('Origami saggio', false),
      ('Origami occupato', false),
      ('Origami Laura', false),
      ('Origami libero', false),
      ('Origami agosto', false)
  $$,
  'Laura finds her past «Occupato» and «Solo io» in full, in the order of the finished ones'
);
select results_eq(
  $$
    select title, is_private
    from public.search_household('origami', p_kinds => array['deadline']::public.search_result_kind[])
    order by sort_index
  $$,
  $$ values ('Origami rinnovo'::text, false), ('Origami privata', true) $$,
  'Laura finds her past «Solo io» deadline'
);
select results_eq(
  $$ select kind::text, title from public.search_household('origami') order by 1, 2 $$,
  $$
    select v.kind, v.title
    from (
      values
        ('deadline'::text, 'Origami privata'::text),
        ('deadline', 'Origami rinnovo'),
        ('event', 'Origami agosto'),
        ('event', 'Origami in corso'),
        ('event', 'Origami Laura'),
        ('event', 'Origami libero'),
        ('event', 'Origami occupato'),
        ('event', 'Origami saggio'),
        ('event', 'Origami serie'),
        ('event', 'Origami serie'),
        ('event', 'Origami serie'),
        ('todo', 'Origami da fare')
    ) as v (kind, title)
    order by 1, 2
  $$,
  'Laura never finds the past things of Casa Bianchi (exactly the rows of Casa D''Angelo)'
);

-- ---------------------------------------------------------------------------
-- Giulia (Casa Bianchi): only her household
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select kind, title from public.search_household('origami') order by kind, sort_index $$,
  $$
    values ('event'::public.search_result_kind, 'Origami Bianchi'::text), ('deadline', 'Origami scadenza Bianchi')
  $$,
  'Giulia finds her past event and deadline, nothing of Casa D''Angelo'
);
select results_eq(
  $$
    select kind::text, title, is_masked
    from public.search_household(
      p_from => current_setting('test.floor')::date - 10,
      p_to => current_setting('test.today')::date)
    order by 1, 2 nulls first
  $$,
  $$ values ('deadline'::text, 'Origami scadenza Bianchi'::text, false), ('event', 'Origami Bianchi', false) $$,
  'Giulia with a past period: exactly her two rows, nothing of Casa D''Angelo, also masked'
);
select is_empty(
  $$ select 1 from public.search_household(p_member_id => 'a1000000-0000-4000-8000-000000000003') $$,
  'Giulia with Sofia as the person: 0 rows, no error'
);
select is_empty(
  $$ select 1 from public.search_household('origami libero') $$,
  'Giulia never finds a finished event of Casa D''Angelo'
);

-- A user without household.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.search_household('origami') $$, 'a user without household gets no rows');

reset role;

select * from finish();
rollback;
