-- The versions «di prova» of the privacy notice and of the terms of 29 December 2026 (issue
-- #1232, from #147 CA-22), published by the migration legal_versions_trial_data.
-- - the two rows exist, with notify_users = false, and they are the current versions;
-- - get_legal_versions() gives them, also without a session;
-- - a new consent records them, not null: at sign-up («Crea account», trigger on
--   auth.users), with accept_required_consents() («Consensi», after Apple or Google) and
--   with set_consent();
-- - null versions are refused now that versions are published;
-- - the seed accounts carry them and get no «L'informativa è cambiata» sheet;
-- - nobody writes a version from the API; the insert of the migration is safe to run again.
-- When the launch version is published (a new row, notify_users = true), the checks on the
-- current version move to that row: update this test in the same PR.
-- Seed ids: Marco (Casa D'Angelo, aaaaaaaa…01), Giulia (Casa Bianchi, bbbbbbbb…01). Created
-- here (rolled back): e1232000…01 signs up with the versions, e1232000…02 signs up with null
-- versions, e1232000…03 signs up without consents and accepts them later.
begin;
create extension if not exists pgtap with schema extensions;

select plan(25);

-- ---------------------------------------------------------------------------
-- The two rows (as database owner)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select v.document::text, v.notify_users from public.legal_document_versions v
     where v.effective_from = date '2026-12-29' order by v.document::text $$,
  $$ values ('privacy'::text, false), ('terms', false) $$,
  'one privacy row and one terms row of 29 December 2026, both with notify_users = false'
);
select is(
  private.current_legal_version('privacy'),
  (select v.id from public.legal_document_versions v where v.document = 'privacy' and v.effective_from = date '2026-12-29'),
  'the privacy notice of 29 December 2026 is the current version'
);
select is(
  private.current_legal_version('terms'),
  (select v.id from public.legal_document_versions v where v.document = 'terms' and v.effective_from = date '2026-12-29'),
  'the terms of 29 December 2026 are the current version'
);

-- The ids, for the checks below.
select set_config('test.terms',
  (select v.id::text from public.legal_document_versions v where v.document = 'terms' and v.effective_from = date '2026-12-29'),
  true);
select set_config('test.privacy',
  (select v.id::text from public.legal_document_versions v where v.document = 'privacy' and v.effective_from = date '2026-12-29'),
  true);

-- The insert of the migration, run again: nothing changes.
insert into public.legal_document_versions (document, effective_from, notify_users)
values
  ('privacy', date '2026-12-29', false),
  ('terms', date '2026-12-29', false)
on conflict on constraint legal_document_versions_document_effective_from_key do nothing;
select results_eq(
  $$ select v.document::text, v.id::text from public.legal_document_versions v
     where v.effective_from = date '2026-12-29' order by v.document::text $$,
  $$ values ('privacy'::text, current_setting('test.privacy')), ('terms', current_setting('test.terms')) $$,
  'the insert of the migration run again keeps the same two rows'
);

-- ---------------------------------------------------------------------------
-- get_legal_versions(), without a session
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select results_eq(
  $$ select g.document::text, g.version_id::text, g.effective_from from public.get_legal_versions() g $$,
  $$ values ('terms'::text, current_setting('test.terms'), date '2026-12-29'),
            ('privacy', current_setting('test.privacy'), date '2026-12-29') $$,
  'anon: get_legal_versions() gives the two versions of 29 December 2026'
);
select is(
  (select count(*)::integer from public.legal_document_versions v where v.effective_from = date '2026-12-29'),
  2,
  'anon reads the two rows (public, not personal data)'
);
select throws_ok(
  $$ insert into public.legal_document_versions (document, effective_from) values ('terms', date '2026-12-30') $$,
  '42501', null, 'anon cannot add a version'
);
select throws_ok(
  $$ update public.legal_document_versions set notify_users = true $$,
  '42501', null, 'anon cannot change a version'
);
select throws_ok(
  $$ delete from public.legal_document_versions $$,
  '42501', null, 'anon cannot delete a version'
);
select throws_ok($$ select 1 from public.consent_records $$, '42501', null, 'anon cannot read the consents');
reset role;

-- ---------------------------------------------------------------------------
-- CA-22, «Crea account»: the sign-up records the versions of 29 December 2026
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'e1232000-0000-4000-8000-000000000001', 'authenticated',
   'authenticated', 'prova-1232-uno@example.com',
   jsonb_build_object(
     'full_name', 'Prova Uno',
     'consents', jsonb_build_object(
       'terms_version_id', current_setting('test.terms'),
       'privacy_version_id', current_setting('test.privacy'),
       'adult', true,
       'product_news', false)),
   now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e1232000-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'prova-1232-due@example.com',
   '{"full_name":"Prova Due","consents":{"terms_version_id":null,"privacy_version_id":null,"adult":true,"product_news":true}}',
   now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e1232000-0000-4000-8000-000000000003', 'authenticated',
   'authenticated', 'prova-1232-tre@example.com', '{"full_name":"Prova Tre"}', now(), now());

