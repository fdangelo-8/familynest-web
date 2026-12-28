-- The step after the confirmation of the address, kept on the server (issue #1105, A20 #553
-- CA-S14b): public.after_confirm_step, private.after_confirm_steps, the trigger
-- on_auth_user_email_confirmed_after_confirm_step, get_after_confirm_step(),
-- advance_after_confirm_step(), finish_after_confirm_step().
-- Seed: Marco (aaaaaaaa…01, Casa D'Angelo) and Giulia (bbbbbbbb…01, Casa Bianchi), created
-- already confirmed. Accounts of this test (f1105000-…), all created unconfirmed:
--   01 A, mail and password          02 B, mail and password
--   03 Google only (empty password)  04 email identity, no password
--   05 mail and password, then confirmed through Google (as Supabase Auth does it: email
--      identity and password removed, Google identity added, then the confirmation)
--   06 mail and password, created already confirmed
-- Sessions: the amr claim of the token says how the session was opened.
begin;
create extension if not exists pgtap with schema extensions;

select plan(61);

-- ---------------------------------------------------------------------------
-- Schema and privileges
-- ---------------------------------------------------------------------------
select enum_has_labels(
  'public', 'after_confirm_step', array['none', 'password', 'consents'],
  'after_confirm_step labels'
);
select has_table('private', 'after_confirm_steps', 'after_confirm_steps exists in private');
select hasnt_table('public', 'after_confirm_steps', 'no after_confirm_steps in the exposed schema');
select columns_are(
  'private', 'after_confirm_steps', array['id', 'user_id', 'step', 'created_at', 'updated_at'],
  'after_confirm_steps has only the account, the step and two instants'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'private.after_confirm_steps'::regclass)
  and not exists (select 1 from pg_policy p where p.polrelid = 'private.after_confirm_steps'::regclass),
  'RLS is enabled, with no policy'
);
select has_index(
  'private', 'after_confirm_steps', 'after_confirm_steps_user_id_key', array['user_id'],
  'the account is unique and indexed (foreign key)'
);
select fk_ok('private', 'after_confirm_steps', 'user_id', 'auth', 'users', 'id', 'the step belongs to an account');
select is_empty(
  $$ select r.role || ' ' || p.privilege
     from (values ('anon'), ('authenticated'), ('service_role')) r (role),
          (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) p (privilege)
     where has_table_privilege(r.role, 'private.after_confirm_steps', p.privilege) $$,
  'no API role has any privilege on the table'
);
select is_empty(
  $$ select r.role || ' ' || p.privilege
     from (values ('anon'), ('authenticated'), ('service_role')) r (role),
          (values ('select'), ('insert'), ('update'), ('references')) p (privilege)
     where has_any_column_privilege(r.role, 'private.after_confirm_steps', p.privilege) $$,
  'no API role has any column privilege on the table'
);
select has_function('public', 'get_after_confirm_step', array[]::text[], 'get_after_confirm_step() takes no id');
select has_function('public', 'advance_after_confirm_step', array[]::text[], 'advance_after_confirm_step() takes no id');
select has_function('public', 'finish_after_confirm_step', array[]::text[], 'finish_after_confirm_step() takes no id');
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in ('public.get_after_confirm_step()'::regprocedure,
                   'public.advance_after_confirm_step()'::regprocedure,
                   'public.finish_after_confirm_step()'::regprocedure,
                   'private.start_after_confirm_step()'::regprocedure)),
  'the three RPCs and the trigger are security definer with an empty search_path'
);
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.session_opened_from_mail_link()'::regprocedure),
  'the check of the session runs as its caller with an empty search_path'
);
select is_empty(
  $$ select r.role || ' ' || f.fn
     from (values ('anon'), ('service_role'), ('public')) r (role),
          (values ('public.get_after_confirm_step()'), ('public.advance_after_confirm_step()'),
                  ('public.finish_after_confirm_step()')) f (fn)
     where has_function_privilege(r.role, f.fn, 'execute') $$,
  'anon, service_role and public cannot execute the three RPCs'
);
select ok(
  has_function_privilege('authenticated', 'public.get_after_confirm_step()', 'execute')
  and has_function_privilege('authenticated', 'public.advance_after_confirm_step()', 'execute')
  and has_function_privilege('authenticated', 'public.finish_after_confirm_step()', 'execute'),
  'authenticated executes the three RPCs'
);
select is_empty(
  $$ select r.role || ' ' || f.fn
     from (values ('anon'), ('authenticated'), ('service_role'), ('public')) r (role),
          (values ('private.start_after_confirm_step()'), ('private.session_opened_from_mail_link()')) f (fn)
     where has_function_privilege(r.role, f.fn, 'execute') $$,
  'no API role, not even the administrative key, executes the trigger or the check of the session'
);
select trigger_is(
  'auth', 'users', 'on_auth_user_email_confirmed_after_confirm_step', 'private', 'start_after_confirm_step',
  'the confirmation of the address on auth.users starts the step'
);

