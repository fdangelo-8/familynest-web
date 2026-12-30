-- Server-side protection for changes to the identities of the account (issue #1161, point 1),
-- with Supabase Auth v2.200.0, the version of the hosted project. The local stack and the CI
-- run the same version (supabase/.temp/gotrue-version).
--
-- Each case repeats, in the same order, the writes that Supabase Auth v2.200.0 makes on
-- auth.users and auth.identities (read in its source and checked on the local stack with
-- the real service): sign-up, confirmation with a provider of an account not yet confirmed,
-- automatic linking, sign-in with a provider, change of address with double confirmation,
-- manual link and unlink, deletion of the account. The amr claim of the session is set with
-- request.jwt.claims, as Auth writes it in the token: [{"method", "timestamp"}].
-- Accounts of this test (f1161000-…):
--   01 mail, then change of address        02 Google, then change of address
--   03 Apple only (no password)            04 mail not confirmed, then Google
--   05 mail + Google (automatic linking)   06 mail + Apple (automatic linking)
--   07 mail, link and unlink with a permission
--   08 mail, link refused                  09 mail, sessions refused by the RPC
begin;
create extension if not exists pgtap with schema extensions;

select plan(80);

-- ---------------------------------------------------------------------------
-- What Supabase Auth v2.200.0 writes
-- ---------------------------------------------------------------------------
create function pg_temp.uid(p_n integer)
returns uuid
language sql
immutable
as $$
  select ('f1161000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;

-- POST /signup: the account (not confirmed, with a password), then its email identity.
create function pg_temp.sign_up_mail(p_n integer, p_email text)
returns void
language plpgsql
as $$
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change,
                          email_change_token_current, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', pg_temp.uid(p_n), 'authenticated', 'authenticated',
          p_email, '$2a$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234', null, '', '', '', '', '',
          '{"provider":"email","providers":["email"]}', '{}', now(), now());
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (pg_temp.uid(p_n)::text, pg_temp.uid(p_n),
          jsonb_build_object('sub', pg_temp.uid(p_n)::text, 'email', p_email,
                             'email_verified', false, 'phone_verified', false),
          'email', now(), now(), now());
  update auth.users set confirmation_token = 'test-1161-' || gen_random_uuid()::text,
                        confirmation_sent_at = now(), updated_at = now()
  where id = pg_temp.uid(p_n);
end;
$$;

-- POST /verify of the confirmation code.
create function pg_temp.confirm(p_n integer)
returns void
language sql
as $$
  update auth.users set confirmation_token = '', email_confirmed_at = now(), updated_at = now()
  where id = pg_temp.uid(p_n);
$$;

-- The identity data that Auth writes for Google and Apple.
create function pg_temp.provider_data(p_sub text, p_email text, p_verified boolean)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('iss', 'https://accounts.example.com', 'sub', p_sub, 'provider_id', p_sub,
                            'email', p_email, 'email_verified', p_verified, 'phone_verified', false);
$$;

-- GET /callback of Google or Apple for a new address: a new account (CreateAccount), its
-- identity, then the password is emptied and the address is confirmed.
create function pg_temp.sign_up_provider(p_n integer, p_email text, p_provider text)
returns void
language plpgsql
as $$
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change,
                          email_change_token_current, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', pg_temp.uid(p_n), 'authenticated', 'authenticated',
          p_email, '', null, '', '', '', '', '',
          jsonb_build_object('provider', p_provider, 'providers', jsonb_build_array(p_provider)),
          '{}', now(), now());
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values ('sub-' || p_provider || '-' || p_n, pg_temp.uid(p_n),
          pg_temp.provider_data('sub-' || p_provider || '-' || p_n, p_email, true),
          p_provider, now(), now(), now());
  update auth.users set encrypted_password = null, updated_at = now() where id = pg_temp.uid(p_n);
  update auth.users set raw_user_meta_data = pg_temp.provider_data('sub-' || p_provider || '-' || p_n, p_email, true),
                        updated_at = now()
  where id = pg_temp.uid(p_n);
  perform pg_temp.confirm(p_n);
end;
$$;

-- GET /callback of Google or Apple for the address of an existing account (LinkAccount):
-- the new identity, the metadata and the providers; for an account not yet confirmed,
-- the password goes, the other identities go and the address is confirmed.
create function pg_temp.provider_auto_link(p_n integer, p_provider text, p_email text, p_verified boolean)
returns void
language plpgsql
as $$
declare
  v_id uuid;
  v_confirmed boolean;
