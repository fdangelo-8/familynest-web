-- One source for the rule «Solo io» of the deadlines (issue #487): search_household() and
-- the job «Scadenza vicina» (private.notifications_deadline_reminders) use
-- private.deadline_open_to_member() and give the same results as their old copy of the
-- rule, for: a deadline of the house, «Solo io» of the author, «Solo io» of another adult,
-- a deadline for a child, a removed member. Isolation between households, anon, grants.
--
-- The old copies are written here once, as reference:
-- - search: not d.is_private or d.created_by_member_id = <caller>;
-- - reminders, deadline without adults with an account among who takes care of it:
--   case when d.is_private then <recipient> = d.created_by_member_id else true end.
--
-- Seed ids: A = Marco (Casa D'Angelo, admin, user aaaaaaaa…01, member a1…01), Laura
-- (a1…02, account given here: user aaaaaaaa…02), Sofia (a1…03, child). B = Giulia (Casa
-- Bianchi, admin, bbbbbbbb…01, b1…01), Paolo (b1…02, bbbbbbbb…02).
-- Dates are counted from today (Europe/Rome), never in the past of the real clock.
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

select set_config('test.today', ((now() at time zone 'Europe/Rome')::date)::text, true);
-- 9:00 of today in Rome: the moment of the job.
select set_config(
  'test.at',
  ((current_setting('test.today')::date + time '09:00') at time zone 'Europe/Rome')::text,
  true
);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
        'authenticated', 'utente-laura@example.com', '{"full_name":"Laura Test"}', now(), now());
update public.household_members
set user_id = 'aaaaaaaa-0000-4000-8000-000000000002', joined_at = now()
where id = 'a1000000-0000-4000-8000-000000000002';

-- Nobody switched «Scadenze» off: the reminders depend only on the rule.
delete from public.notification_preferences
where member_id in ('a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
                    'b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002');

-- The deadlines of the cases, all in 7 days with the reminder at 7 days.
insert into public.deadlines (id, household_id, title, due_date, created_by_member_id, for_member_id, is_private, reminder_days)
values
  -- Casa D'Angelo
  ('a5000000-0000-4000-8000-0000000000e1', '11111111-1111-4111-8111-111111111111', 'Equivalenza casa',
   current_setting('test.today')::date + 7, 'a1000000-0000-4000-8000-000000000001', null, false, '{7}'),
  ('a5000000-0000-4000-8000-0000000000e2', '11111111-1111-4111-8111-111111111111', 'Equivalenza solo Marco',
   current_setting('test.today')::date + 7, 'a1000000-0000-4000-8000-000000000001', null, true, '{7}'),
  ('a5000000-0000-4000-8000-0000000000e3', '11111111-1111-4111-8111-111111111111', 'Equivalenza solo Laura',
   current_setting('test.today')::date + 7, 'a1000000-0000-4000-8000-000000000002', null, true, '{7}'),
  ('a5000000-0000-4000-8000-0000000000e4', '11111111-1111-4111-8111-111111111111', 'Equivalenza di Sofia',
   current_setting('test.today')::date + 7, 'a1000000-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000003', false, '{7}'),
  ('a5000000-0000-4000-8000-0000000000e5', '11111111-1111-4111-8111-111111111111', 'Equivalenza di Sofia solo Laura',
   current_setting('test.today')::date + 7, 'a1000000-0000-4000-8000-000000000002',
   'a1000000-0000-4000-8000-000000000003', true, '{7}'),
  -- Casa Bianchi
  ('b5000000-0000-4000-8000-0000000000e1', '22222222-2222-4222-8222-222222222222', 'Equivalenza casa Bianchi',
   current_setting('test.today')::date + 7, 'b1000000-0000-4000-8000-000000000002', null, false, '{7}'),
  ('b5000000-0000-4000-8000-0000000000e2', '22222222-2222-4222-8222-222222222222', 'Equivalenza solo Paolo',
   current_setting('test.today')::date + 7, 'b1000000-0000-4000-8000-000000000002', null, true, '{7}');
-- Sofia (a child, no account) takes care of her shared deadline: no adult with an account
-- among who takes care of it, so the reminders follow the rule «Solo io».
insert into public.deadline_assignees (deadline_id, member_id, household_id)
values ('a5000000-0000-4000-8000-0000000000e4', 'a1000000-0000-4000-8000-000000000003',
        '11111111-1111-4111-8111-111111111111');

-- What the old copy of the rule in search_household() returned, for every adult with an
-- account (the rows are read as the owner, without policies).
create temporary table expected_search on commit drop as
select m.user_id, d.id as deadline_id
from public.household_members m
join public.deadlines d on d.household_id = m.household_id
where m.user_id is not null
  and d.title like 'Equivalenza%'
  and (not d.is_private or d.created_by_member_id = m.id);
grant select on expected_search to authenticated;

-- ---------------------------------------------------------------------------
-- The single rule: the two functions call it and do not write it again; grants and
-- security as before
-- ---------------------------------------------------------------------------
select ok(
  (select p.prosrc ~ 'private\.deadline_open_to_member\(d\.is_private, d\.created_by_member_id, v_member_id\)'
          and p.prosrc !~ 'not d\.is_private'
   from pg_proc p
   where p.oid = 'public.search_household(text, uuid, date, date, public.search_result_kind[])'::regprocedure),
  'search_household filters the deadlines with deadline_open_to_member and has no copy of the rule'
);
select ok(
  (select p.prosrc ~ 'private\.deadline_open_to_member\(d\.is_private, d\.created_by_member_id, m\.id\)'
          and p.prosrc !~ 'when d\.is_private'
          and p.prosrc !~ 'not d\.is_private'
   from pg_proc p
   where p.oid = 'private.notifications_deadline_reminders(timestamptz, uuid)'::regprocedure),
  'the reminders use deadline_open_to_member and have no copy of the rule'
);
select ok(
  not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prosrc ~ 'public\.deadlines\M'
      and p.prosrc ~* '(not\s+d\.is_private\s+or|when\s+d\.is_private\s+then)'
  ),
  'no function reading the deadlines writes the visibility rule «Solo io» again'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p
   where p.oid = 'public.search_household(text, uuid, date, date, public.search_result_kind[])'::regprocedure)
  and (select not p.prosecdef and p.proconfig @> array['search_path=""']
       from pg_proc p
       where p.oid = 'private.notifications_deadline_reminders(timestamptz, uuid)'::regprocedure),
  'search_household stays security definer, the reminders security invoker, both with an empty search_path'
);
select ok(
  has_function_privilege('authenticated', 'public.search_household(text, uuid, date, date, public.search_result_kind[])', 'execute')
  and not has_function_privilege('anon', 'public.search_household(text, uuid, date, date, public.search_result_kind[])', 'execute')
  and not has_function_privilege('authenticated', 'private.notifications_deadline_reminders(timestamptz, uuid)', 'execute')
  and not has_function_privilege('anon', 'private.notifications_deadline_reminders(timestamptz, uuid)', 'execute')
  and not exists (
    select 1
    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid in (
      'public.search_household(text, uuid, date, date, public.search_result_kind[])'::regprocedure,
      'private.notifications_deadline_reminders(timestamptz, uuid)'::regprocedure
    )
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  ),
  'grants unchanged: the app searches, nobody but the job runs the reminders, nothing for PUBLIC'
);
-- The single rule and the old copies agree for every member of every household and every
-- deadline of that household (children, pets and adults without account included).
select is_empty(
  $$ select m.id, d.id
     from public.household_members m
     join public.deadlines d on d.household_id = m.household_id
     where private.deadline_open_to_member(d.is_private, d.created_by_member_id, m.id)
           is distinct from coalesce(not d.is_private or d.created_by_member_id = m.id, false)
        or private.deadline_open_to_member(d.is_private, d.created_by_member_id, m.id)
           is distinct from coalesce(case when d.is_private then m.id = d.created_by_member_id else true end, false) $$,
  'deadline_open_to_member equals both old copies on every row'
);

