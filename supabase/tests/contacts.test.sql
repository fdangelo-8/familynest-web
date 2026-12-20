-- contacts and the view child_teachers (issue #529, DB-19 «Contatti», for page B19 #385):
-- schema and privileges, the five categories and no health category, the teachers copied
-- from the old table with the same rows (CA-10), the profile reading them as before (CA-11),
-- reading and writing by every adult of the household (administrator or not), isolation in
-- both directions also with the administrator of the other household, a signed-in user
-- without household, anon, fields the app never writes, validations and normalisation, the
-- limits (200 contacts per household, 5 teachers per child), save_child_profile() keeping
-- the rows of the teachers, a teacher changed from the contacts page, the administrative key
-- and the cascades (child removed, account deleted, household deleted).
-- Seed ids: A = Marco (Casa D'Angelo, admin, only adult with an account), B = Giulia (Casa
-- Bianchi, admin), B2 = Paolo (Casa Bianchi, not admin), C = Chiara (no household).
-- Members: Casa D'Angelo Marco a1…01, Laura a1…02 (adult without account), Sofia a1…03 and
-- Tommaso a1…04 (children), Biscotto a1…05 (pet); Casa Bianchi Giulia b1…01, Paolo b1…02,
-- Leo b1…03 (child).
-- Seed: Sofia has one teacher, Maestra Bianchi a7…01 (written through the view); nobody has
-- any other contact. Names, numbers and mails below are invented; no health data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(167);

-- ---------------------------------------------------------------------------
-- 1. Schema
-- ---------------------------------------------------------------------------
select has_table('public', 'contacts', 'contacts exists');
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.contacts'::regclass),
  'RLS enabled on contacts'
);
select is(
  enum_range(null::public.contact_category)::text[],
  array['school_sports', 'home', 'family_friends', 'car_paperwork', 'other'],
  'CA-20: exactly the five categories, no health category'
);
select columns_are(
  'public', 'contacts',
  array[
    'id', 'household_id', 'name', 'category', 'role', 'phone', 'email', 'for_member_id', 'for_member_kind',
    'teacher_order', 'note', 'created_by_member_id', 'created_at', 'updated_at'
  ],
  'contacts has exactly the planned columns (no address, no health data)'
);
select is_empty(
  $$ select c.column_name
     from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name = 'contacts'
       and c.column_name ~* '(address|indirizz|street|city|health|medic|pediatr|allerg|vacc|fiscal|photo|birth)' $$,
  'no column about addresses, health, fiscal data, photos or birth dates'
);
select has_view('public', 'child_teachers', 'child_teachers is a view');
select ok(
  (select coalesce(c.reloptions @> array['security_invoker=true'], false)
   from pg_class c where c.oid = 'public.child_teachers'::regclass),
  'child_teachers is security_invoker (the RLS of contacts applies to the caller)'
);
select columns_are(
  'public', 'child_teachers',
  array['id', 'household_id', 'member_id', 'member_kind', 'sort_order', 'name', 'subject', 'phone', 'created_at', 'updated_at'],
  'child_teachers keeps the columns of the old table'
);
select fk_ok(
  'public', 'contacts', 'household_id', 'public', 'households', 'id',
  'contacts.household_id references households'
);
select fk_ok(
  'public', 'contacts', array['for_member_id', 'household_id', 'for_member_kind'],
  'public', 'household_members', array['id', 'household_id', 'kind'],
  '«Per chi» is a child of the same household'
);
select fk_ok(
  'public', 'contacts', array['created_by_member_id', 'household_id'],
  'public', 'household_members', array['id', 'household_id'],
  'the author is a member of the same household'
);
select col_is_unique('public', 'contacts', array['for_member_id', 'teacher_order'], 'one teacher per place of a child');
select has_index('public', 'contacts', 'contacts_household_id_category_idx', 'index on household and category');
select has_index('public', 'contacts', 'contacts_created_by_member_id_idx', 'index on the author');
-- Every foreign key has an index with its first column as leading column.
select is_empty(
  $$ select k.conname
     from pg_constraint k
     where k.conrelid = 'public.contacts'::regclass
       and k.contype = 'f'
       and not exists (
         select 1 from pg_index i
         where i.indrelid = k.conrelid and i.indkey[0] = k.conkey[1]
       ) $$,
  'every foreign key of contacts is indexed'
);
select ok(
  not exists (
    select 1 from pg_publication_tables p
    where p.schemaname = 'public' and p.tablename in ('contacts', 'child_teachers')
  ),
  'contacts are not sent in real time'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'private.contacts_before_write()'::regprocedure,
     'private.household_members_delete_teachers()'::regprocedure,
     'private.write_child_teacher(text, uuid, uuid, smallint, text, text, text)'::regprocedure
   )),
  'the trigger functions of contacts are security definer with an empty search_path'
);
select ok(
  (select bool_and(not p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'private.child_teachers_write()'::regprocedure,
     'public.save_child_profile(uuid, text, public.member_color, jsonb, date, text, text, time, time, smallint[], text, text, text, text, text)'::regprocedure
   )),
  'the trigger of the view and save_child_profile run as the caller, with an empty search_path'
);
-- No other function (wish list, invitation preview, search, notifications, helpers) reads
-- the contacts.
select is_empty(
  $$ select n.nspname || '.' || p.proname
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private')
       and p.prosrc ~ 'public\.contacts\M'
       and (n.nspname, p.proname) not in (
         ('private', 'contacts_before_write'), ('private', 'household_members_delete_teachers'),
         ('private', 'write_child_teacher'), ('private', 'child_teachers_write'),
         ('private', 'copy_child_teachers_into_contacts')
       ) $$,
  'no other function reads the contacts'
);

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
select ok(
  not has_table_privilege('anon', 'public.contacts', 'select, insert, update, delete')
  and not has_any_column_privilege('anon', 'public.contacts', 'select, insert, update')
  and not has_table_privilege('anon', 'public.child_teachers', 'select, insert, update, delete')
  and not has_any_column_privilege('anon', 'public.child_teachers', 'select, insert, update'),
  'anon has no privilege on contacts and on the view'
);
select ok(
  has_table_privilege('authenticated', 'public.contacts', 'select')
  and has_table_privilege('authenticated', 'public.contacts', 'delete')
  and has_column_privilege('authenticated', 'public.contacts', 'name', 'insert')
  and has_column_privilege('authenticated', 'public.contacts', 'category', 'insert')
  and has_column_privilege('authenticated', 'public.contacts', 'role', 'insert')
  and has_column_privilege('authenticated', 'public.contacts', 'phone', 'insert')
  and has_column_privilege('authenticated', 'public.contacts', 'email', 'insert')
  and has_column_privilege('authenticated', 'public.contacts', 'for_member_id', 'insert')
  and has_column_privilege('authenticated', 'public.contacts', 'note', 'insert')
  and has_column_privilege('authenticated', 'public.contacts', 'note', 'update')
  and has_column_privilege('authenticated', 'public.contacts', 'for_member_id', 'update'),
  'the app reads, deletes, and writes the content of a contact'
);
select ok(
  not has_column_privilege('authenticated', 'public.contacts', 'id', 'insert')
  and not has_column_privilege('authenticated', 'public.contacts', 'household_id', 'insert')
  and not has_column_privilege('authenticated', 'public.contacts', 'for_member_kind', 'insert')
  and not has_column_privilege('authenticated', 'public.contacts', 'teacher_order', 'insert')
  and not has_column_privilege('authenticated', 'public.contacts', 'created_by_member_id', 'insert')
  and not has_column_privilege('authenticated', 'public.contacts', 'created_at', 'insert')
  and not has_column_privilege('authenticated', 'public.contacts', 'id', 'update')
  and not has_column_privilege('authenticated', 'public.contacts', 'household_id', 'update')
  and not has_column_privilege('authenticated', 'public.contacts', 'teacher_order', 'update')
  and not has_column_privilege('authenticated', 'public.contacts', 'created_by_member_id', 'update')
  and not has_column_privilege('authenticated', 'public.contacts', 'updated_at', 'update'),
  'the app never writes id, household, kind, place of a teacher, author or times (LEZIONI: no insert on id)'
);
select ok(
  has_table_privilege('authenticated', 'public.child_teachers', 'select')
  and has_table_privilege('authenticated', 'public.child_teachers', 'delete')
  and has_column_privilege('authenticated', 'public.child_teachers', 'member_id', 'insert')
  and has_column_privilege('authenticated', 'public.child_teachers', 'sort_order', 'insert')
  and has_column_privilege('authenticated', 'public.child_teachers', 'name', 'insert')
  and has_column_privilege('authenticated', 'public.child_teachers', 'subject', 'insert')
  and has_column_privilege('authenticated', 'public.child_teachers', 'phone', 'insert')
  and has_column_privilege('authenticated', 'public.child_teachers', 'sort_order', 'update')
  and has_column_privilege('authenticated', 'public.child_teachers', 'phone', 'update')
  and not has_column_privilege('authenticated', 'public.child_teachers', 'id', 'insert')
  and not has_column_privilege('authenticated', 'public.child_teachers', 'household_id', 'insert')
  and not has_column_privilege('authenticated', 'public.child_teachers', 'member_kind', 'insert')
  and not has_column_privilege('authenticated', 'public.child_teachers', 'member_id', 'update')
  and not has_column_privilege('authenticated', 'public.child_teachers', 'household_id', 'update'),
  'the view keeps the privileges of the old table'
);
select ok(
  not has_function_privilege('authenticated', 'private.contacts_before_write()', 'execute')
  and not has_function_privilege('anon', 'private.contacts_before_write()', 'execute')
  and not has_function_privilege('authenticated', 'private.household_members_delete_teachers()', 'execute')
  and not has_function_privilege('authenticated', 'private.child_teachers_write()', 'execute')
  and not has_function_privilege('anon', 'private.write_child_teacher(text, uuid, uuid, smallint, text, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.copy_child_teachers_into_contacts(regclass)', 'execute')
  and not has_function_privilege('service_role', 'private.copy_child_teachers_into_contacts(regclass)', 'execute'),
  'internal functions cannot be called by the app'
);

