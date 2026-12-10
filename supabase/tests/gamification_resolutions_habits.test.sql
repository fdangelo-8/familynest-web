-- «Propositi di casa» and habits of «Stare bene» (issue #532, DB-22: CA-28 – CA-33):
-- save_household_resolutions(), the milestones resolution_kept and habit_occurrences of the
-- job, wellbeing_habits written by the adults and dropped with their event.
-- Seed ids: Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), Sofia a1…03 (child),
-- Giulia (Casa Bianchi, bbbbbbbb…01, member b1…01). Created here as database owner: the
-- account of Laura (joins with the seed invitation, member a1…02) and the events of 2027
-- (Europe/Rome). The year of save_household_resolutions() is the current one (real clock);
-- the job gets its instant as an argument, always in 2027 or later.
begin;
create extension if not exists pgtap with schema extensions;

select plan(35);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-532-resolutions@example.com', '{"full_name":"Laura Test"}', now(), now());

do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.year', extract(year from (now() at time zone 'Europe/Rome'))::text, true);
end;
$$;

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine');
reset role;

select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.household_resolutions'::regclass, 'public.wellbeing_habits'::regclass)),
  'RLS is enabled on household_resolutions and wellbeing_habits'
);
select columns_are(
  'public', 'wellbeing_habits',
  array['id', 'household_id', 'event_id', 'icon', 'created_by_member_id', 'created_at'],
  'wellbeing_habits has no measure (steps, weight, sleep, duration)'
);

-- ---------------------------------------------------------------------------
-- CA-28: three resolutions, then refused saves.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.save_household_resolutions(current_setting('test.year')::smallint,
       array['more_walks', null, 'read_together']::text[],
       array['Più passeggiate', '  Cena   senza telefoni ', 'Leggere insieme']::text[]) $$,
  'CA-28: Marco saves 3 resolutions of the current year'
);
select results_eq(
  $$ select r.position::integer, r.template_key, r.title from public.household_resolutions r order by r.position $$,
  $$ values (1, 'more_walks'::text, 'Più passeggiate'::text), (2, null, 'Cena senza telefoni'), (3, 'read_together', 'Leggere insieme') $$,
  'CA-28: there are 3 rows, titles normalised'
);
select throws_ok(
  $$ select public.save_household_resolutions(current_setting('test.year')::smallint, null, array[]::text[]) $$,
  '22023', null, 'CA-28: with 0 resolutions, 22023'
);
select throws_ok(
  $$ select public.save_household_resolutions(current_setting('test.year')::smallint, null,
       array['a', 'b', 'c', 'd', 'e']::text[]) $$,
  '22023', null, 'CA-28: with 5 resolutions, 22023'
);
select throws_ok(
  $$ select public.save_household_resolutions((current_setting('test.year')::integer + 1)::smallint, null,
       array['Più passeggiate']::text[]) $$,
  '22023', null, 'CA-28: another year, 22023'
);
select throws_ok(
  $$ select public.save_household_resolutions(current_setting('test.year')::smallint, null,
       array['Più passeggiate', repeat('x', 81)]::text[]) $$,
  '22023', null, 'CA-28: a title of 81 characters, 22023'
);
select throws_ok(
  $$ select public.save_household_resolutions(current_setting('test.year')::smallint, null,
       array['Leggere insieme', 'leggere INSIEME']::text[]) $$,
  '22023', null, 'CA-28: two equal titles, 22023'
);
select throws_ok(
  $$ select public.save_household_resolutions(current_setting('test.year')::smallint, array['a']::text[],
       array['Uno', 'Due']::text[]) $$,
  '22023', null, 'lists of different lengths, 22023'
);
select results_eq(
  $$ select r.title from public.household_resolutions r order by r.position $$,
  $$ values ('Più passeggiate'::text), ('Cena senza telefoni'), ('Leggere insieme') $$,
  'CA-28: the rows of before did not change'
);
select throws_ok(
  $$ insert into public.household_resolutions (household_id, year, position, title)
     values ('11111111-1111-4111-8111-111111111111', 2026, 4, 'Diretto') $$,
  '42501', null, 'no direct insert of a resolution'
);
reset role;

create temporary table kept_before as
select r.id, r.created_at, r.title from public.household_resolutions r;
grant select on kept_before to authenticated;

