-- Issue #892 (after #869): the name of who invited lasts 30 days after the expiry (R1,
-- private.invitation_expired_inviter()) and «Manda di nuovo» marks as read the notices
-- «… chiede un link nuovo» of that person (R2, public.renew_invitation()).
-- CA-1…CA-5, CA-8, CA-9, CA-11…CA-14 (CA-6, CA-7 and CA-10 are e2e).
-- Seed: A = Marco (Casa D'Angelo, organises; Laura, adult without account, has the
-- invitation I-L a2…01 from Marco), B = Giulia (Casa Bianchi, organises; Anna b1…04 of Casa
-- Bianchi, adult without account), C = Chiara (no household).
-- Created here, as database owner, in Casa D'Angelo: Anna (adult with an account, organises),
-- Piero (adult with an account, does not organise), Giorgio (adult without account, with a
-- revoked invitation only), and the notifications of each case.
-- Every check runs inside one transaction, so now() is the same everywhere; every date is
-- relative to now().
begin;
create extension if not exists pgtap with schema extensions;

select plan(57);

-- ---------------------------------------------------------------------------
-- People and data, as database owner.
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000892', 'authenticated',
   'authenticated', 'utente-892-anna@example.com', '{"full_name":"Anna Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000893', 'authenticated',
   'authenticated', 'utente-892-piero@example.com', '{"full_name":"Piero Test"}', now(), now());

insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at)
values
  ('a1000000-0000-4000-8000-000000000892', '11111111-1111-4111-8111-111111111111', 'adult', 'Anna', 'lampone',
   'aaaaaaaa-0000-4000-8000-000000000892', true, now() - interval '5 days'),
  ('a1000000-0000-4000-8000-000000000893', '11111111-1111-4111-8111-111111111111', 'adult', 'Piero', 'peonia',
   'aaaaaaaa-0000-4000-8000-000000000893', false, now() - interval '5 days'),
  ('a1000000-0000-4000-8000-000000000894', '11111111-1111-4111-8111-111111111111', 'adult', 'Giorgio', 'ceruleo',
   null, false, null);

-- Giorgio: a revoked invitation and no pending one.
insert into public.invitations (id, household_id, member_id, invited_by_member_id, expires_at)
values ('a2000000-0000-4000-8000-000000000894', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000894', 'a1000000-0000-4000-8000-000000000001', now() + interval '1 day');
update public.invitations set status = 'revoked' where id = 'a2000000-0000-4000-8000-000000000894';

do $$
begin
  perform set_config('test.laura', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.giorgio', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000894'), true);
  perform set_config('test.invalid', jsonb_build_array(jsonb_build_object(
    'status', 'invalid', 'household_name', null, 'inviter_name', null, 'inviter_color', null, 'message', null,
    'invitee_name', null, 'invitee_color', null, 'expires_at', null, 'members', null, 'caller_is_member', null
  ))::text, true);
  perform set_config('test.laura_expired', jsonb_build_array(jsonb_build_object(
    'status', 'expired', 'household_name', null, 'inviter_name', 'Marco', 'inviter_color', null, 'message', null,
    'invitee_name', null, 'invitee_color', null, 'expires_at', null, 'members', null, 'caller_is_member', null
  ))::text, true);
end;
$$;

create function pg_temp.preview(p_token text) returns jsonb
language sql volatile as $$
  select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from public.invitation_preview(p_token) p
$$;
grant execute on function pg_temp.preview(text) to anon, authenticated;

-- Moves the pending invitation of Laura (whichever it is) so that it expired p_ago ago,
-- sent 7 days before.
create function pg_temp.laura_expired(p_ago interval) returns void
language sql volatile as $$
  update public.invitations
  set expires_at = now() - p_ago, created_at = now() - p_ago - interval '7 days'
  where member_id = 'a1000000-0000-4000-8000-000000000002' and status = 'pending'
$$;

-- Unread notifications of a member, as database owner.
create function pg_temp.unread(p_member uuid) returns integer
language sql volatile as $$
  select count(*)::integer from public.notifications n
  where n.recipient_member_id = p_member and n.read_at is null
$$;