begin
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values ('sub-' || p_provider || '-' || p_n, pg_temp.uid(p_n),
          pg_temp.provider_data('sub-' || p_provider || '-' || p_n, p_email, p_verified),
          p_provider, now(), now(), now())
  returning id into v_id;
  update auth.users set raw_user_meta_data = raw_user_meta_data || jsonb_build_object('email', p_email),
                        updated_at = now()
  where id = pg_temp.uid(p_n);
  update auth.users set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('provider', p_provider),
                        updated_at = now()
  where id = pg_temp.uid(p_n);
  select u.email_confirmed_at is not null into v_confirmed from auth.users u where u.id = pg_temp.uid(p_n);
  if not v_confirmed then
    update auth.users set encrypted_password = null, updated_at = now() where id = pg_temp.uid(p_n);
    update auth.users set raw_user_meta_data = pg_temp.provider_data('sub-' || p_provider || '-' || p_n, p_email, p_verified),
                          updated_at = now()
    where id = pg_temp.uid(p_n);
    delete from auth.identities i where i.user_id = pg_temp.uid(p_n) and i.id <> v_id;
    update auth.users set raw_app_meta_data = jsonb_build_object('provider', p_provider,
                                                                 'providers', jsonb_build_array(p_provider)),
                          updated_at = now()
    where id = pg_temp.uid(p_n);
    perform pg_temp.confirm(p_n);
  end if;
end;
$$;

-- GET /callback of a provider already linked (AccountExists).
create function pg_temp.provider_sign_in(p_n integer, p_provider text)
returns void
language plpgsql
as $$
begin
  update auth.identities
  set identity_data = identity_data || '{"name":"Prova"}', last_sign_in_at = now(), updated_at = now()
  where user_id = pg_temp.uid(p_n) and provider = p_provider;
  update auth.users set raw_user_meta_data = raw_user_meta_data || '{"name":"Prova"}', updated_at = now()
  where id = pg_temp.uid(p_n);
  update auth.users set last_sign_in_at = now(), updated_at = now() where id = pg_temp.uid(p_n);
end;
$$;

-- PUT /user with a new address, then POST /verify of the two codes (double confirmation).
-- The second code: the email identity gets the new address, or is created when the account
-- has none; then the address of the account changes.
create function pg_temp.change_address(p_n integer, p_new_email text)
returns void
language plpgsql
as $$
begin
  update auth.users
  set email_change = p_new_email, email_change_token_current = 'test-1161-cur-' || p_n,
      email_change_token_new = 'test-1161-new-' || p_n, email_change_confirm_status = 0,
      email_change_sent_at = now(), updated_at = now()
  where id = pg_temp.uid(p_n);
  update auth.users set email_change_confirm_status = 1, email_change_token_current = '', updated_at = now()
  where id = pg_temp.uid(p_n);
  if exists (select 1 from auth.identities i where i.user_id = pg_temp.uid(p_n) and i.provider = 'email') then
    update auth.identities
    set identity_data = identity_data || jsonb_build_object('email', p_new_email, 'email_verified', true),
        updated_at = now()
    where user_id = pg_temp.uid(p_n) and provider = 'email';
  else
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (pg_temp.uid(p_n)::text, pg_temp.uid(p_n),
            jsonb_build_object('sub', pg_temp.uid(p_n)::text, 'email', p_new_email,
                               'email_verified', true, 'phone_verified', false),
            'email', now(), now(), now());
  end if;
  update auth.users
  set email = p_new_email, email_change = '', email_change_token_current = '', email_change_token_new = '',
      email_change_confirm_status = 0, updated_at = now()
  where id = pg_temp.uid(p_n);
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', p_new_email),
                             updated_at = now()
  where user_id = pg_temp.uid(p_n) and provider = 'email';
end;
$$;

-- GET /callback of a manual link (linkIdentityToUser): the new identity, then the providers.
create function pg_temp.manual_link(p_n integer, p_provider text, p_sub text, p_email text)
returns void
language plpgsql
as $$
begin
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (p_sub, pg_temp.uid(p_n), pg_temp.provider_data(p_sub, p_email, true), p_provider, now(), now(), now());
  update auth.users set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('provider', p_provider),
                        updated_at = now()
  where id = pg_temp.uid(p_n);
end;
$$;

-- DELETE /user/identities/{id}: the identity, then the address and the providers.
create function pg_temp.unlink(p_identity_id uuid)
returns void
language plpgsql
as $$
declare
  v_user uuid;