-- ---------------------------------------------------------------------------
-- CA-29: Laura keeps two and adds one.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.save_household_resolutions(current_setting('test.year')::smallint,
       array['read_together', null, null]::text[],
       array['Leggere insieme la sera', 'cena senza telefoni', 'Un pomeriggio al mese fuori']::text[]) $$,
  'CA-29: Laura saves 2 of those (same key, same title) and a new one'
);
select results_eq(
  $$ select r.id, r.created_at from public.household_resolutions r
     where r.title in ('Leggere insieme la sera', 'cena senza telefoni') order by r.position $$,
  $$ select k.id, k.created_at from kept_before k
     where k.title in ('Leggere insieme', 'Cena senza telefoni') order by k.title desc $$,
  'CA-29: the two kept ones have the same id and created_at'
);
select is_empty(
  $$ select 1 from public.household_resolutions r where r.title = 'Più passeggiate' $$,
  'CA-29: the third old one is gone'
);
select results_eq(
  $$ select r.position::integer, r.title, r.created_by_member_id from public.household_resolutions r order by r.position $$,
  $$ values (1, 'Leggere insieme la sera'::text, 'a1000000-0000-4000-8000-000000000001'::uuid),
            (2, 'cena senza telefoni', 'a1000000-0000-4000-8000-000000000001'::uuid),
            (3, 'Un pomeriggio al mese fuori', 'a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-29: new order and titles; the kept ones keep their author'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.household_resolutions $$, 'Giulia reads 0 resolutions of A');
reset role;

-- ---------------------------------------------------------------------------
-- CA-30: 31 December 2027.
-- ---------------------------------------------------------------------------
delete from public.household_resolutions where household_id = '11111111-1111-4111-8111-111111111111';
insert into public.household_resolutions (id, household_id, year, position, template_key, title, created_by_member_id)
values
  ('a5320000-ffff-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 2027, 1, 'more_walks', 'Più passeggiate',
   'a1000000-0000-4000-8000-000000000001'),
  ('a5320000-ffff-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 2027, 2, null, 'Cena senza telefoni',
   'a1000000-0000-4000-8000-000000000001'),
  ('a5320000-ffff-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 2027, 3, null, 'Leggere insieme',
   'a1000000-0000-4000-8000-000000000001');

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', '2027-12-30 23:00+01');
reset role;
select is_empty(
  $$ select 1 from public.household_milestones m where m.kind = 'resolution_kept' $$,
  'CA-30: on 30 December nothing yet'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', '2027-12-31 09:00+01');
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', '2027-12-31 10:00+01');
reset role;
select results_eq(
  $$ select m.year::integer, m.source_id, m.template_key, m.title_snapshot from public.household_milestones m
     where m.kind = 'resolution_kept' order by m.source_id $$,
  $$ values (2027, 'a5320000-ffff-4000-8000-000000000001'::uuid, 'more_walks'::text, 'Più passeggiate'::text),
            (2027, 'a5320000-ffff-4000-8000-000000000002'::uuid, null, 'Cena senza telefoni'),
            (2027, 'a5320000-ffff-4000-8000-000000000003'::uuid, null, 'Leggere insieme') $$,
  'CA-30: the job twice on 31/12/2027 gives 3 resolution_kept of 2027 with their titles'
);

-- ---------------------------------------------------------------------------
-- CA-31: habits.
-- ---------------------------------------------------------------------------
insert into public.events (
  id, household_id, author_member_id, title, starts_at, ends_at, visibility, recurrence, recurrence_weekdays
)
values
  ('a5320000-eeee-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'Corsa al parco', '2027-01-04 18:00+01', '2027-01-04 19:00+01', 'household', 'weekly', '{1}'),
  ('a5320000-eeee-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'Palestra di Marco', '2027-01-04 18:00+01', '2027-01-04 19:00+01', 'private', 'weekly', '{1}'),
  ('a5320000-eeee-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'Passeggiata una volta', '2027-01-04 18:00+01', '2027-01-04 19:00+01', 'household', 'none', null),
  ('a5320000-eeee-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'Nuoto di Sofia', '2027-01-04 18:00+01', '2027-01-04 19:00+01', 'household', 'weekly', '{1}'),
  ('a5320000-eeee-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'Yoga insieme', '2027-01-05 18:00+01', '2027-01-05 19:00+01', 'household', 'weekly', '{2}'),
  ('b5320000-eeee-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001',
   'Corsa dei Bianchi', '2027-01-04 18:00+01', '2027-01-04 19:00+01', 'household', 'weekly', '{1}');

insert into public.event_members (event_id, member_id, household_id)
values
  ('a5320000-eeee-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111'),
  ('a5320000-eeee-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111'),
  ('a5320000-eeee-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111'),
  ('a5320000-eeee-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111'),
  ('a5320000-eeee-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111'),
  ('a5320000-eeee-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111'),
  ('b5320000-eeee-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222');

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ insert into public.wellbeing_habits (event_id, icon) values ('a5320000-eeee-4000-8000-000000000001', 'run') $$,
  'CA-31: Marco makes a habit of a repeated event «Tutto il Nest» with an adult'
);
select results_eq(
  $$ select h.household_id, h.created_by_member_id, h.icon from public.wellbeing_habits h
     where h.event_id = 'a5320000-eeee-4000-8000-000000000001' $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid, 'run'::text) $$,
  'CA-31: the row exists, household and author set by the database'
);
select throws_ok(
  $$ insert into public.wellbeing_habits (event_id, icon) values ('a5320000-eeee-4000-8000-000000000002', 'gym') $$,
  '22023', null, 'CA-31: on a «Solo io», 22023'
);
select throws_ok(
  $$ insert into public.wellbeing_habits (event_id, icon) values ('a5320000-eeee-4000-8000-000000000003', 'walk') $$,
  '22023', null, 'CA-31: on an event that does not repeat, 22023'
);
select throws_ok(
  $$ insert into public.wellbeing_habits (event_id, icon) values ('a5320000-eeee-4000-8000-000000000004', 'swim') $$,
  '22023', null, 'CA-31: with children only, 22023'
);
select throws_ok(
  $$ insert into public.wellbeing_habits (event_id, icon) values ('b5320000-eeee-4000-8000-000000000001', 'run') $$,
  '22023', null, 'on an event of household B, 22023'
);
select throws_ok(
  $$ update public.wellbeing_habits set icon = 'walk' $$,
  '42501', null, 'a habit is not updated directly'
);
select lives_ok(
  $$ insert into public.wellbeing_habits (event_id, icon) values ('a5320000-eeee-4000-8000-000000000005', 'yoga') $$,
  'Marco makes a habit of «Yoga insieme» (with Laura)'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.wellbeing_habits $$, 'Giulia reads 0 habits of A');
delete from public.wellbeing_habits;
reset role;
select results_eq(
  $$ select count(*)::integer from public.wellbeing_habits where household_id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values (2) $$,
  'Giulia deleted nothing of A'
);

-- ---------------------------------------------------------------------------
-- CA-33: the milestones of a habit («Corsa al parco», every Monday from 4 January 2027;
-- the 19th on 10 May, the 20th on 17 May).
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', '2027-05-12 12:00+02');
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', '2027-05-12 13:00+02');
reset role;
select results_eq(
  $$ select m.count_value, m.title_snapshot from public.household_milestones m
     where m.kind = 'habit_occurrences'
       and m.source_id = (select h.id from public.wellbeing_habits h where h.event_id = 'a5320000-eeee-4000-8000-000000000001') $$,
  $$ values (10, 'Corsa al parco'::text) $$,
  'CA-33: 19 past occurrences, the job twice: one habit_occurrences (10) with the title of the event'
);
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select public.run_gamification_job('11111111-1111-4111-8111-111111111111', '2027-05-18 12:00+02');
reset role;
select results_eq(
  $$ select m.count_value from public.household_milestones m
     where m.kind = 'habit_occurrences'
       and m.source_id = (select h.id from public.wellbeing_habits h where h.event_id = 'a5320000-eeee-4000-8000-000000000001')
     order by m.count_value $$,
  $$ values (10), (20) $$,
  'CA-33: at the twentieth there is also the 20'
);

-- ---------------------------------------------------------------------------
-- CA-32: the habit goes when its event becomes «Solo io» or is deleted.
-- ---------------------------------------------------------------------------
update public.events set visibility = 'private' where id = 'a5320000-eeee-4000-8000-000000000001';
select is_empty(
  $$ select 1 from public.wellbeing_habits h where h.event_id = 'a5320000-eeee-4000-8000-000000000001' $$,
  'CA-32: the event became «Solo io»: the habit does not exist'
);
select results_eq(
  $$ select count(*)::integer from public.household_milestones m
     where m.kind = 'habit_occurrences' and m.title_snapshot = 'Corsa al parco' $$,
  $$ values (2) $$,
  'its milestones stay'
);
delete from public.events where id = 'a5320000-eeee-4000-8000-000000000005';
select is_empty(
  $$ select 1 from public.wellbeing_habits h where h.event_id = 'a5320000-eeee-4000-8000-000000000005' $$,
  'CA-32: the event was deleted: the habit does not exist'
);

-- anon.
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.wellbeing_habits $$, '42501', null, 'anon cannot read wellbeing_habits');
reset role;

select * from finish();
rollback;
