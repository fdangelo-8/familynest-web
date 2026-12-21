-- invitation_preview() without a signed-in user (issue #889, R3 of A22 #555): the member
-- list is empty for who has not signed in; signed-in callers keep the behaviour of before.
-- Seed: A = Marco (Casa D'Angelo; Laura has a valid invitation; other members Sofia,
-- Tommaso, Biscotto), B = Giulia (Casa Bianchi; Anna has an expired pending invitation),
-- C = Chiara (signed in, no household).
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

do $$
begin
  perform set_config('test.laura', (select i.token from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001'), true);
  perform set_config('test.anna_expired', (select i.token from public.invitations i where i.id = 'b2000000-0000-4000-8000-000000000001'), true);
end;
$$;

-- The preview of a token as text, without expires_at (its digits could contain any short
-- string), for the "must not contain" checks.
create function pg_temp.preview_text(p_token text) returns text
language sql volatile as $$
  select (coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) #- '{0,expires_at}')::text
  from public.invitation_preview(p_token) p
$$;
grant execute on function pg_temp.preview_text(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The function keeps its signature, its safety settings and its privileges.
-- ---------------------------------------------------------------------------
select is(
  pg_get_function_result('public.invitation_preview(text)'::regprocedure),
  'TABLE(status invitation_preview_status, household_name text, inviter_name text, inviter_color member_color, '
  'message text, invitee_name text, invitee_color member_color, expires_at timestamp with time zone, '
  'members invitation_preview_member[], caller_is_member boolean)',
  'the output columns of invitation_preview are unchanged'
);
select results_eq(
  $$ select p.prosecdef, array_to_string(p.proconfig, ',') collate "default", p.provolatile::text collate "default"
     from pg_proc p where p.oid = 'public.invitation_preview(text)'::regprocedure $$,
  $$ values (true, 'search_path=""', 'v') $$,
  'invitation_preview: security definer, empty search_path, volatile'
);
select ok(
  has_function_privilege('anon', 'public.invitation_preview(text)', 'execute')
  and has_function_privilege('authenticated', 'public.invitation_preview(text)', 'execute')
  and has_function_privilege('service_role', 'public.invitation_preview(text)', 'execute'),
  'anon, authenticated and service_role still run the preview'
);
select is_empty(
  $$ select 1 from pg_proc p, aclexplode(p.proacl) a
     where p.oid = 'public.invitation_preview(text)'::regprocedure and a.grantee = 0 $$,
  'still no execute privilege for PUBLIC'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor: the invitation is valid, the member list is empty.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select results_eq(
  $$ select p.status::text, p.household_name, p.inviter_name, p.invitee_name, p.invitee_color::text,
            p.caller_is_member
     from public.invitation_preview(current_setting('test.laura')) p $$,
  $$ values ('valid', 'Casa D''Angelo', 'Marco', 'Laura', 'glicine', false) $$,
  'anon: Laura''s invitation is still valid with household, inviter and invitee'
);
select is(
  (select p.members from public.invitation_preview(current_setting('test.laura')) p),
  '{}'::public.invitation_preview_member[],
  'anon: members is an empty array (not null)'
);
select is_empty(
  format(
    $$ select x from unnest(%L::text[]) x where strpos(%L, x) > 0 $$,
    array['Sofia', 'Tommaso', 'Biscotto', 'salvia', 'cobalto', 'zafferano', '"initial"', '"name"'],
    pg_temp.preview_text(current_setting('test.laura'))
  ),
  'anon: no name, initial or colour of the other members in the answer'
);
-- Expired and invalid answers are unchanged: members null.
select results_eq(
  $$ select p.status::text, p.inviter_name, p.members
     from public.invitation_preview(current_setting('test.anna_expired')) p $$,
  $$ values ('expired', 'Giulia', null::public.invitation_preview_member[]) $$,
  'anon: expired invitation unchanged, members null'
);
select results_eq(
  $$ select p.status::text, p.members from public.invitation_preview(repeat('0', 64)) p $$,
  $$ values ('invalid', null::public.invitation_preview_member[]) $$,
  'anon: unknown token unchanged, members null'
);
-- Only POST still holds.
set local request.method to 'GET';
select throws_ok(
  $$ select * from public.invitation_preview(current_setting('test.laura')) $$,
  'P0001',
  'use POST',
  'anon: a GET call is still refused'
);
set local request.method to 'POST';
select is(
  (select cardinality(p.members) from public.invitation_preview(current_setting('test.laura')) p),
  0,
  'anon: with POST the member list is empty'
);
select is_empty(
  $$ select 1 from public.household_members union all select 1 from public.households $$,
  'anon still reads 0 rows of household_members and households'
);

-- ---------------------------------------------------------------------------
-- A session without a user (no sub) and the administrative key: no user, no members.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"role":"authenticated"}';
select results_eq(
  $$ select p.status::text, p.members from public.invitation_preview(current_setting('test.laura')) p $$,
  $$ values ('valid', '{}'::public.invitation_preview_member[]) $$,
  'session without user: valid, members empty'
);

set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select results_eq(
  $$ select p.status::text, p.members from public.invitation_preview(current_setting('test.laura')) p $$,
  $$ values ('valid', '{}'::public.invitation_preview_member[]) $$,
  'administrative key (no user): valid, members empty'
);

-- ---------------------------------------------------------------------------
-- C: signed in, no household yet (the colour page of A22): unchanged, with names.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select m.initial, m.color::text, m.name
     from public.invitation_preview(current_setting('test.laura')) p,
          unnest(p.members) with ordinality as m(initial, color, name, ord)
     order by m.ord $$,
  $$ values ('M', 'pomodoro', 'Marco'), ('S', 'salvia', 'Sofia'), ('T', 'cobalto', 'Tommaso'),
            ('B', 'zafferano', 'Biscotto') $$,
  'C (no household): the other members with initial, colour and name, as before'
);
select results_eq(
  $$ select p.status::text, p.household_name, p.caller_is_member
     from public.invitation_preview(current_setting('test.laura')) p $$,
  $$ values ('valid', 'Casa D''Angelo', false) $$,
  'C: the rest of the answer is unchanged'
);
select is(
  (select p.members from public.invitation_preview(current_setting('test.anna_expired')) p),
  null,
  'C: expired invitation, members null as before'
);
select is_empty(
  $$ select 1 from public.invitations
     union all select 1 from public.household_members
     union all select 1 from public.households $$,
  'C (no household) still reads 0 rows of invitations, household_members and households'
);

-- ---------------------------------------------------------------------------
-- A: already in this household. B: in another household. Initials and colours, no names.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select m.initial, m.color::text, m.name
     from public.invitation_preview(current_setting('test.laura')) p,
          unnest(p.members) with ordinality as m(initial, color, name, ord)
     order by m.ord $$,
  $$ values ('M', 'pomodoro', null::text), ('S', 'salvia', null), ('T', 'cobalto', null), ('B', 'zafferano', null) $$,
  'A (member of the household): initials and colours, no names, as before'
);
select is(
  (select p.caller_is_member from public.invitation_preview(current_setting('test.laura')) p),
  true,
  'A: caller_is_member unchanged'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select m.initial, m.color::text, m.name
     from public.invitation_preview(current_setting('test.laura')) p,
          unnest(p.members) with ordinality as m(initial, color, name, ord)
     order by m.ord $$,
  $$ values ('M', 'pomodoro', null::text), ('S', 'salvia', null), ('T', 'cobalto', null), ('B', 'zafferano', null) $$,
  'B (in another household): initials and colours of Casa D''Angelo, no names, as before'
);
select is_empty(
  format(
    $$ select x from unnest(%L::text[]) x where strpos(%L, x) > 0 $$,
    array['Sofia', 'Tommaso', 'Biscotto', current_setting('test.laura'), '11111111-1111-4111-8111-111111111111'],
    pg_temp.preview_text(current_setting('test.laura'))
  ),
  'B: no name, token or id of Casa D''Angelo'
);
select is_empty(
  $$ select 1 from public.household_members m where m.household_id = '11111111-1111-4111-8111-111111111111'
     union all select 1 from public.invitations i where i.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'B still reads 0 rows of Casa D''Angelo after the previews'
);

-- ---------------------------------------------------------------------------
-- The preview writes nothing.
-- ---------------------------------------------------------------------------
reset role;
select results_eq(
  $$ select i.status::text, i.accepted_at from public.invitations i where i.id = 'a2000000-0000-4000-8000-000000000001' $$,
  $$ values ('pending', null::timestamptz) $$,
  'Laura''s invitation is still pending after the previews'
);

select * from finish();
rollback;