begin
  delete from auth.identities i where i.id = p_identity_id returning i.user_id into v_user;
  update auth.users set raw_app_meta_data = raw_app_meta_data, updated_at = now() where id = v_user;
end;
$$;

create function pg_temp.identity_id(p_n integer, p_provider text)
returns uuid
language sql
as $$
  select i.id from auth.identities i where i.user_id = pg_temp.uid(p_n) and i.provider = p_provider;
$$;

create function pg_temp.providers_of(p_n integer)
returns text
language sql
as $$
  select coalesce(string_agg(i.provider, ',' order by i.provider), '')
  from auth.identities i where i.user_id = pg_temp.uid(p_n);
$$;

create function pg_temp.grants_of(p_n integer)
returns integer
language sql
as $$
  select count(*)::integer from private.identity_change_grants g where g.user_id = pg_temp.uid(p_n);
$$;

-- The session of the account, opened with the given method p_age ago (amr of the token).
create function pg_temp.session_of(p_n integer, p_method text, p_age interval)
returns void
language sql
as $$
  select set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', pg_temp.uid(p_n)::text, 'role', 'authenticated', 'aal', 'aal1',
                       'amr', jsonb_build_array(jsonb_build_object(
                         'method', p_method,
                         'timestamp', floor(extract(epoch from now() - p_age))::bigint)))::text,
    true
  );
$$;

-- ---------------------------------------------------------------------------
-- The triggers exist
-- ---------------------------------------------------------------------------
select has_trigger('auth', 'identities', 'on_auth_identity_insert_guard', 'insert guard on auth.identities');
select has_trigger('auth', 'identities', 'on_auth_identity_delete_guard', 'delete guard on auth.identities');
select has_trigger('auth', 'identities', 'on_auth_identity_update_guard', 'update guard on auth.identities');

-- ---------------------------------------------------------------------------
-- Allowed: sign-up, confirmation, automatic linking, sign-in
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.sign_up_mail(1, 'id-1161-01@example.com') $$,
  'sign-up with the mail: the email identity is written');
select lives_ok($$ select pg_temp.confirm(1) $$, 'sign-up with the mail: the confirmation works');
select lives_ok($$ select pg_temp.sign_up_provider(2, 'id-1161-02@example.com', 'google') $$,
  'sign-up with Google: the account and its identity are written');
select lives_ok($$ select pg_temp.sign_up_provider(3, 'id-1161-03@example.com', 'apple') $$,
  'sign-up with Apple: the account and its identity are written');
select is(pg_temp.providers_of(1) || ';' || pg_temp.providers_of(2) || ';' || pg_temp.providers_of(3),
  'email;google;apple', 'sign-ups: one identity each');

-- 04: an account not yet confirmed, confirmed with Google at the same address.
select pg_temp.sign_up_mail(4, 'id-1161-04@example.com');
select lives_ok($$ select pg_temp.provider_auto_link(4, 'google', 'id-1161-04@example.com', true) $$,
  'account not confirmed, Google at the same address: Auth links it and removes the email identity');
select ok(pg_temp.providers_of(4) = 'google'
          and (select u.email_confirmed_at is not null and u.encrypted_password is null
               from auth.users u where u.id = pg_temp.uid(4)),
  'account not confirmed, Google at the same address: only Google, confirmed, no password');

-- 05 and 06: confirmed accounts, automatic linking at the same verified address.
select pg_temp.sign_up_mail(5, 'id-1161-05@example.com');
select pg_temp.confirm(5);
select lives_ok($$ select pg_temp.provider_auto_link(5, 'google', 'id-1161-05@example.com', true) $$,
  'confirmed account, Google at the same verified address: linked');
select pg_temp.sign_up_mail(6, 'id-1161-06@example.com');
select pg_temp.confirm(6);
select lives_ok($$ select pg_temp.provider_auto_link(6, 'apple', 'ID-1161-06@example.com', true) $$,
  'confirmed account, Apple at the same verified address (other case): linked');
select is(pg_temp.providers_of(5) || ';' || pg_temp.providers_of(6), 'email,google;apple,email',
  'automatic linking: the mail stays, the provider is added');
select throws_ok($$ select pg_temp.provider_auto_link(6, 'google', 'id-1161-06@example.com', false) $$,
  '42501', 'not allowed', 'confirmed account, same address not verified by the provider: refused');

