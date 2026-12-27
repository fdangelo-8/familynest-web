-- Issue #884: the accounts without the two required consents and without a Nest are deleted
-- 7 days after their creation by the hourly job account-jobs (step consentless_accounts),
-- through private.delete_account(). This file: CA-1 – CA-12, CA-16, CA-19, CA-20. The batch
-- of 200, the errors, the empty run, the privileges and the locks are in
-- consentless_accounts_purge_2.test.sql.
-- Seed: A = Marco (Casa D'Angelo 1111…, Laura a1…02 invited, invitation a2…01 pending and
-- valid), B = Giulia, B2 = Paolo (Casa Bianchi 2222…), C = Chiara (no Nest), all with the two
-- required consents; D = Sara (no consents, created now: younger than 7 days).
-- Accounts of this test (f884…NN, mail of the reserved example.com domain, «age» = now()
-- minus created_at; every one has the identity of its provider):
--   01 google, confirmed, 8 days, Auth rows (session, token, flow, log)  → deleted   CA-1
--   02 apple, confirmed, 8 days, Auth rows                               → deleted   CA-2
--   03 google, confirmed, 6 days 23 hours                                → kept      CA-3
--   04 google, 8 days, terms_and_privacy and adult                       → kept      CA-4
--   05 google, 8 days, only terms_and_privacy                            → deleted   CA-5
--   06 google, 8 days, only product_news_email (granted)                 → deleted   CA-6
--   07 google, 8 days, administrator of «Casa Prova 884»                 → kept      CA-7
--   17 google, 8 days, member (not administrator) of «Casa Prova 884»    → kept      CA-7
--   08 google, 8 days, accepts the consents and joins «Casa Prova 884»   → kept      CA-8
--   09 google, 8 days (the invitation of Laura stays as it is)           → deleted   CA-9
--   10 created now, accepts the consents and the invitation of Laura     →           CA-10
--   11 mail never confirmed, never signed in, 8 days                     → #336      CA-11
--   12 email, confirmed, 8 days                                          → deleted   CA-12
--   19 google, 8 days, an export ready with its file                     → deleted   CA-19
-- The times are relative to now(): never a fixed date (LEZIONI).
begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

-- ---------------------------------------------------------------------------
-- Helpers of this test (pg_temp, rolled back)
-- ---------------------------------------------------------------------------
create function pg_temp.uid(p_n text)
returns uuid
language sql
immutable
as $$ select ('f8840000-0000-4000-8000-0000000000' || p_n)::uuid $$;

-- An account with the identity of its provider, created p_age ago.
create function pg_temp.new_account(p_n text, p_provider text, p_age interval, p_confirmed boolean default true)
returns void
language plpgsql
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, email_confirmed_at, last_sign_in_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  values (
    '00000000-0000-0000-0000-000000000000', pg_temp.uid(p_n), 'authenticated', 'authenticated',
    'conto-884-' || p_n || '@example.com',
    case when p_confirmed then now() - p_age end,
    case when p_confirmed then now() - p_age end,
    jsonb_build_object('provider', p_provider, 'providers', jsonb_build_array(p_provider)),
    '{}'::jsonb, now() - p_age, now() - p_age, '', '', '', ''
  );
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (
    gen_random_uuid(), pg_temp.uid(p_n)::text, pg_temp.uid(p_n),
    jsonb_build_object('sub', pg_temp.uid(p_n)::text, 'email', 'conto-884-' || p_n || '@example.com'),
    p_provider, now() - p_age, now() - p_age
  );
end;
$$;

-- A session, a refresh token, a sign-in flow and an Auth log entry of the account.
create function pg_temp.add_auth_rows(p_n text)
returns void
language plpgsql
as $$
begin
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (gen_random_uuid(), pg_temp.uid(p_n), now() - interval '8 days', now() - interval '8 days');
  insert into auth.refresh_tokens (instance_id, token, user_id, revoked, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', 'test-token-884-' || p_n, pg_temp.uid(p_n)::text, false,
          now() - interval '8 days', now() - interval '8 days');
  insert into auth.flow_state (id, user_id, auth_code, code_challenge_method, code_challenge, provider_type,
                               authentication_method, created_at, updated_at)
  values (gen_random_uuid(), pg_temp.uid(p_n), 'code-884-' || p_n, 's256', 'challenge-884-' || p_n, 'email',
          'magiclink', now() - interval '8 days', now() - interval '8 days');
  insert into auth.audit_log_entries (instance_id, id, payload, created_at, ip_address)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(),
          jsonb_build_object('action', 'login', 'actor_id', pg_temp.uid(p_n)::text,
                             'actor_username', 'conto-884-' || p_n || '@example.com'),
          now() - interval '8 days', '192.0.2.84');
