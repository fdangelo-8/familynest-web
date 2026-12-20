-- The consents of the seed accounts (issue #882, for A20 #553): signing in checks
-- get_my_consents().required_ok and sends to /accesso/consensi when it is false.
-- CA-1: after the seed, required_ok is true for Marco (A), Giulia (B), Paolo (B2) and
--       Chiara (C);
-- CA-2: Sara (D, cccccccc…03, no household) is the dedicated account without consents:
--       required_ok is false.
-- Also: only the two required consents (the optional ones stay off), with the versions in
-- force, each adult reads only their own rows, anon reads nothing.
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

-- ---------------------------------------------------------------------------
-- The seed rows (as database owner)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select c.user_id, c.kind::text, c.granted, c.source::text
     from public.consent_records c
     where c.user_id in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
                         'bbbbbbbb-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000001',
                         'cccccccc-0000-4000-8000-000000000003')
     order by c.user_id, c.kind $$,
  $$ values
       ('aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'terms_and_privacy', true, 'signup'),
       ('aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'adult', true, 'signup'),
       ('bbbbbbbb-0000-4000-8000-000000000001'::uuid, 'terms_and_privacy', true, 'signup'),
       ('bbbbbbbb-0000-4000-8000-000000000001'::uuid, 'adult', true, 'signup'),
       ('bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'terms_and_privacy', true, 'signup'),
       ('bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'adult', true, 'signup'),
       ('cccccccc-0000-4000-8000-000000000001'::uuid, 'terms_and_privacy', true, 'signup'),
       ('cccccccc-0000-4000-8000-000000000001'::uuid, 'adult', true, 'signup') $$,
  'the seed gives A, B, B2 and C the two required consents only, and D none'
);
select ok(
  (select bool_and(
            c.terms_version_id is not distinct from private.current_legal_version('terms')
            and c.privacy_version_id is not distinct from private.current_legal_version('privacy'))
   from public.consent_records c
   where c.user_id in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
                       'bbbbbbbb-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000001')),
  'the seed consents carry the versions in force'
);
select ok(
  (select bool_and(c.created_at <= now() - interval '1 hour')
   from public.consent_records c
   where c.user_id in ('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001',
                       'bbbbbbbb-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000001')),
  'the seed consents are older than the sign-up window of set_consent()'
);
select ok(
  exists (select 1 from auth.users u
          where u.id = 'cccccccc-0000-4000-8000-000000000003' and u.email_confirmed_at is not null)
  and exists (select 1 from public.profiles p where p.id = 'cccccccc-0000-4000-8000-000000000003'),
  'D exists, is confirmed and has a profile'
);
select is_empty(
  $$ select 1 from public.household_members m where m.user_id = 'cccccccc-0000-4000-8000-000000000003' $$,
  'D belongs to no household'
);
select is(
  private.has_consent('aaaaaaaa-0000-4000-8000-000000000001', 'product_news_email')
  or private.has_consent('aaaaaaaa-0000-4000-8000-000000000001', 'usage_analytics')
  or private.has_consent('aaaaaaaa-0000-4000-8000-000000000001', 'assistant_questions'),
  false,
  'the optional consents of the seed accounts stay off'
);

-- ---------------------------------------------------------------------------
-- CA-1: required_ok true for A, B, B2, C
-- ---------------------------------------------------------------------------
set local role authenticated;

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select bool_and(g.required_ok), count(*)::integer from public.get_my_consents() g $$,
  $$ values (true, 5) $$,
  'CA-1: Marco (A) has required_ok = true'
);
select is_empty(
  $$ select 1 from public.consent_records c where c.user_id <> 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'Marco reads only his own consents'
);
select is(
  (select count(*)::integer from public.consent_records c),
  2,
  'Marco reads his two consents'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select bool_and(g.required_ok), count(*)::integer from public.get_my_consents() g $$,
  $$ values (true, 5) $$,
  'CA-1: Giulia (B) has required_ok = true'
);
select is_empty(
  $$ select 1 from public.consent_records c where c.user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'Giulia (other household) does not read the consents of Marco'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select bool_and(g.required_ok), count(*)::integer from public.get_my_consents() g $$,
  $$ values (true, 5) $$,
  'CA-1: Paolo (B2) has required_ok = true'
);
select is_empty(
  $$ select 1 from public.consent_records c where c.user_id = 'bbbbbbbb-0000-4000-8000-000000000001' $$,
  'Paolo does not read the consents of Giulia, even in the same household'
);

set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select bool_and(g.required_ok), count(*)::integer from public.get_my_consents() g $$,
  $$ values (true, 5) $$,
  'CA-1: Chiara (C) has required_ok = true'
);

-- ---------------------------------------------------------------------------
-- CA-2: required_ok false for D
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}';
select results_eq(
  $$ select bool_and(not g.required_ok), bool_and(not g.granted), bool_and(g.decided_at is null), count(*)::integer
     from public.get_my_consents() g $$,
  $$ values (true, true, true, 5) $$,
  'CA-2: Sara (D) has required_ok = false and no decision'
);
select is_empty(
  $$ select 1 from public.consent_records c $$,
  'Sara reads no consent (hers do not exist, the others are not hers)'
);
select throws_ok(
  $$ insert into public.consent_records (user_id, kind, granted, source)
     values ('cccccccc-0000-4000-8000-000000000003', 'adult', true, 'signup') $$,
  '42501', null,
  'Sara cannot write a consent directly (only through accept_required_consents())'
);

-- ---------------------------------------------------------------------------
-- Anonymous: nothing
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select 1 from public.consent_records $$, '42501', null, 'anon cannot read consent_records');
select throws_ok($$ select * from public.get_my_consents() $$, '42501', null, 'anon cannot call get_my_consents()');

reset role;
select * from finish();
rollback;