-- Sign-in with a provider already linked.
select lives_ok($$ select pg_temp.provider_sign_in(2, 'google') $$, 'sign-in with Google already linked');
select lives_ok($$ select pg_temp.provider_sign_in(3, 'apple') $$, 'sign-in with Apple already linked');
select lives_ok($$ select pg_temp.provider_sign_in(5, 'google') $$,
  'sign-in with Google linked to an account with the mail');
select is((select i.identity_data ->> 'name' from auth.identities i
           where i.user_id = pg_temp.uid(2) and i.provider = 'google'), 'Prova',
  'sign-in with Google: identity_data is updated');

-- ---------------------------------------------------------------------------
-- Allowed: change of address with double confirmation
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.change_address(1, 'id-1161-01-nuovo@example.com') $$,
  'change of address of an account with the mail');
select is((select i.identity_data ->> 'email' from auth.identities i
           where i.user_id = pg_temp.uid(1) and i.provider = 'email'), 'id-1161-01-nuovo@example.com',
  'change of address: the email identity has the new address');
select lives_ok($$ select pg_temp.change_address(2, 'id-1161-02-nuovo@example.com') $$,
  'change of address of an account with Google only: Auth creates the email identity');
select is(pg_temp.providers_of(2), 'email,google', 'change of address with Google only: email identity added');

-- ---------------------------------------------------------------------------
-- The RPC: who gets a permission
-- ---------------------------------------------------------------------------
select pg_temp.sign_up_mail(7, 'id-1161-07@example.com');
select pg_temp.confirm(7);
select pg_temp.sign_up_mail(8, 'id-1161-08@example.com');
select pg_temp.confirm(8);
select pg_temp.sign_up_mail(9, 'id-1161-09@example.com');
select pg_temp.confirm(9);

select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$ select public.allow_identity_change('link', 'google') $$, '42501', null,
  'anon cannot ask for a permission');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.allow_identity_change('link', 'google') $$, '42501', 'not authenticated',
  'no session: 42501');
reset role;

select pg_temp.session_of(9, 'password', interval '0 seconds');
set local role authenticated;
set local request.method to 'GET';
select throws_ok($$ select public.allow_identity_change('link', 'google') $$, 'P0001', 'use POST',
  'GET is refused');
set local request.method to 'POST';
select throws_ok($$ select public.allow_identity_change('link', 'github') $$, '22023', 'invalid parameters',
  'a provider other than Google and Apple is refused');
select throws_ok($$ select public.allow_identity_change('unlink') $$, '22023', 'invalid parameters',
  'unlink without an identity is refused');
select throws_ok($$ select public.allow_identity_change(null) $$, '22023', 'invalid parameters',
  'no action is refused');
reset role;

-- Sessions that are not recent, or not opened with the password.
select pg_temp.session_of(9, 'password', interval '6 minutes');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), false, 'password 6 minutes ago: no permission');
reset role;
select pg_temp.session_of(9, 'password', interval '30 days');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), false,
  'password of an old session (kept by the refresh of the token): no permission');
reset role;
select pg_temp.session_of(9, 'token_refresh', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), false, 'amr token_refresh: no permission');
reset role;
select pg_temp.session_of(9, 'otp', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), false, 'amr otp (code of the mail): no permission');
reset role;
select pg_temp.session_of(9, 'magiclink', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), false, 'amr magiclink: no permission');
reset role;
select pg_temp.session_of(9, 'recovery', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), false, 'amr recovery: no permission');
reset role;
select pg_temp.session_of(9, 'oauth', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), false,
  'amr oauth on an account with a password: no permission');
reset role;
select set_config('request.jwt.claims',
  jsonb_build_object('sub', pg_temp.uid(9)::text, 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), false, 'token without amr: no permission');
reset role;
select is(pg_temp.grants_of(9), 0, 'the refused sessions wrote no permission');

-- The ids of the identities, read before the role of the session (no privilege on auth).
select set_config('test.identity_5_google', pg_temp.identity_id(5, 'google')::text, true);
select pg_temp.session_of(9, 'password', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('unlink', null, current_setting('test.identity_5_google')::uuid), false,
  'unlink of an identity of another account: no permission');
reset role;
select is(pg_temp.grants_of(5) + pg_temp.grants_of(9), 0, 'no permission for the other account either');

-- 03 has no password: a recent sign-in with Apple is enough.
select pg_temp.session_of(3, 'oauth', interval '1 minute');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), true,
  'amr oauth on an account without a password: permission given');
reset role;
select is(pg_temp.grants_of(3), 1, 'account without a password: one permission');

