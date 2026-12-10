-- Thanks (issue #532, DB-22: CA-1 – CA-7): give_thanks(), dismiss_thanks(), the thanks that
-- go with their thing, who reads them and the line «grazie» of the morning digest.
-- Seed ids: Marco (Casa D'Angelo, user aaaaaaaa…01, member a1…01), Giulia (Casa Bianchi,
-- bbbbbbbb…01, member b1…01). Created here as database owner: the account of Laura (joins
-- with the seed invitation, member a1…02), Anna (a third adult of A with an account) and
-- the things to do. «Today» and «yesterday» are computed from the real clock in Europe/Rome
-- (no fixed date in the past). No data about children.
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-532-thanks@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a5320000-aaaa-4000-8000-000000000002', 'authenticated',
   'authenticated', 'anna-532-thanks@example.com', '{"full_name":"Anna Test"}', now(), now());

-- Anna: a third adult of Casa D'Angelo with an account, who joined after the creation.
insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at, created_at)
values ('a5320000-bbbb-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'adult', 'Anna', 'peonia',
        'a5320000-aaaa-4000-8000-000000000002', now() - interval '2 days', now() - interval '3 days');

do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
end;
$$;

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine');
reset role;

-- Things to do (as owner, already done where needed).
insert into public.todos (id, household_id, title, created_by_member_id, is_private, done_at, done_by_member_id)
values
  -- Done by Laura, «Tutto il Nest».
  ('a5320000-dddd-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Svuotare la lavastoviglie',
   'a1000000-0000-4000-8000-000000000001', false, now() - interval '1 hour', 'a1000000-0000-4000-8000-000000000002'),
  -- Done by Marco.
  ('a5320000-dddd-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Portare fuori il vetro',
   'a1000000-0000-4000-8000-000000000001', false, now() - interval '1 hour', 'a1000000-0000-4000-8000-000000000001'),
  -- Still to do.
  ('a5320000-dddd-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'Pagare la mensa',
   'a1000000-0000-4000-8000-000000000001', false, null, null),
  -- «Solo io» of Laura, done by her.
  ('a5320000-dddd-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'Cosa privata di Laura',
   'a1000000-0000-4000-8000-000000000002', true, now() - interval '1 hour', 'a1000000-0000-4000-8000-000000000002'),
  -- Done by Laura, to be deleted (CA-4).
  ('a5320000-dddd-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'Ritirare il pacco',
   'a1000000-0000-4000-8000-000000000001', false, now() - interval '1 hour', 'a1000000-0000-4000-8000-000000000002'),
  -- Of Casa Bianchi, done by Paolo.
  ('b5320000-dddd-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Cosa dei Bianchi',
   'b1000000-0000-4000-8000-000000000001', false, now() - interval '1 hour', 'b1000000-0000-4000-8000-000000000002');

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
select has_table('public', 'todo_thanks', 'todo_thanks exists');
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.todo_thanks'::regclass),
  'RLS is enabled on todo_thanks'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.give_thanks(uuid)'::regprocedure)
  and (select p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.dismiss_thanks(uuid)'::regprocedure),
  'give_thanks and dismiss_thanks are security definer with an empty search_path'
);

-- ---------------------------------------------------------------------------
-- CA-1, CA-2: Marco thanks Laura, twice.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ select public.give_thanks('a5320000-dddd-4000-8000-000000000001') $$,
  'CA-1: Marco thanks the thing done by Laura'
);
select results_eq(
  $$ select t.giver_member_id, t.recipient_member_id from public.todo_thanks t
     where t.todo_id = 'a5320000-dddd-4000-8000-000000000001' $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-1: there is a thanks Marco → Laura'
);
select lives_ok(
  $$ select public.give_thanks('a5320000-dddd-4000-8000-000000000001') $$,
  'CA-2: thanking again succeeds'
);
select results_eq(
  $$ select count(*)::integer from public.todo_thanks t where t.todo_id = 'a5320000-dddd-4000-8000-000000000001' $$,
  $$ values (1) $$,
  'CA-2: still one row'
);

-- ---------------------------------------------------------------------------
-- CA-3: refused thanks, no new row.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.give_thanks('a5320000-dddd-4000-8000-000000000002') $$,
  '22023', null, 'CA-3: a thing done by Marco himself gives 22023'
);
select throws_ok(
  $$ select public.give_thanks('a5320000-dddd-4000-8000-000000000003') $$,
  '55000', null, 'CA-3: a thing still to do gives 55000'
);
select throws_ok(
  $$ select public.give_thanks('a5320000-dddd-4000-8000-000000000004') $$,
  '42501', null, 'CA-3: a «Solo io» of Laura gives 42501'
);
select throws_ok(
  $$ select public.give_thanks('b5320000-dddd-4000-8000-000000000001') $$,
  '42501', null, 'CA-3: a thing of household B gives 42501'
);
select throws_ok(
  $$ select public.give_thanks('a5320000-dddd-4000-8000-000000000099') $$,
  '42501', null, 'the same error for a thing that does not exist'
);
reset role;
select results_eq(
  $$ select count(*)::integer from public.todo_thanks $$,
  $$ values (1) $$,
  'CA-3: no new row'
);