-- Every existing account starts with the step off.
select is_empty(
  $$ select 1 from private.after_confirm_steps $$,
  'no account has a step after the migrations and the seed'
);

-- ---------------------------------------------------------------------------
-- The trigger
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'passo-a@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'passo-b@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'passo-google@example.com', '', null,
   '{"provider":"google","providers":["google"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000004', 'authenticated', 'authenticated',
   'passo-senza-password@example.com', null, null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000005', 'authenticated', 'authenticated',
   'passo-poi-google@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000006', 'authenticated', 'authenticated',
   'passo-gia-confermato@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now());

insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
values
  (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000001', 'f1105000-0000-4000-8000-000000000001',
   '{"sub":"f1105000-0000-4000-8000-000000000001","email":"passo-a@example.com"}', 'email', now(), now()),
  (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000002', 'f1105000-0000-4000-8000-000000000002',
   '{"sub":"f1105000-0000-4000-8000-000000000002","email":"passo-b@example.com"}', 'email', now(), now()),
  (gen_random_uuid(), 'google-sub-1105-3', 'f1105000-0000-4000-8000-000000000003',
   '{"sub":"google-sub-1105-3","email":"passo-google@example.com"}', 'google', now(), now()),
  (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000004', 'f1105000-0000-4000-8000-000000000004',
   '{"sub":"f1105000-0000-4000-8000-000000000004","email":"passo-senza-password@example.com"}', 'email', now(), now()),
  (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000005', 'f1105000-0000-4000-8000-000000000005',
   '{"sub":"f1105000-0000-4000-8000-000000000005","email":"passo-poi-google@example.com"}', 'email', now(), now()),
  (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000006', 'f1105000-0000-4000-8000-000000000006',
   '{"sub":"f1105000-0000-4000-8000-000000000006","email":"passo-gia-confermato@example.com"}', 'email', now(), now());

select is_empty(
  $$ select 1 from private.after_confirm_steps $$,
  'creating accounts (confirmed or not) starts no step'
);

-- The confirmation, as Supabase Auth writes it (only confirmation_token and email_confirmed_at).
update auth.users set confirmation_token = '', email_confirmed_at = now()
where id in ('f1105000-0000-4000-8000-000000000001', 'f1105000-0000-4000-8000-000000000002',
             'f1105000-0000-4000-8000-000000000003', 'f1105000-0000-4000-8000-000000000004');

select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000001'),
  'password'::public.after_confirm_step,
  'the confirmation of an account with mail and password starts the step at «password» (A)'
);
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000002'),
  'password'::public.after_confirm_step,
  'the confirmation of an account with mail and password starts the step at «password» (B)'
);
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000003' $$,
  'a Google account (no password, no email identity) has no step'
);
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000004' $$,
  'an account without a password has no step'
);

-- Confirmed through Google, as Supabase Auth does it for an unconfirmed account.
delete from auth.identities where user_id = 'f1105000-0000-4000-8000-000000000005' and provider = 'email';
update auth.users set encrypted_password = null where id = 'f1105000-0000-4000-8000-000000000005';
insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
values (gen_random_uuid(), 'google-sub-1105-5', 'f1105000-0000-4000-8000-000000000005',
        '{"sub":"google-sub-1105-5","email":"passo-poi-google@example.com"}', 'google', now(), now());
update auth.users set confirmation_token = '', email_confirmed_at = now()
where id = 'f1105000-0000-4000-8000-000000000005';
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000005' $$,
  'an account confirmed through Google has no step'
);

-- An account already confirmed: a new instant of confirmation starts nothing.
update auth.users set email_confirmed_at = now() + interval '1 second'
where id in ('f1105000-0000-4000-8000-000000000006', 'aaaaaaaa-0000-4000-8000-000000000001');
select is_empty(
  $$ select 1 from private.after_confirm_steps s
     where s.user_id in ('f1105000-0000-4000-8000-000000000006', 'aaaaaaaa-0000-4000-8000-000000000001') $$,
  'an account already confirmed gets no step when email_confirmed_at changes again'
);

-- Other changes of a confirmed account in the step do not touch it.
update auth.users set encrypted_password = '$2a$10$zyxwvutsrqponmlkjihgfedcbazyxwvutsrqponmlkjihgfedcba98'
where id = 'f1105000-0000-4000-8000-000000000001';
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000001'),
  'password'::public.after_confirm_step,
  'a change of the password alone does not move the step'
);

-- ---------------------------------------------------------------------------
-- Anonymous and administrative key: no access
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select public.get_after_confirm_step() $$, '42501', null, 'anon cannot read a step');
select throws_ok($$ select public.advance_after_confirm_step() $$, '42501', null, 'anon cannot advance a step');
select throws_ok($$ select public.finish_after_confirm_step() $$, '42501', null, 'anon cannot finish a step');
select throws_ok($$ select 1 from private.after_confirm_steps $$, '42501', null, 'anon cannot read the table');

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok($$ select public.get_after_confirm_step() $$, '42501', null, 'service_role cannot read a step');
select throws_ok($$ select public.finish_after_confirm_step() $$, '42501', null, 'service_role cannot finish a step');