-- ---------------------------------------------------------------------------
-- The two functions: same signature, kind and privileges as before.
-- ---------------------------------------------------------------------------
select ok(
  not (select p.prosecdef from pg_proc p where p.oid = 'private.invitation_expired_inviter(uuid)'::regprocedure)
  and (select array_to_string(p.proconfig, ',') from pg_proc p
       where p.oid = 'private.invitation_expired_inviter(uuid)'::regprocedure) = 'search_path=""'
  and not has_function_privilege('anon', 'private.invitation_expired_inviter(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.invitation_expired_inviter(uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.invitation_expired_inviter(uuid)', 'execute')
  and not has_function_privilege('public', 'private.invitation_expired_inviter(uuid)', 'execute'),
  'R1: the rule of expired stays security invoker, empty search_path, no API role runs it'
);
-- #942: the 30 days moved to private.invitation_retention(), shared with the retention job;
-- private.invitation_expired_inviter() reads them from there.
select ok(
  strpos(pg_get_functiondef('private.invitation_retention()'::regprocedure), 'interval ''30 days''') > 0
  and strpos(pg_get_functiondef('private.invitation_expired_inviter(uuid)'::regprocedure),
             'now() - private.invitation_retention()') > 0
  and (select bool_and(strpos(pg_get_functiondef(p.oid), '30 days') = 0)
       from pg_proc p
       where p.oid in ('public.invitation_preview(text)'::regprocedure,
                       'public.request_invitation_link(text)'::regprocedure,
                       'private.invitation_expired_inviter(uuid)'::regprocedure,
                       'private.purge_invitations(timestamptz)'::regprocedure)),
  'R1: the 30 days are written only in private.invitation_retention(), read by private.invitation_expired_inviter()'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
          and pg_get_function_result(p.oid) = 'void'
          and strpos(p.prosrc, 'private.raise_without_detail(sqlstate, sqlerrm)') > 0
   from pg_proc p where p.oid = 'public.renew_invitation(uuid)'::regprocedure),
  'R2: renew_invitation stays security definer, empty search_path, void, without detail in its errors'
);
select ok(
  has_function_privilege('authenticated', 'public.renew_invitation(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.renew_invitation(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.renew_invitation(uuid)', 'execute')
  and not has_function_privilege('public', 'public.renew_invitation(uuid)', 'execute'),
  'R2: only authenticated runs renew_invitation, as before'
);

-- ---------------------------------------------------------------------------
-- CA-1: expired 29 days and 23 hours ago: still expired with the name of Marco.
-- ---------------------------------------------------------------------------
select pg_temp.laura_expired(interval '29 days 23 hours');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.laura')), current_setting('test.laura_expired')::jsonb,
  'CA-1: anon, expired 29 days and 23 hours ago → expired with only the name of Marco');
reset role;

-- ---------------------------------------------------------------------------
-- CA-4: expired 10 days ago, no request before: Marco is notified (no regression).
-- ---------------------------------------------------------------------------
select pg_temp.laura_expired(interval '10 days');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.laura')), current_setting('test.laura_expired')::jsonb,
  'CA-4: anon, expired 10 days ago → expired with only the name of Marco');
select lives_ok($$ select public.request_invitation_link(current_setting('test.laura')) $$,
  'CA-4: anon asks for a new link');
reset role;
select results_eq(
  $$ select n.household_id::text, n.actor_member_id::text, n.read_at is null
     from public.notifications n
     where n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'
       and n.kind = 'invitation_link_requested' $$,
  $$ values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', true) $$,
  'CA-4: Marco has one unread notice invitation_link_requested with Laura as actor'
);
-- A clean start for the next cases.
delete from public.notifications where kind = 'invitation_link_requested';
delete from private.invitation_link_requests where invitation_id = 'a2000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- CA-2: expired 30 days and 1 minute ago: invalid, like an unknown token and a revoked
-- invitation.
-- ---------------------------------------------------------------------------
select pg_temp.laura_expired(interval '30 days 1 minute');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.laura')), current_setting('test.invalid')::jsonb,
  'CA-2: anon, expired 30 days and 1 minute ago → invalid with every other column null');
select is(pg_temp.preview(repeat('0123456789abcdef', 4)), current_setting('test.invalid')::jsonb,
  'CA-2: the same row as an unknown token of 64 hexadecimal characters');
select is(pg_temp.preview(current_setting('test.giorgio')), current_setting('test.invalid')::jsonb,
  'CA-2: the same row as a revoked invitation');
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is(pg_temp.preview(current_setting('test.laura')), current_setting('test.invalid')::jsonb,
  'CA-2: C (no household) gets the same invalid row');
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(pg_temp.preview(current_setting('test.laura')), current_setting('test.invalid')::jsonb,
  'CA-2: Marco (who invited) gets the same invalid row');