-- ---------------------------------------------------------------------------
-- 8. The teachers of the old table (as database owner)
-- ---------------------------------------------------------------------------
-- The seed teacher, written through the view, is a contact «Scuola e sport».
select results_eq(
  $$ select c.id, c.household_id, c.for_member_id, c.teacher_order::integer, c.name, c.role, c.phone,
            c.category::text, c.email, c.note
     from public.contacts c $$,
  $$ values ('a7000000-0000-4000-8000-000000000001'::uuid, '11111111-1111-4111-8111-111111111111'::uuid,
             'a1000000-0000-4000-8000-000000000003'::uuid, 1, 'Maestra Bianchi', 'Italiano e storia',
             '039 000 0000', 'school_sports', null::text, null::text) $$,
  'seed: the only contact is the teacher of Sofia, in «Scuola e sport»'
);

-- CA-10: teachers in the shape of the table before #529, copied by the same function as the
-- migration. Same id, household, child, name, subject, phone, place and times.
create temporary table legacy_child_teachers (
  id uuid primary key,
  household_id uuid not null,
  member_id uuid not null,
  member_kind public.member_kind not null default 'child',
  sort_order smallint not null,
  name text not null,
  subject text,
  phone text,
  created_at timestamptz not null,
  updated_at timestamptz not null
);
insert into legacy_child_teachers (id, household_id, member_id, sort_order, name, subject, phone, created_at, updated_at)
values
  ('a7000000-0000-4000-8000-0000000000c1', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000004',
   1, 'Maestra Neri', 'Matematica', '+39 333 000 2222', '2025-09-01 08:00+02', '2025-10-01 08:00+02'),
  ('a7000000-0000-4000-8000-0000000000c2', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000004',
   2, 'Maestro Blu', null, null, '2025-09-02 08:00+02', '2025-09-02 08:00+02'),
  ('b7000000-0000-4000-8000-0000000000c1', '22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000003',
   1, 'Maestra Gialli', 'Inglese', '+39 02 000 0000', '2025-09-03 08:00+02', '2025-09-04 08:00+02');