-- ---------------------------------------------------------------------------
-- Reading: each account only its own step
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"otp","timestamp":1}]}';
select is(public.get_after_confirm_step(), 'password'::public.after_confirm_step, 'A reads its step: «password»');
select throws_ok($$ select 1 from private.after_confirm_steps $$, '42501', null, 'A cannot read the table');
select throws_ok(
  $$ insert into private.after_confirm_steps (user_id, step) values ('f1105000-0000-4000-8000-000000000002', 'consents') $$,
  '42501', null, 'A cannot write the step of B in the table'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"password","timestamp":1}]}';
select is(public.get_after_confirm_step(), 'none'::public.after_confirm_step, 'Marco (seed) reads «none»');

set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000003","role":"authenticated","amr":[{"method":"oauth","timestamp":1}]}';
select is(public.get_after_confirm_step(), 'none'::public.after_confirm_step, 'the Google account reads «none»');

set local request.jwt.claims to '{"role":"authenticated"}';
select throws_ok($$ select public.get_after_confirm_step() $$, '42501', null, 'a token without an account cannot read a step');

-- ---------------------------------------------------------------------------
-- Only a session opened from a link of the mail moves past «password»
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"password","timestamp":1}]}';
select is(public.advance_after_confirm_step(), 'password'::public.after_confirm_step,
  'A in a session opened with the password: «password» stays');
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"oauth","timestamp":1}]}';
select is(public.advance_after_confirm_step(), 'password'::public.after_confirm_step,
  'A in a session opened with a provider: «password» stays');
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.advance_after_confirm_step(), 'password'::public.after_confirm_step,
  'A in a token without amr: «password» stays');

-- The consents cannot come before the password.
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"otp","timestamp":1}]}';
select is(public.finish_after_confirm_step(), 'password'::public.after_confirm_step,
  'A cannot finish while the password is still to choose');
select is(public.get_after_confirm_step(), 'password'::public.after_confirm_step, 'A is still at «password»');

-- POST only for the writes; the reading also answers a GET.
set local request.method to 'GET';
select throws_ok($$ select public.advance_after_confirm_step() $$, 'P0001', 'use POST', 'advance refuses GET');
select throws_ok($$ select public.finish_after_confirm_step() $$, 'P0001', 'use POST', 'finish refuses GET');
select is(public.get_after_confirm_step(), 'password'::public.after_confirm_step, 'the reading answers a GET');
set local request.method to 'POST';

-- B moves on first: A does not.
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000002","role":"authenticated","amr":[{"method":"email/signup","timestamp":1}]}';
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'B in the session of the confirmation link (PKCE): «consents»');
reset role;
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000001'),
  'password'::public.after_confirm_step,
  'the advance of B leaves A at «password»'
);

-- A in the session of the confirmation link (token_hash).
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"otp","timestamp":1}]}';
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'A in the session of the confirmation link: «consents»');
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'advancing again changes nothing');
select is(public.get_after_confirm_step(), 'consents'::public.after_confirm_step, 'A reads «consents»');

-- After the password, any session of the account finishes the step (the other sessions are
-- closed by the page when the password is saved).
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"password","timestamp":2}]}';
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step, 'A finishes: «none»');
select is(public.get_after_confirm_step(), 'none'::public.after_confirm_step, 'A reads «none»');
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step, 'finishing again changes nothing');
select is(public.advance_after_confirm_step(), 'none'::public.after_confirm_step, 'advancing without a step changes nothing');

-- B was not touched by A.
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000002","role":"authenticated","amr":[{"method":"email/signup","timestamp":1}]}';
select is(public.get_after_confirm_step(), 'consents'::public.after_confirm_step, 'the end of A leaves B at «consents»');

reset role;
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000001' $$,
  'the row of A is gone at the end of the step'
);

-- ---------------------------------------------------------------------------
-- The other links of the mail, and amr written as strings
-- ---------------------------------------------------------------------------
update private.after_confirm_steps set step = 'password' where user_id = 'f1105000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000002","role":"authenticated","amr":["recovery"]}';
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'a session of «Password dimenticata» (amr as a string) moves on');
reset role;
update private.after_confirm_steps set step = 'password' where user_id = 'f1105000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000002","role":"authenticated","amr":[{"method":"password","timestamp":1},{"method":"magiclink","timestamp":2}]}';
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'a session with a magic link among its methods moves on');
reset role;

-- ---------------------------------------------------------------------------
-- The step goes with the account
-- ---------------------------------------------------------------------------
delete from auth.users where id = 'f1105000-0000-4000-8000-000000000002';
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000002' $$,
  'deleting the account deletes its step'
);

select * from finish();
rollback;
