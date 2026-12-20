-- child_profiles.notes, child_profiles.sizes_updated_by_member_id and p_notes of
-- save_child_profile() (issue #859, for page A14 #547): schema and privileges, constraints
-- (length, normalisation with line breaks kept, author only an adult of the same household
-- and only with sizes), who writes the author (only the database: the caller when a size
-- changes, unchanged otherwise, null when the adult is removed), the row kept by the notes
-- (save_child_profile, set_child_school_region, save_child_school_week), isolation between
-- households in reading and writing in both directions, a user without household, anon.
-- Seed ids: A = Marco (Casa D'Angelo, admin; member a1…01), B = Giulia (Casa Bianchi,
-- admin; b1…01), B2 = Paolo (Casa Bianchi; b1…02), C = Chiara (no household).
-- Members: Laura a1…02 (adult without account), Sofia a1…03 and Tommaso a1…04 (children),
-- Leo b1…03 (child of Casa Bianchi).
-- Seed: Sofia has notes and sizes last changed by Laura; Tommaso and Leo have no profile.
begin;
create extension if not exists pgtap with schema extensions;

select plan(72);

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------
select has_column('public', 'child_profiles', 'notes', 'child_profiles.notes exists');
select col_type_is('public', 'child_profiles', 'notes', 'text', 'notes is text');
select has_column(
  'public', 'child_profiles', 'sizes_updated_by_member_id', 'child_profiles.sizes_updated_by_member_id exists'
);
select fk_ok(
  'public', 'child_profiles', array['sizes_updated_by_member_id', 'household_id'],
  'public', 'household_members', array['id', 'household_id'],
  'the author of the sizes is a member of the same household'
);
select is(
  (select k.confdeltype::text || ':' || array_to_string(array(
            select a.attname::text from pg_attribute a
            where a.attrelid = k.conrelid and a.attnum = any (k.confdelsetcols)
          ), ',')
   from pg_constraint k
   where k.conname = 'child_profiles_sizes_updated_by_fkey'
     and k.conrelid = 'public.child_profiles'::regclass),
  'n:sizes_updated_by_member_id',
  'removing the adult sets only the author to null (the profile stays)'
);
select has_index(
  'public', 'child_profiles', 'child_profiles_sizes_updated_by_member_id_idx',
  'index on the foreign key of the author of the sizes'
);
select ok(
  has_column_privilege('authenticated', 'public.child_profiles', 'notes', 'select')
  and has_column_privilege('authenticated', 'public.child_profiles', 'notes', 'insert')
  and has_column_privilege('authenticated', 'public.child_profiles', 'notes', 'update')
  and has_column_privilege('authenticated', 'public.child_profiles', 'sizes_updated_by_member_id', 'select'),
  'the app reads both columns and writes the notes'
);
select ok(
  not has_column_privilege('authenticated', 'public.child_profiles', 'sizes_updated_by_member_id', 'insert')
  and not has_column_privilege('authenticated', 'public.child_profiles', 'sizes_updated_by_member_id', 'update'),
  'the app never writes the author of the sizes'
);
select ok(
  not has_any_column_privilege('anon', 'public.child_profiles', 'select, insert, update'),
  'anon has no privilege on child_profiles'
);
select is(
  (select count(*)::integer from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'save_child_profile'),
  1,
  'only one save_child_profile (the old signature without p_notes is gone)'
);
select ok(
  not has_function_privilege('anon', 'public.save_child_profile(uuid, text, public.member_color, jsonb, date, text, text, time, time, smallint[], text, text, text, text, text)', 'execute')
  and has_function_privilege('authenticated', 'public.save_child_profile(uuid, text, public.member_color, jsonb, date, text, text, time, time, smallint[], text, text, text, text, text)', 'execute'),
  'only signed-in users save a child profile'
);
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""'] and p.provolatile = 'i'
   from pg_proc p where p.oid = 'private.child_notes_normalized(text)'::regprocedure)
  and not has_function_privilege('anon', 'private.child_notes_normalized(text)', 'execute'),
  'the normalisation of the notes is immutable, runs as the caller, not for anon'
);

