-- The cards of Oggi closed with the X (issue #514, DB-5: CA-8 – CA-15, CA-23, and the
-- today_card_dismissals part of CA-22, CA-24, CA-25): dismiss_today_card(), personal to
-- the member, never written directly, purged by the daily job (run_today_job).
-- Seed ids: A = Marco (Casa D'Angelo, admin, user aaaaaaaa…01, member a1…01), B = Giulia
-- (Casa Bianchi, admin, bbbbbbbb…01, member b1…01). Casa D'Angelo: Laura a1…02 (joins here
-- with the seed invitation), Sofia a1…03 and Tommaso a1…04 (children). Created here as
-- database owner: the accounts of Laura and of a third adult (Carla, with account) and the
-- events of December 2027 (Europe/Rome +01:00). The cards do not depend on the real clock;
-- the job gets its instant as an argument. No data about children beyond ids of events.
begin;
create extension if not exists pgtap with schema extensions;

select plan(51);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'a5140000-aaaa-4000-8000-000000000001', 'authenticated',
   'authenticated', 'laura-514-cards@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'a5140000-aaaa-4000-8000-000000000002', 'authenticated',
   'authenticated', 'carla-514-cards@example.com', '{"full_name":"Carla Test"}', now(), now());

-- Carla: a third adult of Casa D'Angelo with an account, who joined after the creation
-- (joined_at after created_at: not a creator, LEZIONI).
insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at, created_at)
values ('a5140000-bbbb-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'adult', 'Carla', 'peonia',
        'a5140000-aaaa-4000-8000-000000000002', now() - interval '2 days', now() - interval '3 days');

