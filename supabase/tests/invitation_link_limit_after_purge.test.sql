-- Issue #517 (DB-8), CA-11: the limit of «Chiedi un link nuovo» does not start again when the
-- retention job (#942, R5 of private.purge_invitations) deletes the rows of
-- private.invitation_link_requests 30 days after their created_at.
-- Why it holds: a request is counted only while the invitation is «expired»
-- (private.invitation_expired_inviter: expires_at <= now() < expires_at + 30 days), so a row
-- is never older than the expiry; R5 deletes it at created_at + 30 days, when the window
-- of CA-4 is already closed, and the invitation can no longer notify anyone.
-- Seed: B = Giulia (Casa Bianchi, organises; Anna b1…04, adult without account, has the
-- pending invitation b2…01 from Giulia), C = Chiara (no household).
-- Every check runs inside one transaction, so now() is the same everywhere and every date
-- is relative to now() (LEZIONI: never a fixed past date).
begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

-- ---------------------------------------------------------------------------
-- Anna's invitation expired 33 days ago, with the 3 requests of the limit, 32, 31 and 30
-- days ago (the last one exactly at the cutoff of R5). Database owner.
-- ---------------------------------------------------------------------------
update public.invitations
set created_at = now() - interval '40 days', expires_at = now() - interval '33 days'
where id = 'b2000000-0000-4000-8000-000000000001';

insert into private.invitation_link_requests (invitation_id, household_id, created_at)
values
  ('b2000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', now() - interval '32 days'),
  ('b2000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', now() - interval '31 days'),
  ('b2000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', now() - interval '30 days');

do $$
begin
  perform set_config('test.anna_old', (select i.token from public.invitations i where i.id = 'b2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.invalid', jsonb_build_array(jsonb_build_object(
    'status', 'invalid', 'household_name', null, 'inviter_name', null, 'inviter_color', null, 'message', null,
    'invitee_name', null, 'invitee_color', null, 'expires_at', null, 'members', null, 'caller_is_member', null
  ))::text, true);
end;
$$;

create function pg_temp.preview(p_token text) returns jsonb
language sql volatile as $$
  select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from public.invitation_preview(p_token) p
$$;
grant execute on function pg_temp.preview(text) to anon, authenticated;

-- What a request could write, as database owner: the rows of the limit of Anna's invitation
-- and the notices of the kind, in every household.
create function pg_temp.requests() returns integer
language sql volatile as $$
  select count(*)::integer from private.invitation_link_requests r
  where r.invitation_id = 'b2000000-0000-4000-8000-000000000001'
$$;
create function pg_temp.notices() returns integer
language sql volatile as $$
  select count(*)::integer from public.notifications n where n.kind = 'invitation_link_requested'
$$;

select is(pg_temp.requests(), 3, 'before the job: the 3 requests of the limit');
select is(pg_temp.notices(), 0, 'before the job: no notice');

-- ---------------------------------------------------------------------------
-- The job runs (as pg_cron does, p_at = now()).
-- ---------------------------------------------------------------------------
select lives_ok($$ select * from private.purge_invitations(now()) $$, 'the retention job runs');
select is(pg_temp.requests(), 0, 'R5: the 3 requests, 30 days old or more, are deleted');
select results_eq(
  $$ select i.status::text, i.invited_by_member_id is null, i.token <> current_setting('test.anna_old')
     from public.invitations i where i.id = 'b2000000-0000-4000-8000-000000000001' $$,
  $$ values ('pending', true, true) $$,
  'R3: the invitation stays pending, lightened (no who invited, new token)'
);

do $$
begin
  perform set_config('test.anna_new', (select i.token from public.invitations i where i.id = 'b2000000-0000-4000-8000-000000000001'), true);
end;
$$;

-- ---------------------------------------------------------------------------
-- CA-11: with the rows gone, a new request notifies nobody, with the same answer.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna_old')) $$,
  'CA-11: anon asks again with the old token, no error');
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna_new')) $$,
  'CA-11: anon asks again with the new token, no error');
select is(pg_temp.preview(current_setting('test.anna_new')), current_setting('test.invalid')::jsonb,
  'CA-11: the new token is outside the window of CA-4: invalid with every other column null');
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna_old')) $$,
  'CA-11: C (no household) asks again with the old token, no error');
reset role;
select is(pg_temp.requests(), 0, 'CA-11: the limit does not start again: no new request counted');
select is(pg_temp.notices(), 0, 'CA-11: no notice, in no household');

-- ---------------------------------------------------------------------------
-- The window alone stops it: the same invitation with its old token and Giulia as who
-- invited (as if only R5 had run, not R3) still writes nothing.
-- ---------------------------------------------------------------------------
update public.invitations
set token = current_setting('test.anna_old'), invited_by_member_id = 'b1000000-0000-4000-8000-000000000001'
where id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(pg_temp.preview(current_setting('test.anna_old')), current_setting('test.invalid')::jsonb,
  'window closed: the old token with who invited is invalid');
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna_old')) $$,
  'window closed: anon asks with the old token, no error');
reset role;
select is(pg_temp.requests(), 0, 'window closed: no request counted');
select is(pg_temp.notices(), 0, 'window closed: no notice');

-- Control: inside the window (expired 29 days and 23 hours ago) the same state notifies
-- Giulia, so above only the window stopped it. Such an invitation can have no row deleted
-- by R5: its rows are at most 29 days and 23 hours old.
update public.invitations set expires_at = now() - interval '29 days 23 hours'
where id = 'b2000000-0000-4000-8000-000000000001';
set local role anon;
select lives_ok($$ select public.request_invitation_link(current_setting('test.anna_old')) $$,
  'control: anon asks inside the window');
reset role;
select results_eq(
  $$ select n.household_id::text, n.recipient_member_id::text, n.actor_member_id::text, n.read_at is null,
            (select count(*)::integer from private.invitation_link_requests r
             where r.invitation_id = 'b2000000-0000-4000-8000-000000000001')
     from public.notifications n where n.kind = 'invitation_link_requested' $$,
  $$ values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000001',
             'b1000000-0000-4000-8000-000000000004', true, 1) $$,
  'control: inside the window Giulia gets one unread notice and one request is counted'
);

select * from finish();
rollback;