-- ---------------------------------------------------------------------------
-- Seed (as database owner)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select p.notes, p.sizes_updated_by_member_id, p.sizes_updated_at is not null
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('Per danza serve il body rosa. Non le piacciono i maglioni che pungono.',
             'a1000000-0000-4000-8000-000000000002'::uuid, true) $$,
  'seed: the notes of Sofia, sizes last changed by Laura'
);
do $$
begin
  perform set_config(
    'test.seed_sizes_at',
    (select p.sizes_updated_at::text from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003'),
    true
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Constraints (as database owner: they apply to every role)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ update public.child_profiles set notes = repeat('a', 301)
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  '23514', null,
  'notes longer than 300 characters are refused'
);
select lives_ok(
  $$ update public.child_profiles set notes = repeat('a', 300)
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'notes of 300 characters are accepted'
);
select ok(
  (select c.convalidated and pg_get_constraintdef(c.oid) ~ 'child_notes_normalized'
   from pg_constraint c
   where c.conrelid = 'public.child_profiles'::regclass and c.conname = 'child_profiles_notes_normalized'),
  'a check keeps the stored notes normalised (also if a trigger is bypassed)'
);
select lives_ok(
  $$ update public.child_profiles
     set notes = E'  Prima   riga \r\n\r\n\r\n\r\n  seconda\triga  \n\n'
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'untidy notes are saved'
);
select is(
  (select p.notes from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003'),
  E'Prima riga\n\nseconda riga',
  'notes normalised: lines trimmed, spaces joined, line breaks kept, at most one empty line'
);
select lives_ok(
  $$ update public.child_profiles set notes = E' \n \t \r\n '
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'notes with only spaces and line breaks are saved'
);
select is(
  (select p.notes from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003'),
  null,
  'notes with only spaces and line breaks become null'
);
select throws_ok(
  $$ update public.child_profiles set sizes_updated_by_member_id = 'a1000000-0000-4000-8000-000000000004'
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  '23514', null,
  'the author of the sizes cannot be a child'
);
select throws_ok(
  $$ update public.child_profiles set sizes_updated_by_member_id = 'b1000000-0000-4000-8000-000000000001'
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  '23514', null,
  'the author of the sizes cannot be an adult of another household'
);
select lives_ok(
  $$ insert into public.child_profiles (household_id, member_id, member_kind, notes, sizes_updated_by_member_id)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000004', 'child', 'Solo note',
             'a1000000-0000-4000-8000-000000000001') $$,
  'a profile with notes only and an author given'
);
select results_eq(
  $$ select p.notes, p.sizes_updated_by_member_id, p.sizes_updated_at
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  $$ values ('Solo note', null::uuid, null::timestamptz) $$,
  'without sizes there is no author of the sizes'
);
delete from public.child_profiles where member_id = 'a1000000-0000-4000-8000-000000000004';
update public.child_profiles
set notes = 'Per danza serve il body rosa. Non le piacciono i maglioni che pungono.'
where member_id = 'a1000000-0000-4000-8000-000000000003';
select results_eq(
  $$ select p.sizes_updated_by_member_id, p.sizes_updated_at = current_setting('test.seed_sizes_at')::timestamptz
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, true) $$,
  'changing only the notes keeps the author and the time of the sizes'
);

-- ---------------------------------------------------------------------------
-- A (Marco): reads and saves, the database writes the author
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select p.notes, p.sizes_updated_by_member_id
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('Per danza serve il body rosa. Non le piacciono i maglioni che pungono.',
             'a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'A reads the notes of Sofia and who changed her sizes'
);

-- CA-22: only the notes change.
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_birth_date => '2016-12-14', p_school_name => 'scuola Manzoni', p_school_class => '4ª B',
       p_school_starts_at => '08:15', p_school_ends_at => '16:15', p_school_days => '{1,2,3,4,5}',
       p_school_note => 'mensa compresa', p_shoe_size => '33', p_clothing_size => '9–10', p_pajama_size => '140',
       p_teachers => '[{"name":"Maestra Bianchi","subject":"Italiano e storia","phone":"039 000 0000"}]',
       p_notes => E'Porta  la merenda\n\n\n\nil martedì '
     ) $$,
  'A changes only the notes of Sofia'
);
select results_eq(
  $$ select p.notes, p.sizes_updated_by_member_id,
            p.sizes_updated_at = current_setting('test.seed_sizes_at')::timestamptz
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values (E'Porta la merenda\n\nil martedì', 'a1000000-0000-4000-8000-000000000002'::uuid, true) $$,
  'notes saved normalised; sizes unchanged: «da Laura» and the time stay'
);