select is(
  private.copy_child_teachers_into_contacts('pg_temp.legacy_child_teachers'::regclass),
  3,
  'CA-10: three teachers copied'
);
select results_eq(
  $$ select c.id, c.household_id, c.for_member_id, c.teacher_order::integer, c.name, c.role, c.phone,
            c.category::text, c.email, c.note, c.created_by_member_id, c.created_at, c.updated_at
     from public.contacts c
     where c.id in (select l.id from legacy_child_teachers l)
     order by c.id $$,
  $$ select l.id, l.household_id, l.member_id, l.sort_order::integer, l.name, l.subject, l.phone,
            'school_sports'::text, null::text, null::text, null::uuid, l.created_at, l.updated_at
     from legacy_child_teachers l
     order by l.id $$,
  'CA-10: the same rows in contacts (same id, name, subject as role, phone, place, times), school_sports, no mail, note or author'
);
select results_eq(
  $$ select t.id, t.household_id, t.member_id, t.member_kind::text, t.sort_order, t.name, t.subject, t.phone,
            t.created_at, t.updated_at
     from public.child_teachers t
     where t.id in (select l.id from legacy_child_teachers l)
     order by t.id $$,
  $$ select l.id, l.household_id, l.member_id, l.member_kind::text, l.sort_order, l.name, l.subject, l.phone,
            l.created_at, l.updated_at
     from legacy_child_teachers l
     order by l.id $$,
  'CA-10: the view shows exactly the rows of the old table'
);
-- Back to the seed (the copied teachers are not used below).
delete from public.contacts c where c.id in (select l.id from legacy_child_teachers l);

-- ---------------------------------------------------------------------------
-- 2. Marco (A, administrator) reads, writes and deletes the contacts of Casa D'Angelo
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';

-- CA-11: what the profile of the child reads, as before the migration.
select results_eq(
  $$ select t.id, t.name, t.subject, t.phone from public.child_teachers t
     where t.member_id = 'a1000000-0000-4000-8000-000000000003' order by t.sort_order $$,
  $$ values ('a7000000-0000-4000-8000-000000000001'::uuid, 'Maestra Bianchi', 'Italiano e storia', '039 000 0000') $$,
  'CA-11: the profile reads the teacher of Sofia from child_teachers as before'
);
select results_eq(
  $$ select c.name from public.contacts c $$,
  $$ values ('Maestra Bianchi') $$,
  'A reads the teacher of Sofia among the contacts'
);

select lives_ok(
  $$ insert into public.contacts (name, category, phone) values ('Idraulico Rossi', 'home', '333 100 2000') $$,
  'A adds a contact with name, category and phone'
);
select results_eq(
  $$ select c.household_id, c.category::text, c.phone, c.created_by_member_id, c.teacher_order, c.for_member_id,
            c.created_at = now(), c.updated_at = now()
     from public.contacts c where c.name = 'Idraulico Rossi' $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid, 'home', '333 100 2000',
             'a1000000-0000-4000-8000-000000000001'::uuid, null::smallint, null::uuid, true, true) $$,
  'the household, the author (Marco) and the times are set by the database; not a teacher, «Tutta la casa»'
);
select lives_ok(
  $$ update public.contacts set phone = '333 100 3000', note = 'chiamare la mattina' where name = 'Idraulico Rossi' $$,
  'A changes the phone and the note'
);
select results_eq(
  $$ select c.phone, c.note from public.contacts c where c.name = 'Idraulico Rossi' $$,
  $$ values ('333 100 3000', 'chiamare la mattina') $$,
  'the changes are saved'
);
select results_eq(
  $$ with d as (delete from public.contacts where name = 'Idraulico Rossi' returning 1) select count(*)::integer from d $$,
  $$ values (1) $$,
  'A deletes the contact («Elimina il contatto»)'
);
select is_empty($$ select 1 from public.contacts where name = 'Idraulico Rossi' $$, 'the row is gone (no soft delete)');

-- ---------------------------------------------------------------------------
-- 2. Giulia (B, administrator) and Paolo (B2, not administrator): two adults of Casa Bianchi
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select is_empty($$ select 1 from public.contacts $$, 'CA-8: Casa Bianchi has no contact: 0 rows, no error');
select lives_ok(
  $$ insert into public.contacts (name, category, role, phone, email)
     values ('Mister Luca', 'school_sports', 'calcio', '+39 333 200 3000', 'luca@example.it') $$,
  'B adds the football coach'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select c.name, c.category::text, c.role, c.phone, c.email, c.created_by_member_id, c.household_id
     from public.contacts c $$,
  $$ values ('Mister Luca', 'school_sports', 'calcio', '+39 333 200 3000', 'luca@example.it',
             'b1000000-0000-4000-8000-000000000001'::uuid, '22222222-2222-4222-8222-222222222222'::uuid) $$,
  'CA-1: B2 (not administrator) reads the contact of B with the same values and B as author'
);
select lives_ok(
  $$ update public.contacts set note = 'allenamento martedì e giovedì', for_member_id = 'b1000000-0000-4000-8000-000000000003'
     where name = 'Mister Luca' $$,
  'B2 changes the note and «Per chi» (Leo)'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select c.note, c.for_member_id, c.created_by_member_id from public.contacts c where c.name = 'Mister Luca' $$,
  $$ values ('allenamento martedì e giovedì', 'b1000000-0000-4000-8000-000000000003'::uuid,
             'b1000000-0000-4000-8000-000000000001'::uuid) $$,
  'B sees the change of B2; the author stays B'
);

-- Leo gets a teacher, so that the isolation of the view is tested on data in both directions.
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'b1000000-0000-4000-8000-000000000003', p_name => 'Leo', p_color => 'zafferano',
       p_birth_date => '2019-09-05', p_teachers => '[{"name":"Maestra Gialli","subject":"Inglese","phone":"+39 02 000 0000"}]'
     ) $$,
  'B gives Leo a teacher'
);
do $$
begin
  perform set_config('test.gialli_id', (select t.id::text from public.child_teachers t where t.name = 'Maestra Gialli'), true);
