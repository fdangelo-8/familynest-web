-- The tiles of Oggi of each adult (issue #514, DB-5: CA-1 – CA-7, and the today_tiles part
-- of CA-22, CA-24, CA-25): get_today_layout() and set_today_layout(), personal to the
-- member, never written directly.
-- Seed ids: A = Marco (Casa D'Angelo, admin, user aaaaaaaa…01, member a1…01), B = Giulia
-- (Casa Bianchi, admin, bbbbbbbb…01, member b1…01). Laura (a1…02) joins here with the
-- seed invitation, with a test account created as database owner.
-- No rule tested here depends on the real clock. No data about children.
begin;
create extension if not exists pgtap with schema extensions;

select plan(43);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5140000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-514-tiles@example.com', '{"full_name":"Laura Test"}', now(), now());

do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
end;
$$;

-- Laura joins Casa D'Angelo with the invitation.
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine');
reset role;

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
select has_table('public', 'today_tiles', 'today_tiles exists');
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.today_tiles'::regclass),
  'RLS is enabled on today_tiles'
);
select columns_are(
  'public', 'today_tiles',
  array['id', 'household_id', 'member_id', 'tile', 'position', 'size', 'created_at', 'updated_at'],
  'today_tiles has exactly the planned columns (no free text)'
);
select fk_ok(
  'public', 'today_tiles', array['member_id', 'household_id'],
  'public', 'household_members', array['id', 'household_id'],
  'the member of a tile is in the same household (composite foreign key)'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.set_today_layout(public.today_tile[], public.today_tile_size[])'::regprocedure)
  and (select not p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.get_today_layout()'::regprocedure),
  'set_today_layout is security definer, get_today_layout runs as the caller; both with an empty search_path'
);
select ok(
  (select p.prosrc ~ 'pg_advisory_xact_lock' from pg_proc p
    where p.oid = 'public.set_today_layout(public.today_tile[], public.today_tile_size[])'::regprocedure),
  'set_today_layout takes a lock per member (LEZIONI #192)'
);

-- ---------------------------------------------------------------------------
-- CA-7: the catalogue, exactly and in this order.
-- ---------------------------------------------------------------------------
select is(
  enum_range(null::public.today_tile)::text[],
  -- #521 (DB-11, R7): 'birthdays' added at the end, off by default; the first five unchanged.
  array['day', 'my_things', 'shopping', 'deadlines', 'pets', 'birthdays'],
  'CA-7: today_tile has exactly the values of the issue, in order'
);
select is(
  enum_range(null::public.today_tile_size)::text[],
  array['expanded', 'count_only'],
  'CA-7: today_tile_size has exactly the values of the issue, in order'
);
select is(
  enum_range(null::public.today_card)::text[],
  -- #532 (DB-22, R9): five values added at the end, the first five unchanged.
  array['morning_digest', 'welcome', 'household_empty', 'member_joined', 'overlap',
        'milestone', 'challenge_active', 'challenge_end', 'free_together', 'resolutions_january'],
  'CA-7: today_card has exactly the values of the issue, in order'
);
select is(
  enum_range(null::public.join_step)::text[],
  array['calendar', 'notifications', 'week'],
  'join_step has exactly the values of the issue, in order'
);
select ok(
  obj_description('public.today_tile'::regtype, 'pg_type') ~ 'never renamed nor removed'
  and obj_description('public.today_tile_size'::regtype, 'pg_type') ~ 'never renamed nor removed'
  and obj_description('public.today_card'::regtype, 'pg_type') ~ 'never renamed nor removed',
  'rule 3: a comment on each type says that its values are stable keys'
);

-- ---------------------------------------------------------------------------
-- CA-1: Marco never saved: the defaults, nothing written.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select l.tile::text, l.enabled, l.position, l.size::text, l.updated_at from public.get_today_layout() l $$,
  $$ values ('day', true, 1::smallint, 'expanded', null::timestamptz),
            ('my_things', true, 2::smallint, 'expanded', null::timestamptz),
            ('shopping', true, 3::smallint, 'expanded', null::timestamptz),
            ('deadlines', true, 4::smallint, 'expanded', null::timestamptz),
            ('pets', false, null::smallint, 'expanded', null::timestamptz),
            ('birthdays', false, null::smallint, 'expanded', null::timestamptz) $$,
  'CA-1: Marco gets five rows, four tiles on (1–4, expanded) and pets off'
);