-- CA-21: a size changes.
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_birth_date => '2016-12-14', p_school_name => 'scuola Manzoni', p_school_class => '4ª B',
       p_school_starts_at => '08:15', p_school_ends_at => '16:15', p_school_days => '{1,2,3,4,5}',
       p_school_note => 'mensa compresa', p_shoe_size => '34', p_clothing_size => '9–10', p_pajama_size => '140',
       p_teachers => '[{"name":"Maestra Bianchi","subject":"Italiano e storia","phone":"039 000 0000"}]',
       p_notes => 'Porta la merenda'
     ) $$,
  'A changes the shoe size of Sofia'
);
select results_eq(
  $$ select p.shoe_size, p.notes, p.sizes_updated_by_member_id, p.sizes_updated_at = now()
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('34', 'Porta la merenda', 'a1000000-0000-4000-8000-000000000001'::uuid, true) $$,
  'a size changed: the author is the caller (Marco), the time is now'
);

select throws_ok(
  $$ update public.child_profiles set sizes_updated_by_member_id = 'a1000000-0000-4000-8000-000000000002'
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  '42501', null,
  'the app cannot choose the author of the sizes (update)'
);
select throws_ok(
  $$ insert into public.child_profiles (member_id, shoe_size, sizes_updated_by_member_id)
     values ('a1000000-0000-4000-8000-000000000004', '28', 'a1000000-0000-4000-8000-000000000002') $$,
  '42501', null,
  'the app cannot choose the author of the sizes (insert)'
);
select lives_ok(
  $$ update public.child_profiles set notes = ' Porta   la merenda ', shoe_size = '34'
     where member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'A updates the notes directly (same normalisation)'
);
select results_eq(
  $$ select p.notes, p.sizes_updated_by_member_id
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('Porta la merenda', 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'direct update: notes normalised, author unchanged'
);

-- Notes too long: nothing is written.
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_shoe_size => '35', p_teachers => '[]', p_notes => repeat('b', 301)
     ) $$,
  '23514', null,
  'notes of 301 characters: 23514'
);
select results_eq(
  $$ select p.shoe_size, p.notes, p.school_name,
            (select count(*)::integer from public.child_teachers t where t.member_id = p.member_id)
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('34', 'Porta la merenda', 'scuola Manzoni', 1) $$,
  'after the error the profile of Sofia is unchanged'
);

-- Tommaso: only notes keep the row; everything empty deletes it.
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000004', p_name => 'Tommaso', p_color => 'cobalto',
       p_birth_date => '2020-04-02', p_teachers => '[]', p_notes => 'Porta il cappello'
     ) $$,
  'A saves only the notes of Tommaso'
);
select results_eq(
  $$ select p.notes, p.shoe_size, p.sizes_updated_by_member_id, p.sizes_updated_at, p.household_id
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  $$ values ('Porta il cappello', null::text, null::uuid, null::timestamptz,
             '11111111-1111-4111-8111-111111111111'::uuid) $$,
  'notes alone keep a row, without author of the sizes'
);
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000004']::uuid[], 'lombardia') $$,
  'A sets the region of Tommaso'
);
select lives_ok(
  $$ select public.set_child_school_region(array['a1000000-0000-4000-8000-000000000004']::uuid[], null) $$,
  'A removes the region of Tommaso'
);
select is(
  (select p.notes from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004'),
  'Porta il cappello',
  'removing the region keeps the row with the notes'
);
select lives_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000004', '{1,2,3,4,5}', '08:30', '12:30', null) $$,
  'A sets the school week of Tommaso'
);
select lives_ok(
  $$ select public.save_child_school_week('a1000000-0000-4000-8000-000000000004', null, null, null, null) $$,
  'A removes the school week of Tommaso'
);
select results_eq(
  $$ select p.notes, p.school_starts_at, p.school_days::text
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  $$ values ('Porta il cappello', null::time, '{}') $$,
  'removing the school week keeps the row with the notes'
);
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000004', p_name => 'Tommaso', p_color => 'cobalto',
       p_birth_date => '2020-04-02', p_teachers => '[]', p_notes => E'  \n  '
     ) $$,
  'A empties the notes of Tommaso (only spaces and line breaks)'
);
select is_empty(
  $$ select 1 from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  'school, sizes and notes all empty: the row goes'
);