reset role;

-- The limit itself: exactly 30 days after the expiry is no longer expired.
select pg_temp.laura_expired(interval '30 days');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.laura')), current_setting('test.invalid')::jsonb,
  'R1: expired exactly 30 days ago → invalid');
reset role;

-- ---------------------------------------------------------------------------
-- CA-3: expired 30 days and 1 minute ago: «Chiedi un link nuovo» writes nothing.
-- ---------------------------------------------------------------------------
select pg_temp.laura_expired(interval '30 days 1 minute');
do $$
begin
  perform set_config('test.marco_notices_before',
    (select count(*)::text from public.notifications n where n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'),
    true);
end;
$$;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select lives_ok($$ select public.request_invitation_link(current_setting('test.laura')) $$,
  'CA-3: anon asks for a new link, no error');
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.request_invitation_link(current_setting('test.laura')) $$,
  'CA-3: a caller with an account asks for a new link, no error');
reset role;
select is(
  (select count(*)::integer from private.invitation_link_requests r where r.invitation_id = 'a2000000-0000-4000-8000-000000000001'),
  0,
  'CA-3: no request counted'
);
select is(
  (select count(*)::text from public.notifications n where n.recipient_member_id = 'a1000000-0000-4000-8000-000000000001'),
  current_setting('test.marco_notices_before'),
  'CA-3: Marco has no new notification'
);
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'invitation_link_requested'),
  0,
  'CA-3: no notice invitation_link_requested for anyone'
);

-- ---------------------------------------------------------------------------
-- CA-5: Marco sends again the invitation expired 30 days and 1 minute ago.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  'CA-5: Marco renews Laura');
reset role;
select is(
  (select i.status::text from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'),
  'revoked',
  'CA-5: I-L is revoked'
);
select results_eq(
  $$ select count(*)::integer, bool_and(i.expires_at between now() + interval '7 days' - interval '1 minute'
                                                         and now() + interval '7 days' + interval '1 minute'),
            bool_and(i.invited_by_member_id = 'a1000000-0000-4000-8000-000000000001')
     from public.invitations i
     where i.member_id = 'a1000000-0000-4000-8000-000000000002' and i.status = 'pending' $$,
  $$ values (1, true, true) $$,
  'CA-5: Laura has one new pending invitation from Marco, expiring in about 7 days'
);
do $$
begin
  perform set_config('test.laura_new', (select i.token from public.invitations i
    where i.member_id = 'a1000000-0000-4000-8000-000000000002' and i.status = 'pending'), true);
end;
$$;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select p.status::text from public.invitation_preview(current_setting('test.laura_new')) p), 'valid',
  'CA-5: the preview of the new token is valid');
reset role;

-- ---------------------------------------------------------------------------
-- The notices of CA-8, CA-9, CA-12 … CA-14. The new invitation of Laura expired 2 days ago.
-- ---------------------------------------------------------------------------
select pg_temp.laura_expired(interval '2 days');
insert into public.notifications (id, household_id, recipient_member_id, kind, actor_member_id, read_at)
values
  -- Marco, Laura asks: unread (CA-8) and read with a fixed read_at (CA-9).
  ('a9000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'invitation_link_requested', 'a1000000-0000-4000-8000-000000000002', null),
  ('a9000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'invitation_link_requested', 'a1000000-0000-4000-8000-000000000002',
   now() - interval '3 days'),
  -- CA-12: Marco, Giorgio asks; Marco, another kind with Laura as actor; Casa Bianchi.
  ('a9000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'invitation_link_requested', 'a1000000-0000-4000-8000-000000000894', null),
  ('a9000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', 'member_joined', 'a1000000-0000-4000-8000-000000000002', null),
  ('b9000000-0000-4000-8000-000000000005', '22222222-2222-4222-8222-222222222222',
   'b1000000-0000-4000-8000-000000000001', 'invitation_link_requested', 'b1000000-0000-4000-8000-000000000004', null);

do $$
begin
  perform set_config('test.a_invitations_before',
    (select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]')::text
     from public.invitations i where i.household_id = '11111111-1111-4111-8111-111111111111'), true);
end;
$$;

-- ---------------------------------------------------------------------------
-- CA-13: who does not organise, a method other than POST, anon: error, the notice stays
-- unread.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000893","role":"authenticated"}';
select throws_ok(
  $$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  '42501', 'permission denied for function renew_invitation',
  'CA-13: Piero (does not organise) cannot renew Laura'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'GET';
select throws_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  'P0001', 'use POST', 'CA-13: GET is refused');
set local request.method to 'DELETE';
select throws_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  'P0001', 'use POST', 'CA-13: DELETE is refused');
set local request.method to 'POST';
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'anon cannot renew');
select throws_ok($$ select 1 from public.notifications $$,
  '42501', null, 'anon cannot read notifications');
