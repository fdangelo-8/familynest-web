-- The background of Oggi as a personal preference (issue #533, DB-23, for B23 #400): CA-1 –
-- CA-15 and CA-17 (CA-6 is in 00_schema.test.sql, CA-16 is the CI).
-- Seed ids: Marco (Casa D'Angelo, admin, aaaaaaaa…01), Giulia (Casa Bianchi, admin,
-- bbbbbbbb…01), Paolo (Casa Bianchi, not admin, bbbbbbbb…02). Users of this test
-- (d5230000-…): 01 a new account (CA-5), 02 an account that is deleted (CA-17).
-- now() is the time of the test transaction: the seed wrote updated_at earlier.
begin;
create extension if not exists pgtap with schema extensions;

select plan(43);

-- ---------------------------------------------------------------------------
-- CA-4 first, before any write of this test: the seed profiles have the defaults
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select 1 from public.profiles p where p.today_background <> 'house' or p.today_background_tint <> 'sage' $$,
  'CA-4: every seed profile has «La casa» and «Salvia»'
);
select is(
  (select count(*)::int from public.profiles p
   where p.id in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
                  'bbbbbbbb-0000-4000-8000-000000000002')),
  3,
  'CA-4: the three seed profiles of the criteria exist'
);

-- ---------------------------------------------------------------------------
-- CA-1, CA-2, CA-3: types and columns
-- ---------------------------------------------------------------------------
select enum_has_labels(
  'public', 'today_background', array['house', 'sea', 'city', 'plain', 'photo'],
  'CA-1: today_background is exactly house, sea, city, plain, photo, in this order'
);
select enum_has_labels(
  'public', 'today_background_tint', array['sage', 'sky', 'sand', 'lavender', 'grey'],
  'CA-2: today_background_tint is exactly sage, sky, sand, lavender, grey, in this order'
);
select col_type_is('public', 'profiles', 'today_background', 'today_background', 'CA-3: today_background is a today_background');
select col_not_null('public', 'profiles', 'today_background', 'CA-3: today_background is required');
select col_default_is('public', 'profiles', 'today_background', 'house', 'CA-3: today_background is «La casa» by default');
select col_type_is('public', 'profiles', 'today_background_tint', 'today_background_tint', 'CA-3: today_background_tint is a today_background_tint');
select col_not_null('public', 'profiles', 'today_background_tint', 'CA-3: today_background_tint is required');
select col_default_is('public', 'profiles', 'today_background_tint', 'sage', 'CA-3: today_background_tint is «Salvia» by default');

-- ---------------------------------------------------------------------------
-- CA-15: privileges and comments
-- ---------------------------------------------------------------------------
select ok(
  has_column_privilege('authenticated', 'public.profiles', 'today_background', 'update')
  and has_column_privilege('authenticated', 'public.profiles', 'today_background_tint', 'update'),
  'CA-15: authenticated may update today_background and today_background_tint'
);
select ok(
  not has_table_privilege('authenticated', 'public.profiles', 'insert')
  and not has_table_privilege('authenticated', 'public.profiles', 'delete'),
  'CA-15: authenticated has no insert and no delete on profiles'
);
select ok(
  not has_column_privilege('anon', 'public.profiles', 'today_background', 'update')
  and not has_column_privilege('anon', 'public.profiles', 'today_background_tint', 'update'),
  'CA-15: anon may not update the two columns'
);
select ok(
  coalesce(obj_description('public.today_background'::regtype, 'pg_type'), '') <> ''
  and coalesce(obj_description('public.today_background_tint'::regtype, 'pg_type'), '') <> '',
  'CA-15: the two types have the comment of the stable keys'
);

-- ---------------------------------------------------------------------------
-- CA-5: a new account has the defaults from its first day
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'd5230000-0000-4000-8000-000000000001', 'authenticated',
   'authenticated', 'sfondo-nuovo@example.com', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'd5230000-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'sfondo-cancellato@example.com', '{}', now(), now());

select results_eq(
  $$ select p.today_background::text, p.today_background_tint::text from public.profiles p
     where p.id = 'd5230000-0000-4000-8000-000000000001' $$,
  $$ values ('house', 'sage') $$,
  'CA-5: a new account has «La casa» and «Salvia»'
);