end;
$$;

-- Every row of the account that must go: Auth (users, identities, sessions, refresh tokens,
-- flows, log entries as actor), profile and consents. Empty when the account is gone.
create function pg_temp.rows_of(p_n text)
returns setof text
language sql
as $$
  select 'user' from auth.users u where u.id = pg_temp.uid(p_n)
  union all select 'identity' from auth.identities i where i.user_id = pg_temp.uid(p_n)
  union all select 'session' from auth.sessions s where s.user_id = pg_temp.uid(p_n)
  union all select 'refresh' from auth.refresh_tokens r where r.user_id = pg_temp.uid(p_n)::text
  union all select 'flow' from auth.flow_state f where f.user_id = pg_temp.uid(p_n)
  union all select 'log' from auth.audit_log_entries a where a.payload ->> 'actor_id' = pg_temp.uid(p_n)::text
  union all select 'profile' from public.profiles p where p.id = pg_temp.uid(p_n)
  union all select 'consent' from public.consent_records c where c.user_id = pg_temp.uid(p_n)
$$;

-- What must never change for the seed (CA-16): accounts A, B, B2, C, their profiles and
-- consents, Casa D'Angelo and Casa Bianchi with all their members. Whole rows as text.
create function pg_temp.seed_state()
returns setof text
language sql
as $$
  select 'user ' || u.id || ' ' || u.email || ' ' || u.created_at
  from auth.users u
  where u.id in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
                 'bbbbbbbb-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000001')
  union all
  select 'profile ' || p::text from public.profiles p
  where p.id in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
                 'bbbbbbbb-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000001')
  union all
  select 'consent ' || c::text from public.consent_records c
  where c.user_id in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
                      'bbbbbbbb-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000001')
  union all
  select 'household ' || h::text from public.households h
  where h.id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')
  union all
  select 'member ' || m::text from public.household_members m
  where m.household_id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')
  order by 1
$$;

-- ---------------------------------------------------------------------------
-- Fixtures (as database owner)
-- ---------------------------------------------------------------------------
select pg_temp.new_account('01', 'google', interval '8 days');
select pg_temp.new_account('02', 'apple', interval '8 days');
select pg_temp.new_account('03', 'google', interval '6 days 23 hours');
select pg_temp.new_account('04', 'google', interval '8 days');
select pg_temp.new_account('05', 'google', interval '8 days');
select pg_temp.new_account('06', 'google', interval '8 days');
select pg_temp.new_account('07', 'google', interval '8 days');
select pg_temp.new_account('17', 'google', interval '8 days');
select pg_temp.new_account('08', 'google', interval '8 days');
select pg_temp.new_account('09', 'google', interval '8 days');
select pg_temp.new_account('10', 'google', interval '0 days');
select pg_temp.new_account('11', 'email', interval '8 days', false);
select pg_temp.new_account('12', 'email', interval '8 days');
select pg_temp.new_account('19', 'google', interval '8 days');
select pg_temp.add_auth_rows('01');
select pg_temp.add_auth_rows('02');

insert into public.consent_records (user_id, kind, granted, terms_version_id, privacy_version_id, source, created_at)
values
  (pg_temp.uid('04'), 'terms_and_privacy', true, null, null, 'signup', now() - interval '8 days'),
  (pg_temp.uid('04'), 'adult', true, null, null, 'signup', now() - interval '8 days'),
  (pg_temp.uid('05'), 'terms_and_privacy', true, null, null, 'signup', now() - interval '8 days'),
  (pg_temp.uid('06'), 'product_news_email', true, null, null, 'signup', now() - interval '8 days');

