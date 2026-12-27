-- Issue #869 (DB-8 #517): the expired invitation in public.invitation_preview() (A23 #556
-- point 1, A22 #555 R1), the colour of who invited (R2) and «Chiedi un link nuovo»,
-- public.request_invitation_link() (A23 point 2, point 3 for the isolation).
-- Seed: A = Marco (Casa D'Angelo, admin, pomodoro; Laura has a valid invitation from Marco),
-- B = Giulia (Casa Bianchi, admin, cobalto; Anna has an expired pending invitation from
-- Giulia), B2 = Paolo (Casa Bianchi, not admin), C = Chiara (no household).
-- Created here, as database owner: Casa Sola (Olga, expired invitation, nobody invited her).
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(89);

-- Casa Sola: an expired invitation without who invited.
insert into public.households (id, name, household_type)
values ('33333333-3333-4333-8333-333333333333', 'Casa Sola', 'single');
insert into public.household_members (id, household_id, kind, name, color)
values ('c1000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'adult', 'Olga', 'ceruleo');
insert into public.invitations (id, household_id, member_id, expires_at)
values ('c2000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333',
        'c1000000-0000-4000-8000-000000000001', now() - interval '1 day');

-- Giulia has a phone subscribed to the push (the new kind must never ring).
insert into public.push_subscriptions (id, household_id, member_id, platform, endpoint, p256dh, auth)
values ('cb000000-0000-4000-8000-000000000869', '22222222-2222-4222-8222-222222222222',
        'b1000000-0000-4000-8000-000000000001', 'web', 'https://fcm.googleapis.com/fcm/send/giulia-869',
        repeat('G', 87), repeat('g', 22));

-- Tokens read as database owner and kept in transaction settings.
do $$
begin
  perform set_config('test.laura', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.anna', (select i.token from public.invitations i where i.id = 'b2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.olga', (select i.token from public.invitations i where i.id = 'c2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.invalid', jsonb_build_array(jsonb_build_object(
    'status', 'invalid', 'household_name', null, 'inviter_name', null, 'inviter_color', null, 'message', null,
    'invitee_name', null, 'invitee_color', null, 'expires_at', null, 'members', null, 'caller_is_member', null
  ))::text, true);
  perform set_config('test.anna_expired', jsonb_build_array(jsonb_build_object(
    'status', 'expired', 'household_name', null, 'inviter_name', 'Giulia', 'inviter_color', null, 'message', null,
    'invitee_name', null, 'invitee_color', null, 'expires_at', null, 'members', null, 'caller_is_member', null
  ))::text, true);
end;
$$;

create function pg_temp.preview(p_token text) returns jsonb
language sql volatile as $$
  select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from public.invitation_preview(p_token) p
$$;
grant execute on function pg_temp.preview(text) to anon, authenticated;

-- The notices of the new kind, seen as database owner: recipient, actor, read or not. The
-- read ones first: inside one transaction every notice has the same created_at, and the ids
-- are random, so they cannot give the order.
create function pg_temp.notices() returns text
language sql volatile as $$
  select coalesce(string_agg(n.recipient_member_id::text || '<' || n.actor_member_id::text
                             || case when n.read_at is null then '' else ':read' end, ','
                             order by n.read_at is null, n.recipient_member_id, n.actor_member_id), '')
  from public.notifications n
  where n.kind = 'invitation_link_requested'
$$;

-- ---------------------------------------------------------------------------
-- Schema and privileges.
-- ---------------------------------------------------------------------------
select enum_has_labels('public', 'invitation_preview_status', array['valid', 'invalid', 'expired'],
  'R1: the preview has the status expired');