-- ---------------------------------------------------------------------------
-- Isolation: B and B2 towards Sofia, A towards Leo
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'b1000000-0000-4000-8000-000000000003', p_name => 'Leo', p_color => 'zafferano',
       p_birth_date => '2019-09-05', p_clothing_size => '5–6', p_teachers => '[]', p_notes => 'Nota di Leo'
     ) $$,
  'B2 saves sizes and notes of Leo'
);
select results_eq(
  $$ select p.notes, p.sizes_updated_by_member_id
     from public.child_profiles p where p.member_id = 'b1000000-0000-4000-8000-000000000003' $$,
  $$ values ('Nota di Leo', 'b1000000-0000-4000-8000-000000000002'::uuid) $$,
  'the author of the sizes of Leo is Paolo'
);
select is_empty(
  $$ select p.notes, p.sizes_updated_by_member_id from public.child_profiles p
     where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  'B2 does not see the notes of Sofia'
);
select is_empty(
  $$ with u as (update public.child_profiles set notes = 'Scritto da B2'
                where member_id = 'a1000000-0000-4000-8000-000000000003' returning 1)
     select * from u $$,
  'B2 changes 0 notes of Sofia'
);
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_shoe_size => '40', p_teachers => '[]', p_notes => 'Scritto da B2'
     ) $$,
  '42501', null,
  'B2 cannot save the notes of Sofia (42501)'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select p.notes from public.child_profiles p where p.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'B (administrator) does not see the notes of Casa D''Angelo'
);
select throws_ok(
  $$ insert into public.child_profiles (member_id, notes)
     values ('a1000000-0000-4000-8000-000000000004', 'Scritto da B') $$,
  '42501', null,
  'B cannot create notes for Tommaso'
);
select is_empty(
  $$ with d as (delete from public.child_profiles
                where member_id = 'a1000000-0000-4000-8000-000000000003' returning 1)
     select * from d $$,
  'B deletes 0 profiles of Casa D''Angelo'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select p.notes from public.child_profiles p where p.member_id = 'b1000000-0000-4000-8000-000000000003' $$,
  'A (administrator) does not see the notes of Leo'
);
select is_empty(
  $$ with u as (update public.child_profiles set notes = 'Scritto da A'
                where member_id = 'b1000000-0000-4000-8000-000000000003' returning 1)
     select * from u $$,
  'A changes 0 notes of Leo'
);
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'b1000000-0000-4000-8000-000000000003', p_name => 'Leo', p_color => 'zafferano',
       p_teachers => '[]', p_notes => 'Scritto da A'
     ) $$,
  '42501', null,
  'A cannot save the notes of Leo (42501)'
);

-- C: signed in, no household.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select p.notes from public.child_profiles p $$, 'C sees no notes');
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_teachers => '[]', p_notes => 'Scritto da C'
     ) $$,
  '42501', null,
  'C cannot save notes (42501)'
);

-- anon.
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select p.notes from public.child_profiles p $$, '42501', null, 'anon cannot read the notes');
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_teachers => '[]', p_notes => 'Scritto da anon'
     ) $$,
  '42501', null,
  'anon cannot save notes'
);