reset role;
select is(
  (select n.read_at from public.notifications n where n.id = 'a9000000-0000-4000-8000-000000000001'),
  null,
  'CA-13: after the refused calls the notice of Marco is still unread'
);

-- ---------------------------------------------------------------------------
-- CA-14: Giulia (Casa Bianchi) and Laura of Casa D'Angelo.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  '42501', 'permission denied for function renew_invitation',
  'CA-14: Giulia cannot renew Laura of another household'
);
select throws_ok(
  $$ select public.renew_invitation('a1000000-0000-4000-8000-0000000fffff') $$,
  '42501', 'permission denied for function renew_invitation',
  'CA-14: the same error as an unknown id'
);
select is_empty(
  $$ select 1 from public.notifications n where n.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'CA-14: Giulia reads 0 notifications of Casa D''Angelo'
);
select throws_ok(
  $$ update public.notifications set read_at = now() where id = 'a9000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'CA-14: Giulia cannot mark a notification of Casa D''Angelo as read'
);
reset role;
select is(
  (select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]')::text
   from public.invitations i where i.household_id = '11111111-1111-4111-8111-111111111111'),
  current_setting('test.a_invitations_before'),
  'CA-13, CA-14: no invitation of Casa D''Angelo changed'
);
select is(
  (select n.read_at from public.notifications n where n.id = 'a9000000-0000-4000-8000-000000000001'),
  null,
  'CA-14: the notice of Marco is still unread'
);
select is(pg_temp.unread('b1000000-0000-4000-8000-000000000001'), 1,
  'CA-14: the notice of Giulia in Casa Bianchi is untouched too');

-- ---------------------------------------------------------------------------
-- CA-8, CA-9, CA-12: Marco sends again the invitation of Laura, expired 2 days ago.
-- ---------------------------------------------------------------------------
do $$
begin
  perform set_config('test.marco_unread_before', pg_temp.unread('a1000000-0000-4000-8000-000000000001')::text, true);
end;
$$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
do $$
begin
  perform set_config('test.marco_bell_before', public.count_unread_notifications()::text, true);
end;
$$;
select lives_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  'CA-8: Marco renews Laura');
select is(public.count_unread_notifications(), current_setting('test.marco_bell_before')::integer - 1,
  'CA-8: the bell of Marco counts one less');
select results_eq(
  $$ select n.kind::text, n.actor_member_id::text, n.read_at is not null from public.notifications n
     where n.id = 'a9000000-0000-4000-8000-000000000001' $$,
  $$ values ('invitation_link_requested', 'a1000000-0000-4000-8000-000000000002', true) $$,
  'CA-8: Marco still reads the notice, now read'
);
reset role;
select is(
  (select n.read_at from public.notifications n where n.id = 'a9000000-0000-4000-8000-000000000001'),
  now(),
  'CA-8: the notice exists with read_at = now()'
);
select is(pg_temp.unread('a1000000-0000-4000-8000-000000000001'),
  current_setting('test.marco_unread_before')::integer - 1,
  'CA-8: the unread notifications of Marco went down by 1');
select is(
  (select n.read_at from public.notifications n where n.id = 'a9000000-0000-4000-8000-000000000002'),
  now() - interval '3 days',
  'CA-9: the notice already read keeps its read_at'
);
select results_eq(
  $$ select n.id::text, n.read_at is null from public.notifications n
     where n.id in ('a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
                    'b9000000-0000-4000-8000-000000000005')
     order by n.id $$,
  $$ values ('a9000000-0000-4000-8000-000000000003', true),
            ('a9000000-0000-4000-8000-000000000004', true),
            ('b9000000-0000-4000-8000-000000000005', true) $$,
  'CA-12: Giorgio''s notice, the notice of another kind and the one of Casa Bianchi stay unread'
);
select is(
  (select count(*)::integer from public.notifications n
   where n.id in ('a9000000-0000-4000-8000-000000000001', 'a9000000-0000-4000-8000-000000000002',
                  'a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
                  'b9000000-0000-4000-8000-000000000005')),
  5,
  'R2: no notification is deleted'
);
select results_eq(
  $$ select count(*)::integer, bool_and(i.expires_at > now())
     from public.invitations i
     where i.member_id = 'a1000000-0000-4000-8000-000000000002' and i.status = 'pending' $$,
  $$ values (1, true) $$,
  'CA-8: the expired invitation was replaced by a valid one, as before'
);