select ok(
  'invitation_link_requested' = any (enum_range(null::public.notification_kind)::text[]),
  'the notification kind invitation_link_requested exists'
);
select is(
  pg_get_function_result('public.invitation_preview(text)'::regprocedure),
  'TABLE(status invitation_preview_status, household_name text, inviter_name text, inviter_color member_color, '
  'message text, invitee_name text, invitee_color member_color, expires_at timestamp with time zone, '
  'members invitation_preview_member[], caller_is_member boolean)',
  'R2: invitation_preview has inviter_color after inviter_name, nothing else new'
);
select has_function('public', 'request_invitation_link', array['text'], 'request_invitation_link(text) exists');
select results_eq(
  $$ select p.proname::text collate "default", p.prosecdef, array_to_string(p.proconfig, ',') collate "default",
            p.prorettype::regtype::text collate "default"
     from pg_proc p
     where p.oid in ('public.invitation_preview(text)'::regprocedure,
                     'public.request_invitation_link(text)'::regprocedure)
     order by p.proname $$,
  $$ values ('invitation_preview', true, 'search_path=""', 'record'),
            ('request_invitation_link', true, 'search_path=""', 'void') $$,
  'both functions: security definer, empty search_path; the request returns nothing'
);
select ok(
  has_function_privilege('anon', 'public.request_invitation_link(text)', 'execute')
  and has_function_privilege('authenticated', 'public.request_invitation_link(text)', 'execute')
  and not has_function_privilege('service_role', 'public.request_invitation_link(text)', 'execute')
  and has_function_privilege('anon', 'public.invitation_preview(text)', 'execute')
  and has_function_privilege('authenticated', 'public.invitation_preview(text)', 'execute'),
  'anon and authenticated run the preview and the request; service_role not the request'
);
select is_empty(
  $$ select p.proname from pg_proc p, aclexplode(p.proacl) a
     where p.oid in ('public.invitation_preview(text)'::regprocedure,
                     'public.request_invitation_link(text)'::regprocedure)
       and a.grantee = 0 $$,
  'no execute privilege for PUBLIC on the two functions'
);
select ok(
  not has_table_privilege('anon', 'private.invitation_link_requests', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'private.invitation_link_requests', 'select, insert, update, delete')
  and not has_table_privilege('service_role', 'private.invitation_link_requests', 'select, insert, update, delete'),
  'no API role has a privilege on private.invitation_link_requests'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'private.invitation_link_requests'::regclass),
  'RLS is on for private.invitation_link_requests'
);
select results_eq(
  $$ select a.attname::text collate "default"
     from pg_attribute a
     where a.attrelid = 'private.invitation_link_requests'::regclass and a.attnum > 0 and not a.attisdropped
     order by a.attnum $$,
  $$ values ('id'), ('invitation_id'), ('household_id'), ('created_at') $$,
  'the requests keep only which invitation, which household and when'
);
select ok(
  not (select p.prosecdef from pg_proc p where p.oid = 'private.invitation_expired_inviter(uuid)'::regprocedure)
  and (select array_to_string(p.proconfig, ',') from pg_proc p
       where p.oid = 'private.invitation_expired_inviter(uuid)'::regprocedure) = 'search_path=""'
  and not has_function_privilege('anon', 'private.invitation_expired_inviter(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.invitation_expired_inviter(uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.invitation_expired_inviter(uuid)', 'execute'),
  'the rule of expired: security invoker, empty search_path, no API role runs it'
);
select ok(
  (select bool_and(strpos(pg_get_functiondef(p.oid), 'private.invitation_expired_inviter(') > 0)
   from pg_proc p
   where p.oid in ('public.invitation_preview(text)'::regprocedure,
                   'public.request_invitation_link(text)'::regprocedure)),
  'the preview and the request decide expired with the same function'
);
select ok(
  (select bool_and(exists (
     select 1 from pg_index i
     where i.indrelid = 'private.invitation_link_requests'::regclass
       and i.indkey[0] = (select a.attnum from pg_attribute a
                          where a.attrelid = 'private.invitation_link_requests'::regclass and a.attname = c.col)))
   from unnest(array['invitation_id', 'household_id']) as c (col)),
  'an index leads with each foreign key of the requests'
);