-- ---------------------------------------------------------------------------
-- Nothing changed by the others; the author when the adult is removed (database owner)
-- ---------------------------------------------------------------------------
reset role;
select results_eq(
  $$ select p.member_id, p.notes, p.shoe_size, p.clothing_size, p.sizes_updated_by_member_id
     from public.child_profiles p order by p.member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000003'::uuid, 'Porta la merenda', '34', '9–10',
             'a1000000-0000-4000-8000-000000000001'::uuid),
            ('b1000000-0000-4000-8000-000000000003'::uuid, 'Nota di Leo', null::text, '5–6',
             'b1000000-0000-4000-8000-000000000002'::uuid) $$,
  'Sofia and Leo are exactly what their household saved (nothing written by the others)'
);

-- Trusted roles: a size changed without an author → author unknown; an author set → kept.
update public.child_profiles set shoe_size = '35' where member_id = 'a1000000-0000-4000-8000-000000000003';
select is(
  (select p.sizes_updated_by_member_id from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003'),
  null,
  'a trusted role changes a size without the author: the author becomes unknown'
);
update public.child_profiles
set sizes_updated_by_member_id = 'a1000000-0000-4000-8000-000000000002',
    sizes_updated_at = '2026-09-15 10:00+02'
where member_id = 'a1000000-0000-4000-8000-000000000003';
select results_eq(
  $$ select p.sizes_updated_by_member_id, p.sizes_updated_at
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, '2026-09-15 10:00+02'::timestamptz) $$,
  'a trusted role sets author and time (page tests): kept'
);

-- CA-11: Laura is removed from the household.
select lives_ok(
  $$ delete from public.household_members where id = 'a1000000-0000-4000-8000-000000000002' $$,
  'Laura is removed from Casa D''Angelo'
);
select results_eq(
  $$ select p.sizes_updated_by_member_id, p.sizes_updated_at, p.shoe_size, p.notes
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values (null::uuid, '2026-09-15 10:00+02'::timestamptz, '35', 'Porta la merenda') $$,
  'the author becomes null; time, sizes and notes stay'
);

-- Removing the child deletes the notes with the profile.
delete from public.household_members where id = 'b1000000-0000-4000-8000-000000000003';
select is_empty(
  $$ select 1 from public.child_profiles p where p.member_id = 'b1000000-0000-4000-8000-000000000003' $$,
  'removing Leo deletes his notes'
);

-- ---------------------------------------------------------------------------
-- The administrative key (service_role, page test fixtures): no usage on the schema
-- private, yet it inserts and updates through the same trigger (review of PR #863, #275)
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select lives_ok(
  $$ insert into public.child_profiles (
       household_id, member_id, shoe_size, sizes_updated_at, sizes_updated_by_member_id, notes
     )
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000004', '28',
             '2026-09-15 10:00+02', 'a1000000-0000-4000-8000-000000000001', E' Nota   admin \n\n\n\nseconda ') $$,
  'service_role inserts a profile with notes and author'
);
select results_eq(
  $$ select p.notes, p.sizes_updated_by_member_id, p.sizes_updated_at
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  $$ values (E'Nota admin\n\nseconda', 'a1000000-0000-4000-8000-000000000001'::uuid,
             '2026-09-15 10:00+02'::timestamptz) $$,
  'service_role: notes normalised by the trigger, author and time kept'
);
select lives_ok(
  $$ update public.child_profiles set notes = 'Altra   nota', shoe_size = '29'
     where member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  'service_role updates notes and a size'
);
select results_eq(
  $$ select p.notes, p.shoe_size, p.sizes_updated_by_member_id, p.sizes_updated_at = now()
     from public.child_profiles p where p.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  $$ values ('Altra nota', '29', null::uuid, true) $$,
  'service_role: notes normalised; a size changed without author → author unknown, time now'
);
select lives_ok(
  $$ delete from public.child_profiles where member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  'service_role deletes the profile'
);

select * from finish();
rollback;
