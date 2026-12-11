-- Things of every day done in turns (issue #515, DB-6 «Animali parte B», requirement #460
-- part B, CA-14 … CA-32 and the legal criteria CA-L8, CA-L10): schema and privileges, the
-- engine of the turn (shared with DB-12), the save with its checks and its request id, the
-- preview, the list of the days, «Fatto», the job of 3:00, the reminder «tocca a te», a
-- member that leaves, the isolation in both directions, anon and «use POST».
-- Seed ids: A = Casa D'Angelo 11…, Marco (admin, user aaaaaaaa…01, member a1…01), Laura a1…02
-- (adult; she accepts her invitation here: user aaaaaaaa…02), Sofia a1…03 and Tommaso a1…04
-- (children), Biscotto a1…05 (pet); B = Casa Bianchi 22…, Giulia (admin, user bbbbbbbb…01,
-- member b1…01), Leo b1…03 (child).
-- D = today in Rome. The things are made now, so every date of the RPC is relative to now()
-- (LEZIONI: never a fixed past day); the pure engine and the jobs run with explicit days and
-- instants (the dates of the requirement: Wednesday 18/11/2026, Monday 23/11/2026). Starting
-- states that no RPC can make (an old check, a past starts_on, 29 things) are prepared by the
-- database owner, as said next to each one; every action under test goes through the session
-- of the adult. Names are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(141);

-- ---------------------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------------------
select set_config('test.d', ((now() at time zone 'Europe/Rome')::date)::text, true);
-- The isodow of D, and a day of the week that is not D (for «Giorni scelti» without today).
select set_config('test.dow', extract(isodow from current_setting('test.d')::date)::text, true);
select set_config('test.not_dow', ((extract(isodow from current_setting('test.d')::date)::integer % 7) + 1)::text, true);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-laura-515@example.com', '{"full_name":"Laura Test"}', now(), now());

select set_config('test.token', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.method to 'POST';
select is(
  public.accept_invitation_with_color(current_setting('test.token'), 'glicine'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'Laura joins Casa D''Angelo with her account'
);
reset role;

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.recurring_todos'::regclass, 'public.recurring_todo_members'::regclass,
                   'public.recurring_todo_checks'::regclass, 'private.recurring_todo_requests'::regclass)),
  'RLS enabled on the four new tables'
);
select is(enum_range(null::public.recurring_todo_repeat)::text[], array['daily', 'weekdays'], 'recurring_todo_repeat labels');
select is(enum_range(null::public.recurring_todo_time)::text[], array['anytime', 'morning', 'evening', 'at'], 'recurring_todo_time labels');
select is(enum_range(null::public.recurring_todo_rotation)::text[], array['rotation', 'weekday', 'anyone'], 'recurring_todo_rotation labels');
select columns_are(
  'public', 'recurring_todos',
  array['id', 'household_id', 'title', 'for_member_id', 'repeat', 'weekdays', 'time_slot', 'at_time', 'rotation',
        'starts_on', 'notify', 'created_at', 'updated_at'],
  'recurring_todos has exactly the planned columns (no author, note or place)'
);
select columns_are(
  'public', 'recurring_todo_members',
  array['id', 'household_id', 'todo_id', 'member_id', 'position', 'weekday', 'created_at'],
  'recurring_todo_members has exactly the planned columns'
);
select columns_are(
  'public', 'recurring_todo_checks',
  array['id', 'household_id', 'todo_id', 'done_on', 'done_by_member_id', 'done_at', 'created_at'],
  'recurring_todo_checks: the day, who and when, nothing else'
);
select is_empty(
  $$ select c.table_name || '.' || c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in ('recurring_todos', 'recurring_todo_members', 'recurring_todo_checks')
       and c.column_name ~* '(note|place|location|address|coordinat|health|medical|allerg|photo|birth|email|phone|score|point|streak)' $$,
  'privacy: no note, place, health, birth date, contact or points in the tables of DB-6'
);
select ok(
  (select bool_and(p.proconfig @> array['search_path=""'])
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private')
     and (p.proname like '%recurring_todo%' or p.proname = 'is_weekday_set')),
  'every function of DB-6 has an empty search_path'
);
select ok(
  (select bool_and(p.prosecdef)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in (
     'save_recurring_todo', 'set_recurring_todo_done', 'list_recurring_todos', 'preview_recurring_todo',
     'run_recurring_todos_job')),
  'the RPC of DB-6 are security definer'
);
select ok(
  has_function_privilege('authenticated', 'public.save_recurring_todo(uuid, text, uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_time, time, public.recurring_todo_rotation, uuid[], boolean, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.set_recurring_todo_done(uuid, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.list_recurring_todos(date, date)', 'execute')
  and has_function_privilege('authenticated', 'public.preview_recurring_todo(uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_rotation, uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.save_recurring_todo(uuid, text, uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_time, time, public.recurring_todo_rotation, uuid[], boolean, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.set_recurring_todo_done(uuid, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.list_recurring_todos(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.preview_recurring_todo(uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_rotation, uuid[])', 'execute')
  and not has_function_privilege('service_role', 'public.save_recurring_todo(uuid, text, uuid, public.recurring_todo_repeat, smallint[], public.recurring_todo_time, time, public.recurring_todo_rotation, uuid[], boolean, uuid)', 'execute'),
  'the RPC of the pages: authenticated only (not anon, not service_role)'
);
select ok(
  has_function_privilege('service_role', 'public.run_recurring_todos_job(uuid, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.run_recurring_todos_job(uuid, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.run_recurring_todos_job(uuid, timestamptz)', 'execute'),
  'the job of one household: service_role only'
);
select ok(
  not has_function_privilege('authenticated', 'private.recurring_todo_turn(public.recurring_todo_rotation, smallint[], date, uuid[], date)', 'execute')
  and not has_function_privilege('authenticated', 'private.purge_recurring_todo_checks(timestamptz, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.notifications_recurring_todo_turns(timestamptz, uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.run_scheduled_recurring_todos_jobs(timestamptz)', 'execute')
  and not has_table_privilege('authenticated', 'private.recurring_todo_requests', 'select')
  and not has_table_privilege('service_role', 'private.recurring_todo_requests', 'select'),
  'the engine, the jobs and the request ids: owner only'
);
select ok(
  not has_table_privilege('authenticated', 'public.recurring_todos', 'insert')
  and not has_table_privilege('authenticated', 'public.recurring_todos', 'update')
  and has_table_privilege('authenticated', 'public.recurring_todos', 'delete')
  and not has_table_privilege('authenticated', 'public.recurring_todo_members', 'insert')
  and not has_table_privilege('authenticated', 'public.recurring_todo_members', 'delete')
  and not has_table_privilege('authenticated', 'public.recurring_todo_checks', 'insert')
  and not has_table_privilege('authenticated', 'public.recurring_todo_checks', 'delete')
  and not has_table_privilege('anon', 'public.recurring_todos', 'select')
  and not has_table_privilege('anon', 'public.recurring_todo_members', 'select')
  and not has_table_privilege('anon', 'public.recurring_todo_checks', 'select'),
  'writes only through the RPC (and «Elimina»); anon has nothing'
);
select is(
  (select count(*)::integer from cron.job where jobname = 'recurring-todos-jobs' and schedule = '*/5 * * * *'),
  1,
  'the job of pg_cron runs every five minutes'
);

