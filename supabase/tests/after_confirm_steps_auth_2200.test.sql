-- The step after the confirmation of the address with Supabase Auth v2.200.0, the version of
-- the hosted project (issue #1116, A20 #553). The local stack and the CI run the same version
-- (supabase/.temp/gotrue-version).
--
-- Each case repeats, in the same order, the writes that Supabase Auth v2.200.0 makes on
-- auth.users and auth.one_time_tokens, as read on the local stack with the real service
-- (sign-up, magic link, recovery link; verify with token_hash and exchange of the code). Each
-- request of Auth is its own transaction: pg_temp.end_of_auth_transaction() empties the
-- setting that the triggers of the mail codes write only for the current transaction.
-- What Auth v2.200.0 does (and v2.197.0 did not):
-- - a magic link asked for an account not yet confirmed empties its password in a first
--   transaction, then sends a new confirmation mail (confirmation_token), not a magic link;
-- - a recovery link of an account not yet confirmed empties recovery_token, deletes every
--   one-time token of the account, empties the password and only then confirms the address.
-- The amr of the session, as Auth writes it: 'otp' for verifyOtp with token_hash (/auth/confirm,
-- /auth/recupero); 'email/signup' or 'recovery' for the exchange of the code (/auth/callback);
-- 'password' for a sign-in with the password.
-- Accounts of this test (f1116000-…), all created as the sign-up of Auth does:
--   01 confirmation, token_hash          02 confirmation, code
--   03 magic link, token_hash            04 magic link, code
--   05 recovery, token_hash              06 recovery, code
--   07 signed in with the password after the confirmation
--   08 magic link on an account already confirmed (a sign-in)
--   09 created with the administrative API («email_confirm: true»)
--   10 sign-up twice before the confirmation
begin;
create extension if not exists pgtap with schema extensions;

select plan(35);

-- ---------------------------------------------------------------------------
-- What Supabase Auth v2.200.0 writes
-- ---------------------------------------------------------------------------
-- End of a request of Auth: the setting of the mail codes lives only in its transaction.
create function pg_temp.end_of_auth_transaction()
returns void
language sql
as $$
  select set_config('familynest.after_confirm_mail_code_user', '', true);
$$;

-- POST /signup: the account, its email identity, then the confirmation mail.
create function pg_temp.sign_up(p_id uuid, p_email text)
returns void
language plpgsql
as $$
begin
  perform pg_temp.end_of_auth_transaction();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          confirmation_token, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
          '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null, '',
          '{"provider":"email","providers":["email"]}', '{}', now(), now());
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), p_id::text, p_id, jsonb_build_object('sub', p_id::text, 'email', p_email),
          'email', now(), now());
  perform pg_temp.confirmation_mail(p_id, false);
end;
$$;

-- A confirmation mail (sign-up, resend, sign-up again, magic link of an unconfirmed account).
create function pg_temp.confirmation_mail(p_id uuid, p_new_transaction boolean)
returns void
language plpgsql
as $$
begin
  if p_new_transaction then
    perform pg_temp.end_of_auth_transaction();
  end if;
  update auth.users
  set confirmation_sent_at = now(), confirmation_token = 'test-1116-c-' || gen_random_uuid()::text, updated_at = now()
  where id = p_id;
  delete from auth.one_time_tokens where token_type = 'confirmation_token' and user_id = p_id;
  insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
  select gen_random_uuid(), u.id, 'confirmation_token', u.confirmation_token, u.email, now(), now()
  from auth.users u where u.id = p_id;
end;
$$;

-- POST /otp for an account not yet confirmed: the password goes (one transaction), then a
-- confirmation mail (another one).
create function pg_temp.magic_link_unconfirmed(p_id uuid)
returns void
language plpgsql
as $$
begin
  perform pg_temp.end_of_auth_transaction();
  update auth.users set encrypted_password = null, updated_at = now() where id = p_id;
  perform pg_temp.confirmation_mail(p_id, true);
end;
$$;