-- ---------------------------------------------------------------------------
-- R1, A23 point 1: the expired invitation, the same for every caller.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.anna_expired')::jsonb,
  'anon: Anna''s expired invitation gives expired with only the name of Giulia');
select is(
  (select strpos(pg_temp.preview(current_setting('test.anna'))::text, x) from unnest(array['Casa Bianchi']) x),
  0,
  'anon: no name of the household in the expired answer'
);
select is_empty(
  format(
    $$ select x from unnest(%L::text[]) x where strpos(%L, x) > 0 $$,
    array['Casa Bianchi', 'Anna', 'Paolo', 'Leo', 'cobalto', 'pomodoro', 'salvia', 'zafferano',
          current_setting('test.anna'), '22222222-2222-4222-8222-222222222222', 'b1000000', 'b2000000',
          'bbbbbbbb', '2019-09-05', 'pending'],
    pg_temp.preview(current_setting('test.anna'))::text
  ),
  'anon: nothing of Casa Bianchi but the name of who invited (no colour, id, token, date or status)'
);
select results_eq(
  $$ select p.status::text, p.inviter_name, p.inviter_color::text
     from public.invitation_preview(current_setting('test.laura')) p $$,
  $$ values ('valid', 'Marco', 'pomodoro') $$,
  'R2, anon: a valid invitation carries the colour of who invited'
);
select is(pg_temp.preview(current_setting('test.olga')), current_setting('test.invalid')::jsonb,
  'anon: expired without who invited is invalid');
select is(pg_temp.preview(repeat('0123456789abcdef', 4)), current_setting('test.invalid')::jsonb,
  'anon: unknown token is invalid, with the new column null too');
select is(pg_temp.preview('abc'), current_setting('test.invalid')::jsonb, 'anon: malformed token is invalid');

set local request.method to 'GET';
select throws_ok(
  $$ select * from public.invitation_preview(current_setting('test.anna')) $$,
  'P0001', 'use POST',
  'anon: a GET call of the preview is still refused'
);
set local request.method to 'POST';

set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.anna_expired')::jsonb,
  'C (no household): the same expired answer');
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.anna_expired')::jsonb,
  'A (another household): the same expired answer, nothing more');
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.anna_expired')::jsonb,
  'B (who invited): the same expired answer');
select results_eq(
  $$ select p.status::text, p.inviter_name, p.inviter_color::text
     from public.invitation_preview(current_setting('test.laura')) p $$,
  $$ values ('valid', 'Marco', 'pomodoro') $$,
  'R2, B: the colour of who invited of another household''s valid invitation (as the other columns)'
);

-- ---------------------------------------------------------------------------
-- When expired is not said.
-- ---------------------------------------------------------------------------
reset role;
-- Who invited is a child (impossible from the app): no adult with an account to notify.
update public.invitations set invited_by_member_id = 'b1000000-0000-4000-8000-000000000003'
where id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.invalid')::jsonb,
  'anon: expired, who invited is not an adult with an account → invalid');
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$,
  'anon: request when who invited is a child, no error');
reset role;
select is(pg_temp.notices(), '', 'who invited is a child: no notice');
select is(
  (select count(*)::integer from private.invitation_link_requests r where r.invitation_id = 'b2000000-0000-4000-8000-000000000001'),
  0,
  'who invited is a child: no request counted'
);

update public.invitations set invited_by_member_id = 'a1000000-0000-4000-8000-000000000001'
where id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.invalid')::jsonb,
  'anon: expired, who invited is of another household → invalid (Marco never leaks)');
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$,
  'anon: request when who invited is of another household, no error');
reset role;
select is(pg_temp.notices(), '', 'who invited is of another household: no notice, in no household');
select is(
  (select count(*)::integer from private.invitation_link_requests r where r.invitation_id = 'b2000000-0000-4000-8000-000000000001'),
  0,
  'who invited is of another household: no request counted'
);

