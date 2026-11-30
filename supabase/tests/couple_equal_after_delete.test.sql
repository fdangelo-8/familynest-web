-- Decision A of Francesco (comment on #617, 30/11): when a household becomes «in coppia»
-- (private.household_is_couple: exactly two members, both adults with an account) because a
-- member goes, both adults organise, by themselves.
-- Seed: A = Marco (Casa D'Angelo), B = Giulia, Paolo, Anna (Casa Bianchi). Neither changes.
-- Created here, as database owner, before any session (users 66400000-…):
--   H1 «Tre adulti»      Dario organises, Elsa and Fabio do not: Fabio leaves;
--   H2 «Con figlio»      Gina organises, Ivan does not, a child: Gina removes the child;
--   H3 «Con animale»     Lia organises, Max does not, a pet: Lia removes the pet;
--   H4 «Con invitata»    Nora organises, Otto does not, Pia invited: Nora removes Pia;
--   H5 «Togli»           Rita organises, Saul and Tito do not: Rita removes Tito;
--   H6 «Account»         Ugo organises, Vera and Walter do not: Walter deletes his account;
--   H7 «Non coppia»      Zeno organises, Alba does not, Bruno without account, a child: the
--                        child goes, Bruno stays, so it is not a couple;
--   H8 «Organizzatore»   Carla organises, Dino and Ezio do not: Carla leaves;
--   H9 «Da solo»         Fede alone with a child: Fede leaves, the household goes.
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(32);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('66400000-0000-4000-8000-0000000000' || u.n)::uuid,
       'authenticated', 'authenticated', 'utente-664-' || u.n || '@example.com', '{}'::jsonb, now(), now()
from (values ('11'), ('12'), ('13'), ('21'), ('22'), ('31'), ('32'), ('41'), ('42'), ('51'), ('52'), ('53'),
             ('61'), ('62'), ('63'), ('71'), ('72'), ('81'), ('82'), ('83'), ('91')) as u (n);

insert into public.households (id, name, household_type)
select ('66410000-0000-4000-8000-00000000000' || h.n)::uuid, h.name, 'family_with_children'
from (values ('1', 'Tre adulti'), ('2', 'Con figlio'), ('3', 'Con animale'), ('4', 'Con invitata'),
             ('5', 'Togli'), ('6', 'Account'), ('7', 'Non coppia'), ('8', 'Organizzatore'),
             ('9', 'Da solo')) as h (n, name);

insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at, created_at)
select ('66420000-0000-4000-8000-000000000' || x.m)::uuid, ('66410000-0000-4000-8000-00000000000' || x.h)::uuid,
       x.kind::public.member_kind, x.name, x.color::public.member_color,
       case when x.u is null then null else ('66400000-0000-4000-8000-0000000000' || x.u)::uuid end,
       x.is_admin,
       case when x.u is null then null else now() - x.age end,
       now() - x.age
from (values
  ('101', '1', 'adult', 'Dario', 'pomodoro', '11', true, interval '9 days'),
  ('102', '1', 'adult', 'Elsa', 'glicine', '12', false, interval '8 days'),
  ('103', '1', 'adult', 'Fabio', 'salvia', '13', false, interval '7 days'),
  ('201', '2', 'adult', 'Gina', 'pomodoro', '21', true, interval '9 days'),
  ('202', '2', 'adult', 'Ivan', 'glicine', '22', false, interval '8 days'),
  ('203', '2', 'child', 'Bimba', 'salvia', null, false, interval '7 days'),
  ('301', '3', 'adult', 'Lia', 'pomodoro', '31', true, interval '9 days'),
  ('302', '3', 'adult', 'Max', 'glicine', '32', false, interval '8 days'),
  ('303', '3', 'pet', 'Fido', 'salvia', null, false, interval '7 days'),
  ('401', '4', 'adult', 'Nora', 'pomodoro', '41', true, interval '9 days'),
  ('402', '4', 'adult', 'Otto', 'glicine', '42', false, interval '8 days'),
  ('403', '4', 'adult', 'Pia', 'salvia', null, false, interval '7 days'),
  ('501', '5', 'adult', 'Rita', 'pomodoro', '51', true, interval '9 days'),
  ('502', '5', 'adult', 'Saul', 'glicine', '52', false, interval '8 days'),
  ('503', '5', 'adult', 'Tito', 'salvia', '53', false, interval '7 days'),
  ('601', '6', 'adult', 'Ugo', 'pomodoro', '61', true, interval '9 days'),
  ('602', '6', 'adult', 'Vera', 'glicine', '62', false, interval '8 days'),
  ('603', '6', 'adult', 'Walter', 'salvia', '63', false, interval '7 days'),
  ('701', '7', 'adult', 'Zeno', 'pomodoro', '71', true, interval '9 days'),
  ('702', '7', 'adult', 'Alba', 'glicine', '72', false, interval '8 days'),
  ('703', '7', 'adult', 'Bruno', 'salvia', null, false, interval '7 days'),
  ('704', '7', 'child', 'Bimbo', 'cobalto', null, false, interval '6 days'),
  ('801', '8', 'adult', 'Carla', 'pomodoro', '81', true, interval '9 days'),
  ('802', '8', 'adult', 'Dino', 'glicine', '82', false, interval '8 days'),
  ('803', '8', 'adult', 'Ezio', 'salvia', '83', false, interval '7 days'),
  ('901', '9', 'adult', 'Fede', 'pomodoro', '91', true, interval '9 days'),
  ('902', '9', 'child', 'Piccolo', 'glicine', null, false, interval '8 days')
) as x (m, h, kind, name, color, u, is_admin, age);

insert into public.invitations (household_id, member_id, invited_by_member_id, token)
values ('66410000-0000-4000-8000-000000000004', '66420000-0000-4000-8000-000000000403',
        '66420000-0000-4000-8000-000000000401', md5('664-pia') || md5('664-pia-2'));

-- ---------------------------------------------------------------------------
-- The trigger and its functions.
-- ---------------------------------------------------------------------------
select ok(
  exists (
    select 1 from pg_trigger t
    where t.tgrelid = 'public.household_members'::regclass
      and t.tgname = 'household_members_couple_after_delete'
      and t.tgfoid = 'private.household_members_couple_after_delete()'::regprocedure
      and not t.tgisinternal
      and t.tgtype = (1 | 8)  -- row, delete, after
  ),
  'an AFTER DELETE row trigger on household_members makes a couple equal'
);
select ok(
  'household_members_after_delete' < 'household_members_couple_after_delete',
  'it fires after household_members_after_delete (alphabetical order of the after triggers)'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.household_members_couple_after_delete()'::regprocedure)
  and (select not p.prosecdef and p.proconfig @> array['search_path=""']
       from pg_proc p where p.oid = 'private.household_make_couple_equal(uuid)'::regprocedure),
  'the trigger function is security definer, the helper security invoker, both with an empty search_path'
);
select ok(
  not has_function_privilege('anon', 'private.household_members_couple_after_delete()', 'execute')
  and not has_function_privilege('authenticated', 'private.household_members_couple_after_delete()', 'execute')
  and not has_function_privilege('service_role', 'private.household_members_couple_after_delete()', 'execute')
  and not has_function_privilege('public', 'private.household_members_couple_after_delete()', 'execute')
  and not has_function_privilege('anon', 'private.household_make_couple_equal(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.household_make_couple_equal(uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.household_make_couple_equal(uuid)', 'execute')
  and not has_function_privilege('public', 'private.household_make_couple_equal(uuid)', 'execute'),
  'no API role can execute the new functions'
);

-- ---------------------------------------------------------------------------
-- H1: three adults, the third one leaves («Esci dalla casa»): both organise.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000013","role":"authenticated"}';
select isnt_empty(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000103' returning m.id $$,
  'H1: Fabio leaves «Tre adulti»'
);
reset role;
select results_eq(
  $$ select m.name, m.is_admin from public.household_members m
     where m.household_id = '66410000-0000-4000-8000-000000000001' order by m.created_at $$,
  $$ values ('Dario', true), ('Elsa', true) $$,
  'H1: three members, one leaves, both who stay organise'
);
-- The rules «in coppia» of #652 now protect the two.
set local role authenticated;
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000012","role":"authenticated"}';
select throws_ok(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000101' $$,
  '42501', null, 'H1: now Elsa cannot remove Dario (#652)'
);
select throws_ok(
  $$ update public.household_members m set is_admin = false where m.id = '66420000-0000-4000-8000-000000000101' $$,
  '42501', null, 'H1: nor take his role away (#652)'
);

-- ---------------------------------------------------------------------------
-- H2, H3, H4: a child, a pet, an adult without account (invited) removed: both organise.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000021","role":"authenticated"}';
select isnt_empty(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000203' returning m.id $$,
  'H2: Gina removes the child'
);
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000031","role":"authenticated"}';
select isnt_empty(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000303' returning m.id $$,
  'H3: Lia removes the pet'
);
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000041","role":"authenticated"}';
select isnt_empty(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000403' returning m.id $$,
  'H4: Nora removes Pia, invited and without account'
);
reset role;
select results_eq(
  $$ select m.name, m.is_admin from public.household_members m
     where m.household_id in ('66410000-0000-4000-8000-000000000002', '66410000-0000-4000-8000-000000000003',
                              '66410000-0000-4000-8000-000000000004')
     order by m.household_id, m.created_at $$,
  $$ values ('Gina', true), ('Ivan', true), ('Lia', true), ('Max', true), ('Nora', true), ('Otto', true) $$,
  'H2, H3, H4: without the child, the pet or the invitee, both adults organise'
);
select is_empty(
  $$ select 1 from public.invitations i where i.member_id = '66420000-0000-4000-8000-000000000403' $$,
  'H4: the invitation of Pia went with her'
);

-- ---------------------------------------------------------------------------
-- H5: the third adult is removed («Togli», allowed: not a couple yet): both organise.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000051","role":"authenticated"}';
select isnt_empty(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000503' returning m.id $$,
  'H5: Rita removes Tito'
);
reset role;
select results_eq(
  $$ select m.name, m.is_admin from public.household_members m
     where m.household_id = '66410000-0000-4000-8000-000000000005' order by m.created_at $$,
  $$ values ('Rita', true), ('Saul', true) $$,
  'H5: Rita and Saul both organise'
);

-- ---------------------------------------------------------------------------
-- H6: the third adult deletes the account (delete_own_account): both organise.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000063","role":"authenticated"}';
select lives_ok(
  $$ select public.delete_own_account(false) $$,
  'H6: Walter deletes his account'
);
reset role;
select results_eq(
  $$ select m.name, m.is_admin from public.household_members m
     where m.household_id = '66410000-0000-4000-8000-000000000006' order by m.created_at $$,
  $$ values ('Ugo', true), ('Vera', true) $$,
  'H6: Ugo and Vera both organise'
);

-- ---------------------------------------------------------------------------
-- H7: not a couple after the removal (an adult without account stays): nothing changes.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000071","role":"authenticated"}';
select isnt_empty(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000704' returning m.id $$,
  'H7: Zeno removes the child'
);
reset role;
select results_eq(
  $$ select m.name, m.is_admin from public.household_members m
     where m.household_id = '66410000-0000-4000-8000-000000000007' order by m.created_at $$,
  $$ values ('Zeno', true), ('Alba', false), ('Bruno', false) $$,
  'H7: with Bruno (no account) it is not a couple: Alba still does not organise'
);

-- ---------------------------------------------------------------------------
-- H8: the one who organises leaves: the heir takes over, then both organise.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000081","role":"authenticated"}';
select isnt_empty(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000801' returning m.id $$,
  'H8: Carla, who organises, leaves'
);
reset role;
select results_eq(
  $$ select m.name, m.is_admin from public.household_members m
     where m.household_id = '66410000-0000-4000-8000-000000000008' order by m.created_at $$,
  $$ values ('Dino', true), ('Ezio', true) $$,
  'H8: Dino (the heir) and Ezio both organise'
);

-- ---------------------------------------------------------------------------
-- H9: the last adult with an account leaves: the household goes, no error.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"66400000-0000-4000-8000-000000000091","role":"authenticated"}';
select lives_ok(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000901' $$,
  'H9: Fede leaves «Da solo»'
);
reset role;
select is_empty(
  $$ select 1 from public.households h where h.id = '66410000-0000-4000-8000-000000000009' $$,
  'H9: the household is deleted with its child, as before'
);