-- POST /recover, and POST /otp for an account already confirmed: a recovery code.
create function pg_temp.recovery_mail(p_id uuid)
returns void
language plpgsql
as $$
begin
  perform pg_temp.end_of_auth_transaction();
  update auth.users
  set recovery_sent_at = now(), recovery_token = 'test-1116-r-' || gen_random_uuid()::text, updated_at = now()
  where id = p_id;
  delete from auth.one_time_tokens where token_type = 'recovery_token' and user_id = p_id;
  insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
  select gen_random_uuid(), u.id, 'recovery_token', u.recovery_token, u.email, now(), now()
  from auth.users u where u.id = p_id;
end;
$$;

-- Verify of a confirmation code (token_hash, or the link that gives a code).
create function pg_temp.verify_confirmation(p_id uuid)
returns void
language plpgsql
as $$
begin
  perform pg_temp.end_of_auth_transaction();
  update auth.users set confirmation_token = '', email_confirmed_at = now(), updated_at = now() where id = p_id;
  update auth.users set raw_user_meta_data = raw_user_meta_data, updated_at = now() where id = p_id;
  delete from auth.one_time_tokens where user_id = p_id;
  update auth.users set last_sign_in_at = now(), updated_at = now() where id = p_id;
end;
$$;

-- Verify of a recovery code: for an account not yet confirmed, the password goes and the
-- address is confirmed in the same transaction; for a confirmed one, only a sign-in.
create function pg_temp.verify_recovery(p_id uuid)
returns void
language plpgsql
as $$
declare
  v_confirmed boolean;
begin
  perform pg_temp.end_of_auth_transaction();
  select u.email_confirmed_at is not null into v_confirmed from auth.users u where u.id = p_id;
  update auth.users set recovery_token = '', updated_at = now() where id = p_id;
  delete from auth.one_time_tokens where user_id = p_id;
  if not v_confirmed then
    update auth.users set encrypted_password = null, updated_at = now() where id = p_id;
    update auth.users set confirmation_token = '', email_confirmed_at = now(), updated_at = now() where id = p_id;
    update auth.users set raw_user_meta_data = raw_user_meta_data, updated_at = now() where id = p_id;
    delete from auth.one_time_tokens where user_id = p_id;
  end if;
  update auth.users set last_sign_in_at = now(), updated_at = now() where id = p_id;
end;
$$;

-- POST /admin/users with «email_confirm: true»: one transaction, no mail.
create function pg_temp.admin_create_confirmed(p_id uuid, p_email text)
returns void
language plpgsql
as $$
begin
  perform pg_temp.end_of_auth_transaction();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          confirmation_token, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
          '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null, '',
          '{"provider":"email","providers":["email"]}', '{}', now(), now());
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), p_id::text, p_id, jsonb_build_object('sub', p_id::text, 'email', p_email),
          'email', now(), now());
  update auth.users set confirmation_token = '', email_confirmed_at = now(), updated_at = now() where id = p_id;
  delete from auth.one_time_tokens where user_id = p_id;
end;
$$;

-- The session of the account, opened with the given method (amr of the token).
create function pg_temp.session_of(p_id uuid, p_method text)
returns void
language sql
as $$
  select set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', p_id::text, 'role', 'authenticated',
                       'amr', jsonb_build_array(jsonb_build_object('method', p_method, 'timestamp', 1)))::text,
    true
  );
$$;

create function pg_temp.step_of(p_id uuid)
returns public.after_confirm_step
language sql
as $$
  select s.step from private.after_confirm_steps s where s.user_id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- The schema of Auth is the one of the hosted project
-- ---------------------------------------------------------------------------
-- link_token_hash arrives with Auth v2.198.0: the CI no longer runs v2.197.0.
select has_column('auth', 'one_time_tokens', 'link_token_hash',
  'the schema of Auth is v2.198.0 or later (one_time_tokens.link_token_hash)');

-- ---------------------------------------------------------------------------
-- Confirmation link
-- ---------------------------------------------------------------------------
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000001', 'passo-1116-conferma@example.com');
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000002', 'passo-1116-conferma-codice@example.com');
select is_empty(
  $$ select 1 from private.after_confirm_steps s where s.user_id::text like 'f1116000-%' $$,
  'the sign-up starts no step before the confirmation'
);
select pg_temp.verify_confirmation('f1116000-0000-4000-8000-000000000001');
select pg_temp.verify_confirmation('f1116000-0000-4000-8000-000000000002');
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000001'), 'password'::public.after_confirm_step,
  'confirmation link (token_hash): the step starts at «password»');
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000002'), 'password'::public.after_confirm_step,
  'confirmation link (code): the step starts at «password»');

