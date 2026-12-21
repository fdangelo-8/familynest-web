-- Issue #942 (after #892): retention of the invitations, private.purge_invitations(p_at).
-- CA-1…CA-15 (CA-16: the existing suites; CA-17: header of the migration and DATABASE.md).
-- Seed: A = Marco (Casa D'Angelo, organises; Laura, adult without account, has the valid
-- invitation a2…01 from Marco), B = Giulia (Casa Bianchi, organises; Anna b1…04, adult
-- without account, with an invitation expired 3 days ago).
-- Created here, as database owner, in Casa D'Angelo: Giorgio, Elena, Carla, Bruno and Dario,
-- adults without account, and their invitations; M is written with the administrative role
-- (the app never saves it). Every check runs inside one transaction, so now() is the same
-- everywhere and every date is relative to now() (LEZIONI: never a fixed past date). A row
-- changed by an update gets a new ctid, also inside one transaction: ctid shows «no row
-- changed», since updated_at would be now() in both cases.
begin;
create extension if not exists pgtap with schema extensions;

select plan(69);

-- ---------------------------------------------------------------------------
-- People and data, as database owner.
-- ---------------------------------------------------------------------------
insert into public.household_members (id, household_id, kind, name, color, user_id, is_admin, joined_at)
values
  ('a1000000-0000-4000-8000-000000009421', '11111111-1111-4111-8111-111111111111', 'adult', 'Giorgio', 'lampone', null, false, null),
  ('a1000000-0000-4000-8000-000000009422', '11111111-1111-4111-8111-111111111111', 'adult', 'Elena', 'ceruleo', null, false, null),
  ('a1000000-0000-4000-8000-000000009423', '11111111-1111-4111-8111-111111111111', 'adult', 'Carla', 'peonia', null, false, null),
  ('a1000000-0000-4000-8000-000000009424', '11111111-1111-4111-8111-111111111111', 'adult', 'Bruno', 'basilico', null, false, null),
  ('a1000000-0000-4000-8000-000000009425', '11111111-1111-4111-8111-111111111111', 'adult', 'Dario', 'cannella', null, false, null);

do $$
begin
  perform set_config('test.m', 'Ciao Laura, qui trovi anche gli impegni di Sofia', true);
end;
$$;

-- Laura (seed): valid for 6 more days, now with M (CA-4).
update public.invitations set message = current_setting('test.m')
where id = 'a2000000-0000-4000-8000-000000000001';

insert into public.invitations
  (id, household_id, member_id, invited_by_member_id, message, status, created_at, expires_at, accepted_at, revoked_at)
values
  -- CA-2: Giorgio accepted a minute ago.
  ('a2000000-0000-4000-8000-000000009421', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000009421',
   'a1000000-0000-4000-8000-000000000001', current_setting('test.m'), 'accepted', now() - interval '2 days',
   now() + interval '5 days', now() - interval '1 minute', null),
  -- CA-1: Elena, revoked a minute ago.
  ('a2000000-0000-4000-8000-000000009422', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000009422',
   'a1000000-0000-4000-8000-000000000001', current_setting('test.m'), 'revoked', now() - interval '2 days',
   now() + interval '5 days', null, now() - interval '1 minute'),
  -- CA-11: Elena, revoked 40 days ago (Nest A).
  ('a2000000-0000-4000-8000-000000009423', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000009422',
   'a1000000-0000-4000-8000-000000000001', current_setting('test.m'), 'revoked', now() - interval '45 days',
   now() - interval '38 days', null, now() - interval '40 days'),
  -- CA-3, CA-10: Carla, expired a day ago.
  ('a2000000-0000-4000-8000-000000009424', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000009423',
   'a1000000-0000-4000-8000-000000000001', current_setting('test.m'), 'pending', now() - interval '8 days',
   now() - interval '1 day', null, null),
  -- CA-7: Bruno, expired 29 days and 23 hours ago.
  ('a2000000-0000-4000-8000-000000009425', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000009424',
   'a1000000-0000-4000-8000-000000000001', current_setting('test.m'), 'pending', now() - interval '36 days 23 hours',
   now() - interval '29 days 23 hours', null, null),
  -- CA-8, CA-9: Dario, expired 30 days and 1 minute ago.
  ('a2000000-0000-4000-8000-000000009426', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000009425',
   'a1000000-0000-4000-8000-000000000001', current_setting('test.m'), 'pending', now() - interval '37 days 1 minute',
   now() - interval '30 days 1 minute', null, null),
  -- CA-11: Anna of Casa Bianchi, revoked 31 days ago (Nest B).
  ('b2000000-0000-4000-8000-000000009421', '22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000004',
   'b1000000-0000-4000-8000-000000000001', null, 'revoked', now() - interval '40 days',
   now() - interval '33 days', null, now() - interval '31 days');