end;
$$;
-- The id of a teacher of another household, sent for her own child: refused, nothing changes.
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'b1000000-0000-4000-8000-000000000003', p_name => 'Leo', p_color => 'zafferano',
       p_birth_date => '2019-09-05',
       p_teachers => '[{"id":"a7000000-0000-4000-8000-000000000001","name":"Maestra Bianchi","phone":"000 000 000"}]'
     ) $$,
  '23514', null,
  'B cannot take the teacher of Sofia (Casa D''Angelo) with her id: 23514'
);
reset role;
select results_eq(
  $$ select c.household_id, c.for_member_id, c.teacher_order::integer, c.name, c.role, c.phone, c.email, c.note,
            c.created_by_member_id
     from public.contacts c where c.id = 'a7000000-0000-4000-8000-000000000001' $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid, 'a1000000-0000-4000-8000-000000000003'::uuid, 1,
             'Maestra Bianchi', 'Italiano e storia', '039 000 0000', null::text, null::text, null::uuid) $$,
  'the row of Maestra Bianchi is unchanged'
);
select results_eq(
  $$ select t.id::text, t.name, t.sort_order::integer from public.child_teachers t
     where t.member_id = 'b1000000-0000-4000-8000-000000000003' $$,
  $$ values (current_setting('test.gialli_id'), 'Maestra Gialli', 1) $$,
  'the teachers of Leo are unchanged by the refused save'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- 3. Isolation, B and B2 towards Casa D'Angelo
-- ---------------------------------------------------------------------------
select is_empty($$ select 1 from public.contacts where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-2: B reads no contact of Casa D''Angelo');
select is_empty($$ select 1 from public.child_teachers where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-2: B reads no teacher of Casa D''Angelo');
select results_eq(
  $$ with u as (update public.contacts set phone = '000 000 000', note = 'rubato'
                where id = 'a7000000-0000-4000-8000-000000000001' returning 1)
     select count(*)::integer from u $$,
  $$ values (0) $$,
  'CA-3: B changes no contact of Casa D''Angelo'
);
select results_eq(
  $$ with d as (delete from public.contacts where id = 'a7000000-0000-4000-8000-000000000001' returning 1)
     select count(*)::integer from d $$,
  $$ values (0) $$,
  'CA-3: B deletes no contact of Casa D''Angelo'
);
select results_eq(
  $$ with u as (update public.child_teachers set phone = '000 000 000'
                where member_id = 'a1000000-0000-4000-8000-000000000003' returning 1)
     select count(*)::integer from u $$,
  $$ values (0) $$,
  'B changes no teacher of Sofia through the view'
);
select results_eq(
  $$ with d as (delete from public.child_teachers where member_id = 'a1000000-0000-4000-8000-000000000003' returning 1)
     select count(*)::integer from d $$,
  $$ values (0) $$,
  'B deletes no teacher of Sofia through the view'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, for_member_id)
     values ('Intruso', 'other', '333 000 0000', 'a1000000-0000-4000-8000-000000000003') $$,
  '42501', null,
  'CA-3: B cannot add a contact «per» Sofia'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, for_member_id)
     values ('Intruso', 'other', '333 000 0000', 'a1000000-0000-4000-8000-000000000099') $$,
  '42501', null,
  'B gets the same answer for a member that does not exist'
);
select throws_ok(
  $$ update public.contacts set for_member_id = 'a1000000-0000-4000-8000-000000000003' where name = 'Mister Luca' $$,
  '42501', null,
  'B cannot move her contact to Sofia'
);
select throws_ok(
  $$ insert into public.child_teachers (member_id, sort_order, name) values ('a1000000-0000-4000-8000-000000000003', 4, 'Intrusa') $$,
  '42501', null,
  'B cannot add a teacher to Sofia through the view'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.contacts where household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.child_teachers where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'B2 reads no contact and no teacher of Casa D''Angelo'
);
select results_eq(
  $$ with u as (update public.contacts set note = 'rubato' where household_id = '11111111-1111-4111-8111-111111111111' returning 1)
     select count(*)::integer from u $$,
  $$ values (0) $$,
  'B2 changes no contact of Casa D''Angelo'
);
select results_eq(
  $$ with d as (delete from public.contacts where household_id = '11111111-1111-4111-8111-111111111111' returning 1)
     select count(*)::integer from d $$,
  $$ values (0) $$,
  'B2 deletes no contact of Casa D''Angelo'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, for_member_id)
     values ('Intruso', 'other', '333 000 0000', 'a1000000-0000-4000-8000-000000000004') $$,
  '42501', null,
  'B2 cannot add a contact «per» Tommaso'
);

-- ---------------------------------------------------------------------------
-- 3. Isolation, Marco (A, administrator) towards Casa Bianchi
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select is_empty($$ select 1 from public.contacts where household_id = '22222222-2222-4222-8222-222222222222' $$,
  'A reads no contact of Casa Bianchi');
select results_eq(
  $$ with u as (update public.contacts set phone = '000 000 000' where name = 'Mister Luca' returning 1)
     select count(*)::integer from u $$,
  $$ values (0) $$,
  'A changes no contact of Casa Bianchi'
);
select results_eq(
  $$ with d as (delete from public.contacts where name = 'Mister Luca' returning 1) select count(*)::integer from d $$,
  $$ values (0) $$,
  'A deletes no contact of Casa Bianchi'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, for_member_id)
     values ('Intruso', 'other', '333 000 0000', 'b1000000-0000-4000-8000-000000000003') $$,
  '42501', null,
  'A cannot add a contact «per» Leo'
);
-- The view, towards the teacher of Leo (Casa Bianchi has one: the checks are not on an empty
-- household).
select is_empty($$ select 1 from public.child_teachers where household_id = '22222222-2222-4222-8222-222222222222' $$,
  'A reads no teacher of Casa Bianchi through the view');
select results_eq(
  $$ with u as (update public.child_teachers set phone = '000 000 000'
                where member_id = 'b1000000-0000-4000-8000-000000000003' returning 1)
     select count(*)::integer from u $$,
  $$ values (0) $$,
  'A changes no teacher of Leo through the view'
);
select results_eq(
  $$ with u as (update public.contacts set phone = '000 000 000', note = 'rubato'
                where for_member_id = 'b1000000-0000-4000-8000-000000000003' returning 1)
     select count(*)::integer from u $$,
  $$ values (0) $$,
  'A changes no teacher of Leo from the contacts'
);
select results_eq(
  $$ with d as (delete from public.child_teachers where member_id = 'b1000000-0000-4000-8000-000000000003' returning 1)
     select count(*)::integer from d $$,
  $$ values (0) $$,
  'A deletes no teacher of Leo through the view'
);
select throws_ok(
  $$ insert into public.child_teachers (member_id, sort_order, name) values ('b1000000-0000-4000-8000-000000000003', 2, 'Intrusa') $$,
  '42501', null,
  'A cannot add a teacher to Leo through the view'
);
select throws_ok(
  format(
    $$ select public.save_child_profile(
         p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
         p_birth_date => '2016-12-14',
         p_teachers => '[{"id":"%s","name":"Maestra Gialli"}]') $$,
    current_setting('test.gialli_id')
  ),
  '23514', null,
  'A cannot take the teacher of Leo with her id: 23514'
);