update public.invitations set invited_by_member_id = 'b1000000-0000-4000-8000-000000000001'
where id = 'b2000000-0000-4000-8000-000000000001';
update public.invitations set expires_at = now() + interval '1 second'
where id = 'a2000000-0000-4000-8000-000000000001';
set local role anon;
select is(
  (select p.status::text from public.invitation_preview(current_setting('test.laura')) p),
  'valid',
  'anon: expiring in one second is still valid'
);
reset role;
update public.invitations set expires_at = now()
where id = 'a2000000-0000-4000-8000-000000000001';
set local role anon;
select is(
  pg_temp.preview(current_setting('test.laura')),
  jsonb_build_array(jsonb_build_object(
    'status', 'expired', 'household_name', null, 'inviter_name', 'Marco', 'inviter_color', null, 'message', null,
    'invitee_name', null, 'invitee_color', null, 'expires_at', null, 'members', null, 'caller_is_member', null
  )),
  'anon: expiring right now is expired, with only the name of Marco'
);

-- ---------------------------------------------------------------------------
-- A23 point 2: «Chiedi un link nuovo».
-- ---------------------------------------------------------------------------
set local request.method to 'GET';
select throws_ok(
  $$ select public.request_invitation_link(current_setting('test.anna')) $$,
  'P0001', 'use POST',
  'anon: a GET call of the request is refused'
);
set local request.method to 'PUT';
select throws_ok(
  $$ select public.request_invitation_link(current_setting('test.anna')) $$,
  'P0001', 'use POST',
  'anon: any method other than POST is refused'
);
set local request.method to 'POST';

-- Nothing happens and nothing tells it, for every token that is not expired.
select lives_ok($$ select public.request_invitation_link(repeat('0123456789abcdef', 4)) $$, 'anon: unknown token, no error');
select lives_ok($$ select public.request_invitation_link('abc') $$, 'anon: malformed token, no error');
select lives_ok($$ select public.request_invitation_link(null) $$, 'anon: null token, no error');
select lives_ok($$ select public.request_invitation_link(current_setting('test.olga')) $$, 'anon: expired without who invited, no error');
reset role;
select is(pg_temp.notices(), '', 'no notice for unknown, malformed or null tokens, nor without who invited');

-- The expired invitation of Anna: Giulia is notified, nobody else.
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$, 'anon: request from Anna''s expired invitation');
reset role;
select is(pg_temp.notices(), 'b1000000-0000-4000-8000-000000000001<b1000000-0000-4000-8000-000000000004',
  'Giulia is notified that Anna asks for a new link');
select is(
  (select count(*)::integer from public.notifications n
   where n.household_id <> '22222222-2222-4222-8222-222222222222' and n.kind = 'invitation_link_requested'),
  0,
  'no notice in another household'
);
select is(
  (select count(*)::integer from private.invitation_link_requests r
   where r.invitation_id = 'b2000000-0000-4000-8000-000000000001' and r.household_id = '22222222-2222-4222-8222-222222222222'),
  1,
  'the request is counted for Anna''s invitation'
);
select is_empty(
  $$ select 1 from private.push_deliveries d join public.notifications n on n.id = d.notification_id
     where n.kind = 'invitation_link_requested'
     union all
     select 1 from private.push_digest_items g join public.notifications n on n.id = g.notification_id
     where n.kind = 'invitation_link_requested' $$,
  'the new kind never rings on the phone nor enters the evening digest'
);

-- Limit: a second request within 24 hours changes nothing, with the same answer.
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$, 'anon: second request at once, same answer');
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$, 'C: third request at once, same answer');
reset role;
select is(pg_temp.notices(), 'b1000000-0000-4000-8000-000000000001<b1000000-0000-4000-8000-000000000004',
  'limit: still one notice within 24 hours');