select results_eq(
  $$ select c.kind::text, c.granted, c.terms_version_id::text, c.privacy_version_id::text, c.source::text
     from public.consent_records c where c.user_id = 'e1232000-0000-4000-8000-000000000001' order by c.kind $$,
  $$ values
       ('terms_and_privacy'::text, true, current_setting('test.terms'), current_setting('test.privacy'), 'signup'::text),
       ('adult', true, current_setting('test.terms'), current_setting('test.privacy'), 'signup'),
       ('product_news_email', false, current_setting('test.terms'), current_setting('test.privacy'), 'signup') $$,
  'CA-22: the sign-up writes the consents with the versions of 29 December 2026, not null'
);
select is_empty(
  $$ select 1 from public.consent_records c where c.user_id = 'e1232000-0000-4000-8000-000000000002' $$,
  'a sign-up with null versions writes no consent now that versions are published'
);
select is(
  (select count(*)::integer from public.profiles p where p.id::text like 'e1232000-%'),
  3,
  'every sign-up still creates its account and profile'
);

-- ---------------------------------------------------------------------------
-- CA-22, «Consensi»: accept_required_consents() records the same versions
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"e1232000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok(
  $$ select public.accept_required_consents(null, null, true) $$,
  '22023', null, 'null versions are refused now that versions are published'
);
select is_empty(
  $$ select 1 from public.consent_records c $$,
  'nothing written by the refused call'
);
select lives_ok(
  $$ select public.accept_required_consents(
       (select g.version_id from public.get_legal_versions() g where g.document = 'terms'),
       (select g.version_id from public.get_legal_versions() g where g.document = 'privacy'),
       true) $$,
  'the versions given by get_legal_versions() are accepted'
);
select results_eq(
  $$ select c.kind::text, c.granted, c.terms_version_id::text, c.privacy_version_id::text, c.source::text
     from public.consent_records c order by c.kind $$,
  $$ values
       ('terms_and_privacy'::text, true, current_setting('test.terms'), current_setting('test.privacy'), 'signup'::text),
       ('adult', true, current_setting('test.terms'), current_setting('test.privacy'), 'signup') $$,
  'CA-22: accept_required_consents() writes the versions of 29 December 2026, not null'
);
select results_eq(
  $$ select g.terms_effective_from, g.privacy_effective_from, g.required_ok
     from public.get_my_consents() g where g.kind = 'terms_and_privacy' $$,
  $$ values (date '2026-12-29', date '2026-12-29', true) $$,
  'get_my_consents() shows the dates of the versions accepted'
);

-- An optional consent keeps the versions in force.
select lives_ok($$ select public.set_consent('usage_analytics', true) $$, 'an optional consent switched on');
select results_eq(
  $$ select c.terms_version_id::text, c.privacy_version_id::text from public.consent_records c
     where c.kind = 'usage_analytics' $$,
  $$ values (current_setting('test.terms'), current_setting('test.privacy')) $$,
  'set_consent() writes the versions of 29 December 2026'
);
select is_empty($$ select * from public.get_privacy_update() $$, 'no «L''informativa è cambiata» sheet after accepting');

-- Isolation: another account reads none of these consents.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.consent_records c where c.user_id::text like 'e1232000-%' $$,
  'Giulia (Casa Bianchi) reads 0 consents of the new accounts'
);
select throws_ok(
  $$ insert into public.legal_document_versions (document, effective_from) values ('privacy', date '2026-12-30') $$,
  '42501', null, 'an adult cannot add a version'
);

-- ---------------------------------------------------------------------------
-- The seed accounts
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select c.kind::text, c.terms_version_id::text, c.privacy_version_id::text from public.consent_records c
     order by c.kind $$,
  $$ values ('terms_and_privacy'::text, current_setting('test.terms'), current_setting('test.privacy')),
            ('adult', current_setting('test.terms'), current_setting('test.privacy')) $$,
  'Marco (seed) carries the versions of 29 December 2026'
);
select is_empty(
  $$ select * from public.get_privacy_update() $$,
  'notify_users = false: Marco gets no «L''informativa è cambiata» sheet'
);
reset role;

select * from finish();
rollback;