-- ---------------------------------------------------------------------------
-- 5. Fields that the app never writes
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.contacts (household_id, name, category, phone)
     values ('22222222-2222-4222-8222-222222222222', 'Intruso', 'other', '333 000 0000') $$,
  '42501', null,
  'the app cannot choose the household'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, created_by_member_id)
     values ('Intruso', 'other', '333 000 0000', 'a1000000-0000-4000-8000-000000000002') $$,
  '42501', null,
  'the app cannot choose the author'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, for_member_id, teacher_order)
     values ('Intrusa', 'school_sports', '333 000 0000', 'a1000000-0000-4000-8000-000000000003', 2) $$,
  '42501', null,
  'the app cannot make a teacher from the contacts'
);
select throws_ok(
  $$ insert into public.contacts (id, name, category, phone)
     values ('a7000000-0000-4000-8000-0000000000ff', 'Intruso', 'other', '333 000 0000') $$,
  '42501', null,
  'the app cannot choose the id'
);
select throws_ok(
  $$ update public.contacts set teacher_order = 3 where id = 'a7000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'the app cannot change the place of a teacher from the contacts'
);
select throws_ok(
  $$ update public.contacts set created_by_member_id = 'a1000000-0000-4000-8000-000000000001'
     where id = 'a7000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'the app cannot change the author'
);
select throws_ok(
  $$ update public.contacts set household_id = '22222222-2222-4222-8222-222222222222'
     where id = 'a7000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'the app cannot move a contact to another household'
);

-- ---------------------------------------------------------------------------
-- 6. Validations and normalisation (Marco)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('', 'other', '333 000 0000') $$,
  '23514', null, 'CA-6: empty name: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('   ', 'other', '333 000 0000') $$,
  '23514', null, 'CA-6: name of spaces only: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values (repeat('x', 61), 'other', '333 000 0000') $$,
  '23514', null, 'CA-6: name of 61 characters: 23514'
);
select lives_ok(
  $$ insert into public.contacts (name, category, phone) values (repeat('y', 60), 'other', '333 000 0000') $$,
  'a name of 60 characters is allowed'
);
select throws_ok(
  $$ insert into public.contacts (name, category) values ('Elettricista', 'home') $$,
  '23514', null, 'CA-5: a contact that is not a teacher without phone: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('Elettricista', 'home', '333 abc 0000') $$,
  '23514', null, 'CA-6: phone with letters: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('Elettricista', 'home', '12345') $$,
  '23514', null, 'CA-6: phone with 5 digits: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('Elettricista', 'home', '1234567890123456') $$,
  '23514', null, 'CA-6: phone with 16 digits: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('Elettricista', 'home', '39+3330001111') $$,
  '23514', null, 'phone with a + not at the start: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, email) values ('Elettricista', 'home', '333 000 0000', 'mario.example.it') $$,
  '23514', null, 'CA-6: mail without @: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, email) values ('Elettricista', 'home', '333 000 0000', 'mario@example') $$,
  '23514', null, 'mail without a dot after the @: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, email)
     values ('Elettricista', 'home', '333 000 0000', repeat('m', 250) || '@x.it') $$,
  '23514', null, 'mail of 255 characters: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, role) values ('Elettricista', 'home', '333 000 0000', repeat('r', 41)) $$,
  '23514', null, 'CA-6: job of 41 characters: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, note) values ('Elettricista', 'home', '333 000 0000', repeat('n', 201)) $$,
  '23514', null, 'CA-6: note of 201 characters: 23514'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, role) values ('Elettricista', 'home', '333 000 0000', '  ') $$,
  '23514', null, 'an empty job is refused (the page sends null)'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, note) values ('Elettricista', 'home', '333 000 0000', '') $$,
  '23514', null, 'an empty note is refused (the page sends null)'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, email) values ('Elettricista', 'home', '333 000 0000', ' ') $$,
  '23514', null, 'an empty mail is refused (the page sends null)'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, for_member_id)
     values ('Elettricista', 'home', '333 000 0000', 'a1000000-0000-4000-8000-000000000002') $$,
  '23503', null, 'CA-7: «Per chi» an adult (Laura): refused'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone, for_member_id)
     values ('Elettricista', 'home', '333 000 0000', 'a1000000-0000-4000-8000-000000000005') $$,
  '23503', null, 'CA-7: «Per chi» a pet (Biscotto): refused'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('Pediatra', 'health', '333 000 0000') $$,
  '22P02', null, 'there is no health category'
);
select is_empty($$ select 1 from public.contacts where name = 'Elettricista' $$, 'CA-6: nothing refused was saved');

select lives_ok(
  $$ insert into public.contacts (name, category, role, phone, email, note, for_member_id)
     values ('  Mister   Andrea ', 'school_sports', ' calcio   e  nuoto ', ' +39  333 400 5000 ', ' Andrea.Verdi @Example.IT ',
             '  porta   le scarpe ', 'a1000000-0000-4000-8000-000000000004') $$,
  'A adds the coach of Tommaso with untidy texts'
);
select results_eq(
  $$ select c.name, c.role, c.phone, c.email, c.note, c.for_member_id
     from public.contacts c where c.for_member_id = 'a1000000-0000-4000-8000-000000000004' and c.teacher_order is null $$,
  $$ values ('Mister Andrea', 'calcio e nuoto', '+39 333 400 5000', 'andrea.verdi@example.it', 'porta le scarpe',
             'a1000000-0000-4000-8000-000000000004'::uuid) $$,
  'texts normalised (spaces), mail in lower case without spaces'
);