-- ---------------------------------------------------------------------------
-- The engine (CA-14, CA-15, CA-16): the dates of the requirement, as the owner
-- ---------------------------------------------------------------------------
-- CA-14: «Ogni giorno», Laura and Sofia «A turno», saved Wednesday 18/11/2026.
select is(
  array(
    select private.recurring_todo_turn(
      'rotation', '{1,2,3,4,5,6,7}'::smallint[], date '2026-11-18',
      array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003']::uuid[],
      date '2026-11-18' + k
    )
    from generate_series(0, 6) as k
    order by k
  ),
  array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003',
        'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003',
        'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003',
        'a1000000-0000-4000-8000-000000000002']::uuid[],
  'CA-14: the 7 days from 18/11 are Laura, Sofia, Laura, Sofia, Laura, Sofia, Laura'
);
-- CA-15: Monday, Wednesday, Friday, Marco and Laura «A turno», saved Monday 23/11/2026.
select is(
  array(
    select private.recurring_todo_turn(
      'rotation', '{1,3,5}'::smallint[], date '2026-11-23',
      array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[],
      d
    )
    from unnest(array[date '2026-11-23', date '2026-11-25', date '2026-11-27', date '2026-11-30']) as d
  ),
  array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
        'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[],
  'CA-15: Marco the 23rd, Laura the 25th, Marco the 27th, Laura the 30th'
);
select ok(
  private.recurring_todo_turn(
    'rotation', '{1,3,5}'::smallint[], date '2026-11-23',
    array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[],
    date '2026-11-24'
  ) is null,
  'CA-15: Tuesday is not a day of the thing: nobody'
);
select is(
  private.recurring_todo_turn(
    'rotation', '{1,3,5}'::smallint[], date '2026-11-23',
    array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[],
    date '2026-11-20'
  ),
  'a1000000-0000-4000-8000-000000000002'::uuid,
  'the day of the repetition before starts_on goes backwards (index -1: the last person)'
);
-- CA-16: «Per giorno della settimana», Monday Marco, Wednesday Laura, Friday Tommaso.
select is(
  array(
    select private.recurring_todo_turn(
      'weekday', '{1,3,5}'::smallint[], date '2026-11-18',
      array['a1000000-0000-4000-8000-000000000001', null, 'a1000000-0000-4000-8000-000000000002', null,
            'a1000000-0000-4000-8000-000000000004', null, null]::uuid[],
      d
    )
    from unnest(array[date '2026-11-23', date '2026-11-25', date '2026-11-27']) as d
  ),
  array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
        'a1000000-0000-4000-8000-000000000004']::uuid[],
  'CA-16: on Friday it is Tommaso''s turn (Monday Marco, Wednesday Laura)'
);
select ok(
  private.recurring_todo_turn('anyone', '{1,2,3,4,5,6,7}'::smallint[], date '2026-11-18', array[]::uuid[], date '2026-11-19') is null,
  '«Chi è libero»: nobody in particular'
);
-- Equivalence with a scan, day by day, over a year: the k-th day of the repetition from
-- starts_on goes to the person k modulo n (one rule, counted by formula).
select is_empty(
  $$ with p as (
       select array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
                    'a1000000-0000-4000-8000-000000000003']::uuid[] as people
     ),
     days as (
       select d::date as day, row_number() over (order by d) - 1 as k
       from generate_series(date '2026-11-18', date '2027-11-18', interval '1 day') as d
       where extract(isodow from d)::integer in (2, 4, 6, 7)
     )
     select days.day
     from days, p
     where private.recurring_todo_turn('rotation', '{2,4,6,7}'::smallint[], date '2026-11-18', p.people, days.day)
           is distinct from p.people[(days.k % 3) + 1] $$,
  'the formula of the engine gives the same person as counting the days one by one, for a year'
);

-- ---------------------------------------------------------------------------
-- Save, preview and list (Marco)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';

-- «Cibo di Biscotto»: every day, in the evening, Laura and Sofia «A turno», with the reminder.
select set_config('test.food', public.save_recurring_todo(
  null, '  Cibo   di Biscotto ', 'a1000000-0000-4000-8000-000000000005', 'daily', null, 'evening', null,
  'rotation', array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003']::uuid[],
  true, 'c5150000-0000-4000-8000-000000000001'
)::text, true);