select pg_temp.session_of('f1116000-0000-4000-8000-000000000001', 'otp');
set local role authenticated;
select is(public.get_after_confirm_step(), 'password'::public.after_confirm_step,
  'confirmation link (token_hash), amr otp: get reads «password»');
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'confirmation link (token_hash), amr otp: the password moves the step to «consents»');
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step,
  'confirmation link (token_hash), amr otp: the consents close the step');
reset role;
select pg_temp.session_of('f1116000-0000-4000-8000-000000000002', 'email/signup');
set local role authenticated;
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'confirmation link (code), amr email/signup: the password moves the step to «consents»');
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step,
  'confirmation link (code), amr email/signup: the consents close the step');
reset role;

-- ---------------------------------------------------------------------------
-- Magic link of an account not yet confirmed
-- ---------------------------------------------------------------------------
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000003', 'passo-1116-magico@example.com');
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000004', 'passo-1116-magico-codice@example.com');
select pg_temp.magic_link_unconfirmed('f1116000-0000-4000-8000-000000000003');
select pg_temp.magic_link_unconfirmed('f1116000-0000-4000-8000-000000000004');
select ok(
  (select bool_and(u.encrypted_password is null and u.email_confirmed_at is null)
   from auth.users u
   where u.id in ('f1116000-0000-4000-8000-000000000003', 'f1116000-0000-4000-8000-000000000004'))
  and pg_temp.step_of('f1116000-0000-4000-8000-000000000003') is null
  and pg_temp.step_of('f1116000-0000-4000-8000-000000000004') is null,
  'magic link asked: the password is gone, the address is not confirmed, no step yet'
);
select pg_temp.verify_confirmation('f1116000-0000-4000-8000-000000000003');
select pg_temp.verify_confirmation('f1116000-0000-4000-8000-000000000004');
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000003'), 'password'::public.after_confirm_step,
  'magic link (token_hash), without a password: the step starts at «password»');
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000004'), 'password'::public.after_confirm_step,
  'magic link (code), without a password: the step starts at «password»');

select pg_temp.session_of('f1116000-0000-4000-8000-000000000003', 'otp');
set local role authenticated;
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'magic link (token_hash), amr otp: the password moves the step to «consents»');
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step,
  'magic link (token_hash), amr otp: the consents close the step');
reset role;
select pg_temp.session_of('f1116000-0000-4000-8000-000000000004', 'email/signup');
set local role authenticated;
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'magic link (code), amr email/signup: the password moves the step to «consents»');
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step,
  'magic link (code), amr email/signup: the consents close the step');
reset role;

-- ---------------------------------------------------------------------------
-- Recovery link of an account not yet confirmed
-- ---------------------------------------------------------------------------
-- As in Auth, the code of the sign-up mail is still on the row when the address is confirmed:
-- here the step starts by the rule of the confirmation mail. The rule of the recovery code
-- used in the same transaction is proved by cases 12-17 of after_confirm_steps.test.sql:
-- they are not duplicates.
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000005', 'passo-1116-recupero@example.com');
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000006', 'passo-1116-recupero-codice@example.com');
select pg_temp.recovery_mail('f1116000-0000-4000-8000-000000000005');
select pg_temp.recovery_mail('f1116000-0000-4000-8000-000000000006');
select is_empty(
  $$ select 1 from private.after_confirm_steps s
     where s.user_id in ('f1116000-0000-4000-8000-000000000005', 'f1116000-0000-4000-8000-000000000006') $$,
  'recovery link asked: no step yet'
);
select pg_temp.verify_recovery('f1116000-0000-4000-8000-000000000005');
select pg_temp.verify_recovery('f1116000-0000-4000-8000-000000000006');
select ok(
  (select bool_and(u.encrypted_password is null and u.email_confirmed_at is not null)
   from auth.users u
   where u.id in ('f1116000-0000-4000-8000-000000000005', 'f1116000-0000-4000-8000-000000000006')),
  'recovery link: Auth empties the password and confirms the address'
);
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000005'), 'password'::public.after_confirm_step,
  'recovery link (token_hash): the step starts at «password»');
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000006'), 'password'::public.after_confirm_step,
  'recovery link (code): the step starts at «password»');