-- ---------------------------------------------------------------------------
-- Allowed: link and unlink with a valid permission (07)
-- ---------------------------------------------------------------------------
select pg_temp.session_of(7, 'password', interval '10 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), true, 'password just entered: permission to link Google');
select is(public.allow_identity_change('link', 'google'), true, 'asked again: the permission is replaced');
reset role;
select results_eq(
  $$ select g.user_id, g.action, g.provider, g.identity_id is null, g.expires_at = now() + interval '10 minutes'
     from private.identity_change_grants g where g.user_id = pg_temp.uid(7) $$,
  $$ values (pg_temp.uid(7), 'link'::text, 'google'::text, true, true) $$,
  'one permission, for the account of the session, Google, 10 minutes'
);
select lives_ok($$ select pg_temp.manual_link(7, 'google', 'sub-link-07', 'altro-1161-07@example.com') $$,
  'link of Google with another address and a valid permission');
select is(pg_temp.grants_of(7), 0, 'the permission is used: it is gone');
select throws_ok($$ select pg_temp.manual_link(7, 'google', 'sub-link-07b', 'altro-1161-07b@example.com') $$,
  '42501', 'not allowed', 'a permission already used does not work again');

select set_config('test.identity_7_google', pg_temp.identity_id(7, 'google')::text, true);
select pg_temp.session_of(7, 'password', interval '10 seconds');
set local role authenticated;
select is(public.allow_identity_change('unlink', null, current_setting('test.identity_7_google')::uuid), true,
  'password just entered: permission to unlink Google');
reset role;
select lives_ok(format($$ select pg_temp.unlink(%L) $$, pg_temp.identity_id(7, 'google')),
  'unlink of Google with a valid permission');
select is(pg_temp.providers_of(7) || ';' || pg_temp.grants_of(7), 'email;0',
  'unlink: Google is gone, the permission is used');

-- ---------------------------------------------------------------------------
-- Refused: link without a valid permission (08)
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.manual_link(8, 'google', 'sub-link-08', 'altro-1161-08@example.com') $$,
  '42501', 'not allowed', 'link of Google with another address without a permission: refused');
select throws_ok($$ select pg_temp.manual_link(8, 'apple', 'sub-link-08a', 'altro-1161-08@example.com') $$,
  '42501', 'not allowed', 'link of Apple with another address without a permission: refused');

select pg_temp.session_of(8, 'password', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), true, '08: permission to link Google');
reset role;
update private.identity_change_grants set expires_at = now() - interval '1 second' where user_id = pg_temp.uid(8);
select throws_ok($$ select pg_temp.manual_link(8, 'google', 'sub-link-08', 'altro-1161-08@example.com') $$,
  '42501', 'not allowed', 'an expired permission does not work');

select pg_temp.session_of(8, 'password', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'apple'), true, '08: permission to link Apple');
reset role;
select is((select count(*)::integer from private.identity_change_grants g
           where g.user_id = pg_temp.uid(8) and g.expires_at <= now()), 0,
  'the RPC deleted the expired permission');
select throws_ok($$ select pg_temp.manual_link(8, 'google', 'sub-link-08', 'altro-1161-08@example.com') $$,
  '42501', 'not allowed', 'a permission for Apple does not link Google');

select pg_temp.session_of(9, 'password', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('link', 'google'), true, '09: permission to link Google');
reset role;
select throws_ok($$ select pg_temp.manual_link(8, 'google', 'sub-link-08', 'altro-1161-08@example.com') $$,
  '42501', 'not allowed', 'the permission of another account does not link Google');
select is(pg_temp.providers_of(8) || ';' || pg_temp.grants_of(8) || ';' || pg_temp.grants_of(9), 'email;1;1',
  'refused links: 08 unchanged, the permissions are not used');

-- ---------------------------------------------------------------------------
-- Refused: unlink without a valid permission
-- ---------------------------------------------------------------------------
select throws_ok(format($$ select pg_temp.unlink(%L) $$, pg_temp.identity_id(5, 'email')),
  '42501', 'not allowed', 'unlink of the email identity without a permission: refused');
select throws_ok(format($$ select pg_temp.unlink(%L) $$, pg_temp.identity_id(5, 'google')),
  '42501', 'not allowed', 'unlink of Google without a permission: refused');
select throws_ok(format($$ select pg_temp.unlink(%L) $$, pg_temp.identity_id(6, 'apple')),
  '42501', 'not allowed', 'unlink of Apple without a permission: refused');

select pg_temp.session_of(5, 'password', interval '0 seconds');
set local role authenticated;
select is(public.allow_identity_change('unlink', null, current_setting('test.identity_5_google')::uuid), true,
  '05: permission to unlink Google');