-- ---------------------------------------------------------------------------
-- CA-7 – CA-11: Marco writes his own background
-- ---------------------------------------------------------------------------
select ok(
  (select p.updated_at < now() from public.profiles p where p.id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'the seed wrote Marco''s updated_at before this test'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

-- CA-7
select lives_ok(
  $$ update public.profiles set today_background = 'city' where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'CA-7: Marco chooses «La città»'
);
select results_eq(
  $$ select p.today_background::text, p.today_background_tint::text, p.updated_at = now()
     from public.profiles p where p.id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  $$ values ('city', 'sage', true) $$,
  'CA-7: Marco has city, the tint is still sage and updated_at changed'
);

-- CA-10 (Marco has city)
select throws_ok(
  $$ update public.profiles set today_background = 'forest' where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  '22P02', null, 'CA-10: a background outside the five is refused (22P02)'
);
select throws_ok(
  $$ update public.profiles set today_background_tint = 'yellow' where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  '22P02', null, 'CA-10: a tint outside the five is refused (22P02)'
);
select results_eq(
  $$ select p.today_background::text, p.today_background_tint::text
     from public.profiles p where p.id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  $$ values ('city', 'sage') $$,
  'CA-10: after the refused writes Marco still has city'
);

-- CA-11
select throws_ok(
  $$ update public.profiles set today_background = null where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  '23502', null, 'CA-11: a null background is refused (23502)'
);
select throws_ok(
  $$ update public.profiles set today_background_tint = null where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  '23502', null, 'CA-11: a null tint is refused (23502)'
);
select results_eq(
  $$ select p.today_background::text, p.today_background_tint::text
     from public.profiles p where p.id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  $$ values ('city', 'sage') $$,
  'CA-11: after the refused writes Marco keeps the values he had'
);

-- CA-8
select lives_ok(
  $$ update public.profiles set today_background = 'plain', today_background_tint = 'lavender'
     where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'CA-8: Marco chooses «Semplice» and «Lavanda» in one update'
);
select results_eq(
  $$ select p.today_background::text, p.today_background_tint::text
     from public.profiles p where p.id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  $$ values ('plain', 'lavender') $$,
  'CA-8: Marco has plain and lavender'
);

-- CA-9
update public.profiles set today_background = 'photo' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select results_eq(
  $$ select p.today_background::text, p.today_background_tint::text
     from public.profiles p where p.id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  $$ values ('photo', 'lavender') $$,
  'CA-9: with «Una vostra foto» the tint stays lavender'
);
update public.profiles set today_background = 'plain' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select results_eq(
  $$ select p.today_background::text, p.today_background_tint::text
     from public.profiles p where p.id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  $$ values ('plain', 'lavender') $$,
  'CA-9: back to «Semplice», Marco finds Lavanda again'
);

-- Marco back to city for CA-13.
update public.profiles set today_background = 'city' where id = 'aaaaaaaa-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- CA-12: same household, both directions (Giulia admin, Paolo not admin)
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
update public.profiles set today_background = 'sea' where id = 'bbbbbbbb-0000-4000-8000-000000000001';

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select p.today_background from public.profiles p where p.id = 'bbbbbbbb-0000-4000-8000-000000000001' $$,
  'CA-12: Paolo does not read Giulia''s profile (0 rows)'
);
select is_empty(
  $$ update public.profiles set today_background = 'city' where id = 'bbbbbbbb-0000-4000-8000-000000000001' returning id $$,
  'CA-12: Paolo cannot change Giulia''s background (0 rows)'
);
select is_empty(
  $$ update public.profiles set today_background_tint = 'grey' where id = 'bbbbbbbb-0000-4000-8000-000000000001' returning id $$,
  'CA-12: Paolo cannot change Giulia''s tint (0 rows)'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select p.today_background from public.profiles p where p.id = 'bbbbbbbb-0000-4000-8000-000000000002' $$,
  'CA-12: Giulia (admin) does not read Paolo''s profile (0 rows)'
);
select is_empty(
  $$ update public.profiles set today_background = 'city' where id = 'bbbbbbbb-0000-4000-8000-000000000002' returning id $$,
  'CA-12: Giulia (admin) cannot change Paolo''s background (0 rows)'
);
select results_eq(
  $$ select p.today_background::text, p.today_background_tint::text from public.profiles p $$,
  $$ values ('sea', 'sage') $$,
  'CA-12: Giulia reads only her own profile, still sea'
);

-- ---------------------------------------------------------------------------
-- CA-13: other household, both directions
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select p.today_background from public.profiles p where p.id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'CA-13: Giulia does not read Marco''s profile (0 rows)'
);
select is_empty(
  $$ update public.profiles set today_background = 'sea' where id = 'aaaaaaaa-0000-4000-8000-000000000001' returning id $$,
  'CA-13: Giulia cannot change Marco''s background (0 rows)'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ update public.profiles set today_background = 'house' where id = 'bbbbbbbb-0000-4000-8000-000000000001' returning id $$,
  'CA-13: Marco cannot change Giulia''s background (0 rows)'
);
select results_eq(
  $$ select p.id, p.today_background::text from public.profiles p $$,
  $$ values ('aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'city') $$,
  'CA-13: Marco reads only his own profile, still city'
);

-- ---------------------------------------------------------------------------
-- CA-14: anon
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is_empty($$ select 1 from public.profiles $$, 'CA-14: anon reads 0 profiles');
select throws_ok(
  $$ update public.profiles set today_background = 'sea' $$, '42501', null,
  'CA-14: anon cannot change a background (42501)'
);

reset role;

-- After every attempt: the values seen by the database.
select results_eq(
  $$ select p.id, p.today_background::text, p.today_background_tint::text from public.profiles p
     where p.id in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
                    'bbbbbbbb-0000-4000-8000-000000000002')
     order by p.id $$,
  $$ values ('aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'city', 'lavender'),
            ('bbbbbbbb-0000-4000-8000-000000000001'::uuid, 'sea', 'sage'),
            ('bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'house', 'sage') $$,
  'CA-12, CA-13, CA-14: Marco city, Giulia sea, Paolo house: nobody changed another'
);

-- ---------------------------------------------------------------------------
-- CA-17: the background goes with the account
-- ---------------------------------------------------------------------------
update public.profiles set today_background = 'sea' where id = 'd5230000-0000-4000-8000-000000000002';
select is(
  (select p.today_background::text from public.profiles p where p.id = 'd5230000-0000-4000-8000-000000000002'),
  'sea',
  'CA-17: the test account has «Il mare»'
);
delete from auth.users where id = 'd5230000-0000-4000-8000-000000000002';
select is_empty(
  $$ select 1 from public.profiles p where p.id = 'd5230000-0000-4000-8000-000000000002' $$,
  'CA-17: after the deletion of the account no profile row is left'
);

select * from finish();
rollback;