reset role;
select is_empty(
  $$ select 1 from public.today_tiles t where t.member_id = 'a1000000-0000-4000-8000-000000000001' $$,
  'CA-1: reading the defaults writes nothing'
);

-- ---------------------------------------------------------------------------
-- CA-2: Marco saves {day, shopping, deadlines, my_things}.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ select public.set_today_layout('{day,shopping,deadlines,my_things}', '{expanded,expanded,count_only,expanded}') $$,
  'CA-2: Marco saves his layout'
);
select results_eq(
  $$ select l.tile::text, l.enabled, l.position, l.size::text from public.get_today_layout() l $$,
  $$ values ('day', true, 1::smallint, 'expanded'),
            ('shopping', true, 2::smallint, 'expanded'),
            ('deadlines', true, 3::smallint, 'count_only'),
            ('my_things', true, 4::smallint, 'expanded'),
            ('pets', false, null::smallint, 'expanded'),
            ('birthdays', false, null::smallint, 'expanded') $$,
  'CA-2: the tiles come in the saved order, deadlines count_only, pets off'
);
select ok(
  (select bool_and(l.updated_at is not null) and count(distinct l.updated_at) = 1 from public.get_today_layout() l),
  'rule 3: after a save every row carries the same updated_at (time of the save)'
);

-- ---------------------------------------------------------------------------
-- CA-3: Marco saves {day, pets}.
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.set_today_layout('{day,pets}', '{count_only,expanded}') $$,
  'CA-3: Marco saves only day and pets'
);
select results_eq(
  $$ select l.tile::text, l.enabled, l.position, l.size::text from public.get_today_layout() l $$,
  $$ values ('day', true, 1::smallint, 'count_only'),
            ('pets', true, 2::smallint, 'expanded'),
            ('my_things', false, null::smallint, 'expanded'),
            ('shopping', false, null::smallint, 'expanded'),
            ('deadlines', false, null::smallint, 'expanded'),
            ('birthdays', false, null::smallint, 'expanded') $$,
  'CA-3: only day and pets are on; the other three are off, in the order of the enum'
);

-- ---------------------------------------------------------------------------
-- CA-4: lists that are not valid give 22023 and keep the layout.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.set_today_layout('{shopping,day}', '{expanded,expanded}') $$,
  '22023', 'the first tile must be day', 'CA-4: a list that does not start with day'
);
select throws_ok(
  $$ select public.set_today_layout('{day,shopping,shopping}', '{expanded,expanded,expanded}') $$,
  '22023', 'a tile cannot appear twice', 'CA-4: a tile twice'
);
select throws_ok(
  $$ select public.set_today_layout('{day,day}', '{expanded,count_only}') $$,
  '22023', 'a tile cannot appear twice', 'CA-4: day twice'
);
select throws_ok(
  $$ select public.set_today_layout(array['day', null]::public.today_tile[], '{expanded,expanded}') $$,
  '22023', null, 'CA-4: a null tile'
);
select throws_ok(
  $$ select public.set_today_layout('{day,shopping}', array['expanded', null]::public.today_tile_size[]) $$,
  '22023', null, 'CA-4: a null size'
);
select throws_ok(
  $$ select public.set_today_layout('{day,shopping}', '{expanded}') $$,
  '22023', null, 'CA-4: sizes of a different length'
);
select throws_ok(
  $$ select public.set_today_layout('{}', '{}') $$,
  '22023', null, 'an empty list (day is always there)'
);
select throws_ok(
  $$ select public.set_today_layout(null, '{expanded}') $$,
  '22023', null, 'a null list of tiles'
);
select throws_ok(
  $$ select public.set_today_layout('{{day,shopping}}', '{{expanded,expanded}}') $$,
  '22023', null, 'a list with two dimensions'
);
select results_eq(
  $$ select l.tile::text, l.enabled, l.position, l.size::text from public.get_today_layout() l $$,
  $$ values ('day', true, 1::smallint, 'count_only'),
            ('pets', true, 2::smallint, 'expanded'),
            ('my_things', false, null::smallint, 'expanded'),
            ('shopping', false, null::smallint, 'expanded'),
            ('deadlines', false, null::smallint, 'expanded'),
            ('birthdays', false, null::smallint, 'expanded') $$,
  'CA-4: after every refused save the layout of before stays'
);