-- ---------------------------------------------------------------------------
-- Search
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.method to 'POST';

-- Marco: the house, his «Solo io», the deadline of Sofia; not the «Solo io» of Laura.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ values ('a5000000-0000-4000-8000-0000000000e1'::uuid), ('a5000000-0000-4000-8000-0000000000e2'),
            ('a5000000-0000-4000-8000-0000000000e4') $$,
  'Marco finds the house deadline, his own «Solo io» and the shared deadline of Sofia'
);
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ select e.deadline_id from expected_search e where e.user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'Marco: same rows as the old copy of the rule'
);
select set_eq(
  $$ select s.id from public.search_household(null, 'a1000000-0000-4000-8000-000000000003', null, null,
                                              array['deadline']::public.search_result_kind[]) s
     where s.title like 'Equivalenza%' $$,
  $$ values ('a5000000-0000-4000-8000-0000000000e4'::uuid) $$,
  'Marco, filter Sofia: only the shared deadline of Sofia, not the «Solo io» of Laura'
);
select is(
  (select count(*)::integer
   from public.search_household('equivalenza', null, null, null, null) s
   where s.id = 'a5000000-0000-4000-8000-0000000000e3'),
  0,
  'Marco never finds the «Solo io» of Laura, whatever kinds he searches'
);
select is_empty(
  $$ select 1 from public.search_household('equivalenza bianchi', null, null, null, null) s $$,
  'Marco finds nothing of Casa Bianchi'
);