-- «Casa Prova 884»: 07 organises, 17 does not; Zia waits for her invitation (for 08). One
-- event, one thing to do and one item of the shopping list.
insert into public.households (id, name, household_type)
values ('f8841000-0000-4000-8000-000000000001', 'Casa Prova 884', 'family_with_children');
insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at)
values
  ('f8842000-0000-4000-8000-000000000007', 'f8841000-0000-4000-8000-000000000001', 'adult', 'Prova',
   'pomodoro', pg_temp.uid('07'), true, now() - interval '8 days'),
  ('f8842000-0000-4000-8000-000000000017', 'f8841000-0000-4000-8000-000000000001', 'adult', 'Seconda',
   'cobalto', pg_temp.uid('17'), false, now() - interval '8 days'),
  ('f8842000-0000-4000-8000-000000000008', 'f8841000-0000-4000-8000-000000000001', 'adult', 'Zia',
   'salvia', null, false, null);
insert into public.invitations (id, household_id, member_id, invited_by_member_id)
values ('f8843000-0000-4000-8000-000000000008', 'f8841000-0000-4000-8000-000000000001',
        'f8842000-0000-4000-8000-000000000008', 'f8842000-0000-4000-8000-000000000007');
insert into public.events (id, household_id, author_member_id, title, starts_at, ends_at, visibility)
values ('f8844000-0000-4000-8000-000000000001', 'f8841000-0000-4000-8000-000000000001',
        'f8842000-0000-4000-8000-000000000007', 'Cena', now() + interval '2 days',
        now() + interval '2 days 2 hours', 'household');
insert into public.todos (id, household_id, title, created_by_member_id, is_private)
values ('f8845000-0000-4000-8000-000000000001', 'f8841000-0000-4000-8000-000000000001', 'Chiamare l''idraulico',
        'f8842000-0000-4000-8000-000000000017', false);
insert into public.shopping_items (household_id, name, added_by_member_id)
values ('f8841000-0000-4000-8000-000000000001', 'Pane', 'f8842000-0000-4000-8000-000000000007');

-- CA-19: an export of 19, ready, with its file (path <user_id>/<export_id>.zip).
insert into public.data_exports (id, user_id, status, requested_at, ready_at, expires_at, size_bytes)
values ('f8846000-0000-4000-8000-000000000019', pg_temp.uid('19'), 'ready', now(), now(),
        now() + interval '24 hours', 1000);
insert into storage.objects (bucket_id, name)
values ('data-exports', 'f8840000-0000-4000-8000-000000000019/f8846000-0000-4000-8000-000000000019.zip');

-- CA-8: 08 was created 8 days ago; later (here: now, before the job) it accepts the required
-- consents and joins «Casa Prova 884» with its invitation.
select set_config('test.terms', coalesce(private.current_legal_version('terms')::text, ''), true);
select set_config('test.privacy', coalesce(private.current_legal_version('privacy')::text, ''), true);
select set_config('test.inv8', (select i.token from public.invitations i where i.id = 'f8843000-0000-4000-8000-000000000008'), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"f8840000-0000-4000-8000-000000000008","role":"authenticated"}';
select lives_ok(
  $$ select public.accept_required_consents(nullif(current_setting('test.terms'), '')::uuid,
                                            nullif(current_setting('test.privacy'), '')::uuid, true) $$,
  'CA-8: 08 accepts the required consents'
);
select is(
  public.accept_invitation_with_color(current_setting('test.inv8'), 'salvia'),
  'f8841000-0000-4000-8000-000000000001'::uuid,
  'CA-8: 08 joins Casa Prova 884'
);
reset role;

-- What the job must leave as it is.
create temp table before_prova as
select
  (select count(*) from public.household_members m where m.household_id = 'f8841000-0000-4000-8000-000000000001') as members,
  (select count(*) from public.events e where e.household_id = 'f8841000-0000-4000-8000-000000000001') as events,
  (select count(*) from public.todos t where t.household_id = 'f8841000-0000-4000-8000-000000000001') as todos,
  (select count(*) from public.shopping_items s where s.household_id = 'f8841000-0000-4000-8000-000000000001') as items;
create temp table before_invitation as
select i.status, i.expires_at, i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001';
create temp table before_counts as
select
  (select count(*) from public.notifications n where n.household_id = '11111111-1111-4111-8111-111111111111') as notifications,
  (select count(*) from private.invitation_link_requests r where r.household_id = '11111111-1111-4111-8111-111111111111') as link_requests,
  (select count(*) from private.account_deletion_mails) as mails;
create temp table before_seed as select s from pg_temp.seed_state() s;

select is(
  (select count(*)::integer from public.profiles p where p.id::text like 'f8840000-%'),
  14,
  'every account of the test has its profile (trigger on_auth_user_created)'
);