-- ---------------------------------------------------------------------------
-- 10. A teacher changed from the contacts page (Marco)
-- ---------------------------------------------------------------------------
-- Tommaso gets a teacher without phone from the profile.
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000004', p_name => 'Tommaso', p_color => 'cobalto',
       p_birth_date => '2020-04-02', p_teachers => '[{"name":"Maestra Verdi","subject":"Musica"}]'
     ) $$,
  'A gives Tommaso a teacher without phone'
);
select results_eq(
  $$ select c.category::text, c.role, c.phone, c.teacher_order::integer, c.created_by_member_id
     from public.contacts c where c.name = 'Maestra Verdi' $$,
  $$ values ('school_sports', 'Musica', null::text, 1, 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'the new teacher is a contact «Scuola e sport» without phone («manca il numero»), author Marco'
);
select lives_ok(
  $$ update public.contacts set phone = '039 111 2222', email = 'verdi@example.it', note = 'ricevimento il lunedì'
     where name = 'Maestra Verdi' $$,
  'A adds phone, mail and note to the teacher from the contacts'
);
select results_eq(
  $$ select t.name, t.subject, t.phone, t.sort_order::integer from public.child_teachers t
     where t.member_id = 'a1000000-0000-4000-8000-000000000004' $$,
  $$ values ('Maestra Verdi', 'Musica', '039 111 2222', 1) $$,
  'CA-16: the profile of Tommaso shows the phone'
);
select throws_ok(
  $$ update public.contacts set category = 'other' where name = 'Maestra Verdi' $$,
  '23514', null, 'CA-17: the category of a teacher does not change from the contacts'
);
select throws_ok(
  $$ update public.contacts set for_member_id = 'a1000000-0000-4000-8000-000000000003' where name = 'Maestra Verdi' $$,
  '23514', null, 'CA-17: the child of a teacher does not change from the contacts'
);
select throws_ok(
  $$ update public.contacts set for_member_id = null where name = 'Maestra Verdi' $$,
  '23514', null, 'a teacher does not become «Tutta la casa»'
);
select throws_ok(
  $$ update public.contacts set name = repeat('v', 41) where name = 'Maestra Verdi' $$,
  '23514', null, 'the name of a teacher stays within 40 characters'
);
select lives_ok(
  $$ update public.contacts set phone = null where name = 'Maestra Verdi' $$,
  'the phone of a teacher may be removed'
);
select lives_ok(
  $$ update public.contacts set phone = '039 111 2222' where name = 'Maestra Verdi' $$,
  'and written again'
);

-- ---------------------------------------------------------------------------
-- 9. save_child_profile() keeps the rows of the teachers
-- ---------------------------------------------------------------------------
-- Mail and note of Maestra Bianchi, written from the contacts page.
select lives_ok(
  $$ update public.contacts set email = 'bianchi@example.it', note = 'colloqui il giovedì'
     where id = 'a7000000-0000-4000-8000-000000000001' $$,
  'A adds mail and note to Maestra Bianchi from the contacts'
);
-- Her creation time (the seed, before this transaction), kept by every save below.
do $$
begin
  perform set_config(
    'test.bianchi_created_at',
    (select c.created_at::text from public.contacts c where c.id = 'a7000000-0000-4000-8000-000000000001'),
    true
  );
end;
$$;
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_birth_date => '2016-12-14', p_school_name => 'scuola Manzoni', p_school_class => '4ª B',
       p_school_starts_at => '08:15', p_school_ends_at => '16:15', p_school_days => '{1,2,3,4,5}',
       p_school_note => 'mensa compresa', p_shoe_size => '33', p_clothing_size => '9–10', p_pajama_size => '140',
       p_teachers => '[{"id":"a7000000-0000-4000-8000-000000000001","name":"Maestra Bianchi","subject":"Italiano","phone":"039 000 0001"}]'
     ) $$,
  'A saves Sofia with the id of Maestra Bianchi'
);
select results_eq(
  $$ select c.id, c.name, c.role, c.phone, c.teacher_order::integer, c.email, c.note, c.created_by_member_id,
            c.created_at = current_setting('test.bianchi_created_at')::timestamptz and c.created_at < now()
     from public.contacts c where c.for_member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('a7000000-0000-4000-8000-000000000001'::uuid, 'Maestra Bianchi', 'Italiano', '039 000 0001', 1,
             'bianchi@example.it', 'colloqui il giovedì', null::uuid, true) $$,
  'CA-12: with the id, the row is the same: new subject and phone, mail, note, author and creation time kept'
);
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_teachers => '[{"name":"Maestro Rossi","subject":"Inglese"},{"name":"  maestra   BIANCHI ","subject":"Italiano e storia"}]'
     ) $$,
  'A saves Sofia without ids: a new teacher first, Maestra Bianchi (other case and spaces) second'
);
select results_eq(
  $$ select t.sort_order::integer, t.name, t.subject from public.child_teachers t
     where t.member_id = 'a1000000-0000-4000-8000-000000000003' order by t.sort_order $$,
  $$ values (1, 'Maestro Rossi', 'Inglese'), (2, 'maestra BIANCHI', 'Italiano e storia') $$,
  'places 1 … n in the order of the list (the places of the teachers can be swapped)'
);
select results_eq(
  $$ select c.id, c.email, c.note, c.created_at = current_setting('test.bianchi_created_at')::timestamptz
     from public.contacts c where lower(c.name) = 'maestra bianchi' $$,
  $$ values ('a7000000-0000-4000-8000-000000000001'::uuid, 'bianchi@example.it', 'colloqui il giovedì', true) $$,
  'CA-12: without the id but with the same name, the row of Maestra Bianchi is kept with mail, note and creation time'
);
select results_eq(
  $$ select c.category::text, c.created_by_member_id from public.contacts c where c.name = 'Maestro Rossi' $$,
  $$ values ('school_sports', 'a1000000-0000-4000-8000-000000000001'::uuid) $$,
  'a new teacher is a contact «Scuola e sport» with the caller as author'
);
do $$
begin
  perform set_config('test.rossi_id', (select c.id::text from public.contacts c where c.name = 'Maestro Rossi'), true);
  perform set_config('test.verdi_id', (select c.id::text from public.contacts c where c.name = 'Maestra Verdi'), true);
  perform set_config('test.andrea_id', (select c.id::text from public.contacts c where c.name = 'Mister Andrea'), true);
end;
$$;

-- CA-14: an id that is not a teacher of this child.
select throws_ok(
  format(
    $$ select public.save_child_profile(
         p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
         p_teachers => '[{"id":"%s","name":"Maestra Verdi"}]') $$,
    current_setting('test.verdi_id')
  ),
  '23514', null,
  'CA-14: the id of a teacher of another child (Tommaso): 23514'
);
select throws_ok(
  format(
    $$ select public.save_child_profile(
         p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
         p_teachers => '[{"id":"%s","name":"Mister Andrea"}]') $$,
    current_setting('test.andrea_id')
  ),
  '23514', null,
  'the id of a contact that is not a teacher: 23514'
);
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_teachers => '[{"id":"a7000000-0000-4000-8000-0000000000ee","name":"Maestra Nessuna"}]') $$,
  '23514', null,
  'an id that does not exist: 23514'
);
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_teachers => '[{"id":"not-an-id","name":"Maestra Bianchi"}]') $$,
  '23514', null,
  'an id that is not a uuid: 23514'
);
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_teachers => '[{"id":"a7000000-0000-4000-8000-000000000001","name":"Maestra Bianchi"},
                       {"id":"A7000000-0000-4000-8000-000000000001","name":"Maestra Bianchi"}]') $$,
  '23514', null,
  'the same id twice: 23514'
);
select results_eq(
  $$ select string_agg(t.name || ':' || coalesce(t.subject, '-'), ',' order by t.sort_order) from public.child_teachers t
     where t.member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('Maestro Rossi:Inglese,maestra BIANCHI:Italiano e storia') $$,
  'CA-14: after the refused saves nothing changed'
);

