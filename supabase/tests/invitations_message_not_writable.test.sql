-- invitations.message is no longer writable by the API roles (issue #952, option A).
-- A = Marco (admin of Casa D'Angelo, Laura invited), B = Giulia (admin of Casa Bianchi,
-- Anna invited with an expired invitation), C = Chiara (no household).
begin;
create extension if not exists pgtap with schema extensions;

select plan(23);

-- ---------------------------------------------------------------------------
-- Privileges, role by role.
-- ---------------------------------------------------------------------------
select ok(
  not has_column_privilege('authenticated', 'public.invitations', 'message', 'insert')
  and not has_column_privilege('authenticated', 'public.invitations', 'message', 'update'),
  'authenticated cannot write message, neither in insert nor in update'
);
select ok(
  has_column_privilege('authenticated', 'public.invitations', 'household_id', 'insert')
  and has_column_privilege('authenticated', 'public.invitations', 'member_id', 'insert')
  and has_column_privilege('authenticated', 'public.invitations', 'status', 'update')
  and has_column_privilege('authenticated', 'public.invitations', 'message', 'select'),
  'authenticated keeps insert (household_id, member_id), update (status) and select'
);
select ok(
  not has_any_column_privilege('anon', 'public.invitations', 'select, insert, update'),
  'anon has no privilege on invitations'
);
select ok(
  not has_column_privilege('public', 'public.invitations', 'message', 'insert')
  and not has_column_privilege('public', 'public.invitations', 'message', 'update'),
  'PUBLIC cannot write message'
);
select ok(
  has_column_privilege('service_role', 'public.invitations', 'message', 'insert')
  and has_column_privilege('service_role', 'public.invitations', 'message', 'update'),
  'service_role keeps its default privileges (fixtures of the Playwright tests)'
);

-- ---------------------------------------------------------------------------
-- A (admin) in its own household.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$ update public.invitations set message = 'Entra anche tu!'
     where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'A cannot add a message to its pending invitation'
);
select throws_ok(
  $$ update public.invitations set message = null
     where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'A cannot write message even to null'
);
select throws_ok(
  $$ update public.invitations set status = 'revoked', message = 'Ciao'
     where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '42501',
  null,
  'A cannot write message together with the revocation'
);
select throws_ok(
  $$ insert into public.invitations (household_id, member_id, message)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', 'Ciao') $$,
  '42501',
  null,
  'A cannot create an invitation with a message'
);

-- ---------------------------------------------------------------------------
-- B against Casa D'Angelo, then in its own household.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$ update public.invitations set message = 'Ciao'
     where household_id = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'B cannot write the message of the invitations of Casa D''Angelo'
);
select throws_ok(
  $$ insert into public.invitations (household_id, member_id, message)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', 'Ciao') $$,
  '42501',
  null,
  'B cannot create an invitation with a message in Casa D''Angelo'
);

select lives_ok(
  $$ update public.invitations set status = 'revoked'
     where id = 'b2000000-0000-4000-8000-000000000001' $$,
  'B still revokes the expired invitation of Anna'
);
select throws_ok(
  $$ insert into public.invitations (household_id, member_id, message)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000004', 'Ti aspettiamo!') $$,
  '42501',
  null,
  'B cannot create the new invitation of Anna with a message'
);
select throws_ok(
  $$ insert into public.invitations (household_id, member_id, message)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000004', null) $$,
  '42501',
  null,
  'B cannot name the message column even with null'
);
select lives_ok(
  $$ insert into public.invitations (household_id, member_id)
     values ('22222222-2222-4222-8222-222222222222', 'b1000000-0000-4000-8000-000000000004') $$,
  'B creates the new invitation of Anna without a message'
);
select throws_ok(
  $$ update public.invitations set message = 'Ti aspettiamo!'
     where member_id = 'b1000000-0000-4000-8000-000000000004' and status = 'pending' $$,
  '42501',
  null,
  'B cannot add a message to the new invitation of Anna'
);

-- ---------------------------------------------------------------------------
-- C without household and anonymous users.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$ update public.invitations set message = 'Ciao' $$,
  '42501',
  null,
  'C cannot write any message'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok(
  $$ insert into public.invitations (household_id, member_id, message)
     values ('11111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000002', 'Ciao') $$,
  '42501',
  null,
  'anon cannot create an invitation with a message'
);
select throws_ok(
  $$ update public.invitations set message = 'Ciao' $$,
  '42501',
  null,
  'anon cannot write any message'
);

-- ---------------------------------------------------------------------------
-- Checked as database owner: no message was written.
-- ---------------------------------------------------------------------------
reset role;

select is(
  (select count(*)::int from public.invitations i where i.message is not null),
  0,
  'no invitation has a message'
);
select results_eq(
  $$ select i.status::text, i.message from public.invitations i
     where i.member_id = 'b1000000-0000-4000-8000-000000000004' order by i.created_at $$,
  $$ values ('revoked', null::text), ('pending', null::text) $$,
  'Anna: the revoked invitation and the new pending one, both without message'
);
select is(
  (select i.status::text from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'),
  'pending',
  'the invitation of Laura is still pending'
);
-- The check of the column stays (moved here from invitations.test.sql).
select throws_ok(
  $$ update public.invitations set message = repeat('x', 281)
     where id = 'a2000000-0000-4000-8000-000000000001' $$,
  '23514',
  null,
  'a message longer than 280 characters is still refused by the check'
);

select * from finish();
rollback;