select results_eq(
  $$ select title, for_member_id, repeat::text, weekdays, time_slot::text, at_time, rotation::text, starts_on, notify
     from public.recurring_todos where id = current_setting('test.food')::uuid $$,
  $$ values ('Cibo di Biscotto', 'a1000000-0000-4000-8000-000000000005'::uuid, 'daily', '{1,2,3,4,5,6,7}'::smallint[],
             'evening', null::time, 'rotation', current_setting('test.d')::date, true) $$,
  'the thing is saved normalised, with starts_on today'
);
select results_eq(
  $$ select member_id, position, weekday from public.recurring_todo_members
     where todo_id = current_setting('test.food')::uuid order by position $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 0::smallint, null::smallint),
            ('a1000000-0000-4000-8000-000000000003'::uuid, 1::smallint, null::smallint) $$,
  '«Chi»: Laura first, then Sofia'
);
select is(
  public.save_recurring_todo(
    null, 'Altro titolo', null, 'daily', null, 'anytime', null, 'anyone', null, false,
    'c5150000-0000-4000-8000-000000000001'
  ),
  current_setting('test.food')::uuid,
  'the same request id again: the id saved the first time'
);
select is(
  (select count(*)::integer from public.recurring_todos),
  1,
  '... and nothing more is saved or changed'
);
select is(
  (select title from public.recurring_todos where id = current_setting('test.food')::uuid),
  'Cibo di Biscotto',
  '... the title stays the one of the first save'
);
select results_eq(
  $$ select day, member_id from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date + 6) $$,
  $$ select current_setting('test.d')::date + k,
            case when k % 2 = 0 then 'a1000000-0000-4000-8000-000000000002'::uuid
                 else 'a1000000-0000-4000-8000-000000000003'::uuid end
     from generate_series(0, 6) as k order by k $$,
  'CA-14: list_recurring_todos gives Laura, Sofia, Laura, … from today'
);
select results_eq(
  $$ select title, for_member_id, clock, rotation::text, done_at, done_by_member_id
     from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date) $$,
  $$ values ('Cibo di Biscotto', 'a1000000-0000-4000-8000-000000000005'::uuid, time '19:00', 'rotation',
             null::timestamptz, null::uuid) $$,
  'the row of today: title, «Per chi è», Sera = 19:00, to do'
);
select is(
  (select count(*)::integer from public.list_recurring_todos(current_setting('test.d')::date - 3, current_setting('test.d')::date - 1)),
  0,
  'a thing does not appear on the days before it was created'
);
select results_eq(
  $$ select day, member_id, turn_restarts from public.preview_recurring_todo(
       current_setting('test.food')::uuid, 'daily', null, 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003']::uuid[]) $$,
  $$ select day, member_id, false from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date + 6) $$,
  'the preview without changes: the same 7 days as the list, the turn goes on'
);
select results_eq(
  $$ select day, member_id, turn_restarts from public.preview_recurring_todo(
       current_setting('test.food')::uuid, 'daily', null, 'rotation',
       array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000002']::uuid[])
     limit 2 $$,
  $$ values (current_setting('test.d')::date, 'a1000000-0000-4000-8000-000000000003'::uuid, true),
            (current_setting('test.d')::date + 1, 'a1000000-0000-4000-8000-000000000002'::uuid, true) $$,
  'CA-25 (preview): with Sofia, Laura the turn starts again from today with Sofia'
);
select is(
  (select count(*)::integer from public.preview_recurring_todo(
     null, 'weekdays', array[current_setting('test.not_dow')::smallint], 'anyone', null)),
  1,
  'the preview of a new thing on one day of the week: one day in the next 7'
);
select is(
  (select count(*)::integer from public.recurring_todos),
  1,
  'the preview writes nothing'
);

-- CA-16: «Per giorno della settimana» with a day without a person, then with Tommaso.
select throws_ok(
  $$ select public.save_recurring_todo(
       null, 'Lettiera', null, 'weekdays', '{1,3,5}', 'anytime', null, 'weekday',
       array['a1000000-0000-4000-8000-000000000001', null, 'a1000000-0000-4000-8000-000000000002', null, null, null, null]::uuid[],
       false, 'c5150000-0000-4000-8000-000000000002') $$,
  '22023', 'choose who does each day',
  'CA-16: Friday chosen without a person: 22023'
);
select is((select count(*)::integer from public.recurring_todos), 1, 'CA-16: nothing saved');
select set_config('test.litter', public.save_recurring_todo(
  null, 'Lettiera', null, 'weekdays', '{5,1,3,3}', 'anytime', null, 'weekday',
  array['a1000000-0000-4000-8000-000000000001', null, 'a1000000-0000-4000-8000-000000000002', null,
        'a1000000-0000-4000-8000-000000000004', null, null]::uuid[],
  false, 'c5150000-0000-4000-8000-000000000003'
)::text, true);
select results_eq(
  $$ select weekdays from public.recurring_todos where id = current_setting('test.litter')::uuid $$,
  $$ values ('{1,3,5}'::smallint[]) $$,
  'the days are saved sorted, once each'
);
select results_eq(
  $$ select member_id, weekday from public.recurring_todo_members
     where todo_id = current_setting('test.litter')::uuid order by weekday $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 1::smallint),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 3::smallint),
            ('a1000000-0000-4000-8000-000000000004'::uuid, 5::smallint) $$,
  'CA-16: Monday Marco, Wednesday Laura, Friday Tommaso'
);
select is(
  (select l.member_id from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date + 6) l
   where l.todo_id = current_setting('test.litter')::uuid and extract(isodow from l.day) = 5),
  'a1000000-0000-4000-8000-000000000004'::uuid,
  'CA-16: on Friday it is Tommaso''s turn'
);