-- CA-13: a teacher not in the list is deleted, also from the contacts.
select lives_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000003', p_name => 'Sofia', p_color => 'salvia',
       p_teachers => '[{"id":"a7000000-0000-4000-8000-000000000001","name":"Maestra Bianchi","subject":"Italiano e storia","phone":"039 000 0000"}]'
     ) $$,
  'A saves Sofia with only Maestra Bianchi'
);
select is_empty(
  format($$ select 1 from public.contacts where id = '%s' union all select 1 from public.child_teachers where id = '%s' $$,
         current_setting('test.rossi_id'), current_setting('test.rossi_id')),
  'CA-13: Maestro Rossi no longer exists, neither in contacts nor in child_teachers'
);
select results_eq(
  $$ select c.id, c.name, c.teacher_order::integer, c.email from public.contacts c
     where c.for_member_id = 'a1000000-0000-4000-8000-000000000003' $$,
  $$ values ('a7000000-0000-4000-8000-000000000001'::uuid, 'Maestra Bianchi', 1, 'bianchi@example.it') $$,
  'Maestra Bianchi is the only teacher of Sofia, at place 1, with her mail'
);

-- ---------------------------------------------------------------------------
-- 7. Limits
-- ---------------------------------------------------------------------------
-- CA-15: five teachers for Tommaso, then a sixth from any path.
select lives_ok(
  format(
    $$ select public.save_child_profile(
         p_member_id => 'a1000000-0000-4000-8000-000000000004', p_name => 'Tommaso', p_color => 'cobalto',
         p_birth_date => '2020-04-02',
         p_teachers => '[{"id":"%s","name":"Maestra Verdi","subject":"Musica","phone":"039 111 2222"},
                         {"name":"M2"},{"name":"M3"},{"name":"M4"},{"name":"M5"}]') $$,
    current_setting('test.verdi_id')
  ),
  'Tommaso has five teachers'
);
select throws_ok(
  $$ insert into public.child_teachers (member_id, sort_order, name) values ('a1000000-0000-4000-8000-000000000004', 5, 'M6') $$,
  'FN004', 'teacher limit reached',
  'CA-15: a sixth teacher through the view: FN004'
);
select throws_ok(
  $$ select public.save_child_profile(
       p_member_id => 'a1000000-0000-4000-8000-000000000004', p_name => 'Tommaso', p_color => 'cobalto',
       p_teachers => '[{"name":"M1"},{"name":"M2"},{"name":"M3"},{"name":"M4"},{"name":"M5"},{"name":"M6"}]') $$,
  'FN004', 'teacher limit reached',
  'CA-15: a sixth teacher through save_child_profile: FN004'
);
select results_eq(
  $$ select c.email, c.note from public.contacts c where c.name = 'Maestra Verdi' $$,
  $$ values ('verdi@example.it', 'ricevimento il lunedì') $$,
  'the teacher kept by id still has the mail and the note written from the contacts'
);

-- CA-9: 200 contacts per household. Casa D'Angelo has 8 (Maestra Bianchi, the five teachers
-- of Tommaso, his coach and the name of 60 characters): filled up to 200.
select lives_ok(
  $$ insert into public.contacts (name, category, phone)
     select 'Limite ' || g, 'other', '333 000 0000'
     from generate_series(1, 200 - (select count(*)::integer from public.contacts)) as g $$,
  'A fills Casa D''Angelo up to 200 contacts'
);
select is((select count(*)::integer from public.contacts), 200, 'Casa D''Angelo has 200 contacts');
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('Limite oltre', 'other', '333 000 0000') $$,
  'FN011', 'contact limit reached',
  'CA-9: the 201st contact: FN011'
);
select throws_ok(
  $$ insert into public.child_teachers (member_id, sort_order, name) values ('a1000000-0000-4000-8000-000000000003', 2, 'Maestra Oltre') $$,
  'FN011', 'contact limit reached',
  'a teacher counts as a contact: FN011'
);
select is((select count(*)::integer from public.contacts), 200, 'CA-9: the household stays at 200');
select lives_ok(
  $$ delete from public.contacts where name like 'Limite %' $$,
  'A deletes the contacts of the limit'
);

-- ---------------------------------------------------------------------------
-- 3. Chiara (C, signed in without household)
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.contacts union all select 1 from public.child_teachers $$,
  'C reads no contact and no teacher'
);
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('Intruso', 'other', '333 000 0000') $$,
  '42501', null, 'C cannot add a contact'
);
select throws_ok(
  $$ insert into public.child_teachers (member_id, sort_order, name) values ('a1000000-0000-4000-8000-000000000003', 3, 'Intrusa') $$,
  '42501', null, 'C cannot add a teacher'
);

-- ---------------------------------------------------------------------------
-- 4. anon
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok($$ select 1 from public.contacts $$, '42501', null, 'CA-4: anon cannot read contacts');
select throws_ok(
  $$ insert into public.contacts (name, category, phone) values ('Intruso', 'other', '333 000 0000') $$,
  '42501', null, 'CA-4: anon cannot insert a contact'
);
select throws_ok($$ update public.contacts set note = 'x' $$, '42501', null, 'CA-4: anon cannot change contacts');
select throws_ok($$ delete from public.contacts $$, '42501', null, 'CA-4: anon cannot delete contacts');
select throws_ok($$ select 1 from public.child_teachers $$, '42501', null, 'CA-4: anon cannot read child_teachers');
select throws_ok(
  $$ insert into public.child_teachers (member_id, sort_order, name) values ('a1000000-0000-4000-8000-000000000003', 3, 'Intrusa') $$,
  '42501', null, 'CA-4: anon cannot insert a teacher'
);
select throws_ok($$ update public.child_teachers set name = 'x' $$, '42501', null, 'CA-4: anon cannot change teachers');
select throws_ok($$ delete from public.child_teachers $$, '42501', null, 'CA-4: anon cannot delete teachers');

