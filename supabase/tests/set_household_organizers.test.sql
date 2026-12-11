-- set_household_organizers() (issue #752, from A18 #551 and PR #750): the whole set of who
-- organises, saved in one transaction; only who organises; adults with an account of the
-- caller's household; at least one organiser; in a couple both; retries with
-- p_client_request_id; errors without detail.
-- Seed: A = Marco (Casa D'Angelo, organises, the only adult with an account; Laura is
-- invited), B = Giulia (Casa Bianchi, organises), B2 = Paolo (Casa Bianchi, does not
-- organise), Leo (child of B), Anna (adult of B without account), C = Chiara (no household).
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(56);

-- The error of a statement as the caller receives it: code, message, detail and hint.
create function pg_temp.error_of(p_sql text)
returns jsonb
language plpgsql
as $$
declare
  v_state text;
  v_message text;
  v_detail text;
  v_hint text;
begin
  execute p_sql;
  return '{}'::jsonb;
exception when others then
  get stacked diagnostics
    v_state = returned_sqlstate,
    v_message = message_text,
    v_detail = pg_exception_detail,
    v_hint = pg_exception_hint;
  return jsonb_build_object(
    'state', v_state, 'message', v_message,
    'detail', coalesce(v_detail, ''), 'hint', coalesce(v_hint, '')
  );
end;
$$;

-- The roles of a household, as text, in the order of the members.
create function pg_temp.roles_of(p_household_id uuid)
returns text
language sql
security definer
set search_path = ''
as $$
  select string_agg(m.name || '=' || m.is_admin::text, ',' order by m.created_at, m.id)
  from public.household_members m
  where m.household_id = p_household_id;
$$;
grant execute on function pg_temp.roles_of(uuid) to authenticated, anon;

-- ---------------------------------------------------------------------------
-- The function, the table and their privileges.
-- ---------------------------------------------------------------------------
select has_function(
  'public', 'set_household_organizers', array['uuid[]', 'uuid'],
  'set_household_organizers(uuid[], uuid) exists'
);
select is(
  pg_get_function_result('public.set_household_organizers(uuid[], uuid)'::regprocedure),
  'void',
  'it returns nothing: the page reads the roles again'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.set_household_organizers(uuid[], uuid)'::regprocedure),
  'it is security definer with an empty search_path'
);
select ok(
  has_function_privilege('authenticated', 'public.set_household_organizers(uuid[], uuid)', 'execute'),
  'authenticated can execute it'
);
select ok(
  not has_function_privilege('anon', 'public.set_household_organizers(uuid[], uuid)', 'execute')
    and not has_function_privilege('service_role', 'public.set_household_organizers(uuid[], uuid)', 'execute')
    and not has_function_privilege('public', 'public.set_household_organizers(uuid[], uuid)', 'execute'),
  'anon, service_role and public cannot execute it'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'private.household_organizer_requests'::regclass),
  'the table of the requests has row level security on'
);
select ok(
  not has_table_privilege('anon', 'private.household_organizer_requests', 'select, insert, update, delete')
    and not has_table_privilege('authenticated', 'private.household_organizer_requests', 'select, insert, update, delete')
    and not has_table_privilege('service_role', 'private.household_organizer_requests', 'select, insert, update, delete'),
  'no API role reads or writes the table of the requests'
);

-- ---------------------------------------------------------------------------
-- anon.
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select public.set_household_organizers(array['b1000000-0000-4000-8000-000000000002']::uuid[],
                                            'e7520000-0000-4000-8000-000000000001') $$,
  '42501', null, 'anon cannot call it'
);
select throws_ok(
  $$ select 1 from private.household_organizer_requests $$,
  '42501', null, 'anon cannot read the requests'
);

-- ---------------------------------------------------------------------------
-- Only POST.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'GET';
select throws_ok(
  $$ select public.set_household_organizers(array['b1000000-0000-4000-8000-000000000002']::uuid[],
                                            'e7520000-0000-4000-8000-000000000001') $$,
  'P0001', 'use POST', 'GET is refused'
);
set local request.method to 'HEAD';
select throws_ok(
  $$ select public.set_household_organizers(array['b1000000-0000-4000-8000-000000000002']::uuid[],
                                            'e7520000-0000-4000-8000-000000000001') $$,
  'P0001', 'use POST', 'HEAD is refused'
);
set local request.method to 'PATCH';
select throws_ok(
  $$ select public.set_household_organizers(array['b1000000-0000-4000-8000-000000000002']::uuid[],
                                            'e7520000-0000-4000-8000-000000000001') $$,
  'P0001', 'use POST', 'PATCH is refused'
);
set local request.method to 'POST';
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=false,Leo=false,Anna=false',
  'nothing changed in Casa Bianchi'
);
select throws_ok(
  $$ select 1 from private.household_organizer_requests $$,
  '42501', null, 'an adult cannot read the requests'
);