-- ---------------------------------------------------------------------------
-- The hourly job, now
-- ---------------------------------------------------------------------------
select is(private.run_scheduled_account_jobs(now()), 0, 'the hourly job runs without errors');

-- CA-1, CA-2: Google and Apple, with every Auth row and the profile.
select is_empty($$ select * from pg_temp.rows_of('01') $$,
  'CA-1: google, 8 days: account, identity, session, token, flow, log entry and profile are gone');
select is_empty($$ select * from pg_temp.rows_of('02') $$,
  'CA-2: apple, 8 days: account, identity, session, token, flow, log entry and profile are gone');

-- CA-3, CA-4: kept.
select results_eq(
  $$ select (select count(*)::integer from auth.users u where u.id = pg_temp.uid('03')),
            (select count(*)::integer from public.profiles p where p.id = pg_temp.uid('03')) $$,
  $$ values (1, 1) $$,
  'CA-3: 6 days and 23 hours: the account and its profile stay'
);
select results_eq(
  $$ select (select count(*)::integer from auth.users u where u.id = pg_temp.uid('04')),
            (select count(*)::integer from public.consent_records c where c.user_id = pg_temp.uid('04')) $$,
  $$ values (1, 2) $$,
  'CA-4: with terms_and_privacy and adult the account stays with its consents'
);

-- CA-5, CA-6: one required consent is not enough; the optional ones do not count.
select is_empty($$ select * from pg_temp.rows_of('05') $$,
  'CA-5: only terms_and_privacy: deleted with its consent');
select is_empty($$ select * from pg_temp.rows_of('06') $$,
  'CA-6: only product_news_email: deleted, no row left in consent_records');

-- CA-7: a member of a Nest stays, and its Nest does not change.
select results_eq(
  $$ select u.id from auth.users u where u.id in (pg_temp.uid('07'), pg_temp.uid('17')) order by u.id $$,
  $$ values (pg_temp.uid('07')), (pg_temp.uid('17')) $$,
  'CA-7: the administrator and the member of Casa Prova 884 stay, without consents'
);
select results_eq(
  $$ select m.user_id, m.is_admin from public.household_members m
     where m.id in ('f8842000-0000-4000-8000-000000000007', 'f8842000-0000-4000-8000-000000000017') order by m.id $$,
  $$ values (pg_temp.uid('07'), true), (pg_temp.uid('17'), false) $$,
  'CA-7: their member rows are untouched'
);
select results_eq(
  $$ select
       (select count(*) from public.household_members m where m.household_id = 'f8841000-0000-4000-8000-000000000001'),
       (select count(*) from public.events e where e.household_id = 'f8841000-0000-4000-8000-000000000001'),
       (select count(*) from public.todos t where t.household_id = 'f8841000-0000-4000-8000-000000000001'),
       (select count(*) from public.shopping_items s where s.household_id = 'f8841000-0000-4000-8000-000000000001') $$,
  $$ select b.members, b.events, b.todos, b.items from before_prova b $$,
  'CA-7: members, events, things to do and shopping items of the Nest do not change'
);

-- CA-8: the consents and the Nest given after the creation keep the account.
select results_eq(
  $$ select (select count(*)::integer from auth.users u where u.id = pg_temp.uid('08')),
            (select m.id from public.household_members m where m.user_id = pg_temp.uid('08')) $$,
  $$ values (1, 'f8842000-0000-4000-8000-000000000008'::uuid) $$,
  'CA-8: the account and its row in household_members stay'
);

-- CA-9: the invitation of the Nest is not touched.
select is_empty($$ select * from pg_temp.rows_of('09') $$, 'CA-9: the candidate account is deleted');
select results_eq(
  $$ select i.status, i.expires_at, i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ select b.status, b.expires_at, b.token from before_invitation b $$,
  'CA-9: the invitation of Laura keeps status, expires_at and token'
);
select is(
  (select m.user_id from public.household_members m where m.id = 'a1000000-0000-4000-8000-000000000002'),
  null::uuid,
  'CA-9: Laura is still a member without account'
);
select results_eq(
  $$ select
       (select count(*) from public.notifications n where n.household_id = '11111111-1111-4111-8111-111111111111'),
       (select count(*) from private.invitation_link_requests r where r.household_id = '11111111-1111-4111-8111-111111111111') $$,
  $$ select b.notifications, b.link_requests from before_counts b $$,
  'CA-9: no new notification and no new request of a link in Casa D''Angelo'
);