-- Laura: the house, her two «Solo io», the deadline of Sofia; not the «Solo io» of Marco.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}';
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ values ('a5000000-0000-4000-8000-0000000000e1'::uuid), ('a5000000-0000-4000-8000-0000000000e3'),
            ('a5000000-0000-4000-8000-0000000000e4'), ('a5000000-0000-4000-8000-0000000000e5') $$,
  'Laura finds the house deadline, her own «Solo io» (also the one for Sofia) and the shared one of Sofia'
);
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ select e.deadline_id from expected_search e where e.user_id = 'aaaaaaaa-0000-4000-8000-000000000002' $$,
  'Laura: same rows as the old copy of the rule'
);
select set_eq(
  $$ select s.id from public.search_household(null, 'a1000000-0000-4000-8000-000000000003',
                                              current_setting('test.today')::date,
                                              current_setting('test.today')::date + 30,
                                              array['deadline']::public.search_result_kind[]) s
     where s.title like 'Equivalenza%' $$,
  $$ values ('a5000000-0000-4000-8000-0000000000e4'::uuid), ('a5000000-0000-4000-8000-0000000000e5') $$,
  'Laura, filter Sofia and period: the shared deadline of Sofia and her own «Solo io» for Sofia'
);

-- Giulia (B): only the shared deadline of Casa Bianchi; nothing of Casa D'Angelo.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ values ('b5000000-0000-4000-8000-0000000000e1'::uuid) $$,
  'Giulia finds the shared deadline of her house, not the «Solo io» of Paolo nor anything of A'
);
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ select e.deadline_id from expected_search e where e.user_id = 'bbbbbbbb-0000-4000-8000-000000000001' $$,
  'Giulia: same rows as the old copy of the rule'
);

-- Paolo (B): his house and his «Solo io».
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ values ('b5000000-0000-4000-8000-0000000000e1'::uuid), ('b5000000-0000-4000-8000-0000000000e2') $$,
  'Paolo finds the shared deadline and his own «Solo io»'
);
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ select e.deadline_id from expected_search e where e.user_id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  'Paolo: same rows as the old copy of the rule'
);

-- Anonymous: no search at all.
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select * from public.search_household('equivalenza') $$,
  '42501', null,
  'anonymous callers cannot search the deadlines'
);
reset role;

-- ---------------------------------------------------------------------------
-- Reminders «Scadenza vicina» (the job runs as the owner)
-- ---------------------------------------------------------------------------
-- What the old copy of the rule gave, for the deadlines of the cases.
create temporary table expected_reminders on commit drop as
select d.id as deadline_id, m.id as member_id
from public.deadlines d
join public.household_members m
  on m.household_id = d.household_id
 and m.kind = 'adult'
 and m.user_id is not null
where d.title like 'Equivalenza%'
  and case
    when exists (
      select 1
      from public.deadline_assignees da
      join public.household_members a on a.id = da.member_id
      where da.deadline_id = d.id
        and a.kind = 'adult'
        and a.user_id is not null
    ) then exists (
      select 1 from public.deadline_assignees da where da.deadline_id = d.id and da.member_id = m.id
    )
    when d.is_private then m.id = d.created_by_member_id
    else true
  end
  and private.notification_recipient_wants(m.id, 'deadlines');