-- ---------------------------------------------------------------------------
-- Who can call it.
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.set_household_organizers(array['b1000000-0000-4000-8000-000000000002']::uuid[],
                                            'e7520000-0000-4000-8000-000000000001') $$,
  '42501', 'permission denied for function set_household_organizers',
  'C (no household) is refused'
);

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select public.set_household_organizers(array['b1000000-0000-4000-8000-000000000002']::uuid[],
                                            'e7520000-0000-4000-8000-000000000001') $$,
  '42501', 'permission denied for function set_household_organizers',
  'Paolo (does not organise) cannot make himself an organiser'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[],
       'e7520000-0000-4000-8000-000000000002') $$,
  '42501', 'permission denied for function set_household_organizers',
  'Paolo (does not organise) cannot change the roles'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=false,Leo=false,Anna=false',
  'the refused calls of Paolo changed nothing'
);

-- ---------------------------------------------------------------------------
-- Invalid arguments (Giulia organises).
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.set_household_organizers(array['b1000000-0000-4000-8000-000000000002']::uuid[], null) $$,
  '22023', 'a request id is required', 'a null request id is refused'
);
select throws_ok(
  $$ select public.set_household_organizers(null, 'e7520000-0000-4000-8000-000000000003') $$,
  '22023', 'from 1 to 10 organisers are required', 'a null list is refused'
);
select throws_ok(
  $$ select public.set_household_organizers(array[]::uuid[], 'e7520000-0000-4000-8000-000000000003') $$,
  '22023', 'from 1 to 10 organisers are required', 'an empty list is refused: somebody must organise'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001', null]::uuid[], 'e7520000-0000-4000-8000-000000000003') $$,
  '22023', 'from 1 to 10 organisers are required', 'a list with a null is refused'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array_fill('b1000000-0000-4000-8000-000000000001'::uuid, array[11]), 'e7520000-0000-4000-8000-000000000003') $$,
  '22023', 'from 1 to 10 organisers are required', 'a list of 11 ids is refused'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000003']::uuid[], 'e7520000-0000-4000-8000-000000000003') $$,
  '22023', 'only adults with an account can organise', 'a child (Leo) cannot organise'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000004']::uuid[],
       'e7520000-0000-4000-8000-000000000003') $$,
  '22023', 'only adults with an account can organise', 'an adult without account (Anna) cannot organise'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['e7529999-0000-4000-8000-000000000001']::uuid[], 'e7520000-0000-4000-8000-000000000003') $$,
  '42501', 'permission denied for function set_household_organizers', 'an unknown id is refused'
);

-- ---------------------------------------------------------------------------
-- Isolation between households.
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.set_household_organizers(
       array['a1000000-0000-4000-8000-000000000001']::uuid[], 'e7520000-0000-4000-8000-000000000003') $$,
  '42501', 'permission denied for function set_household_organizers',
  'Giulia cannot name Marco (Casa D''Angelo): same answer as an unknown id'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001']::uuid[],
       'e7520000-0000-4000-8000-000000000003') $$,
  '42501', 'permission denied for function set_household_organizers',
  'a list mixing Paolo and Marco is refused as a whole'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=false,Leo=false,Anna=false',
  'the refused calls changed nothing in Casa Bianchi (Paolo did not enter)'
);
select is(
  pg_temp.roles_of('11111111-1111-4111-8111-111111111111'),
  'Marco=true,Laura=false,Sofia=false,Tommaso=false,Biscotto=false',
  'the refused calls changed nothing in Casa D''Angelo'
);

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[],
       'e7520000-0000-4000-8000-000000000004') $$,
  '42501', 'permission denied for function set_household_organizers',
  'Marco (organises Casa D''Angelo) cannot change the roles of Casa Bianchi'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=false,Leo=false,Anna=false',
  'Casa Bianchi is untouched by Marco'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['a1000000-0000-4000-8000-000000000002']::uuid[], 'e7520000-0000-4000-8000-000000000004') $$,
  '22023', 'only adults with an account can organise',
  'Marco cannot hand the role to Laura, still invited'
);

-- ---------------------------------------------------------------------------
-- Saving (Giulia organises).
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002',
             'b1000000-0000-4000-8000-000000000002']::uuid[],
       'e7520000-0000-4000-8000-000000000010') $$,
  'Giulia makes Paolo an organiser too (a duplicate counts once)'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=true,Leo=false,Anna=false',
  'Giulia and Paolo organise'
);

-- A list without the caller: Giulia steps down and Paolo stays.
select lives_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000002']::uuid[], 'e7520000-0000-4000-8000-000000000011') $$,
  'Giulia saves a list without herself'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=false,Paolo=true,Leo=false,Anna=false',
  'only Paolo organises now'
);

-- ---------------------------------------------------------------------------
-- Retries with the same p_client_request_id.
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000002']::uuid[], 'e7520000-0000-4000-8000-000000000011') $$,
  'the same request again works, although Giulia no longer organises'
);
select lives_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001']::uuid[], 'e7520000-0000-4000-8000-000000000011') $$,
  'the same request id with another list is the same request'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=false,Paolo=true,Leo=false,Anna=false',
  'the retries changed nothing'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001']::uuid[], 'e7520000-0000-4000-8000-000000000012') $$,
  '42501', 'permission denied for function set_household_organizers',
  'a new request of Giulia, who no longer organises, is refused'
);