select pg_temp.session_of('f1116000-0000-4000-8000-000000000005', 'otp');
set local role authenticated;
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'recovery link (token_hash), amr otp: the password moves the step to «consents»');
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step,
  'recovery link (token_hash), amr otp: the consents close the step');
reset role;
select pg_temp.session_of('f1116000-0000-4000-8000-000000000006', 'recovery');
set local role authenticated;
select is(public.advance_after_confirm_step(), 'consents'::public.after_confirm_step,
  'recovery link (code), amr recovery: the password moves the step to «consents»');
select is(public.finish_after_confirm_step(), 'none'::public.after_confirm_step,
  'recovery link (code), amr recovery: the consents close the step');
reset role;

-- ---------------------------------------------------------------------------
-- Sessions not opened from a link of the mail
-- ---------------------------------------------------------------------------
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000007', 'passo-1116-password@example.com');
select pg_temp.verify_confirmation('f1116000-0000-4000-8000-000000000007');
select pg_temp.session_of('f1116000-0000-4000-8000-000000000007', 'password');
set local role authenticated;
select is(public.advance_after_confirm_step(), 'password'::public.after_confirm_step,
  'amr password: the step stays at «password»');
select is(public.finish_after_confirm_step(), 'password'::public.after_confirm_step,
  'amr password: the step cannot be closed');
reset role;
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000007'), 'password'::public.after_confirm_step,
  'amr password: the row of the step is unchanged');

-- One account cannot move the step of another: the session of 01 (step closed) leaves 07.
select pg_temp.session_of('f1116000-0000-4000-8000-000000000001', 'otp');
set local role authenticated;
select is(public.advance_after_confirm_step(), 'none'::public.after_confirm_step,
  'an account without a step reads «none» from its own session');
reset role;
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000007'), 'password'::public.after_confirm_step,
  'the session of another account does not move the step');

-- ---------------------------------------------------------------------------
-- No step without a confirmation from a mail
-- ---------------------------------------------------------------------------
-- 08: confirmed, step closed, then a magic link (a recovery code for a confirmed account).
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000008', 'passo-1116-gia-confermato@example.com');
select pg_temp.verify_confirmation('f1116000-0000-4000-8000-000000000008');
delete from private.after_confirm_steps where user_id = 'f1116000-0000-4000-8000-000000000008';
select pg_temp.recovery_mail('f1116000-0000-4000-8000-000000000008');
select pg_temp.verify_recovery('f1116000-0000-4000-8000-000000000008');
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000008'), null,
  'magic link of an account already confirmed: no step');
select pg_temp.session_of('f1116000-0000-4000-8000-000000000008', 'otp');
set local role authenticated;
select is(public.get_after_confirm_step(), 'none'::public.after_confirm_step,
  'magic link of an account already confirmed: get reads «none»');
reset role;

-- 09: the administrative API (test users, seed script).
select pg_temp.admin_create_confirmed('f1116000-0000-4000-8000-000000000009', 'passo-1116-admin@example.com');
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000009'), null,
  'account created with the administrative API: no step');

-- 10: a second sign-up before the confirmation sends a new confirmation mail.
select pg_temp.sign_up('f1116000-0000-4000-8000-000000000010', 'passo-1116-due-volte@example.com');
select pg_temp.confirmation_mail('f1116000-0000-4000-8000-000000000010', true);
select is(
  (select count(*)::integer from auth.one_time_tokens t
   where t.user_id = 'f1116000-0000-4000-8000-000000000010' and t.token_type = 'confirmation_token'),
  1,
  'a second sign-up keeps one confirmation code'
);
select pg_temp.verify_confirmation('f1116000-0000-4000-8000-000000000010');
select is(pg_temp.step_of('f1116000-0000-4000-8000-000000000010'), 'password'::public.after_confirm_step,
  'a second sign-up, then the confirmation: the step starts at «password»');

-- Nobody without a session.
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok('select public.get_after_confirm_step()', '42501', null,
  'anon cannot read a step');
reset role;

select * from finish();
rollback;
