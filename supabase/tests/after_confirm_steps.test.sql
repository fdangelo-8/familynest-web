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
--   07 mail and password, for the forced error of the trigger and a second confirmation
--   08 … 11 the cases of #1109 (administrative API, tokens of the confirmation mail)
--   12 … 14 option A of #1109 (magic and recovery links)
--   15 … 17 magic and recovery links without a password (Auth v2.198+), and on an account
--      already confirmed
-- A confirmation starts the step only after a confirmation mail (#1109): the fixtures write
-- confirmation_token and confirmation_sent_at as the sign-up of Supabase Auth does.
-- Sessions: the amr claim of the token says how the session was opened.
begin;
create extension if not exists pgtap with schema extensions;

select plan(96);

-- A write RPC called with an HTTP method of the Data API: P0001 'use POST'. The method goes
-- back to POST after the check. Created in pg_temp: gone with the session.
create function pg_temp.refuses_method(p_fn text, p_method text)
returns setof text
language plpgsql
as $$
begin
  perform set_config('request.method', p_method, true);
  return query select throws_ok(
    format('select %s()', p_fn), 'P0001', 'use POST',
    format('%s refuses %s', p_fn, p_method)
  );
  perform set_config('request.method', 'POST', true);
end;
$$;
grant execute on function pg_temp.refuses_method(text, text) to authenticated;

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

-- The confirmation mail of the sign-up, as Supabase Auth prepares it (#1109): the token and
-- the instant of the mail, written with an UPDATE that does not touch email_confirmed_at.
-- 03 gets one too, so that its case checks the password and identity condition.
update auth.users
set confirmation_token = 'test-1109-' || id::text,
    confirmation_sent_at = now()
where id in ('f1105000-0000-4000-8000-000000000001', 'f1105000-0000-4000-8000-000000000002',
             'f1105000-0000-4000-8000-000000000003', 'f1105000-0000-4000-8000-000000000004',
             'f1105000-0000-4000-8000-000000000005');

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
-- Second review of #1110: with a link of the mail the email identity is enough; the password
-- is chosen in the step.
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000004'),
  'password'::public.after_confirm_step,
  'an account without a password confirmed with the link starts at «password» (it chooses it in the step)'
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

-- POST only for the writes, every other method refused before reading (pg_temp.refuses_method,
-- top of the file); the reading also answers a GET.
select pg_temp.refuses_method(f.fn, m.method)
from (values ('public.advance_after_confirm_step'), ('public.finish_after_confirm_step')) f (fn),
     (values ('GET'), ('HEAD'), ('PUT'), ('PATCH'), ('DELETE')) m (method)
order by f.fn, m.method;
set local request.method to 'GET';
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

-- The end of the step, too, only in a session opened from a link of the mail.
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"password","timestamp":2}]}';
select is(public.finish_after_confirm_step(), 'consents'::public.after_confirm_step,
  'A in a session opened with the password: «consents» stays');
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"oauth","timestamp":2}]}';
select is(public.finish_after_confirm_step(), 'consents'::public.after_confirm_step,
  'A in a session opened with a provider: «consents» stays');
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.finish_after_confirm_step(), 'consents'::public.after_confirm_step,
  'A in a token without amr: «consents» stays');
select is(public.get_after_confirm_step(), 'consents'::public.after_confirm_step, 'A is still at «consents»');

set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"otp","timestamp":1}]}';
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step,
  'A in the session of the confirmation link finishes: «none»');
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
-- The trigger on an error: the confirmation fails and is rolled back
-- (decision of the coordinator on PR #1106: the link of the mail can be used again)
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        confirmation_token, confirmation_sent_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000007', 'authenticated', 'authenticated',
        'passo-errore@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
        'test-1109-07', now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now());
insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
values (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000007', 'f1105000-0000-4000-8000-000000000007',
        '{"sub":"f1105000-0000-4000-8000-000000000007","email":"passo-errore@example.com"}', 'email', now(), now());

-- A forced error on the write of the step (gone with the rollback of the test).
create function public.test_1105_forced_error()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'forced' using errcode = current_setting('test.forced_errcode');
end;
$$;
create trigger test_1105_forced_error
  before insert on private.after_confirm_steps
  for each row execute function public.test_1105_forced_error();