-- CA-11: the never confirmed account is left to #336.
select is(
  (select count(*)::integer from auth.users u where u.id = pg_temp.uid('11')),
  1,
  'CA-11: the job leaves the account never confirmed'
);
select lives_ok($$ select private.purge_unconfirmed_accounts(now()) $$, 'CA-11: the purge of #336 runs');
select is_empty($$ select * from pg_temp.rows_of('11') $$, 'CA-11: after the purge of #336 the account is gone');

-- CA-12: the provider does not count (D1).
select is_empty($$ select * from pg_temp.rows_of('12') $$, 'CA-12: email, confirmed, 8 days: deleted');

-- CA-16: the seed is untouched.
select results_eq(
  $$ select s from pg_temp.seed_state() s $$,
  $$ select b.s from before_seed b order by 1 $$,
  'CA-16: A, B, B2, C, their profiles and consents, Casa D''Angelo and Casa Bianchi with their members do not change'
);
select is(
  (select count(*)::integer from public.household_members m
   where m.household_id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')),
  9,
  'CA-16: the two Nests of the seed still have their 9 members'
);

-- CA-19: the file of the export waits for the server.
select is_empty($$ select * from pg_temp.rows_of('19') $$, 'CA-19: the account with an export is deleted');
select is_empty(
  $$ select 1 from public.data_exports e where e.user_id = pg_temp.uid('19') $$,
  'CA-19: no row of its exports is left'
);
select isnt_empty(
  $$ select 1 from private.data_export_leftovers l
     where l.object_path = 'f8840000-0000-4000-8000-000000000019/f8846000-0000-4000-8000-000000000019.zip' $$,
  'CA-19: the path of its file is in private.data_export_leftovers'
);

-- CA-20: no mail.
select is(
  (select count(*) from private.account_deletion_mails),
  (select b.mails from before_counts b),
  'CA-20: no new row in private.account_deletion_mails'
);

-- The kept accounts, all together.
select results_eq(
  $$ select u.id from auth.users u where u.id::text like 'f8840000-%' order by u.id $$,
  $$ values (pg_temp.uid('03')), (pg_temp.uid('04')), (pg_temp.uid('07')), (pg_temp.uid('08')),
            (pg_temp.uid('10')), (pg_temp.uid('17')) $$,
  'kept: younger than 7 days, with the required consents, in a Nest'
);
select is(
  (select count(*)::integer from auth.users u where u.id = 'cccccccc-0000-4000-8000-000000000003'),
  1,
  'Sara of the seed (no consents, created now) stays'
);

-- A second run deletes nobody else.
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(public.run_account_job('consentless_accounts', now()), 0, 'a second run through the RPC deletes nobody');
reset role;

-- ---------------------------------------------------------------------------
-- CA-10: the invitation of Laura still works for a new account
-- ---------------------------------------------------------------------------
select set_config('test.inv', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"f8840000-0000-4000-8000-000000000010","role":"authenticated"}';
select lives_ok(
  $$ select public.accept_required_consents(nullif(current_setting('test.terms'), '')::uuid,
                                            nullif(current_setting('test.privacy'), '')::uuid, true) $$,
  'CA-10: the new account accepts the required consents'
);
select is(
  public.accept_invitation_with_color(current_setting('test.inv'), 'glicine'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'CA-10: with the token of the same invitation it joins Casa D''Angelo'
);
reset role;
select is(
  (select m.user_id from public.household_members m where m.id = 'a1000000-0000-4000-8000-000000000002'),
  pg_temp.uid('10'),
  'CA-10: the member Laura now has the new account'
);

-- ---------------------------------------------------------------------------
-- The function itself
-- ---------------------------------------------------------------------------
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'private.purge_accounts_without_consents(timestamptz)'::regprocedure)
  and (select not p.prosecdef and p.proconfig @> array['search_path=""']
       from pg_proc p where p.oid = 'private.account_without_consents_is_due(uuid, timestamptz)'::regprocedure),
  'the purge and its rule run as their caller, with an empty search_path'
);
select ok(
  (select strpos(p.prosrc, 'private.delete_account(v_user, p_now)') > 0
   from pg_proc p where p.oid = 'private.purge_accounts_without_consents(timestamptz)'::regprocedure),
  'the purge deletes through private.delete_account(), the one deletion of an account'
);

select * from finish();
rollback;