-- CA-17 and the other checks of the save.
select throws_ok(
  $$ select public.save_recurring_todo(null, '   ', null, 'daily', null, 'anytime', null, 'anyone', null, false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'invalid title', 'CA-17: empty title: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, repeat('x', 81), null, 'daily', null, 'anytime', null, 'anyone', null, false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'invalid title', 'a title of 81 characters: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'weekdays', '{}', 'anytime', null, 'anyone', null, false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'choose at least one day', 'CA-17: «Giorni scelti» without days: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'weekdays', '{0,8}', 'anytime', null, 'anyone', null, false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'choose at least one day', 'a day out of 1 … 7: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'rotation', '{}', false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'choose who does the turn', 'CA-17: «A turno» without people: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002']::uuid[], false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'choose who does the turn', 'the same person twice: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'rotation',
       array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000005']::uuid[], false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'only adults and children of the household can be in a turn', 'CA-17: Biscotto is never in a turn: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'rotation',
       array['b1000000-0000-4000-8000-000000000003']::uuid[], false, 'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'only adults and children of the household can be in a turn', 'a child of another household: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'rotation',
       array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
             'a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004',
             'c5159999-0000-4000-8000-000000000001', 'c5159999-0000-4000-8000-000000000002',
             'c5159999-0000-4000-8000-000000000003']::uuid[], false, 'c5150000-0000-4000-8000-000000000010') $$,
  'FN016', 'at most 6 people in a turn', 'CA-17: the seventh person: FN016'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'anyone',
       array['a1000000-0000-4000-8000-000000000001']::uuid[], false, 'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'no people with this mode', '«Chi è libero» with people: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', 'b1000000-0000-4000-8000-000000000003', 'daily', null, 'anytime',
       null, 'anyone', null, false, 'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'invalid member', '«Per chi è» of another household: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'at', null, 'anyone', null, false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'choose the time', '«Alle» without a time: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'at', time '19:03', 'anyone', null, false,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'choose the time', '«Alle» not in steps of 5 minutes: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'anyone', null, true,
       'c5150000-0000-4000-8000-000000000010') $$,
  '22023', 'a reminder needs a time', 'CA-29: «In qualsiasi momento» with the reminder: 22023'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'anyone', null, false, null) $$,
  '22023', 'a request id is required', 'no request id: 22023'
);
select is((select count(*)::integer from public.recurring_todos), 2, 'CA-17: none of these saved anything');

-- «Alle» with the time of the sheet; «Ogni giorno» ignores the days sent.
select set_config('test.walk', public.save_recurring_todo(
  null, 'Passeggiata della sera', 'a1000000-0000-4000-8000-000000000005', 'daily', '{2}', 'at', time '21:00', 'anyone',
  null, true, 'c5150000-0000-4000-8000-000000000004'
)::text, true);
select results_eq(
  $$ select weekdays, at_time, rotation::text from public.recurring_todos where id = current_setting('test.walk')::uuid $$,
  $$ values ('{1,2,3,4,5,6,7}'::smallint[], time '21:00', 'anyone') $$,
  '«Ogni giorno» is the seven days; «Alle 21:00»; «Chi è libero»'
);
select is(
  (select count(*)::integer from public.recurring_todo_members where todo_id = current_setting('test.walk')::uuid),
  0,
  '«Chi è libero» has no people'
);

-- CA-30: the order of the day.
select set_config('test.morning', public.save_recurring_todo(
  null, 'Acqua fresca', null, 'daily', null, 'morning', null, 'anyone', null, false, 'c5150000-0000-4000-8000-000000000005'
)::text, true);
select set_config('test.early', public.save_recurring_todo(
  null, 'Zaino', null, 'daily', null, 'at', time '07:30', 'anyone', null, false, 'c5150000-0000-4000-8000-000000000006'
)::text, true);
select set_config('test.any', public.save_recurring_todo(
  null, 'Annaffiare', null, 'daily', null, 'anytime', null, 'anyone', null, false, 'c5150000-0000-4000-8000-000000000007'
)::text, true);
select results_eq(
  $$ select l.title from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date) l
     where l.todo_id <> current_setting('test.litter')::uuid $$,
  $$ values ('Zaino'), ('Acqua fresca'), ('Cibo di Biscotto'), ('Passeggiata della sera'), ('Annaffiare') $$,
  'CA-30: 07:30, Mattina, Sera, 21:00, then without time'
);

-- CA-25: Sofia, Laura on the same day; the checks stay. A check of yesterday first (the
-- owner: no RPC writes a past day).
reset role;
insert into public.recurring_todo_checks (household_id, todo_id, done_on, done_by_member_id, done_at)
values ('11111111-1111-4111-8111-111111111111', current_setting('test.food')::uuid,
        current_setting('test.d')::date - 1, 'a1000000-0000-4000-8000-000000000002', now() - interval '1 day');
-- starts_on in the past, as if the thing had been saved last week.
update public.recurring_todos set starts_on = current_setting('test.d')::date - 7
where id = current_setting('test.food')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';

select public.save_recurring_todo(
  current_setting('test.food')::uuid, 'Cibo di Biscotto (crocchette)', 'a1000000-0000-4000-8000-000000000005', 'daily',
  null, 'evening', null, 'rotation',
  array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003']::uuid[], true,
  'c5150000-0000-4000-8000-000000000020'
);
select is(
  (select starts_on from public.recurring_todos where id = current_setting('test.food')::uuid),
  current_setting('test.d')::date - 7,
  'a change of the title only: the turn goes on (starts_on unchanged)'
);
select public.save_recurring_todo(
  current_setting('test.food')::uuid, 'Cibo di Biscotto', 'a1000000-0000-4000-8000-000000000005', 'daily',
  null, 'evening', null, 'rotation',
  array['a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000002']::uuid[], true,
  'c5150000-0000-4000-8000-000000000021'
);
select results_eq(
  $$ select day, member_id from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date + 1)
     where todo_id = current_setting('test.food')::uuid $$,
  $$ values (current_setting('test.d')::date, 'a1000000-0000-4000-8000-000000000003'::uuid),
            (current_setting('test.d')::date + 1, 'a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-25: after the change of order, today Sofia and tomorrow Laura'
);
select is(
  (select count(*)::integer from public.recurring_todo_checks where todo_id = current_setting('test.food')::uuid),
  1,
  'CA-25: the past checks stay'
);
select throws_ok(
  $$ select public.save_recurring_todo('c5159999-0000-4000-8000-000000000009', 'Cibo', null, 'daily', null, 'anytime',
       null, 'anyone', null, false, 'c5150000-0000-4000-8000-000000000022') $$,
  '42501', null, 'a thing that does not exist: 42501'
);