-- ---------------------------------------------------------------------------
-- With a valid invitation nothing changes, the notices neither.
-- ---------------------------------------------------------------------------
insert into public.notifications (id, household_id, recipient_member_id, kind, actor_member_id)
values ('a9000000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'invitation_link_requested', 'a1000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  'R2: Marco renews Laura while her invitation is valid');
reset role;
select is(
  (select n.read_at from public.notifications n where n.id = 'a9000000-0000-4000-8000-000000000006'),
  null,
  'R2: with a valid invitation the notice stays unread'
);

-- ---------------------------------------------------------------------------
-- CA-11: Anna, another adult who organises, sends again: the notices of every recipient
-- are read.
-- ---------------------------------------------------------------------------
select pg_temp.laura_expired(interval '2 days');
insert into public.notifications (id, household_id, recipient_member_id, kind, actor_member_id)
values ('a9000000-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000892', 'invitation_link_requested', 'a1000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000892","role":"authenticated"}';
select lives_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000000002') $$,
  'CA-11: Anna renews Laura');
reset role;
select results_eq(
  $$ select n.id::text, n.read_at is not null from public.notifications n
     where n.id in ('a9000000-0000-4000-8000-000000000006', 'a9000000-0000-4000-8000-000000000007')
     order by n.id $$,
  $$ values ('a9000000-0000-4000-8000-000000000006', true),
            ('a9000000-0000-4000-8000-000000000007', true) $$,
  'CA-11: the notice of Marco (and the one of Anna) are read'
);
select is(
  (select i.invited_by_member_id::text from public.invitations i
   where i.member_id = 'a1000000-0000-4000-8000-000000000002' and i.status = 'pending'),
  'a1000000-0000-4000-8000-000000000892',
  'CA-11: the new invitation is from Anna'
);
select results_eq(
  $$ select n.id::text, n.read_at is null from public.notifications n
     where n.id in ('a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
                    'b9000000-0000-4000-8000-000000000005')
     order by n.id $$,
  $$ values ('a9000000-0000-4000-8000-000000000003', true),
            ('a9000000-0000-4000-8000-000000000004', true),
            ('b9000000-0000-4000-8000-000000000005', true) $$,
  'CA-11: the other notices are still unread'
);

-- ---------------------------------------------------------------------------
-- R2 without a pending invitation: Giorgio (only a revoked one) gets a new invitation and
-- his notice is read.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000000894') $$,
  'R2: Marco sends an invitation to Giorgio, who has no pending one');
reset role;
select is(
  (select count(*)::integer from public.invitations i
   where i.member_id = 'a1000000-0000-4000-8000-000000000894' and i.status = 'pending' and i.expires_at > now()),
  1,
  'R2: Giorgio has a new pending invitation'
);
select results_eq(
  $$ select n.id::text, n.read_at is null from public.notifications n
     where n.id in ('a9000000-0000-4000-8000-000000000003', 'a9000000-0000-4000-8000-000000000004',
                    'b9000000-0000-4000-8000-000000000005')
     order by n.id $$,
  $$ values ('a9000000-0000-4000-8000-000000000003', false),
            ('a9000000-0000-4000-8000-000000000004', true),
            ('b9000000-0000-4000-8000-000000000005', true) $$,
  'R2: only the notice of Giorgio is read; the other kind and Casa Bianchi stay unread'
);

-- ---------------------------------------------------------------------------
-- R1 after «Manda di nuovo»: the old invitation expired long ago is invalid, the new one is
-- valid; the old token never says expired again.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.laura')), current_setting('test.invalid')::jsonb,
  'R1: the old token of Laura (revoked) is invalid');
select is((select p.status::text from public.invitation_preview(current_setting('test.laura_new')) p), 'invalid',
  'R2: the token replaced by Anna is invalid too');
reset role;

select ok(
  (select count(*) from public.notifications n where n.kind = 'invitation_link_requested') = 6,
  'six notices of the kind exist at the end: none was deleted'
);

select * from finish();
rollback;