-- A thanks on the thing to be deleted, from Anna.
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.give_thanks('a5320000-dddd-4000-8000-000000000005') $$,
  'Anna thanks Laura for the parcel'
);

-- ---------------------------------------------------------------------------
-- CA-5: who reads.
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select 1 from public.todo_thanks t where t.todo_id = 'a5320000-dddd-4000-8000-000000000001' $$,
  'CA-5: Anna reads 0 rows of the thanks Marco → Laura'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select count(*)::integer from public.todo_thanks $$,
  $$ values (1) $$,
  'CA-5: Marco reads 1 row (the one he gave, not the one of Anna)'
);
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select count(*)::integer from public.todo_thanks t where t.todo_id = 'a5320000-dddd-4000-8000-000000000001' $$,
  $$ values (1) $$,
  'CA-5: Laura reads it'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.todo_thanks $$, 'Giulia (household B) reads no thanks of A');

-- No direct write.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ insert into public.todo_thanks (household_id, todo_id, giver_member_id, recipient_member_id)
     values ('11111111-1111-4111-8111-111111111111', 'a5320000-dddd-4000-8000-000000000002',
             'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'Marco cannot insert a thanks directly'
);
select throws_ok(
  $$ update public.todo_thanks set recipient_dismissed_at = now() $$,
  '42501', null, 'Marco cannot update a thanks directly'
);

-- ---------------------------------------------------------------------------
-- CA-6: dismiss_thanks.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.dismiss_thanks((select t.id from public.todo_thanks t
       where t.todo_id = 'a5320000-dddd-4000-8000-000000000001')) $$,
  '42501', null, 'CA-6: Marco (the giver) gets 42501'
);
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.dismiss_thanks((select t.id from public.todo_thanks t
       where t.todo_id = 'a5320000-dddd-4000-8000-000000000001')) $$,
  'CA-6: Laura closes the thanks'
);
select isnt(
  (select t.recipient_dismissed_at from public.todo_thanks t where t.todo_id = 'a5320000-dddd-4000-8000-000000000001'),
  null,
  'CA-6: recipient_dismissed_at is set'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-7: the line «grazie» of the morning digest of Laura.
-- ---------------------------------------------------------------------------
update public.profiles p set morning_digest_weekdays = '{1,2,3,4,5,6,7}'
where p.id = 'a5320000-aaaa-4000-8000-000000000001';
update public.todo_thanks t
set created_at = (((now() at time zone 'Europe/Rome')::date - 1)::timestamp + interval '12 hours') at time zone 'Europe/Rome'
where t.todo_id = 'a5320000-dddd-4000-8000-000000000001';

select results_eq(
  $$ select d.count, d.title, d.member_ids
     from private.morning_digest('a1000000-0000-4000-8000-000000000002', (now() at time zone 'Europe/Rome')::date) d
     where d.line = 'thanks' $$,
  $$ values (1, 'Svuotare la lavastoviglie'::text, array['a1000000-0000-4000-8000-000000000001'::uuid]) $$,
  'CA-7: a line thanks with count 1, the title of the thing and {Marco}'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"a5320000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.set_notification_preference('digest_thanks', false);
reset role;

select is_empty(
  $$ select 1
     from private.morning_digest('a1000000-0000-4000-8000-000000000002', (now() at time zone 'Europe/Rome')::date) d
     where d.line = 'thanks' $$,
  'CA-7: with digest_thanks off there is no line thanks'
);

-- ---------------------------------------------------------------------------
-- CA-4: the thanks go with their thing.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
update public.todos set done_at = null where id = 'a5320000-dddd-4000-8000-000000000001';
delete from public.todos where id = 'a5320000-dddd-4000-8000-000000000005';
reset role;

select is_empty(
  $$ select 1 from public.todo_thanks t where t.todo_id = 'a5320000-dddd-4000-8000-000000000001' $$,
  'CA-4: the thing back to do has no thanks'
);
select is_empty(
  $$ select 1 from public.todo_thanks t where t.todo_id = 'a5320000-dddd-4000-8000-000000000005' $$,
  'CA-4: the deleted thing has no thanks'
);

-- Done again by Marco, made «Solo io»: no thanks survives a change of «fatto da» either.
insert into public.todo_thanks (household_id, todo_id, giver_member_id, recipient_member_id)
values ('11111111-1111-4111-8111-111111111111', 'a5320000-dddd-4000-8000-000000000002',
        'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001');
update public.todos set done_by_member_id = 'a5320000-bbbb-4000-8000-000000000003'
where id = 'a5320000-dddd-4000-8000-000000000002';
select is_empty(
  $$ select 1 from public.todo_thanks t where t.todo_id = 'a5320000-dddd-4000-8000-000000000002' $$,
  'when «fatto da» changes, the thanks go'
);

-- anon.
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.todo_thanks $$, '42501', null, 'anon cannot read todo_thanks');
select throws_ok(
  $$ select public.give_thanks('a5320000-dddd-4000-8000-000000000001') $$,
  '42501', null, 'anon cannot call give_thanks'
);
reset role;

select * from finish();
rollback;