insert into public.events (
  id, household_id, author_member_id, title, starts_at, ends_at, visibility, escort_member_id, all_day
)
values
  -- CA-11: the accountant of Marco and the football of Tommaso, Thursday 2 December 2027.
  ('a5140000-eeee-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'Commercialista', '2027-12-02 17:30+01', '2027-12-02 18:30+01', 'private', null, false),
  ('a5140000-eeee-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'Calcio Tommaso', '2027-12-02 18:00+01', '2027-12-02 19:00+01', 'household', 'a1000000-0000-4000-8000-000000000001', false),
  -- CA-12: a «Occupato» of Laura without Marco.
  ('a5140000-eeee-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002',
   'Impegno di Laura', '2027-12-02 18:00+01', '2027-12-02 19:00+01', 'busy', null, false),
  -- CA-23: two events of Casa Bianchi.
  ('b5140000-eeee-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001',
   'Cena Bianchi', '2027-12-02 18:00+01', '2027-12-02 20:00+01', 'household', null, false),
  ('b5140000-eeee-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001',
   'Spesa Bianchi', '2027-12-02 18:30+01', '2027-12-02 19:00+01', 'household', null, false);

insert into public.event_members (event_id, member_id, household_id)
values
  ('a5140000-eeee-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111'),
  ('a5140000-eeee-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111');

do $$
begin
  perform set_config('test.laura_token',
    (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
end;
$$;

-- CA-10: Laura joins Casa D'Angelo with the invitation.
set local role authenticated;
set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine');
reset role;

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
select has_table('public', 'today_card_dismissals', 'today_card_dismissals exists');
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.today_card_dismissals'::regclass),
  'RLS is enabled on today_card_dismissals'
);
select columns_are(
  'public', 'today_card_dismissals',
  -- #532 (DB-22, R9): milestone_id and challenge_id added for the cards of DB-22.
  array['id', 'household_id', 'member_id', 'card', 'day', 'subject_member_id', 'event_id', 'other_event_id', 'created_at',
        'milestone_id', 'challenge_id'],
  'today_card_dismissals has exactly the planned columns (no free text)'
);
select ok(
  -- #532 (DB-22, R9): the signature has two more arguments with a default.
  (select p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.dismiss_today_card(public.today_card, date, uuid, uuid, uuid, uuid, uuid)'::regprocedure)
  and (select p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.run_today_job(uuid, timestamptz)'::regprocedure),
  'dismiss_today_card and run_today_job are security definer with an empty search_path'
);
select ok(
  exists (select 1 from cron.job j where j.jobname = 'purge-today-card-dismissals'
          and j.command = 'select private.purge_today_card_dismissals(now(), null);'),
  'rule 4: a daily pg_cron job purges the closed cards'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- CA-8: morning_digest twice, one row, no error.
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.dismiss_today_card('morning_digest', p_day => '2027-12-02') $$,
  'CA-8: Marco closes the morning digest of 2 December'
);
select lives_ok(
  $$ select public.dismiss_today_card('morning_digest', p_day => '2027-12-02') $$,
  'CA-8: closing it again gives no error'
);
select results_eq(
  $$ select count(*)::integer from public.today_card_dismissals d where d.card = 'morning_digest' and d.day = '2027-12-02' $$,
  $$ values (1) $$,
  'CA-8: there is one row only'
);
select lives_ok($$ select public.dismiss_today_card('welcome') $$, 'Marco closes the welcome');
select lives_ok($$ select public.dismiss_today_card('welcome') $$, 'closing the welcome again gives no error');
select lives_ok($$ select public.dismiss_today_card('household_empty') $$, 'Marco closes «È ancora tutto da riempire»');
select results_eq(
  $$ select d.card::text, count(*)::integer from public.today_card_dismissals d
     where d.card in ('welcome', 'household_empty') group by d.card order by d.card $$,
  $$ values ('welcome', 1), ('household_empty', 1) $$,
  'welcome and household_empty: one row each'
);

-- ---------------------------------------------------------------------------
-- CA-9: wrong fields.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.dismiss_today_card('morning_digest') $$,
  '22023', 'invalid fields for this card', 'CA-9: morning_digest without a day'
);
select throws_ok(
  $$ select public.dismiss_today_card('welcome', p_day => '2027-12-02') $$,
  '22023', 'invalid fields for this card', 'CA-9: welcome with a day'
);
select throws_ok(
  $$ select public.dismiss_today_card('member_joined') $$,
  '22023', 'invalid fields for this card', 'CA-9: member_joined without a person'
);
select throws_ok(
  $$ select public.dismiss_today_card('morning_digest', p_day => '2027-12-02',
       p_subject_member_id => 'a1000000-0000-4000-8000-000000000002') $$,
  '22023', 'invalid fields for this card', 'morning_digest with a person'
);
select throws_ok(
  $$ select public.dismiss_today_card('overlap', p_day => '2027-12-02',
       p_event_id => 'a5140000-eeee-4000-8000-000000000001') $$,
  '22023', 'invalid fields for this card', 'overlap without the other event'
);
select throws_ok(
  $$ select public.dismiss_today_card(null) $$,
  '22023', null, 'a null card'
);

-- ---------------------------------------------------------------------------
-- CA-10: member_joined.
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.dismiss_today_card('member_joined', p_subject_member_id => 'a1000000-0000-4000-8000-000000000002') $$,
  'CA-10: Marco closes «Laura è entrata»'
);
select results_eq(
  $$ select d.subject_member_id from public.today_card_dismissals d where d.card = 'member_joined' $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'CA-10: the row is there'
);
select throws_ok(
  $$ select public.dismiss_today_card('member_joined', p_subject_member_id => 'a1000000-0000-4000-8000-000000000003') $$,
  '22023', 'invalid member', 'CA-10: not for Sofia (a child)'
);
select throws_ok(
  $$ select public.dismiss_today_card('member_joined', p_subject_member_id => 'a1000000-0000-4000-8000-000000000001') $$,
  '22023', 'invalid member', 'CA-10: not for himself'
);
select throws_ok(
  $$ select public.dismiss_today_card('member_joined', p_subject_member_id => 'b1000000-0000-4000-8000-000000000001') $$,
  '22023', 'invalid member', 'CA-10: not for the adult of household B'
);
select throws_ok(
  $$ select public.dismiss_today_card('member_joined', p_subject_member_id => 'a5140000-0000-4000-8000-000000000099') $$,
  '22023', 'invalid member', 'the same error for an id that does not exist'
);

-- ---------------------------------------------------------------------------
-- CA-11, CA-12: overlap.
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.dismiss_today_card('overlap', p_day => '2027-12-02',
       p_event_id => 'a5140000-eeee-4000-8000-000000000001', p_other_event_id => 'a5140000-eeee-4000-8000-000000000002') $$,
  'CA-11: Marco closes the overlap of the accountant and the football'
);
select results_eq(
  $$ select d.day, d.event_id, d.other_event_id from public.today_card_dismissals d where d.card = 'overlap' $$,
  $$ values ('2027-12-02'::date, 'a5140000-eeee-4000-8000-000000000001'::uuid, 'a5140000-eeee-4000-8000-000000000002'::uuid) $$,
  'CA-11: the row is there'
);
select throws_ok(
  $$ select public.dismiss_today_card('overlap', p_day => '2027-12-02',
       p_event_id => 'a5140000-eeee-4000-8000-000000000002', p_other_event_id => 'a5140000-eeee-4000-8000-000000000001') $$,
  '22023', null, 'CA-11: with the ids inverted, 22023'
);
select throws_ok(
  $$ select public.dismiss_today_card('overlap', p_day => '2027-12-02',
       p_event_id => 'a5140000-eeee-4000-8000-000000000001', p_other_event_id => 'a5140000-eeee-4000-8000-000000000003') $$,
  '22023', 'invalid event', 'CA-12: an «Occupato» of Laura without Marco gives 22023'
);
select throws_ok(
  $$ select public.dismiss_today_card('overlap', p_day => '2027-12-02',
       p_event_id => 'a5140000-eeee-4000-8000-000000000001', p_other_event_id => 'a5140000-eeee-4000-8000-000000000009') $$,
  '22023', 'invalid event', 'CA-12: with the same message as an id that does not exist'
);
select results_eq(
  $$ select count(*)::integer from public.today_card_dismissals d where d.card = 'overlap' $$,
  $$ values (1) $$,
  'the refused overlaps wrote nothing'
);

-- ---------------------------------------------------------------------------
-- CA-15: no direct write; CA-24: the rows of Laura give Marco 0 rows.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.today_card_dismissals (household_id, member_id, card)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001', 'household_empty') $$,
  '42501', null, 'CA-15: Marco cannot insert directly'
);
select throws_ok(
  $$ update public.today_card_dismissals set day = '2027-12-03' $$,
  '42501', null, 'CA-15: Marco cannot update directly'
);
select throws_ok(
  $$ delete from public.today_card_dismissals $$,
  '42501', null, 'CA-15: Marco cannot delete directly'
);

set local request.jwt.claims to '{"sub":"a5140000-aaaa-4000-8000-000000000001","role":"authenticated"}';
select is_empty($$ select 1 from public.today_card_dismissals $$, 'Laura reads no row of Marco');
select lives_ok($$ select public.dismiss_today_card('welcome') $$, 'Laura closes her welcome');
select lives_ok(
  $$ select public.dismiss_today_card('member_joined', p_subject_member_id => 'a5140000-bbbb-4000-8000-000000000003') $$,
  'Laura closes «Carla è entrata» (an adult with account who is not her)'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.today_card_dismissals d where d.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  'CA-15, CA-24: Marco, administrator, reads 0 rows of Laura'
);

-- ---------------------------------------------------------------------------
-- CA-22, CA-23: the adult of household B.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select is_empty($$ select 1 from public.today_card_dismissals $$, 'CA-22: Giulia reads no closed card of A');
select throws_ok(
  $$ select public.dismiss_today_card('overlap', p_day => '2027-12-02',
       p_event_id => 'a5140000-eeee-4000-8000-000000000001', p_other_event_id => 'a5140000-eeee-4000-8000-000000000002') $$,
  '22023', 'invalid event', 'CA-23: Giulia cannot close an overlap of events of A'
);
select throws_ok(
  $$ select public.dismiss_today_card('overlap', p_day => '2027-12-02',
       p_event_id => 'a5140000-eeee-4000-8000-000000000002', p_other_event_id => 'b5140000-eeee-4000-8000-000000000001') $$,
  '22023', 'invalid event', 'CA-23: nor one that mixes an event of A with one of hers'
);
select throws_ok(
  $$ select public.dismiss_today_card('member_joined', p_subject_member_id => 'a1000000-0000-4000-8000-000000000002') $$,
  '22023', 'invalid member', 'CA-23: Giulia cannot close «Laura è entrata»'
);

reset role;
select results_eq(
  $$ select count(*)::integer from public.today_card_dismissals d where d.household_id = '22222222-2222-4222-8222-222222222222' $$,
  $$ values (0) $$,
  'CA-23: nothing was written for Giulia'
);

-- ---------------------------------------------------------------------------
-- CA-13: the overlap row goes with the event.
-- ---------------------------------------------------------------------------
delete from public.events e where e.id = 'a5140000-eeee-4000-8000-000000000002';
select is_empty(
  $$ select 1 from public.today_card_dismissals d where d.card = 'overlap' $$,
  'CA-13: deleting the event deletes the overlap row'
);

-- ---------------------------------------------------------------------------
-- CA-14: the daily job.
-- ---------------------------------------------------------------------------
insert into public.today_card_dismissals (id, household_id, member_id, card, day, created_at)
values
  ('a5140000-dddd-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'morning_digest', '2027-12-12', '2027-12-20 12:00+01'::timestamptz - interval '8 days'),
  ('a5140000-dddd-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'morning_digest', '2027-12-14', '2027-12-20 12:00+01'::timestamptz - interval '6 days'),
  ('b5140000-dddd-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001',
   'morning_digest', '2027-12-12', '2027-12-20 12:00+01'::timestamptz - interval '8 days');
-- The welcome of Marco, closed 30 days before.
update public.today_card_dismissals d
set created_at = '2027-12-20 12:00+01'::timestamptz - interval '30 days'
where d.member_id = 'a1000000-0000-4000-8000-000000000001' and d.card = 'welcome';

set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.run_today_job('11111111-1111-4111-8111-111111111111', '2027-12-20 12:00+01') $$,
  '42501', null, 'a signed-in user cannot run the job'
);

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok(
  $$ select public.run_today_job(null, '2027-12-20 12:00+01') $$,
  '22023', 'the household is required', 'the job for the tests always needs one household'
);
select lives_ok(
  $$ select public.run_today_job('11111111-1111-4111-8111-111111111111', '2027-12-20 12:00+01') $$,
  'CA-14: the job runs for Casa D''Angelo'
);
reset role;

select results_eq(
  $$ select d.id from public.today_card_dismissals d
     where d.id in ('a5140000-dddd-4000-8000-000000000001', 'a5140000-dddd-4000-8000-000000000002',
                    'b5140000-dddd-4000-8000-000000000001')
     order by d.id $$,
  $$ values ('a5140000-dddd-4000-8000-000000000002'::uuid), ('b5140000-dddd-4000-8000-000000000001'::uuid) $$,
  'CA-14: the row of 8 days before goes, the one of 6 days stays; nothing of the other household is touched'
);
select results_eq(
  $$ select count(*)::integer from public.today_card_dismissals d
     where d.member_id = 'a1000000-0000-4000-8000-000000000001' and d.card in ('welcome', 'household_empty') $$,
  $$ values (2) $$,
  'CA-14: welcome (30 days before) and household_empty stay'
);

-- ---------------------------------------------------------------------------
-- CA-25: anon.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok($$ select 1 from public.today_card_dismissals $$, '42501', null, 'CA-25: anon cannot read today_card_dismissals');
select throws_ok(
  $$ select public.dismiss_today_card('welcome') $$,
  '42501', null, 'CA-25: anon cannot call dismiss_today_card'
);
select throws_ok(
  $$ select public.run_today_job('11111111-1111-4111-8111-111111111111', now()) $$,
  '42501', null, 'CA-25: anon cannot run the job'
);

reset role;

select * from finish();
rollback;