-- The request id of another adult is not a retry: Marco with Giulia's id is checked and saved.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001']::uuid[], 'e7520000-0000-4000-8000-000000000011') $$,
  '42501', 'permission denied for function set_household_organizers',
  'Marco with the request id of Giulia gets no saved result: his list is checked'
);
select lives_ok(
  $$ select public.set_household_organizers(
       array['a1000000-0000-4000-8000-000000000001']::uuid[], 'e7520000-0000-4000-8000-000000000011') $$,
  'Marco with the same request id saves his own household'
);
select is(
  pg_temp.roles_of('11111111-1111-4111-8111-111111111111'),
  'Marco=true,Laura=false,Sofia=false,Tommaso=false,Biscotto=false',
  'Casa D''Angelo: Marco still organises'
);

-- Paolo, now organiser, gives the role back to Giulia.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001']::uuid[], 'e7520000-0000-4000-8000-000000000011') $$,
  'Paolo, with the same request id as Giulia, makes his own save'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=false,Leo=false,Anna=false',
  'Giulia organises again, Paolo no longer'
);

reset role;
select results_eq(
  $$ select m.name, r.client_request_id
     from private.household_organizer_requests r
     join public.household_members m on m.id = r.member_id and m.household_id = r.household_id
     order by m.name, r.client_request_id $$,
  $$ values ('Giulia', 'e7520000-0000-4000-8000-000000000010'::uuid),
            ('Giulia', 'e7520000-0000-4000-8000-000000000011'::uuid),
            ('Marco', 'e7520000-0000-4000-8000-000000000011'::uuid),
            ('Paolo', 'e7520000-0000-4000-8000-000000000011'::uuid) $$,
  'one row per save that went through: who and the request id, never a retry or a refusal'
);

-- ---------------------------------------------------------------------------
-- All or nothing: a failure in the middle leaves nothing half changed.
-- ---------------------------------------------------------------------------
-- A trigger added here refuses taking the role away from Giulia, after Paolo has entered.
create function pg_temp.t752_refuse_giulia_out()
returns trigger
language plpgsql
as $$
begin
  if old.id = 'b1000000-0000-4000-8000-000000000001' and old.is_admin and not new.is_admin then
    raise exception 'forced failure' using errcode = 'XX000';
  end if;
  return new;
end;
$$;
create trigger t752_refuse_giulia_out
  before update on public.household_members
  for each row execute function pg_temp.t752_refuse_giulia_out();

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000002']::uuid[], 'e7520000-0000-4000-8000-000000000020') $$,
  'XX000', 'forced failure', 'a failure while Giulia leaves stops the save'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=false,Leo=false,Anna=false',
  'nothing half changed: Paolo did not enter'
);
reset role;
select is(
  (select count(*)::integer from private.household_organizer_requests r
   where r.client_request_id = 'e7520000-0000-4000-8000-000000000020'),
  0,
  'the failed save is not recorded: a retry tries again'
);
drop trigger t752_refuse_giulia_out on public.household_members;

-- Errors of class 23 come without detail (#706): a forced check on the table.
alter table public.household_members add constraint t752_forced check (not is_admin or name <> 'Paolo') not valid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  pg_temp.error_of($$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[],
       'e7520000-0000-4000-8000-000000000021') $$),
  jsonb_build_object(
    'state', '23514',
    'message', 'new row for relation "household_members" violates check constraint "t752_forced"',
    'detail', '', 'hint', ''
  ),
  'a constraint that fails gives code and message, without detail and hint'
);
reset role;
alter table public.household_members drop constraint t752_forced;

-- ---------------------------------------------------------------------------
-- In a couple both organise (decision 1 of 11/12 on #551).
-- ---------------------------------------------------------------------------
-- Casa Bianchi becomes a couple: Leo and Anna go (as the owner, to prepare). The trigger of
-- the couples makes Paolo an organiser by itself.
delete from public.household_members m
where m.id in ('b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000004');
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=true',
  'the couple: both organise'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000001']::uuid[], 'e7520000-0000-4000-8000-000000000030') $$,
  '42501', 'in a couple the other adult cannot be removed and roles cannot be taken away',
  'in a couple Giulia cannot take the role away from Paolo'
);
select throws_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000002']::uuid[], 'e7520000-0000-4000-8000-000000000031') $$,
  '42501', 'in a couple the other adult cannot be removed and roles cannot be taken away',
  'in a couple Giulia cannot step down'
);
select lives_ok(
  $$ select public.set_household_organizers(
       array['b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001']::uuid[],
       'e7520000-0000-4000-8000-000000000032') $$,
  'in a couple the list with both is saved'
);
select is(
  pg_temp.roles_of('22222222-2222-4222-8222-222222222222'),
  'Giulia=true,Paolo=true',
  'the couple still organises together'
);
reset role;

select * from finish();
rollback;