-- ---------------------------------------------------------------------------
-- «Fatto» (CA-20 … CA-23)
-- ---------------------------------------------------------------------------
-- Laura touches it (today it is Sofia's turn: anyone can, also out of turn).
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, true) $$,
  'CA-20: Laura marks «Cibo di Biscotto» done'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select done_by_member_id, done_at is not null and done_at <= now()
     from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date)
     where todo_id = current_setting('test.food')::uuid $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, true) $$,
  'CA-20: Marco reads «Fatto da Laura» with the time'
);
select lives_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, true) $$,
  'Marco touches it too: no error'
);
select results_eq(
  $$ select done_by_member_id, count(*) over () from public.recurring_todo_checks
     where todo_id = current_setting('test.food')::uuid and done_on = current_setting('test.d')::date $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 1::bigint) $$,
  'one check per thing and day: the first one stays, with its author'
);
select lives_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, false) $$,
  'CA-22: «Annulla» (or the box touched again)'
);
select is(
  (select count(*)::integer from public.recurring_todo_checks
   where todo_id = current_setting('test.food')::uuid and done_on = current_setting('test.d')::date),
  0,
  'CA-22: the thing is to do again'
);
select lives_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, false) $$,
  'removing a check that is not there: no error'
);
-- CA-21: Marco marks it (Sofia's turn).
select lives_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, true) $$,
  'CA-21: Marco marks a thing of another person''s turn'
);
select is(
  (select done_by_member_id from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date)
   where todo_id = current_setting('test.food')::uuid),
  'a1000000-0000-4000-8000-000000000001'::uuid,
  'CA-21: «Fatto da Marco»'
);
-- CA-23: yesterday's check does not make today done, and nothing is in arrears.
select is(
  (select count(*)::integer from public.list_recurring_todos(current_setting('test.d')::date + 1, current_setting('test.d')::date + 1)
   where done_at is not null),
  0,
  'CA-23: tomorrow everything is to do again'
);
select throws_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, null) $$,
  '22023', 'invalid value', 'p_done null: 22023'
);
-- A thing whose days do not include today.
select set_config('test.notoday', public.save_recurring_todo(
  null, 'Spazzola', null, 'weekdays', array[current_setting('test.not_dow')::smallint], 'anytime', null, 'anyone', null,
  false, 'c5150000-0000-4000-8000-000000000008'
)::text, true);
select throws_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.notoday')::uuid, true) $$,
  '22023', 'not a day of this thing', 'CA-23: no check on a day that is not of the thing: 22023'
);

-- «use POST»: the RPC that write, through the Data API with GET.
set local request.method to 'GET';
select throws_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, true) $$,
  'P0001', 'use POST', 'set_recurring_todo_done with GET: P0001'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Cibo', null, 'daily', null, 'anytime', null, 'anyone', null, false,
       'c5150000-0000-4000-8000-000000000030') $$,
  'P0001', 'use POST', 'save_recurring_todo with GET: P0001'
);
select lives_ok(
  $$ select * from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date) $$,
  'the list is a read: GET works'
);
set local request.method to 'POST';
select throws_ok(
  $$ select * from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date + 31) $$,
  '22023', 'invalid range', 'more than 31 days: 22023'
);
select throws_ok(
  $$ select * from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date - 1) $$,
  '22023', 'invalid range', 'p_to before p_from: 22023'
);

-- Direct writes of an adult of the household.
select throws_ok(
  $$ insert into public.recurring_todos (title, repeat, weekdays, rotation, starts_on)
     values ('Diretto', 'daily', '{1,2,3,4,5,6,7}', 'anyone', current_date) $$,
  '42501', null, 'a direct insert of a thing: 42501'
);
select throws_ok(
  $$ update public.recurring_todos set title = 'Diretto' where id = current_setting('test.food')::uuid $$,
  '42501', null, 'a direct update of a thing: 42501'
);
select throws_ok(
  $$ insert into public.recurring_todo_checks (household_id, todo_id, done_on)
     values ('11111111-1111-4111-8111-111111111111', current_setting('test.food')::uuid, current_date) $$,
  '42501', null, 'a direct insert of a check: 42501'
);
select throws_ok(
  $$ delete from public.recurring_todo_members where todo_id = current_setting('test.food')::uuid $$,
  '42501', null, 'a direct delete of the people: 42501'
);
reset role;

-- ---------------------------------------------------------------------------
-- The job of 3:00 (CA-24)
-- ---------------------------------------------------------------------------
-- The dates of CA-24, prepared by the owner: checks of 10/11 and 12/11/2026, and of D-7, D-6.
insert into public.recurring_todo_checks (household_id, todo_id, done_on, done_by_member_id, done_at)
values
  ('11111111-1111-4111-8111-111111111111', current_setting('test.walk')::uuid, date '2026-11-10',
   'a1000000-0000-4000-8000-000000000002', timestamptz '2026-11-10 19:10 Europe/Rome'),
  ('11111111-1111-4111-8111-111111111111', current_setting('test.walk')::uuid, date '2026-11-12',
   'a1000000-0000-4000-8000-000000000002', timestamptz '2026-11-12 19:10 Europe/Rome'),
  ('11111111-1111-4111-8111-111111111111', current_setting('test.morning')::uuid, current_setting('test.d')::date - 7,
   'a1000000-0000-4000-8000-000000000001', now() - interval '7 days'),
  ('11111111-1111-4111-8111-111111111111', current_setting('test.morning')::uuid, current_setting('test.d')::date - 6,
   'a1000000-0000-4000-8000-000000000001', now() - interval '6 days');