-- CA-10: two requests for a new link of Carla's invitation.
insert into private.invitation_link_requests (id, invitation_id, household_id, created_at)
values
  ('a3000000-0000-4000-8000-000000009421', 'a2000000-0000-4000-8000-000000009424', '11111111-1111-4111-8111-111111111111',
   now() - interval '30 days 1 minute'),
  ('a3000000-0000-4000-8000-000000009422', 'a2000000-0000-4000-8000-000000009424', '11111111-1111-4111-8111-111111111111',
   now() - interval '29 days');

-- CA-12: one mail and one notification that must stay as they are.
insert into private.invitation_mails (household_id, invitation_id, sender_user_id, sent_at)
values ('11111111-1111-4111-8111-111111111111', 'a2000000-0000-4000-8000-000000009424',
        'aaaaaaaa-0000-4000-8000-000000000001', now() - interval '1 hour');
insert into public.notifications (id, household_id, recipient_member_id, kind, actor_member_id)
values ('a9000000-0000-4000-8000-000000009421', '11111111-1111-4111-8111-111111111111',
        'a1000000-0000-4000-8000-000000000001', 'invitation_link_requested', 'a1000000-0000-4000-8000-000000009423');

do $$
begin
  perform set_config('test.t_giorgio', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009421'), true);
  perform set_config('test.t_carla', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009424'), true);
  perform set_config('test.t_bruno', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009425'), true);
  perform set_config('test.t_dario', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009426'), true);
  perform set_config('test.laura_row', (select to_jsonb(i)::text from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.laura_ctid', (select i.ctid::text from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.giorgio_row', (select to_jsonb(i)::text from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009421'), true);
  perform set_config('test.dario_row', (select to_jsonb(i)::text from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009426'), true);
  perform set_config('test.invalid', jsonb_build_array(jsonb_build_object(
    'status', 'invalid', 'household_name', null, 'inviter_name', null, 'inviter_color', null, 'message', null,
    'invitee_name', null, 'invitee_color', null, 'expires_at', null, 'members', null, 'caller_is_member', null
  ))::text, true);
  perform set_config('test.carla_expired', jsonb_build_array(jsonb_build_object(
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

create function pg_temp.inv(p_id uuid) returns jsonb
language sql stable as $$
  select to_jsonb(i) from public.invitations i where i.id = p_id
$$;

-- CA-12: what must not change.
create temporary table snap_members as select * from public.household_members;
create temporary table snap_households as select * from public.households;
create temporary table snap_notifications as select * from public.notifications;
create temporary table snap_mails as select * from private.invitation_mails;

-- ---------------------------------------------------------------------------
-- The function: private, security invoker, empty search_path, only counts out.
-- ---------------------------------------------------------------------------
select ok(
  not (select p.prosecdef from pg_proc p where p.oid = 'private.purge_invitations(timestamptz)'::regprocedure)
  and (select p.proconfig from pg_proc p where p.oid = 'private.purge_invitations(timestamptz)'::regprocedure)
      = array['search_path=""'],
  'the purge is security invoker with an empty search_path'
);
select is(
  pg_get_function_result('private.purge_invitations(timestamptz)'::regprocedure),
  'TABLE(revoked_deleted integer, link_requests_deleted integer, expired_lightened integer, accepted_tokens_replaced integer, messages_cleared integer)',
  'CA-15: the purge returns only counts'
);
-- CA-15: no raise with data, no write to a log table.
select ok(
  (select strpos(lower(p.prosrc), 'raise notice') = 0 and strpos(lower(p.prosrc), 'raise warning') = 0
          and strpos(lower(p.prosrc), 'raise info') = 0 and strpos(lower(p.prosrc), 'raise log') = 0
          and strpos(lower(p.prosrc), 'raise debug') = 0 and strpos(lower(p.prosrc), 'insert ') = 0
          and strpos(lower(p.prosrc), 'raise exception ''p_at is required'' using errcode = ''22023''') > 0
          and (length(p.prosrc) - length(replace(lower(p.prosrc), 'raise ', ''))) / length('raise ') = 1
   from pg_proc p where p.oid = 'private.purge_invitations(timestamptz)'::regprocedure),
  'CA-15: the purge writes no log and raises only 22023 without data'
);
select throws_ok(
  $$ select * from private.purge_invitations(null) $$,
  '22023', 'p_at is required',
  'a null p_at is refused'
);

-- ---------------------------------------------------------------------------
-- The main run, p_at = now().
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select * from private.purge_invitations(now()) $$,
  $$ values (2, 1, 1, 1, 3) $$,
  'one run: 2 revoked deleted, 1 request deleted, 1 expired lightened, 1 token of accepted replaced, 3 messages emptied'
);

-- CA-1
select ok(
  (select i.message is null and i.status = 'revoked' from public.invitations i
   where i.id = 'a2000000-0000-4000-8000-000000009422'),
  'CA-1: a minute after the revocation the message is null and the revoked row is still there'
);

-- CA-2
select ok(
  (select i.message is null from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009421'),
  'CA-2: the message of the accepted invitation is null'
);
select ok(
  (select i.token <> current_setting('test.t_giorgio') and i.token ~ '^[0-9a-f]{64}$' and i.token_replaced
   from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009421'),
  'CA-2: the token of the accepted invitation is a new one of 64 hexadecimal characters'
);
select is(
  (select jsonb_build_object('status', i.status, 'accepted_at', i.accepted_at, 'member_id', i.member_id,
                             'invited_by_member_id', i.invited_by_member_id)
   from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009421'),
  (select jsonb_build_object('status', r ->> 'status', 'accepted_at', (r ->> 'accepted_at')::timestamptz,
                             'member_id', (r ->> 'member_id')::uuid, 'invited_by_member_id', (r ->> 'invited_by_member_id')::uuid)
   from (select current_setting('test.giorgio_row')::jsonb as r) x),
  'CA-2: status, accepted_at, member_id and invited_by_member_id do not change'
);

-- CA-3
select ok(
  (select i.message is null and i.token = current_setting('test.t_carla')
          and i.invited_by_member_id = 'a1000000-0000-4000-8000-000000000001' and not i.token_replaced
   from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009424'),
  'CA-3: expired a day ago: message null, token and who invited unchanged'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.t_carla')), current_setting('test.carla_expired')::jsonb,
  'CA-3: anon, the preview still answers expired with only the name of Marco');
reset role;

-- CA-4
select is(pg_temp.inv('a2000000-0000-4000-8000-000000000001'), current_setting('test.laura_row')::jsonb,
  'CA-4: the valid invitation of Laura is identical, message and updated_at included');
select is(
  (select i.ctid::text from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'),
  current_setting('test.laura_ctid'),
  'CA-4: the valid invitation was not even rewritten'
);

-- CA-7
select ok(
  (select i.invited_by_member_id = 'a1000000-0000-4000-8000-000000000001' and i.token = current_setting('test.t_bruno')
          and not i.token_replaced and i.status = 'pending'
   from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009425'),
  'CA-7: expired 29 days and 23 hours ago: who invited and token unchanged'
);
select ok(
  (select i.message is null from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009425'),
  'CA-7: its message is emptied (R1)'
);

-- CA-8
select ok(
  (select i.status = 'pending' and i.expires_at = (current_setting('test.dario_row')::jsonb ->> 'expires_at')::timestamptz
          and i.invited_by_member_id is null and i.message is null
   from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009426'),
  'CA-8: expired 30 days and 1 minute ago: still pending with the same expiry, who invited and message null'
);
select ok(
  (select i.token <> current_setting('test.t_dario') and i.token ~ '^[0-9a-f]{64}$' and i.token_replaced
   from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009426'),
  'CA-8: its token is a new one of 64 hexadecimal characters'
);
select ok(
  (select i.household_id = '11111111-1111-4111-8111-111111111111' and i.member_id = 'a1000000-0000-4000-8000-000000009425'
          and i.created_at = (current_setting('test.dario_row')::jsonb ->> 'created_at')::timestamptz
   from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009426'),
  'CA-8: Nest, person and dates stay'
);
do $$
begin
  perform set_config('test.t_dario_new', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009426'), true);
  perform set_config('test.notices_before', (select count(*)::text from public.notifications), true);
end;
$$;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.t_dario')), current_setting('test.invalid')::jsonb,
  'CA-8: anon, the old token → invalid with every other column null');
select is(pg_temp.preview(current_setting('test.t_dario_new')), current_setting('test.invalid')::jsonb,
  'CA-8: anon, the new token → invalid with every other column null');
select is(pg_temp.preview(current_setting('test.t_dario')), pg_temp.preview(repeat('0123456789abcdef', 4)),
  'CA-8: the old token answers like an unknown token');
select lives_ok($$ select public.request_invitation_link(current_setting('test.t_dario')) $$,
  'CA-8: anon asks for a new link with the old token, no error');
select lives_ok($$ select public.request_invitation_link(current_setting('test.t_dario_new')) $$,
  'CA-8: anon asks for a new link with the new token, no error');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(pg_temp.preview(current_setting('test.t_dario')), current_setting('test.invalid')::jsonb,
  'CA-8: Marco gets the same invalid row for the old token');
reset role;
select ok(
  (select count(*) from private.invitation_link_requests r where r.invitation_id = 'a2000000-0000-4000-8000-000000009426') = 0
  and (select count(*)::text from public.notifications) = current_setting('test.notices_before'),
  'CA-8: request_invitation_link wrote nothing'
);

-- CA-10
select results_eq(
  $$ select r.id from private.invitation_link_requests r where r.invitation_id = 'a2000000-0000-4000-8000-000000009424' $$,
  $$ values ('a3000000-0000-4000-8000-000000009422'::uuid) $$,
  'CA-10: only the request of 29 days ago stays'
);

-- CA-11
select ok(
  not exists (select 1 from public.invitations i
              where i.id in ('a2000000-0000-4000-8000-000000009423', 'b2000000-0000-4000-8000-000000009421')),
  'CA-11: the invitations revoked more than 30 days ago are deleted in Nest A and in Nest B'
);
select results_eq(
  $$ select i.id from public.invitations i order by i.id $$,
  $$ values ('a2000000-0000-4000-8000-000000000001'::uuid), ('a2000000-0000-4000-8000-000000009421'::uuid),
            ('a2000000-0000-4000-8000-000000009422'::uuid), ('a2000000-0000-4000-8000-000000009424'::uuid),
            ('a2000000-0000-4000-8000-000000009425'::uuid), ('a2000000-0000-4000-8000-000000009426'::uuid),
            ('b2000000-0000-4000-8000-000000000001'::uuid) $$,
  'CA-11: every invitation of the other states stays, in both Nests'
);
select ok(
  (select i.status = 'pending' and i.token_replaced = false and i.invited_by_member_id = 'b1000000-0000-4000-8000-000000000001'
   from public.invitations i where i.id = 'b2000000-0000-4000-8000-000000000001'),
  'CA-11: the invitation of Anna expired 3 days ago in Nest B is untouched'
);

-- ---------------------------------------------------------------------------
-- CA-13: a second run with the same p_at changes nothing.
-- ---------------------------------------------------------------------------
create temporary table snap_invitations as
  select i.id, i.ctid::text as row_ctid, to_jsonb(i) as row_value from public.invitations i;
create temporary table snap_requests as
  select r.id, r.ctid::text as row_ctid from private.invitation_link_requests r;
select results_eq(
  $$ select * from private.purge_invitations(now()) $$,
  $$ values (0, 0, 0, 0, 0) $$,
  'CA-13: the second run with the same p_at counts nothing'
);
select bag_eq(
  $$ select i.id, i.ctid::text as row_ctid, to_jsonb(i) as row_value from public.invitations i $$,
  $$ select s.id, s.row_ctid, s.row_value from snap_invitations s $$,
  'CA-13: the same invitations, no row rewritten, updated_at unchanged'
);
select bag_eq(
  $$ select r.id, r.ctid::text as row_ctid from private.invitation_link_requests r $$,
  $$ select s.id, s.row_ctid from snap_requests s $$,
  'CA-13: the same requests for a new link'
);

-- ---------------------------------------------------------------------------
-- CA-5 and CA-6: the 30 days of a revocation, counted from the revocation.
-- R5 = now() - 31 days (CA-5), R6 = now() - 32 days (CA-6).
-- ---------------------------------------------------------------------------
insert into public.invitations
  (id, household_id, member_id, invited_by_member_id, message, status, created_at, expires_at, revoked_at)
values
  ('a2000000-0000-4000-8000-000000009427', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000009422',
   'a1000000-0000-4000-8000-000000000001', current_setting('test.m'), 'revoked', now() - interval '35 days',
   now() - interval '28 days', now() - interval '31 days'),
  ('a2000000-0000-4000-8000-000000009428', '11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000009422',
   'a1000000-0000-4000-8000-000000000001', current_setting('test.m'), 'revoked', now() - interval '36 days',
   now() - interval '29 days', now() - interval '32 days');
insert into private.invitation_link_requests (id, invitation_id, household_id, created_at)
values
  ('a3000000-0000-4000-8000-000000009427', 'a2000000-0000-4000-8000-000000009427', '11111111-1111-4111-8111-111111111111',
   now() - interval '2 hours'),
  ('a3000000-0000-4000-8000-000000009428', 'a2000000-0000-4000-8000-000000009427', '11111111-1111-4111-8111-111111111111',
   now() - interval '1 hour');

-- CA-6, first run: R6 + 1 hour empties the message.
select lives_ok($$ select * from private.purge_invitations(now() - interval '32 days' + interval '1 hour') $$,
  'CA-6: a run at R + 1 hour');
select ok(
  (select i.message is null and i.status = 'revoked' and i.updated_at = now()
          and i.revoked_at = now() - interval '32 days'
   from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009428'),
  'CA-6: R + 1 hour: the message is null, the row is still there, updated_at moved and revoked_at not'
);
-- CA-6, second run: R6 + 30 days + 1 minute.
select lives_ok($$ select * from private.purge_invitations(now() - interval '2 days' + interval '1 minute') $$,
  'CA-6: a run at R + 30 days + 1 minute');
select ok(
  not exists (select 1 from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009428'),
  'CA-6: the 30 days count from the revocation, not from the last change: the row is deleted'
);

-- CA-5: R5 + 30 days - 1 minute, then R5 + 30 days + 1 minute.
select lives_ok($$ select * from private.purge_invitations(now() - interval '1 day' - interval '1 minute') $$,
  'CA-5: a run at R + 30 days - 1 minute');
select ok(
  exists (select 1 from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009427')
  and (select count(*) from private.invitation_link_requests r where r.invitation_id = 'a2000000-0000-4000-8000-000000009427') = 2,
  'CA-5: R + 30 days - 1 minute: the revoked row and its two requests are still there'
);
select results_eq(
  $$ select p.revoked_deleted from private.purge_invitations(now() - interval '1 day' + interval '1 minute') p $$,
  $$ values (1) $$,
  'CA-5: a run at R + 30 days + 1 minute deletes one revoked invitation'
);
select ok(
  not exists (select 1 from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000009427')
  and not exists (select 1 from private.invitation_link_requests r where r.invitation_id = 'a2000000-0000-4000-8000-000000009427'),
  'CA-5: R + 30 days + 1 minute: the row is gone and its two requests too'
);

-- ---------------------------------------------------------------------------
-- revoked_at: set when a row becomes revoked, by every path.
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::integer from public.invitations i where (i.status = 'revoked') <> (i.revoked_at is not null)), 0,
  'revoked_at is set exactly on the revoked invitations'
);
-- «Annulla l'invito» from the app: Marco revokes the valid invitation of Laura.
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ update public.invitations set status = 'revoked' where id = 'a2000000-0000-4000-8000-000000000001' $$,
  'Marco revokes the invitation of Laura through the Data API'
);
select throws_ok(
  $$ update public.invitations set revoked_at = now() - interval '40 days' where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'Marco cannot write revoked_at'
);
select throws_ok(
  $$ update public.invitations set token_replaced = true where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'Marco cannot write token_replaced'
);
reset role;
select ok(
  (select i.status = 'revoked' and i.revoked_at = now() from public.invitations i
   where i.id = 'a2000000-0000-4000-8000-000000000001'),
  'the revocation through the Data API sets revoked_at to now()'
);

-- Isolation: Giulia (Nest B) sees no invitation of Nest A, nor its new columns.
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select count(*)::integer from public.invitations i where i.household_id = '11111111-1111-4111-8111-111111111111'), 0,
  'Giulia reads no invitation of Nest A'
);
-- And the other way round: Marco (Nest A) sees no invitation of Nest B.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select count(*)::integer from public.invitations i where i.household_id = '22222222-2222-4222-8222-222222222222'), 0,
  'Marco reads no invitation of Nest B'
);
reset role;

-- ---------------------------------------------------------------------------
-- Review of #962: the administrative key (service_role keeps the default privileges on the
-- table) writes revoked_at and token_replaced, and nothing changes.
-- ---------------------------------------------------------------------------
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select lives_ok(
  $$ update public.invitations set token_replaced = true where id = 'a2000000-0000-4000-8000-000000009425' $$,
  'service_role: writing token_replaced on the pending invitation of Bruno raises no error'
);
select lives_ok(
  $$ update public.invitations set revoked_at = now() + interval '100 days' where id = 'a2000000-0000-4000-8000-000000009422' $$,
  'service_role: writing revoked_at on the revoked invitation of Elena raises no error'
);
select lives_ok(
  $$ insert into public.invitations (id, household_id, member_id, status, revoked_at, token_replaced)
     values ('a2000000-0000-4000-8000-000000009429', '11111111-1111-4111-8111-111111111111',
             'a1000000-0000-4000-8000-000000009422', 'revoked', now() - interval '40 days', true) $$,
  'service_role: inserting a revoked invitation with its own revoked_at and token_replaced raises no error'
);
reset role;
select ok(
  (select not i.token_replaced and i.token = current_setting('test.t_bruno') from public.invitations i
   where i.id = 'a2000000-0000-4000-8000-000000009425'),
  'service_role: token_replaced of Bruno is still false, so R3 will still replace his token'
);
select ok(
  (select i.revoked_at = now() - interval '1 minute' from public.invitations i
   where i.id = 'a2000000-0000-4000-8000-000000009422'),
  'service_role: revoked_at of Elena is still the revocation, so R2 still counts from it'
);
select ok(
  (select i.revoked_at = now() and not i.token_replaced from public.invitations i
   where i.id = 'a2000000-0000-4000-8000-000000009429'),
  'service_role: on insert revoked_at is now() and token_replaced is false, whatever was written'
);
-- «Annulla» with the administrative key: revoked_at is now(), not the value written.
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select lives_ok(
  $$ update public.invitations set status = 'revoked', revoked_at = now() - interval '40 days'
     where id = 'a2000000-0000-4000-8000-000000009425' $$,
  'service_role: revoking the invitation of Bruno with an old revoked_at raises no error'
);
reset role;
select ok(
  (select i.status = 'revoked' and i.revoked_at = now() and not i.token_replaced from public.invitations i
   where i.id = 'a2000000-0000-4000-8000-000000009425'),
  'service_role: the revocation sets revoked_at to now(), not to the value written'
);

-- ---------------------------------------------------------------------------
-- CA-12: nothing else changed (after CA-1…CA-11 and CA-13).
-- ---------------------------------------------------------------------------
select bag_eq($$ select * from public.household_members $$, $$ select * from snap_members $$,
  'CA-12: household_members has the same rows, Laura and Giorgio included');
select bag_eq($$ select * from public.households $$, $$ select * from snap_households $$,
  'CA-12: households has the same rows');
select bag_eq($$ select * from public.notifications $$, $$ select * from snap_notifications $$,
  'CA-12: notifications has the same rows');
select bag_eq($$ select * from private.invitation_mails $$, $$ select * from snap_mails $$,
  'CA-12: private.invitation_mails has the same rows');

-- ---------------------------------------------------------------------------
-- CA-9: «Manda di nuovo» on the lightened invitation of Dario.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.renew_invitation('a1000000-0000-4000-8000-000000009425') $$,
  'CA-9: Marco sends the invitation of Dario again');
reset role;
select ok(
  (select i.status = 'revoked' and i.revoked_at = now() from public.invitations i
   where i.id = 'a2000000-0000-4000-8000-000000009426'),
  'CA-9: the lightened invitation becomes revoked'
);
select ok(
  (select count(*) = 1 and bool_and(i.expires_at = now() + interval '7 days')
          and bool_and(i.invited_by_member_id = 'a1000000-0000-4000-8000-000000000001')
          and bool_and(i.token ~ '^[0-9a-f]{64}$') and bool_and(not i.token_replaced)
   from public.invitations i
   where i.member_id = 'a1000000-0000-4000-8000-000000009425' and i.status = 'pending'),
  'CA-9: Dario has a new pending invitation of 7 days from Marco'
);

-- ---------------------------------------------------------------------------
-- CA-14: privileges and the job.
-- ---------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'private.purge_invitations(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.purge_invitations(timestamptz)', 'execute')
  and not has_function_privilege('service_role', 'private.purge_invitations(timestamptz)', 'execute')
  and not has_function_privilege('public', 'private.purge_invitations(timestamptz)', 'execute'),
  'CA-14: anon, authenticated, service_role and PUBLIC cannot run the purge'
);
select ok(
  not has_function_privilege('anon', 'private.invitation_retention()', 'execute')
  and not has_function_privilege('authenticated', 'private.invitation_retention()', 'execute')
  and not has_function_privilege('service_role', 'private.invitation_retention()', 'execute')
  and not has_function_privilege('public', 'private.invitation_retention()', 'execute')
  and not has_function_privilege('anon', 'private.invitations_set_revoked_at()', 'execute')
  and not has_function_privilege('authenticated', 'private.invitations_set_revoked_at()', 'execute')
  and not has_function_privilege('service_role', 'private.invitations_set_revoked_at()', 'execute')
  and not has_function_privilege('public', 'private.invitations_set_revoked_at()', 'execute'),
  'CA-14: no API role runs the 30 days or the trigger function'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$ select * from private.purge_invitations(now()) $$, '42501', null,
  'CA-14: Marco calling the purge gets 42501');
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select * from private.purge_invitations(now()) $$, '42501', null,
  'CA-14: anon calling the purge gets 42501');
reset role;
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select throws_ok($$ select * from private.purge_invitations(now()) $$, '42501', null,
  'CA-14: the administrative key calling the purge gets 42501');
reset role;
select results_eq(
  $$ select j.schedule, j.command, j.active from cron.job j where j.jobname = 'purge-invitations' $$,
  $$ values ('37 * * * *'::text, 'select private.purge_invitations(now());'::text, true) $$,
  'CA-14: the pg_cron job runs the purge every hour, registered once'
);
-- The scheduling of the migration, run again, does not duplicate the job.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-invitations') then
    perform cron.unschedule('purge-invitations');
  end if;
end;
$$;
select cron.schedule('purge-invitations', '37 * * * *', 'select private.purge_invitations(now());');
select is(
  (select count(*)::integer from cron.job j where j.jobname = 'purge-invitations'), 1,
  'CA-14: scheduling it again leaves one entry'
);

select * from finish();
rollback;
