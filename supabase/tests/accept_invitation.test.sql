-- Joining a household with an invitation (issue #9: CA-6, CA-25, CA-26, CA-27).
-- Issue #438: public.accept_invitation(text) is dropped; the same cases now go through
-- public.accept_invitation_with_color(text, member_color), the only way in, with the
-- colour the invitee already has. That function and public.invitation_preview(text) are
-- unchanged by #438; #458 changes only their token filter.
-- Laura (Casa D'Angelo) has a valid invitation; Anna (Casa Bianchi) an expired one.
-- B2 = Paolo (has a household), C = Chiara (no household), D = new user created here.
begin;
create extension if not exists pgtap with schema extensions;

select plan(27);

-- ---------------------------------------------------------------------------
-- #438: the old function is gone, the two invitation functions are unchanged.
-- ---------------------------------------------------------------------------
select hasnt_function('public', 'accept_invitation', array['text'], '#438: accept_invitation(text) does not exist');
select is_empty(
  $$ select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where p.proname = 'accept_invitation' $$,
  '#438: no function accept_invitation in any schema, with any arguments'
);
-- md5 of the bodies as written in 20261118002243 (accept_invitation_with_color) and
-- 20261118002241 (invitation_preview): any change of the code changes the hash.
-- #458 changed both on purpose, only in the token filter (64 lowercase hexadecimal
-- characters instead of 32-128 characters); before #458 they were
-- f383434f35d7827ddbf8ca36a7805321 and cd02ff85ab53f2198e3c0d6dc44eb114.
-- #511 (part 2, 20261126142928) changed accept_invitation_with_color on purpose, only by
-- adding the member_joined notifications after the invitation is accepted (checks, errors
-- and locks unchanged); with #458 it was da43d8025e0fd2379f3000c75f1f9882.
-- #617 (R5, 20261127151323) changed it on purpose, only by giving the role to who enters
-- when the household becomes «in coppia», after the advisory lock of the household used by
-- the other role rules (checks, errors, row locks and member_joined unchanged); with #511 it
-- was 140092391ae3ca9fd5aa086c344eda9d.
-- The household_lock_order migration (20261130001315, decision A of 30/11 and #663)
-- changed it on purpose: the member row, then the invitation, then the household (one lock
-- order), and in a couple both organise (private.household_make_couple_equal); checks,
-- errors and member_joined unchanged. With #617 it was 5d74a997cc3be12cee1f3ca8865d10cd.
-- #514 (DB-5, 20261209174553) changed it on purpose, only by adding at the end the row of
-- «Per cominciare · 3 passi» of who joins (member_join_steps); checks, errors, locks,
-- couple and member_joined unchanged. With the lock order it was
-- 38008bb461be5f36800b0d47f19eed1e.
-- #706 (20261210075431) changed accept_invitation_with_color on purpose, only by wrapping
-- the body in a block that raises the errors of class 23 again without detail (same code
-- and message); statements, checks, errors and locks unchanged. With #514 it was
-- f0db357b71866d0691a562105a5bf73c.
-- #869 (DB-8, 20261220143145) changed invitation_preview on purpose: the new output column
-- inviter_color and the status 'expired' (only the name of who invited); the token filter,
-- the valid answer and the invalid answer are unchanged. With #458 it was
-- a0de9ea8dfc88f373f56cb21338a0789.
-- #889 (R3 of A22, 20261221023634) changed invitation_preview on purpose, only by giving
-- an empty member list to a caller without a user (not signed in); signed-in callers,
-- statuses, token filter and the other columns are unchanged
-- (invitation_preview_anonymous.test.sql). With #869 it was
-- 6bd2ac17764f4ee5811a2f6e38539292.
select results_eq(
  $$ select p.proname::text collate "default", md5(p.prosrc) collate "default"
     from pg_proc p
     where p.oid in ('public.invitation_preview(text)'::regprocedure,
                     'public.accept_invitation_with_color(text, public.member_color)'::regprocedure)
     order by p.proname $$,
  $$ values ('accept_invitation_with_color', '629f9cbcc3388f8847f4a094dc8cc1a6'),
            ('invitation_preview', '5d75f8e7e27f026dd4d5046140b85d85') $$,
  '#458, #511, #617, lock order, #869, #889: the code of accept_invitation_with_color (member_joined, couple) and invitation_preview'
);
select results_eq(
  $$ select p.proargnames::text[] collate "default", p.prorettype::regtype::text collate "default", p.proretset
     from pg_proc p
     where p.oid = 'public.accept_invitation_with_color(text, public.member_color)'::regprocedure $$,
  $$ values (array['p_token', 'p_color']::text[], 'uuid', false) $$,
  '#438: accept_invitation_with_color keeps its arguments and returns one uuid'
);
select results_eq(
  $$ select p.proargnames::text[] collate "default", p.proallargtypes::regtype[]::text[] collate "default", p.proretset
     from pg_proc p
     where p.oid = 'public.invitation_preview(text)'::regprocedure $$,
  $$ values (
       array['p_token', 'status', 'household_name', 'inviter_name', 'inviter_color', 'message', 'invitee_name',
             'invitee_color', 'expires_at', 'members', 'caller_is_member']::text[],
       array['text', 'invitation_preview_status', 'text', 'text', 'member_color', 'text', 'text',
             'member_color', 'timestamp with time zone', 'invitation_preview_member[]', 'boolean']::text[],
       true
     ) $$,
  '#438, #869: invitation_preview keeps its argument and its output columns, plus inviter_color'
);

-- Tokens read as database owner and kept in transaction settings for the tests.
do $$
begin
  perform set_config('test.laura_token', i.token, true)
  from public.invitations i
  where i.member_id = 'a1000000-0000-4000-8000-000000000002';
  perform set_config('test.anna_expired_token', i.token, true)
  from public.invitations i
  where i.member_id = 'b1000000-0000-4000-8000-000000000004';
end;
$$;

-- User D, without household, for the "invalid invitation" cases.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-4000-8000-000000000001', 'authenticated',
        'authenticated', 'utente-d@example.com', '{"full_name":"Davide Test"}', now(), now());

-- ---------------------------------------------------------------------------
-- CA-6: anonymous callers.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok(
  $$ select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine') $$,
  '42501',
  null,
  'CA-6: anon cannot call accept_invitation'
);

set local role authenticated;
set local request.jwt.claims to '{"role":"authenticated"}';

select throws_ok(
  $$ select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine') $$,
  '42501',
  'not authenticated',
  'CA-6: a session without user cannot accept an invitation'
);

-- ---------------------------------------------------------------------------
-- CA-27: B2 already has a household.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';

select throws_ok(
  $$ select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine') $$,
  'P0001',
  'user already belongs to a household',
  'CA-27: B2 cannot accept the invitation of Laura'
);

reset role;

select results_eq(
  $$ select m.user_id, m.joined_at from public.household_members m where m.id = 'a1000000-0000-4000-8000-000000000002' $$,
  $$ values (null::uuid, null::timestamptz) $$,
  'CA-27: Laura still has no account'
);
select is(
  (select i.status::text from public.invitations i where i.member_id = 'a1000000-0000-4000-8000-000000000002'),
  'pending',
  'CA-27: the invitation of Laura is still pending'
);

-- ---------------------------------------------------------------------------
-- CA-25: C accepts the invitation of Laura.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';

select is(
  public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'CA-25: C accepts and gets the id of Casa D''Angelo'
);
select results_eq(
  $$ select m.user_id, m.joined_at is not null, m.is_admin from public.household_members m
     where m.id = 'a1000000-0000-4000-8000-000000000002' $$,
  $$ values ('cccccccc-0000-4000-8000-000000000001'::uuid, true, false) $$,
  'CA-25: Laura is linked to C, joined, not admin'
);
select results_eq(
  $$ select h.name from public.households h $$,
  $$ values ('Casa D''Angelo') $$,
  'CA-25: C reads Casa D''Angelo'
);
select results_eq(
  $$ select m.name from public.household_members m order by m.created_at $$,
  $$ values ('Marco'), ('Laura'), ('Sofia'), ('Tommaso'), ('Biscotto') $$,
  'CA-25: C reads the 5 members'
);
select is_empty(
  $$ select 1 from public.invitations $$,
  'C (not admin) does not read the invitations'
);
select is(public.current_household_id(), '11111111-1111-4111-8111-111111111111'::uuid, 'CA-25: current household of C');

reset role;

select results_eq(
  $$ select i.status::text, i.accepted_at is not null from public.invitations i
     where i.member_id = 'a1000000-0000-4000-8000-000000000002' $$,
  $$ values ('accepted', true) $$,
  'CA-25: the invitation is accepted'
);

-- A revoked invitation that is not expired: B revokes the expired one, creates a new one, revokes it.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$ update public.invitations set status = 'revoked' where member_id = 'b1000000-0000-4000-8000-000000000004' $$,
  'B revokes the expired invitation of Anna'
);
select lives_ok(
  $$ insert into public.invitations (household_id, member_id)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000004') $$,
  'B creates a new invitation for Anna'
);
select lives_ok(
  $$ select set_config('test.anna_revoked_token', i.token, true) from public.invitations i
     where i.member_id = 'b1000000-0000-4000-8000-000000000004' and i.status = 'pending' $$,
  'B (admin) reads the new token'
);
select lives_ok(
  $$ update public.invitations set status = 'revoked'
     where member_id = 'b1000000-0000-4000-8000-000000000004' and status = 'pending' $$,
  'B revokes the new invitation before it expires'
);