select is(
  private.purge_recurring_todo_checks(timestamptz '2026-11-18 03:00 Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  1,
  'CA-24: the job of 18/11 deletes one check'
);
select results_eq(
  $$ select done_on from public.recurring_todo_checks where todo_id = current_setting('test.walk')::uuid order by done_on $$,
  $$ values (date '2026-11-12') $$,
  'CA-24: the check of 10/11 is deleted, the one of 12/11 stays'
);
set local role service_role;
select throws_ok(
  $$ select * from public.run_recurring_todos_job('11111111-1111-4111-8111-111111111111', now() + interval '1 hour') $$,
  '22023', 'the instant cannot be in the future', 'the job of one household refuses an instant in the future'
);
select throws_ok(
  $$ select * from public.run_recurring_todos_job(null, now()) $$,
  '22023', 'the household is required', 'the job of one household needs the household'
);
-- Today at 00:00 of Rome, not now(): never in the future, still day D for the deletion, and
-- outside every window of the reminders (07:30, 08:00, 19:00, 21:00). With now() between 19:00
-- and 19:15 or 21:00 and 21:15 of Rome the job sent the reminders of today here, and the checks
-- of «tocca a te» below found them already sent.
select results_eq(
  $$ select notifications_created, checks_deleted
     from public.run_recurring_todos_job('11111111-1111-4111-8111-111111111111',
                                         current_setting('test.d')::date::timestamp at time zone 'Europe/Rome') $$,
  $$ values (0, 2) $$,
  'today the job deletes the checks of 7 days ago or before (D-7 and 12/11)'
);
reset role;
select results_eq(
  $$ select done_on from public.recurring_todo_checks where todo_id = current_setting('test.morning')::uuid $$,
  $$ values (current_setting('test.d')::date - 6) $$,
  'the check of D-6 stays (the last 7 days, today included)'
);
select is(
  (select count(*)::integer from private.recurring_todo_requests),
  9,
  'the request ids of the nine saves are kept (younger than 7 days)'
);
select is(
  private.purge_recurring_todo_checks(now() + interval '8 days', null),
  3,
  'eight days later the job of every household deletes the checks of D-6, D-1 and D too ...'
);
select is(
  (select count(*)::integer from private.recurring_todo_requests),
  0,
  '... and the request ids'
);

-- ---------------------------------------------------------------------------
-- The reminder «tocca a te» (CA-27, CA-28, answer 91, CA-L8)
-- ---------------------------------------------------------------------------
-- Laura has a browser: the reminder must not ring there (CA-L8).
insert into public.push_subscriptions (id, household_id, member_id, platform, endpoint, p256dh, auth)
values ('c5150000-0000-4000-8000-0000000000f1', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000002', 'web', 'https://fcm.googleapis.com/fcm/send/laura-515',
        repeat('L', 87), repeat('l', 22));
-- Today's check of «Cibo di Biscotto» goes, and the turn (Sofia, Laura) is moved so that today
-- is Laura's, tomorrow Sofia's, the day after Laura's (owner: as a save of yesterday).
delete from public.recurring_todo_checks where todo_id = current_setting('test.food')::uuid;
update public.recurring_todos set starts_on = current_setting('test.d')::date - 1
where id = current_setting('test.food')::uuid;
-- Only the things of the reminder: the walk «Chi è libero» moves to 22:00 so that it is
-- outside the windows of 19:00.
update public.recurring_todos set at_time = time '22:00' where id = current_setting('test.walk')::uuid;

select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + time '18:55') at time zone 'Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  0,
  'before 19:00 nothing'
);
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + time '19:05') at time zone 'Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  1,
  'CA-27: at 19:05 one notification'
);
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + time '19:10') at time zone 'Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-27: at 19:10 again: still only one'
);
select results_eq(
  $$ select recipient_member_id, recurring_todo_id, occurrence_date, num_nonnulls(actor_member_id, todo_id, event_id)
     from public.notifications where kind = 'recurring_todo_turn' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, current_setting('test.food')::uuid,
             current_setting('test.d')::date, 0) $$,
  'CA-27: Laura (on turn) receives it, Marco none; only the thing and the day'
);
select is(
  (select count(*)::integer from private.push_deliveries d
   join public.notifications n on n.id = d.notification_id where n.kind = 'recurring_todo_turn')
  + (select count(*)::integer from private.push_digest_items i
     join public.notifications n on n.id = i.notification_id where n.kind = 'recurring_todo_turn'),
  0,
  'CA-L8: it stays in Notifiche: no push and no evening digest'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  (select count(*)::integer from public.notifications where kind = 'recurring_todo_turn'),
  1,
  'Laura reads her notification'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select count(*)::integer from public.notifications where kind = 'recurring_todo_turn'),
  0,
  'Marco does not read Laura''s'
);
reset role;
-- CA-28: tomorrow is Sofia's turn: nobody.
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + 1 + time '19:05') at time zone 'Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-28: on Sofia''s turn (a child) no notification'
);
-- CA-28: the day after tomorrow is Laura's, with «Cose assegnate a me» off: nobody.
insert into public.notification_preferences (household_id, member_id, assigned_todos)
values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', false);
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + 2 + time '19:05') at time zone 'Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-28: Laura with assigned_todos off: no notification'
);
update public.notification_preferences set assigned_todos = true
where member_id = 'a1000000-0000-4000-8000-000000000002';
-- Done before the time: nobody.
insert into public.recurring_todo_checks (household_id, todo_id, done_on, done_by_member_id, done_at)
values ('11111111-1111-4111-8111-111111111111', current_setting('test.food')::uuid, current_setting('test.d')::date + 4,
        'a1000000-0000-4000-8000-000000000001', now());
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + 4 + time '19:05') at time zone 'Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  0,
  'a thing already done that day: no notification'
);
-- Answer 91: «Chi è libero» with a time reminds every adult with an account.
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + time '22:05') at time zone 'Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  2,
  'answer 91: «Chi è libero» at 22:00 reminds Marco and Laura'
);
-- The things without the reminder never remind (Acqua fresca, Zaino, Lettiera).
select is(
  private.notifications_recurring_todo_turns(
    (current_setting('test.d')::date + time '08:05') at time zone 'Europe/Rome', '11111111-1111-4111-8111-111111111111'),
  0,
  'a thing without «Avvisa chi è di turno»: no notification'
);
-- The entry point of pg_cron runs (outside 3:00 it only reminds).
select lives_ok(
  $$ select private.run_scheduled_recurring_todos_jobs((current_setting('test.d')::date + time '12:00') at time zone 'Europe/Rome') $$,
  'the entry point of pg_cron runs'
);