reset role;
select throws_ok(format($$ select pg_temp.unlink(%L) $$, pg_temp.identity_id(5, 'email')),
  '42501', 'not allowed', 'a permission for Google does not unlink the email identity');
select is(pg_temp.providers_of(5) || ';' || pg_temp.grants_of(5), 'email,google;1',
  'refused unlinks: 05 unchanged, the permission is not used');

-- ---------------------------------------------------------------------------
-- Refused: an identity that moves
-- ---------------------------------------------------------------------------
select throws_ok(format($$ update auth.identities set user_id = %L where id = %L $$,
                        pg_temp.uid(8), pg_temp.identity_id(5, 'google')),
  '42501', 'not allowed', 'an identity cannot move to another account (user_id)');
select throws_ok(format($$ update auth.identities set provider = 'apple' where id = %L $$,
                        pg_temp.identity_id(5, 'google')),
  '42501', 'not allowed', 'an identity cannot change provider');
select throws_ok(format($$ update auth.identities set provider_id = 'sub-altro' where id = %L $$,
                        pg_temp.identity_id(5, 'google')),
  '42501', 'not allowed', 'an identity cannot change provider_id');

-- ---------------------------------------------------------------------------
-- Allowed: deletion of the account
-- ---------------------------------------------------------------------------
-- DELETE /admin/users/{id} (and delete_own_account(), the purges): the account goes, its
-- identities and permissions with it (cascade).
select lives_ok($$ delete from auth.users where id = pg_temp.uid(5) $$,
  'deletion of an account with two identities and a permission');
select is(pg_temp.providers_of(5) || ';' || pg_temp.grants_of(5), ';0',
  'deletion of the account: no identity and no permission left');
-- The purge of the accounts never confirmed deletes an account with its email identity.
select pg_temp.sign_up_mail(10, 'id-1161-10@example.com');
select lives_ok($$ delete from auth.users where id = pg_temp.uid(10) $$,
  'deletion of an account not confirmed');

-- ---------------------------------------------------------------------------
-- The table and the functions are closed to the API roles
-- ---------------------------------------------------------------------------
select ok(
  not exists (
    select 1
    from unnest(array['anon', 'authenticated', 'service_role']) as r (role_name),
         unnest(array['select', 'insert', 'update', 'delete']) as p (privilege)
    where has_table_privilege(r.role_name, 'private.identity_change_grants', p.privilege)
  ),
  'no API role has a privilege on private.identity_change_grants'
);
select pg_temp.session_of(3, 'oauth', interval '0 seconds');
set local role authenticated;
select throws_ok($$ select 1 from private.identity_change_grants $$, '42501', null,
  'authenticated cannot read the permissions, not even its own');
select throws_ok($$ delete from private.identity_change_grants $$, '42501', null,
  'authenticated cannot delete the permissions');
reset role;
select ok(
  not exists (
    select 1
    from unnest(array['anon', 'authenticated', 'service_role']) as r (role_name),
         unnest(array['private.guard_identity_insert()', 'private.guard_identity_delete()',
                      'private.guard_identity_update()', 'private.session_recently_verified(uuid)',
                      'private.purge_identity_change_grants(timestamptz)']) as f (signature)
    where has_function_privilege(r.role_name, f.signature, 'execute')
  ),
  'no API role can execute the functions of the triggers, the helper and the purge'
);
select ok(
  has_function_privilege('authenticated', 'public.allow_identity_change(text, text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.allow_identity_change(text, text, uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.allow_identity_change(text, text, uuid)', 'execute'),
  'allow_identity_change(): only authenticated'
);

-- ---------------------------------------------------------------------------
-- Purge of the expired permissions
-- ---------------------------------------------------------------------------
update private.identity_change_grants set expires_at = now() - interval '1 minute' where user_id = pg_temp.uid(8);
select is(private.purge_identity_change_grants(now()), 1, 'the purge deletes the expired permission');
select is(pg_temp.grants_of(8) || ';' || pg_temp.grants_of(9) || ';' || pg_temp.grants_of(3), '0;1;1',
  'the purge keeps the valid permissions');
select results_eq(
  $$ select j.schedule, j.command, j.active from cron.job j where j.jobname = 'purge-identity-change-grants' $$,
  $$ values ('*/15 * * * *'::text, 'select private.purge_identity_change_grants(now());'::text, true) $$,
  'pg_cron job purge-identity-change-grants every 15 minutes'
);

select * from finish();
rollback;