-- ---------------------------------------------------------------------------
-- What the others tried changed nothing (as database owner)
-- ---------------------------------------------------------------------------
reset role;
select results_eq(
  $$ select c.household_id, count(*)::integer from public.contacts c group by c.household_id order by 1 $$,
  $$ values ('11111111-1111-4111-8111-111111111111'::uuid, 8), ('22222222-2222-4222-8222-222222222222'::uuid, 2) $$,
  'Casa D''Angelo: 6 teachers, the coach of Tommaso and the long name; Casa Bianchi: the coach and the teacher of Leo'
);
select results_eq(
  $$ select c.name, c.phone, c.note, c.email from public.contacts c where c.id = 'a7000000-0000-4000-8000-000000000001' $$,
  $$ values ('Maestra Bianchi', '039 000 0000', 'colloqui il giovedì', 'bianchi@example.it') $$,
  'Maestra Bianchi is exactly what A saved (nothing changed by B, B2, C or anon)'
);
select results_eq(
  $$ select c.name, c.phone, c.note, c.teacher_order::integer from public.contacts c
     where c.household_id = '22222222-2222-4222-8222-222222222222' order by c.name $$,
  $$ values ('Maestra Gialli', '+39 02 000 0000', null::text, 1),
            ('Mister Luca', '+39 333 200 3000', 'allenamento martedì e giovedì', null::integer) $$,
  'the coach and the teacher of Leo are exactly what B and B2 saved (nothing changed by A, C or anon)'
);

-- ---------------------------------------------------------------------------
-- The administrative key (service_role): the same rules on the data (LEZIONI: pgTAP with
-- the administrative key)
-- ---------------------------------------------------------------------------
set local role service_role;
select lives_ok(
  $$ insert into public.contacts (household_id, name, category, phone, email)
     values ('11111111-1111-4111-8111-111111111111', ' Officina   Bassi ', 'car_paperwork', '039 222 3333', 'Officina@Example.IT') $$,
  'service_role adds a contact with the household'
);
select results_eq(
  $$ select c.name, c.email, c.created_by_member_id from public.contacts c where c.category = 'car_paperwork' $$,
  $$ values ('Officina Bassi', 'officina@example.it', null::uuid) $$,
  'service_role: normalised as for the app, no author'
);
select throws_ok(
  $$ insert into public.contacts (household_id, name, category) values ('11111111-1111-4111-8111-111111111111', 'Senza numero', 'home') $$,
  '23514', null, 'service_role: the phone is required as for the app'
);
select lives_ok(
  $$ insert into public.child_teachers (household_id, member_id, sort_order, name, subject, phone)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000003', 2, 'Maestra Fissa', ' ', ' ') $$,
  'service_role adds a teacher through the view (page tests with the admin client)'
);
select results_eq(
  $$ select t.sort_order::integer, t.name, t.subject, t.phone from public.child_teachers t
     where t.member_id = 'a1000000-0000-4000-8000-000000000003' order by t.sort_order $$,
  $$ values (1, 'Maestra Bianchi', 'Italiano e storia', '039 000 0000'), (2, 'Maestra Fissa', null::text, null::text) $$,
  'service_role: the teacher is in the view, empty subject and phone become null as in the old table'
);
select throws_ok(
  $$ insert into public.child_teachers (household_id, member_id, sort_order, name)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000004', 1, 'M6') $$,
  'FN004', 'teacher limit reached', 'service_role: the limit of five teachers applies'
);
select throws_ok(
  $$ insert into public.child_teachers (household_id, member_id, name)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000003', 'Senza posto') $$,
  '23502', null, 'service_role: a teacher without place is refused (not null, as in the old table)'
);
select lives_ok(
  $$ delete from public.child_teachers where member_id = 'a1000000-0000-4000-8000-000000000003' and name = 'Maestra Fissa' $$,
  'service_role deletes a teacher through the view'
);
select is_empty($$ select 1 from public.contacts where name = 'Maestra Fissa' $$, 'the teacher is gone from the contacts');

-- ---------------------------------------------------------------------------
-- 11. Cascades
-- ---------------------------------------------------------------------------
reset role;
-- Marco removes Tommaso: his teachers go, his coach stays for the whole house.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ delete from public.household_members where id = 'a1000000-0000-4000-8000-000000000004' $$,
  'A removes Tommaso'
);
reset role;
select is_empty(
  format($$ select 1 from public.contacts where id = '%s' or name in ('M2', 'M3', 'M4', 'M5') $$,
         current_setting('test.verdi_id')),
  'CA-18: the teachers of Tommaso no longer exist'
);
select results_eq(
  $$ select c.for_member_id, c.teacher_order from public.contacts c where c.name = 'Mister Andrea' $$,
  $$ values (null::uuid, null::smallint) $$,
  'CA-18: his coach stays, «Tutta la casa»'
);

-- Giulia deletes her account: Casa Bianchi stays with Paolo, her contact stays without author.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(false) $$, 'B deletes her account (Casa Bianchi stays)');
reset role;
select results_eq(
  $$ select c.name, c.created_by_member_id, c.for_member_id from public.contacts c
     where c.household_id = '22222222-2222-4222-8222-222222222222' order by c.name $$,
  $$ values ('Maestra Gialli', null::uuid, 'b1000000-0000-4000-8000-000000000003'::uuid),
            ('Mister Luca', null::uuid, 'b1000000-0000-4000-8000-000000000003'::uuid) $$,
  'CA-19: the contacts added by B stay with the household, without author'
);

-- Paolo, last adult with an account of Casa Bianchi, deletes his account: the household goes.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(true) $$, 'B2 deletes his account (Casa Bianchi goes)');
reset role;
select is_empty(
  $$ select 1 from public.contacts where household_id = '22222222-2222-4222-8222-222222222222' $$,
  'CA-19: the household is deleted: its contacts no longer exist'
);

-- Marco, only adult with an account of Casa D'Angelo, deletes his account.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account(true) $$, 'A deletes his account (Casa D''Angelo goes)');
reset role;
select is_empty($$ select 1 from public.contacts $$, 'no contact is left in the database');

select * from finish();
rollback;