-- ---------------------------------------------------------------------------
-- CA-5: no direct write.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.today_tiles (household_id, member_id, tile, position, size)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', 'shopping', 3, 'expanded') $$,
  '42501', null, 'CA-5: Marco cannot insert directly'
);
select throws_ok(
  $$ update public.today_tiles set size = 'expanded' $$,
  '42501', null, 'CA-5: Marco cannot update directly'
);
select throws_ok(
  $$ delete from public.today_tiles $$,
  '42501', null, 'CA-5: Marco cannot delete directly'
);

-- ---------------------------------------------------------------------------
-- CA-6: Laura still gets the defaults; CA-24: Marco, administrator, never reads Laura.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select l.tile::text, l.enabled, l.position, l.size::text, l.updated_at from public.get_today_layout() l $$,
  $$ values ('day', true, 1::smallint, 'expanded', null::timestamptz),
            ('my_things', true, 2::smallint, 'expanded', null::timestamptz),
            ('shopping', true, 3::smallint, 'expanded', null::timestamptz),
            ('deadlines', true, 4::smallint, 'expanded', null::timestamptz),
            ('pets', false, null::smallint, 'expanded', null::timestamptz),
            ('birthdays', false, null::smallint, 'expanded', null::timestamptz) $$,
  'CA-6: Laura still gets the defaults after Marco saved'
);
select is_empty(
  $$ select 1 from public.today_tiles $$,
  'CA-24: Laura reads no row of Marco'
);
select lives_ok(
  $$ select public.set_today_layout('{day,deadlines}', '{expanded,count_only}') $$,
  'Laura saves her own layout'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select is_empty(
  $$ select 1 from public.today_tiles t where t.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-24: Marco, administrator, reads 0 rows of Laura'
);
select results_eq(
  $$ select l.tile::text from public.get_today_layout() l where l.enabled $$,
  $$ values ('day'), ('pets') $$,
  'the save of Laura does not change the layout of Marco'
);

-- ---------------------------------------------------------------------------
-- CA-22: the adult of household B reads nothing of A.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select is_empty(
  $$ select 1 from public.today_tiles $$,
  'CA-22: Giulia reads no row of today_tiles of Casa D''Angelo'
);
select results_eq(
  $$ select l.tile::text, l.enabled from public.get_today_layout() l $$,
  $$ values ('day', true), ('my_things', true), ('shopping', true), ('deadlines', true), ('pets', false),
            ('birthdays', false) $$,
  'CA-22: get_today_layout gives Giulia her own defaults, nothing of A'
);

-- A signed-in user without household gets no row and cannot save.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.get_today_layout() $$, 'a user without household gets no layout');
select throws_ok(
  $$ select public.set_today_layout('{day}', '{expanded}') $$,
  '42501', null, 'a user without household cannot save a layout'
);

-- ---------------------------------------------------------------------------
-- CA-25: anon.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok($$ select 1 from public.today_tiles $$, '42501', null, 'CA-25: anon cannot read today_tiles');
select throws_ok($$ select * from public.get_today_layout() $$, '42501', null, 'CA-25: anon cannot call get_today_layout');
select throws_ok(
  $$ select public.set_today_layout('{day}', '{expanded}') $$,
  '42501', null, 'CA-25: anon cannot call set_today_layout'
);

reset role;

select * from finish();
rollback;