-- ---------------------------------------------------------------------------
-- CA-26: D (no household) always gets the same generic error.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"dddddddd-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$ select public.accept_invitation_with_color('0000000000000000000000000000000000000000000000000000000000000000', 'peonia') $$,
  'P0001',
  'invalid invitation',
  'CA-26: unknown code'
);
select throws_ok(
  $$ select public.accept_invitation_with_color(current_setting('test.anna_expired_token'), 'pomodoro') $$,
  'P0001',
  'invalid invitation',
  'CA-26: expired invitation'
);
select throws_ok(
  $$ select public.accept_invitation_with_color(current_setting('test.anna_revoked_token'), 'pomodoro') $$,
  'P0001',
  'invalid invitation',
  'CA-26: revoked invitation'
);
select throws_ok(
  $$ select public.accept_invitation_with_color(current_setting('test.laura_token'), 'glicine') $$,
  'P0001',
  'invalid invitation',
  'CA-26: invitation already accepted'
);

reset role;

select is(
  (select count(*)::integer from public.household_members m where m.user_id = 'dddddddd-0000-4000-8000-000000000001'),
  0,
  'CA-26: D is still without household'
);
select results_eq(
  $$ select m.user_id, m.is_admin from public.household_members m
     where m.id in ('a1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000004')
     order by m.name $$,
  $$ values (null::uuid, false), ('cccccccc-0000-4000-8000-000000000001'::uuid, false) $$,
  'CA-26: Anna still without account, Laura still linked to C'
);

select * from finish();
rollback;