select lives_ok(
  $$ select private.notifications_deadline_reminders(current_setting('test.at')::timestamptz, '11111111-1111-4111-8111-111111111111'),
            private.notifications_deadline_reminders(current_setting('test.at')::timestamptz, '22222222-2222-4222-8222-222222222222') $$,
  'the job of 9:00 runs for both households'
);
select set_eq(
  $$ select n.deadline_id, n.recipient_member_id from public.notifications n
     join public.deadlines d on d.id = n.deadline_id
     where n.kind = 'deadline_reminder' and d.title like 'Equivalenza%' $$,
  $$ values ('a5000000-0000-4000-8000-0000000000e1'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid),
            ('a5000000-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-000000000002'),
            ('a5000000-0000-4000-8000-0000000000e2', 'a1000000-0000-4000-8000-000000000001'),
            ('a5000000-0000-4000-8000-0000000000e3', 'a1000000-0000-4000-8000-000000000002'),
            ('a5000000-0000-4000-8000-0000000000e4', 'a1000000-0000-4000-8000-000000000001'),
            ('a5000000-0000-4000-8000-0000000000e4', 'a1000000-0000-4000-8000-000000000002'),
            ('a5000000-0000-4000-8000-0000000000e5', 'a1000000-0000-4000-8000-000000000002'),
            ('b5000000-0000-4000-8000-0000000000e1', 'b1000000-0000-4000-8000-000000000001'),
            ('b5000000-0000-4000-8000-0000000000e1', 'b1000000-0000-4000-8000-000000000002'),
            ('b5000000-0000-4000-8000-0000000000e2', 'b1000000-0000-4000-8000-000000000002') $$,
  'house deadline to every adult with an account, «Solo io» only to its author, the deadline of Sofia as the house'
);
select set_eq(
  $$ select n.deadline_id, n.recipient_member_id from public.notifications n
     join public.deadlines d on d.id = n.deadline_id
     where n.kind = 'deadline_reminder' and d.title like 'Equivalenza%' $$,
  $$ select e.deadline_id, e.member_id from expected_reminders e $$,
  'reminders: same recipients as the old copy of the rule'
);
select is_empty(
  $$ select 1 from public.notifications n
     join public.household_members m on m.id = n.recipient_member_id
     where n.kind = 'deadline_reminder' and m.household_id is distinct from n.household_id $$,
  'no reminder goes to a member of another household'
);

-- ---------------------------------------------------------------------------
-- A removed member: Giulia removes Paolo. His «Solo io» goes, the shared deadline stays
-- without author and is still open to the house.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ delete from public.household_members where id = 'b1000000-0000-4000-8000-000000000002' $$,
  'Giulia (admin) removes Paolo from the household'
);
reset role;

select results_eq(
  $$ select d.id, d.created_by_member_id, d.is_private from public.deadlines d
     where d.id in ('b5000000-0000-4000-8000-0000000000e1', 'b5000000-0000-4000-8000-0000000000e2') $$,
  $$ values ('b5000000-0000-4000-8000-0000000000e1'::uuid, null::uuid, false) $$,
  'the «Solo io» of Paolo is gone; the shared deadline stays without author'
);
select ok(
  private.deadline_open_to_member(false, null, 'b1000000-0000-4000-8000-000000000001')
  and not private.deadline_open_to_member(true, null, 'b1000000-0000-4000-8000-000000000001')
  and not private.deadline_open_to_member(true, 'b1000000-0000-4000-8000-000000000002', null),
  'without author a shared deadline stays open and a «Solo io» is closed; no member, closed'
);

delete from expected_search where user_id in ('bbbbbbbb-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002');
insert into expected_search (user_id, deadline_id)
select m.user_id, d.id
from public.household_members m
join public.deadlines d on d.household_id = m.household_id
where m.user_id is not null
  and m.household_id = '22222222-2222-4222-8222-222222222222'
  and d.title like 'Equivalenza%'
  and (not d.is_private or d.created_by_member_id = m.id);

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select set_eq(
  $$ select s.id from public.search_household('equivalenza', null, null, null, array['deadline']::public.search_result_kind[]) s $$,
  $$ select e.deadline_id from expected_search e where e.user_id = 'bbbbbbbb-0000-4000-8000-000000000001' $$,
  'after the removal Giulia still finds the shared deadline, as with the old copy of the rule'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.search_household('equivalenza', null, null, null, null) s $$,
  'Paolo, removed, finds nothing'
);
reset role;

-- The job again, on the notifications of Casa Bianchi cleared: only Giulia.
delete from public.notifications where household_id = '22222222-2222-4222-8222-222222222222';
select lives_ok(
  $$ select private.notifications_deadline_reminders(current_setting('test.at')::timestamptz, '22222222-2222-4222-8222-222222222222') $$,
  'the job runs again for Casa Bianchi'
);
select set_eq(
  $$ select n.deadline_id, n.recipient_member_id from public.notifications n
     join public.deadlines d on d.id = n.deadline_id
     where n.kind = 'deadline_reminder' and d.household_id = '22222222-2222-4222-8222-222222222222'
       and d.title like 'Equivalenza%' $$,
  $$ values ('b5000000-0000-4000-8000-0000000000e1'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid) $$,
  'after the removal only Giulia is reminded of the shared deadline; nothing for Paolo'
);

select * from finish();
rollback;