-- 25 hours later (the request moved back): one more; the unread notice is replaced.
update private.invitation_link_requests set created_at = created_at - interval '25 hours'
where invitation_id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$, 'anon: request after 25 hours');
reset role;
select is(pg_temp.notices(), 'b1000000-0000-4000-8000-000000000001<b1000000-0000-4000-8000-000000000004',
  'after 24 hours: a new notice replaces the unread one (still one unread)');
select is(
  (select count(*)::integer from private.invitation_link_requests r where r.invitation_id = 'b2000000-0000-4000-8000-000000000001'),
  2,
  'two requests counted'
);

-- Read by Giulia, then the third after 24 hours more: the read one stays.
update public.notifications set read_at = now() where kind = 'invitation_link_requested';
update private.invitation_link_requests set created_at = created_at - interval '25 hours'
where invitation_id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$, 'anon: third request');
reset role;
select is(
  pg_temp.notices(),
  'b1000000-0000-4000-8000-000000000001<b1000000-0000-4000-8000-000000000004:read,'
  'b1000000-0000-4000-8000-000000000001<b1000000-0000-4000-8000-000000000004',
  'the third notice arrives, the read one is kept'
);

-- At most 3 for the invitation, whatever the time.
update private.invitation_link_requests set created_at = created_at - interval '30 days'
where invitation_id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$, 'anon: fourth request, same answer');
reset role;
select is(
  (select count(*)::integer from private.invitation_link_requests r where r.invitation_id = 'b2000000-0000-4000-8000-000000000001'),
  3,
  'limit: never more than 3 requests for the invitation'
);
select is(
  (select count(*)::integer from public.notifications n where n.kind = 'invitation_link_requested'),
  2,
  'limit: no notice after the third'
);

-- ---------------------------------------------------------------------------
-- Who reads the notice (RLS of notifications, unchanged policy).
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select n.kind::text, n.actor_member_id::text from public.notifications n
     where n.kind = 'invitation_link_requested' order by n.created_at, n.id $$,
  $$ values ('invitation_link_requested', 'b1000000-0000-4000-8000-000000000004'),
            ('invitation_link_requested', 'b1000000-0000-4000-8000-000000000004') $$,
  'B (Giulia, who invited) reads her notices with Anna as actor'
);
select is(
  (select count(*)::integer from public.notifications n
   where n.kind = 'invitation_link_requested' and n.read_at is null),
  1,
  'B: one unread notice'
);
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.notifications n where n.kind = 'invitation_link_requested' $$,
  'B2 (Paolo, same household, did not invite) reads no notice'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.notifications n where n.kind = 'invitation_link_requested' $$,
  'A (another household) reads no notice'
);
select throws_ok(
  $$ update public.notifications set read_at = null where kind = 'invitation_link_requested' $$,
  '42501', null,
  'A cannot change the notices'
);
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.notifications n where n.kind = 'invitation_link_requested' $$,
  'C (no household) reads no notice'
);
select throws_ok(
  $$ select 1 from private.invitation_link_requests $$,
  '42501', null,
  'C: the requests are not readable'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select 1 from public.notifications $$,
  '42501', null,
  'anon cannot read notifications'
);
select throws_ok(
  $$ select 1 from private.invitation_link_requests $$,
  '42501', null,
  'anon cannot read the requests'
);
select throws_ok(
  $$ insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001',
             'invitation_link_requested', 'b1000000-0000-4000-8000-000000000004') $$,
  '42501', null,
  'anon cannot write a notice'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001',
             'invitation_link_requested', 'b1000000-0000-4000-8000-000000000004') $$,
  '42501', null,
  'A cannot write a notice into Casa Bianchi'
);

-- Once Anna has an account the notices are no longer shown.
reset role;
update public.household_members
set user_id = 'cccccccc-0000-4000-8000-000000000001', joined_at = now()
where id = 'b1000000-0000-4000-8000-000000000004';
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.notifications n where n.kind = 'invitation_link_requested' $$,
  'B: once Anna has an account the notices are gone'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.invalid')::jsonb,
  'anon: the expired invitation of a member with an account is invalid');