set local test.forced_errcode to '55P03';
select throws_ok(
  $$ update auth.users set confirmation_token = '', email_confirmed_at = now()
     where id = 'f1105000-0000-4000-8000-000000000007' $$,
  '55P03', null,
  'an error while writing the step makes the confirmation fail'
);
select is(
  (select u.email_confirmed_at from auth.users u where u.id = 'f1105000-0000-4000-8000-000000000007'),
  null,
  'the failed confirmation is rolled back: the address is still unconfirmed'
);
set local test.forced_errcode to '23514';
select throws_ok(
  $$ update auth.users set confirmation_token = '', email_confirmed_at = now()
     where id = 'f1105000-0000-4000-8000-000000000007' $$,
  '23514', null,
  'an error of class 23 makes the confirmation fail too (raised again without detail)'
);

drop trigger test_1105_forced_error on private.after_confirm_steps;
update auth.users set confirmation_token = '', email_confirmed_at = now()
where id = 'f1105000-0000-4000-8000-000000000007';
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000007'),
  'password'::public.after_confirm_step,
  'without the error the same confirmation works again and starts the step'
);

-- An account confirmed again after losing the confirmation goes back to «password».
update private.after_confirm_steps set step = 'consents' where user_id = 'f1105000-0000-4000-8000-000000000007';
update auth.users
set email_confirmed_at = null, confirmation_token = 'test-1109-07-again', confirmation_sent_at = now()
where id = 'f1105000-0000-4000-8000-000000000007';
update auth.users set confirmation_token = '', email_confirmed_at = now()
where id = 'f1105000-0000-4000-8000-000000000007';
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000007'),
  'password'::public.after_confirm_step,
  'a new confirmation starts the step again at «password»'
);

-- ---------------------------------------------------------------------------
-- #1109: only a confirmation of the mail that was sent starts the step
-- ---------------------------------------------------------------------------
-- 08 administrative API with «email_confirm: true»: INSERT with email_confirmed_at null and
--    no mail, then the UPDATE of the confirmation in the same transaction (as Supabase Auth
--    does it). 09 sign-up whose token is only in auth.one_time_tokens. 10 a mail instant but
--    no token. 11 a token but no mail instant.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        confirmation_token, confirmation_sent_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000008', 'authenticated', 'authenticated',
   'passo-admin@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null, '', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000009', 'authenticated', 'authenticated',
   'passo-ott@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null, '', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000010', 'authenticated', 'authenticated',
   'passo-senza-token@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null, '', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000011', 'authenticated', 'authenticated',
   'passo-senza-invio@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null, 'test-1109-11', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now());
insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
select gen_random_uuid(), u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now()
from auth.users u
where u.id in ('f1105000-0000-4000-8000-000000000008', 'f1105000-0000-4000-8000-000000000009',
               'f1105000-0000-4000-8000-000000000010', 'f1105000-0000-4000-8000-000000000011');
insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
values (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000009', 'confirmation_token', 'test-1109-09',
        'passo-ott@example.com', now(), now());

update auth.users set confirmation_token = '', email_confirmed_at = now()
where id in ('f1105000-0000-4000-8000-000000000008', 'f1105000-0000-4000-8000-000000000009',
             'f1105000-0000-4000-8000-000000000010', 'f1105000-0000-4000-8000-000000000011');

select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000008' $$,
  '#1109 CA-1: an account confirmed by the administrative API at its creation has no step'
);
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000009'),
  'password'::public.after_confirm_step,
  '#1109 CA-2: a sign-up confirmed with the link (token in auth.one_time_tokens) starts at «password»'
);
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000010' $$,
  '#1109: a mail instant without any token is not enough'
);
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000011' $$,
  '#1109: a token without the instant of the mail is not enough'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000008","role":"authenticated","amr":[{"method":"password","timestamp":1}]}';
select is(public.get_after_confirm_step(), 'none'::public.after_confirm_step,
  '#1109 CA-1: the account of the administrative API reads «none»');
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000006","role":"authenticated","amr":[{"method":"password","timestamp":1}]}';
select is(public.get_after_confirm_step(), 'none'::public.after_confirm_step,
  '#1109 CA-1: an account inserted already confirmed (confirmation_sent_at null) reads «none»');
set local request.jwt.claims to '{"sub":"f1105000-0000-4000-8000-000000000009","role":"authenticated","amr":[{"method":"otp","timestamp":1}]}';
select is(public.get_after_confirm_step(), 'password'::public.after_confirm_step,
  '#1109 CA-2: the account that confirmed with the link reads «password»');