-- ---------------------------------------------------------------------------
-- Isolation: other households never change; another household removes nothing.
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select m.household_id, m.name, m.is_admin from public.household_members m
     where m.household_id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')
       and m.kind = 'adult'
     order by m.id $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid, 'Marco', true),
            ('11111111-1111-4111-8111-111111111111'::uuid, 'Laura', false),
            ('22222222-2222-4222-8222-222222222222'::uuid, 'Giulia', true),
            ('22222222-2222-4222-8222-222222222222'::uuid, 'Paolo', false),
            ('22222222-2222-4222-8222-222222222222'::uuid, 'Anna', false) $$,
  'the households of the seed do not change'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000702' returning m.id $$,
  'Marco (Casa D''Angelo) removes 0 rows of «Non coppia»'
);
select is_empty(
  $$ update public.household_members m set is_admin = true where m.id = '66420000-0000-4000-8000-000000000702'
     returning m.id $$,
  'Marco gives no role in «Non coppia»'
);
select is_empty(
  $$ select 1 from public.household_members m where m.household_id = '66410000-0000-4000-8000-000000000001' $$,
  'Marco reads 0 members of «Tre adulti»'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ delete from public.household_members m where m.id = 'a1000000-0000-4000-8000-000000000002' returning m.id $$,
  'Giulia (Casa Bianchi) removes 0 rows of Casa D''Angelo'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is_empty($$ select 1 from public.household_members $$, 'anon reads 0 members');
select throws_ok(
  $$ delete from public.household_members m where m.id = '66420000-0000-4000-8000-000000000702' $$,
  '42501', null, 'anon cannot remove a member'
);
reset role;
select results_eq(
  $$ select m.name, m.is_admin from public.household_members m
     where m.household_id = '66410000-0000-4000-8000-000000000007' order by m.created_at $$,
  $$ values ('Zeno', true), ('Alba', false), ('Bruno', false) $$,
  '«Non coppia» did not change'
);

-- ---------------------------------------------------------------------------
-- The data migration couples_become_equal_again: a couple left with one organiser before
-- the trigger existed (H10, written here as owner) becomes equal; nothing else changes.
-- The statements are the ones recorded for the migration itself.
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('66400000-0000-4000-8000-0000000000' || u.n)::uuid,
       'authenticated', 'authenticated', 'utente-664-' || u.n || '@example.com', '{}'::jsonb, now(), now()
from (values ('b1'), ('b2')) as u (n);
insert into public.households (id, name, household_type)
values ('66410000-0000-4000-8000-00000000000b', 'Vecchia coppia', 'family_with_children');
insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at, created_at)
values
  ('66420000-0000-4000-8000-000000000b01', '66410000-0000-4000-8000-00000000000b', 'adult', 'Gaia', 'pomodoro',
   '66400000-0000-4000-8000-0000000000b1', true, now() - interval '9 days', now() - interval '9 days'),
  ('66420000-0000-4000-8000-000000000b02', '66410000-0000-4000-8000-00000000000b', 'adult', 'Leo', 'glicine',
   '66400000-0000-4000-8000-0000000000b2', false, now() - interval '8 days', now() - interval '8 days');
do $$
declare
  v_statement text;
begin
  foreach v_statement in array (
    select s.statements from supabase_migrations.schema_migrations s where s.version = '20261130001322'
  ) loop
    execute v_statement;
  end loop;
end;
$$;
select results_eq(
  $$ select m.name, m.is_admin from public.household_members m
     where m.household_id in ('66410000-0000-4000-8000-00000000000b', '66410000-0000-4000-8000-000000000007')
       and m.kind = 'adult'
     order by m.household_id desc, m.created_at $$,
  $$ values ('Gaia', true), ('Leo', true), ('Zeno', true), ('Alba', false), ('Bruno', false) $$,
  'couples_become_equal_again: «Vecchia coppia» becomes equal, «Non coppia» does not change'
);

select * from finish();
rollback;