-- A clean start (no notice, no request counted: the limit is not what stops it), then the
-- request from the expired invitation of Anna, who has an account.
reset role;
delete from public.notifications where kind = 'invitation_link_requested';
delete from private.invitation_link_requests where invitation_id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$,
  'anon: request when the invited adult already has an account, no error');
reset role;
select is(pg_temp.notices(), '', 'the invited adult already has an account: no notice');
select is(
  (select count(*)::integer from private.invitation_link_requests r where r.invitation_id = 'b2000000-0000-4000-8000-000000000001'),
  0,
  'the invited adult already has an account: no request counted'
);
update public.household_members set user_id = null, joined_at = null
where id = 'b1000000-0000-4000-8000-000000000004';

-- Control: the same state without the account notifies Giulia again (so only the account
-- stopped it above).
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$,
  'anon: request again once Anna has no account');
reset role;
select is(pg_temp.notices(), 'b1000000-0000-4000-8000-000000000001<b1000000-0000-4000-8000-000000000004',
  'control: without the account Giulia is notified');

-- A valid, revoked or accepted invitation: no notice (and no limit in the way).
delete from public.notifications where kind = 'invitation_link_requested';
delete from private.invitation_link_requests where invitation_id = 'b2000000-0000-4000-8000-000000000001';
update public.invitations set expires_at = now() + interval '1 day' where id = 'a2000000-0000-4000-8000-000000000001';
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.laura')) $$, 'anon: valid invitation, no error');
reset role;
update public.invitations set status = 'revoked' where id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$, 'anon: revoked invitation, no error');
select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.invalid')::jsonb,
  'anon: revoked (after expiring) is invalid');
reset role;
select is(pg_temp.notices(), '', 'no notice for a valid or a revoked invitation');

-- The invitation was accepted (after expiring; Anna left without an account, so only the
-- status differs from the expired case).
update public.invitations set status = 'accepted', accepted_at = now()
where id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna')) $$,
  'anon: accepted invitation, no error');
select is(pg_temp.preview(current_setting('test.anna')), current_setting('test.invalid')::jsonb,
  'anon: accepted (after expiring) is invalid');
reset role;
select is(pg_temp.notices(), '', 'the invitation was accepted: no notice');
select is(
  (select count(*)::integer from private.invitation_link_requests r where r.invitation_id = 'b2000000-0000-4000-8000-000000000001'),
  0,
  'no request counted for a revoked or an accepted invitation'
);

-- ---------------------------------------------------------------------------
-- The administrative key (page test fixtures, lesson of #863).
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok(
  $$ select public.request_invitation_link(current_setting('test.laura')) $$,
  '42501', null,
  'service_role cannot run the request'
);
select lives_ok(
  $$ insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
             'invitation_link_requested', 'a1000000-0000-4000-8000-000000000002') $$,
  'service_role writes a notice of the new kind (fixtures): the push trigger lets it through'
);
select throws_ok(
  $$ insert into public.notifications (household_id, recipient_member_id, kind, actor_member_id, todo_id)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
             'invitation_link_requested', 'a1000000-0000-4000-8000-000000000002', gen_random_uuid()) $$,
  '23514', null,
  'the new kind carries only the actor'
);
select lives_ok(
  $$ update public.invitations set expires_at = now() - interval '1 hour'
     where id = 'a2000000-0000-4000-8000-000000000001' $$,
  'service_role makes an invitation expire (fixtures of CA-26)'
);
select results_eq(
  $$ select p.status::text, p.inviter_name from public.invitation_preview(current_setting('test.laura')) p $$,
  $$ values ('expired', 'Marco') $$,
  'service_role reads the preview as before'
);
reset role;

select * from finish();
rollback;