reset role;

-- ---------------------------------------------------------------------------
-- #1109 option A: a magic or recovery link also confirms the address
-- ---------------------------------------------------------------------------
-- As Supabase Auth v2.197.0 does it (local stack): the link of the mail writes
-- recovery_token, recovery_sent_at and a one-time token recovery_token; the verify first
-- empties recovery_token and deletes the one-time token, then confirms.
-- 12 created unconfirmed without mail, then a magic link (token in the row and in
--    auth.one_time_tokens). 13 recovery_sent_at but no code ever. 14 a recovery link whose
--    code is only in auth.one_time_tokens.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000012', 'authenticated', 'authenticated',
   'passo-link-magico@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000013', 'authenticated', 'authenticated',
   'passo-recupero-senza-codice@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000014', 'authenticated', 'authenticated',
   'passo-recupero@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now());
insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
select gen_random_uuid(), u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now()
from auth.users u
where u.id in ('f1105000-0000-4000-8000-000000000012', 'f1105000-0000-4000-8000-000000000013',
               'f1105000-0000-4000-8000-000000000014');

-- The mails (the link of the administrative API, or /otp and /recover).
update auth.users set recovery_token = 'test-1109-12', recovery_sent_at = now()
where id = 'f1105000-0000-4000-8000-000000000012';
update auth.users set recovery_token = '', recovery_sent_at = now()
where id in ('f1105000-0000-4000-8000-000000000013', 'f1105000-0000-4000-8000-000000000014');
insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
values
  (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000012', 'recovery_token', 'test-1109-12',
   'passo-link-magico@example.com', now(), now()),
  (gen_random_uuid(), 'f1105000-0000-4000-8000-000000000014', 'recovery_token', 'test-1109-14',
   'passo-recupero@example.com', now(), now());

-- 13 first, while no code of 12 or 14 has been used.
update auth.users set email_confirmed_at = now() where id = 'f1105000-0000-4000-8000-000000000013';
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000013' $$,
  '#1109: recovery_sent_at without any code of the mail gives no step'
);

-- 12: the verify of the magic link.
update auth.users set recovery_token = '' where id = 'f1105000-0000-4000-8000-000000000012';
delete from auth.one_time_tokens where user_id = 'f1105000-0000-4000-8000-000000000012';
update auth.users set confirmation_token = '', email_confirmed_at = now()
where id = 'f1105000-0000-4000-8000-000000000012';
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000012'),
  'password'::public.after_confirm_step,
  '#1109: an account confirmed with a magic link starts at «password»'
);

-- 14: the verify of the recovery link, code only in auth.one_time_tokens.
delete from auth.one_time_tokens where user_id = 'f1105000-0000-4000-8000-000000000014';
update auth.users set confirmation_token = '', email_confirmed_at = now()
where id = 'f1105000-0000-4000-8000-000000000014';
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000014'),
  'password'::public.after_confirm_step,
  '#1109: an account confirmed with a recovery link starts at «password»'
);

-- Without a password (Supabase Auth from v2.198.0: the password of an unconfirmed account is
-- emptied when a magic link is requested, and before a magic or recovery link confirms).
-- 15 magic link, password already gone at the request. 16 recovery link, password emptied in
-- the verify before the confirmation. 17 already confirmed, then a magic link.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000015', 'authenticated', 'authenticated',
   'passo-magico-senza-password@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000016', 'authenticated', 'authenticated',
   'passo-recupero-senza-password@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null,
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f1105000-0000-4000-8000-000000000017', 'authenticated', 'authenticated',
   'passo-magico-gia-confermato@example.com', '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now());
insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
select gen_random_uuid(), u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now()
from auth.users u
where u.id in ('f1105000-0000-4000-8000-000000000015', 'f1105000-0000-4000-8000-000000000016',
               'f1105000-0000-4000-8000-000000000017');

-- The mails: for 15 the password goes already at the request.
update auth.users set encrypted_password = null where id = 'f1105000-0000-4000-8000-000000000015';
update auth.users set recovery_token = 'test-1109-' || id::text, recovery_sent_at = now()
where id in ('f1105000-0000-4000-8000-000000000015', 'f1105000-0000-4000-8000-000000000016',
             'f1105000-0000-4000-8000-000000000017');
insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
select gen_random_uuid(), u.id, 'recovery_token', 'test-1109-' || u.id::text, u.email, now(), now()
from auth.users u
where u.id in ('f1105000-0000-4000-8000-000000000015', 'f1105000-0000-4000-8000-000000000016',
               'f1105000-0000-4000-8000-000000000017');

-- 15: the verify of the magic link.
update auth.users set recovery_token = '' where id = 'f1105000-0000-4000-8000-000000000015';
delete from auth.one_time_tokens where user_id = 'f1105000-0000-4000-8000-000000000015';
update auth.users set confirmation_token = '', email_confirmed_at = now()
where id = 'f1105000-0000-4000-8000-000000000015';
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000015'),
  'password'::public.after_confirm_step,
  'a magic link without a password (Auth v2.198+) starts at «password»'
);

-- 16: the verify of the recovery link, which empties the password before confirming.
update auth.users set recovery_token = '' where id = 'f1105000-0000-4000-8000-000000000016';
delete from auth.one_time_tokens where user_id = 'f1105000-0000-4000-8000-000000000016';
update auth.users set encrypted_password = null where id = 'f1105000-0000-4000-8000-000000000016';
update auth.users set confirmation_token = '', email_confirmed_at = now()
where id = 'f1105000-0000-4000-8000-000000000016';
select is(
  (select s.step from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000016'),
  'password'::public.after_confirm_step,
  'a recovery link without a password (Auth v2.198+) starts at «password»'
);

-- 17: the magic link of an account already confirmed (a sign-in, no confirmation).
update auth.users set recovery_token = '' where id = 'f1105000-0000-4000-8000-000000000017';
delete from auth.one_time_tokens where user_id = 'f1105000-0000-4000-8000-000000000017';
update auth.users set last_sign_in_at = now() where id = 'f1105000-0000-4000-8000-000000000017';
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000017' $$,
  'a magic link on an account already confirmed gives no step'
);

-- The code used just before by another account (17) does not count for 08, again
-- unconfirmed and with the instant of a recovery mail but no code of its own.
update auth.users set email_confirmed_at = null, recovery_sent_at = now()
where id = 'f1105000-0000-4000-8000-000000000008';
update auth.users set email_confirmed_at = now() where id = 'f1105000-0000-4000-8000-000000000008';
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id = 'f1105000-0000-4000-8000-000000000008' $$,
  '#1109: the code used by another account gives no step'
);
-- 08 back as the administrative API left it, for the cleanup below.
update auth.users set recovery_sent_at = null where id = 'f1105000-0000-4000-8000-000000000008';

select is_empty(
  $$ select r.role
     from (values ('anon'), ('authenticated'), ('service_role'), ('public')) r (role)
     where has_function_privilege(r.role, 'private.note_after_confirm_mail_code_used()', 'execute')
        or has_function_privilege(r.role, 'private.remove_after_confirm_steps_without_mail()', 'execute') $$,
  'no API role executes the triggers of the mail codes or the cleanup'
);

-- ---------------------------------------------------------------------------
-- #1109: the cleanup of the steps written by mistake
-- ---------------------------------------------------------------------------
-- 06 (inserted already confirmed) and 08 (administrative API) get a row by hand, as the
-- trigger of #1105 wrote it. 07, 09, 12 and 14 confirmed with a mail and keep theirs.
insert into private.after_confirm_steps (user_id, step)
values ('f1105000-0000-4000-8000-000000000006', 'password'),
       ('f1105000-0000-4000-8000-000000000008', 'password');
select is(private.remove_after_confirm_steps_without_mail(), 2, 'the cleanup deletes the two rows without a mail');
select is_empty(
  $$ select 1 from private.after_confirm_steps s
     where s.user_id in ('f1105000-0000-4000-8000-000000000006', 'f1105000-0000-4000-8000-000000000008') $$,
  'the accounts of the administrative API have no step any more'
);
select is(
  (select count(*)::integer from private.after_confirm_steps s
   where s.user_id in ('f1105000-0000-4000-8000-000000000007', 'f1105000-0000-4000-8000-000000000009',
                       'f1105000-0000-4000-8000-000000000012', 'f1105000-0000-4000-8000-000000000014')),
  4,
  'the accounts confirmed with a mail keep their step'
);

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