-- ---------------------------------------------------------------------------
-- Isolation between households (CA-32) and anon
-- ---------------------------------------------------------------------------
-- A thing of Casa Bianchi, by Giulia.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select set_config('test.b', public.save_recurring_todo(
  null, 'Merenda', null, 'daily', null, 'anytime', null, 'rotation',
  array['b1000000-0000-4000-8000-000000000003']::uuid[], false, 'c5150000-0000-4000-8000-000000000040'
)::text, true);
select lives_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.b')::uuid, true) $$,
  'Giulia marks her own thing'
);
select is(
  (select count(*)::integer from public.recurring_todos where household_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-32: Giulia reads 0 things of A'
);
select is(
  (select count(*)::integer from public.recurring_todo_members where household_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-32: Giulia reads 0 people of the turns of A'
);
select is(
  (select count(*)::integer from public.recurring_todo_checks where household_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'CA-32: Giulia reads 0 checks of A'
);
select is(
  (select array_agg(distinct todo_id) from public.list_recurring_todos(current_setting('test.d')::date, current_setting('test.d')::date)),
  array[current_setting('test.b')::uuid],
  'CA-32: Giulia''s list has only her thing'
);
select throws_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, true) $$,
  '42501', null, 'CA-32: a check with the id of a thing of A: 42501'
);
select throws_ok(
  $$ insert into public.recurring_todo_checks (household_id, todo_id, done_on)
     values ('11111111-1111-4111-8111-111111111111', current_setting('test.food')::uuid, current_date) $$,
  '42501', null, 'CA-32: a direct insert of a check of A: 42501'
);
select throws_ok(
  $$ select public.save_recurring_todo(current_setting('test.food')::uuid, 'Rubato', null, 'daily', null, 'anytime',
       null, 'anyone', null, false, 'c5150000-0000-4000-8000-000000000041') $$,
  '42501', null, 'CA-32: a save of a thing of A: 42501'
);
select throws_ok(
  $$ select * from public.preview_recurring_todo(current_setting('test.food')::uuid, 'daily', null, 'anyone', null) $$,
  '42501', null, 'CA-32: the preview of a thing of A: 42501'
);
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Rubato', null, 'daily', null, 'anytime', null, 'rotation',
       array['a1000000-0000-4000-8000-000000000002']::uuid[], false, 'c5150000-0000-4000-8000-000000000042') $$,
  '22023', 'only adults and children of the household can be in a turn', 'CA-32: Laura of A in a turn of B: 22023'
);
select is_empty(
  $$ delete from public.recurring_todos where id = current_setting('test.food')::uuid returning id $$,
  'CA-32: a direct delete of a thing of A deletes nothing'
);
select is(
  (select count(*)::integer from public.notifications where kind = 'recurring_todo_turn'),
  0,
  'CA-32: Giulia reads no reminder of A'
);
-- The other direction: Marco does not see B.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select count(*)::integer from public.recurring_todos where household_id = '22222222-2222-4222-8222-222222222222')
  + (select count(*)::integer from public.recurring_todo_members where household_id = '22222222-2222-4222-8222-222222222222')
  + (select count(*)::integer from public.recurring_todo_checks where household_id = '22222222-2222-4222-8222-222222222222'),
  0,
  'Marco reads 0 rows of B'
);
select throws_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.b')::uuid, false) $$,
  '42501', null, 'Marco cannot remove a check of B: 42501'
);
reset role;
select is(
  (select count(*)::integer from public.recurring_todo_checks where todo_id = current_setting('test.b')::uuid),
  1,
  '... and the check of B is still there'
);
select is(
  (select count(*)::integer from public.recurring_todos where id = current_setting('test.food')::uuid),
  1,
  '... and the thing of A is still there'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select count(*) from public.recurring_todos $$,
  '42501', null, 'anon: no read of the things'
);
select throws_ok(
  $$ select count(*) from public.recurring_todo_checks $$,
  '42501', null, 'anon: no read of the checks'
);
select throws_ok(
  $$ select * from public.list_recurring_todos(current_date, current_date) $$,
  '42501', null, 'anon: no list'
);
select throws_ok(
  $$ select public.set_recurring_todo_done(current_setting('test.food')::uuid, true) $$,
  '42501', null, 'anon: no check'
);
reset role;

-- ---------------------------------------------------------------------------
-- A member leaves; deletions (CA-26, CA-L10, open question 11)
-- ---------------------------------------------------------------------------
-- A thing «A turno» of Laura only, one of Laura, Sofia, Tommaso, and Laura's check of today on
-- «Cibo di Biscotto» (owner).
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select set_config('test.only_laura', public.save_recurring_todo(
  null, 'Pesci', null, 'daily', null, 'anytime', null, 'rotation',
  array['a1000000-0000-4000-8000-000000000002']::uuid[], false, 'c5150000-0000-4000-8000-000000000050'
)::text, true);
select set_config('test.three', public.save_recurring_todo(
  null, 'Tavola', null, 'daily', null, 'anytime', null, 'rotation',
  array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003',
        'a1000000-0000-4000-8000-000000000004']::uuid[], false, 'c5150000-0000-4000-8000-000000000051'
)::text, true);
reset role;
update public.recurring_todos set starts_on = current_setting('test.d')::date - 1
where id = current_setting('test.three')::uuid;
insert into public.recurring_todo_checks (household_id, todo_id, done_on, done_by_member_id, done_at)
values ('11111111-1111-4111-8111-111111111111', current_setting('test.food')::uuid, current_setting('test.d')::date,
        'a1000000-0000-4000-8000-000000000002', now());

-- Laura deletes her account (her member goes with it).
delete from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000002';

select is(
  (select count(*)::integer from public.household_members where id = 'a1000000-0000-4000-8000-000000000002'),
  0,
  'Laura is no longer in the household'
);
select results_eq(
  $$ select rotation::text, starts_on from public.recurring_todos where id = current_setting('test.only_laura')::uuid $$,
  $$ values ('anyone', current_setting('test.d')::date) $$,
  'CA-26: the thing of Laura only becomes «Chi è libero»'
);
select is(
  (select count(*)::integer from public.recurring_todo_members where member_id = 'a1000000-0000-4000-8000-000000000002'),
  0,
  'CA-L10: Laura is out of every turn'
);
select results_eq(
  $$ select member_id, position from public.recurring_todo_members
     where todo_id = current_setting('test.three')::uuid order by position $$,
  $$ values ('a1000000-0000-4000-8000-000000000003'::uuid, 0::smallint),
            ('a1000000-0000-4000-8000-000000000004'::uuid, 1::smallint) $$,
  'the turn of three: positions packed again (Sofia, Tommaso)'
);
select is(
  private.recurring_todo_turn_on(current_setting('test.three')::uuid, current_setting('test.d')::date),
  'a1000000-0000-4000-8000-000000000003'::uuid,
  '... and the turn starts again from today with Sofia'
);
select results_eq(
  $$ select member_id, weekday from public.recurring_todo_members
     where todo_id = current_setting('test.litter')::uuid order by weekday $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 1::smallint),
            ('a1000000-0000-4000-8000-000000000004'::uuid, 5::smallint) $$,
  '«Per giorno della settimana»: Wednesday stays without a person'
);
select results_eq(
  $$ select done_by_member_id from public.recurring_todo_checks
     where todo_id = current_setting('test.food')::uuid and done_on = current_setting('test.d')::date $$,
  $$ values (null::uuid) $$,
  'CA-L10: her check stays, without who («Fatto alle 19:10»)'
);
select is(
  (select count(*)::integer from public.notifications where kind = 'recurring_todo_turn'
   and recipient_member_id = 'a1000000-0000-4000-8000-000000000002'),
  0,
  'her reminders are gone'
);

-- Biscotto leaves: the things stay without «Per chi è» (open question 11).
delete from public.household_members where id = 'a1000000-0000-4000-8000-000000000005';
select is(
  (select count(*)::integer from public.recurring_todos
   where id in (current_setting('test.food')::uuid, current_setting('test.walk')::uuid) and for_member_id is null),
  2,
  'the things of Biscotto stay, without «Per chi è»'
);

-- «Elimina»: a direct delete by an adult of the household takes people, checks and reminders.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ delete from public.recurring_todos where id = current_setting('test.food')::uuid returning title $$,
  $$ values ('Cibo di Biscotto') $$,
  '«Elimina»: Marco deletes a thing of his household'
);
reset role;
select is(
  (select count(*)::integer from public.recurring_todo_members where todo_id = current_setting('test.food')::uuid)
  + (select count(*)::integer from public.recurring_todo_checks where todo_id = current_setting('test.food')::uuid)
  + (select count(*)::integer from public.notifications where recurring_todo_id = current_setting('test.food')::uuid),
  0,
  '... its people, checks and reminders go with it'
);

-- CA-31: the limit of 30 things (29 more prepared by the owner, as a long use would do).
insert into public.recurring_todos (household_id, title, repeat, weekdays, rotation, starts_on)
select '11111111-1111-4111-8111-111111111111', 'Cosa ' || k, 'daily', '{1,2,3,4,5,6,7}', 'anyone', current_date
from generate_series(1, 30 - (select count(*)::integer from public.recurring_todos
                              where household_id = '11111111-1111-4111-8111-111111111111')) as k;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.save_recurring_todo(null, 'Trentunesima', null, 'daily', null, 'anytime', null, 'anyone', null,
       false, 'c5150000-0000-4000-8000-000000000060') $$,
  'FN019', 'recurring todo limit reached', 'CA-31: the 31st thing: FN019'
);
select is(
  (select count(*)::integer from public.recurring_todos),
  30,
  'CA-31: 30 things stay'
);
select lives_ok(
  $$ select public.save_recurring_todo(current_setting('test.walk')::uuid, 'Passeggiata', null, 'daily', null, 'at',
       time '21:00', 'anyone', null, true, 'c5150000-0000-4000-8000-000000000061') $$,
  'CA-31: with 30 things a change still works'
);
reset role;

-- The household goes: nothing of it stays.
delete from public.households where id = '22222222-2222-4222-8222-222222222222';
select is(
  (select count(*)::integer from public.recurring_todos where household_id = '22222222-2222-4222-8222-222222222222')
  + (select count(*)::integer from public.recurring_todo_members where household_id = '22222222-2222-4222-8222-222222222222')
  + (select count(*)::integer from public.recurring_todo_checks where household_id = '22222222-2222-4222-8222-222222222222')
  + (select count(*)::integer from private.recurring_todo_requests where household_id = '22222222-2222-4222-8222-222222222222'),
  0,
  'CA-L10: household deleted: no thing, person of a turn, check or request id of it stays'
);

select * from finish();
rollback;
