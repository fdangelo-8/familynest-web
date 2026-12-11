-- «Conti chiari» (issue #528, DB-18, plan #501; page B18 #379): expenses, the split among the
-- adults, settlements and their transfers, «Solo io», create_expense(), update_expense(),
-- get_expense_balance(), get_expense_transfers(), settle_expenses(),
-- undo_expense_settlement(), the member that leaves and the household deleted.
-- Seed ids: Casa D'Angelo 1111…: Marco (aaaaaaaa…01, member a1…01, account), Laura (a1…02,
-- adult without account in the seed: she gets an account below, aaaaaaaa…02), Sofia (a1…03,
-- child).
-- Casa Bianchi 2222…: Giulia (bbbbbbbb…01, member b1…01), Paolo (bbbbbbbb…02, member b1…02),
-- Anna (b1…04, adult without account), Leo (b1…03, child), and Zeno (bbbbbbbb…05, member
-- b1…05, adult with an account added below).
-- Chiara (cccccccc…01) has no household.
-- Decisions of Francesco of 11/12 on #528: the expenses are split only among the adults with an
-- account (Anna never takes a part and never pays); the unpaid parts of an adult that leaves
-- stay pending (they do not pass to who stays).
-- Ids of the rows written here are kept in settings test.*; the days are relative to today in
-- Europe/Rome (LEZIONI).
begin;
create extension if not exists pgtap with schema extensions;

select plan(156);

-- The error of a statement as the caller receives it (code, message, detail, hint).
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

-- Today in Europe/Rome, as the functions compute it.
create function pg_temp.today()
returns date
language sql
stable
as $$ select (now() at time zone 'Europe/Rome')::date $$;
grant execute on function pg_temp.today() to authenticated, anon, service_role;

-- The account of the caller holds together (review of PR #770): on every row paid - share =
-- balance, the balances add up to zero, and the transfers move exactly each balance.
create function pg_temp.account_consistent()
returns boolean
language sql
as $$
  with b as (select * from public.get_expense_balance()),
  t as (select * from public.get_expense_transfers()),
  moved as (
    select x.member_id, sum(x.amount) as net
    from (
      select t.to_member_id as member_id, -t.amount_cents as amount from t
      union all
      select t.from_member_id, t.amount_cents from t
    ) x
    group by x.member_id
  )
  -- member_id null: the adult who left (at most one in these tests).
  select
    not exists (select 1 from b where b.paid_cents - b.share_cents <> b.balance_cents)
    and (select coalesce(sum(b.balance_cents), 0) from b) = 0
    and not exists (
      select 1
      from b
      left join moved m on m.member_id is not distinct from b.member_id
      where b.balance_cents + coalesce(m.net, 0) <> 0
    )
    and not exists (
      select 1 from moved m where not exists (select 1 from b where b.member_id is not distinct from m.member_id)
    );
$$;
grant execute on function pg_temp.account_consistent() to authenticated;

-- Laura (A) gets an account, so that A has two adults with an account («a metà»); Zeno joins
-- B with an account (B: Giulia, Paolo and Zeno with an account, Anna without).
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000002', 'authenticated',
   'authenticated', 'utente-a2@example.com', '{"full_name":"Laura Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-0000-4000-8000-000000000005', 'authenticated',
   'authenticated', 'utente-b5@example.com', '{"full_name":"Zeno Test"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-0000000000aa', 'authenticated',
   'authenticated', 'utente-aa@example.com', '{"full_name":"Nonna Test"}', now(), now());
update public.household_members
set user_id = 'aaaaaaaa-0000-4000-8000-000000000002', joined_at = now()
where id = 'a1000000-0000-4000-8000-000000000002';
insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at)
values ('b1000000-0000-4000-8000-000000000005', '22222222-2222-4222-8222-222222222222', 'adult', 'Zeno', 'glicine',
        'bbbbbbbb-0000-4000-8000-000000000005', now());

-- ===========================================================================
-- Schema and privileges
-- ===========================================================================
select columns_are(
  'public', 'expenses',
  array['id', 'household_id', 'amount_cents', 'spent_on', 'description', 'category', 'paid_by_member_id',
        'is_private', 'created_by_member_id', 'settlement_id', 'created_at', 'updated_at'],
  'expenses keeps only amount, day, text, category, payer, «Solo io», author and settlement'
);
select columns_are(
  'public', 'expense_settlements',
  array['id', 'household_id', 'created_by_member_id', 'expense_count', 'total_cents', 'first_spent_on',
        'last_spent_on', 'created_at'],
  'expense_settlements columns'
);
select columns_are(
  'public', 'expense_settlement_transfers',
  array['id', 'household_id', 'settlement_id', 'from_member_id', 'to_member_id', 'amount_cents', 'created_at'],
  'expense_settlement_transfers columns'
);
select enum_has_labels(
  'public', 'expense_category', array['groceries', 'home', 'children', 'pets', 'car', 'other'],
  'the six categories of the design, none about health'
);
select ok(
  (select bool_and(c.relrowsecurity) from pg_class c where c.oid in (
    'public.expenses'::regclass, 'public.expense_settlements'::regclass,
    'public.expense_settlement_transfers'::regclass, 'private.expense_participants'::regclass,
    'private.expense_requests'::regclass
  )),
  'RLS is enabled on the five tables'
);
select ok(
  not has_table_privilege('anon', 'public.expenses', 'select, insert, update, delete')
  and not has_table_privilege('anon', 'public.expense_settlements', 'select, insert, update, delete')
  and not has_table_privilege('anon', 'public.expense_settlement_transfers', 'select, insert, update, delete'),
  'anon has no privilege on the tables of the expenses'
);
select ok(
  has_table_privilege('authenticated', 'public.expenses', 'select')
  and has_table_privilege('authenticated', 'public.expenses', 'delete')
  and not has_table_privilege('authenticated', 'public.expenses', 'insert')
  and not has_any_column_privilege('authenticated', 'public.expenses', 'update'),
  'the app reads and deletes expenses; it never inserts or updates them directly'
);
select ok(
  has_table_privilege('authenticated', 'public.expense_settlements', 'select')
  and not has_table_privilege('authenticated', 'public.expense_settlements', 'insert, delete')
  and not has_any_column_privilege('authenticated', 'public.expense_settlements', 'update')
  and has_table_privilege('authenticated', 'public.expense_settlement_transfers', 'select')
  and not has_table_privilege('authenticated', 'public.expense_settlement_transfers', 'insert, delete')
  and not has_any_column_privilege('authenticated', 'public.expense_settlement_transfers', 'update'),
  'the app only reads settlements and transfers'
);
select ok(
  has_table_privilege('service_role', 'public.expenses', 'select, insert, update, delete')
  and has_table_privilege('service_role', 'public.expense_settlements', 'select, insert, update, delete')
  and has_table_privilege('service_role', 'public.expense_settlement_transfers', 'select, insert, update, delete'),
  'service_role keeps its privileges on the tables of public (fixtures)'
);
select ok(
  not has_table_privilege('anon', 'private.expense_participants', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'private.expense_participants', 'select, insert, update, delete')
  and not has_table_privilege('service_role', 'private.expense_participants', 'select, insert, update, delete')
  and not has_table_privilege('anon', 'private.expense_requests', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'private.expense_requests', 'select, insert, update, delete')
  and not has_table_privilege('service_role', 'private.expense_requests', 'select, insert, update, delete'),
  'no API role reaches the two private tables'
);
select ok(
  has_function_privilege('authenticated', 'public.create_expense(integer, date, text, public.expense_category, uuid, boolean, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.update_expense(uuid, integer, date, text, public.expense_category, uuid, boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.get_expense_balance()', 'execute')
  and has_function_privilege('authenticated', 'public.get_expense_transfers()', 'execute')
  and has_function_privilege('authenticated', 'public.settle_expenses(uuid[], uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.undo_expense_settlement(uuid)', 'execute'),
  'the six RPC of the page are for authenticated'
);
select ok(
  not has_function_privilege('anon', 'public.create_expense(integer, date, text, public.expense_category, uuid, boolean, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.update_expense(uuid, integer, date, text, public.expense_category, uuid, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.get_expense_balance()', 'execute')
  and not has_function_privilege('anon', 'public.get_expense_transfers()', 'execute')
  and not has_function_privilege('anon', 'public.settle_expenses(uuid[], uuid)', 'execute')
  and not has_function_privilege('anon', 'public.undo_expense_settlement(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.create_expense(integer, date, text, public.expense_category, uuid, boolean, uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.update_expense(uuid, integer, date, text, public.expense_category, uuid, boolean)', 'execute')
  and not has_function_privilege('service_role', 'public.get_expense_balance()', 'execute')
  and not has_function_privilege('service_role', 'public.get_expense_transfers()', 'execute')
  and not has_function_privilege('service_role', 'public.settle_expenses(uuid[], uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.undo_expense_settlement(uuid)', 'execute'),
  'neither anon nor service_role executes the RPC of the page'
);
select ok(
  not has_function_privilege('authenticated', 'private.expense_open_balances(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.expense_open_transfers(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.expense_member_has_account(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.expense_description(text)', 'execute')
  and not has_function_privilege('authenticated', 'private.expenses_sync_participants()', 'execute')
  and not has_function_privilege('authenticated', 'private.household_members_delete_expenses()', 'execute')
  and not has_function_privilege('service_role', 'private.expense_open_balances(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.expense_visible_to_member(boolean, uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'private.expense_visible_to_member(boolean, uuid, uuid)', 'execute'),
  'the helpers are for the owner only; the rule of the policies for authenticated'
);
select ok(
  (select bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'public.create_expense(integer, date, text, public.expense_category, uuid, boolean, uuid)'::regprocedure,
     'public.update_expense(uuid, integer, date, text, public.expense_category, uuid, boolean)'::regprocedure,
     'public.get_expense_balance()'::regprocedure,
     'public.get_expense_transfers()'::regprocedure,
     'public.settle_expenses(uuid[], uuid)'::regprocedure,
     'public.undo_expense_settlement(uuid)'::regprocedure
   )),
  'the RPC are security definer with an empty search_path'
);
select ok(
  (select bool_and(strpos(p.prosrc, 'private.raise_without_detail(sqlstate, sqlerrm)') > 0)
   from pg_proc p
   where p.oid in (
     'public.create_expense(integer, date, text, public.expense_category, uuid, boolean, uuid)'::regprocedure,
     'public.update_expense(uuid, integer, date, text, public.expense_category, uuid, boolean)'::regprocedure,
     'public.settle_expenses(uuid[], uuid)'::regprocedure,
     'public.undo_expense_settlement(uuid)'::regprocedure,
     'private.expenses_sync_participants()'::regprocedure,
     'private.household_members_delete_expenses()'::regprocedure
   )),
  'the functions that write raise the errors of class 23 without detail'
);

select ok(
  not has_function_privilege('authenticated', 'private.expense_lock_adults(uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.expense_lock_adults(uuid)', 'execute')
  and not has_function_privilege('anon', 'private.expense_lock_adults(uuid)', 'execute'),
  'the lock of the adults is for the owner only'
);
-- Lock order (review of PR #770): the lock of the expenses, then the adults, then the rows.
select ok(
  (select bool_and(
     strpos(p.prosrc, 'pg_advisory_xact_lock') > 0
     and strpos(p.prosrc, 'pg_advisory_xact_lock') < strpos(p.prosrc, 'private.expense_lock_adults(v_household_id)')
     and strpos(p.prosrc, 'private.expense_lock_adults(v_household_id)') < strpos(p.prosrc, 'for update')
   )
   from pg_proc p
   where p.oid in (
     'public.update_expense(uuid, integer, date, text, public.expense_category, uuid, boolean)'::regprocedure,
     'public.settle_expenses(uuid[], uuid)'::regprocedure,
     'public.undo_expense_settlement(uuid)'::regprocedure
   )),
  'update, settle and undo lock the household, then the adults, then the rows of the expenses'
);
select ok(
  (select strpos(p.prosrc, 'pg_advisory_xact_lock') < strpos(p.prosrc, 'private.expense_lock_adults(v_household_id)')
          and strpos(p.prosrc, 'private.expense_lock_adults(v_household_id)') < strpos(p.prosrc, 'insert into public.expenses')
   from pg_proc p
   where p.oid = 'public.create_expense(integer, date, text, public.expense_category, uuid, boolean, uuid)'::regprocedure),
  'create_expense locks the household, then the adults, then writes'
);

-- ===========================================================================
-- Only POST, and who may call
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select set_config('request.method', 'GET', true);
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000ff') $$,
  'P0001', 'use POST', 'create_expense: GET is refused before anything is read'
);
select set_config('request.method', 'PATCH', true);
select throws_ok(
  $$ select public.update_expense('c5280000-0000-4000-8000-0000000000ff', 100, pg_temp.today(), null, 'groceries',
                                  'a1000000-0000-4000-8000-000000000001', false) $$,
  'P0001', 'use POST', 'update_expense: any method other than POST is refused'
);
select throws_ok(
  $$ select public.settle_expenses('{}', 'c5280000-0000-4000-8000-0000000000ff') $$,
  'P0001', 'use POST', 'settle_expenses: any method other than POST is refused'
);
select set_config('request.method', 'PUT', true);
select throws_ok(
  $$ select public.undo_expense_settlement('c5280000-0000-4000-8000-0000000000ff') $$,
  'P0001', 'use POST', 'undo_expense_settlement: any method other than POST is refused'
);
select set_config('request.method', 'POST', true);

-- Chiara: signed in, no household.
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000f0') $$,
  '42501', null, 'without a household nobody writes an expense'
);
select throws_ok(
  $$ select * from public.get_expense_balance() $$,
  '42501', null, 'without a household there is no account to read'
);
select throws_ok(
  $$ select * from public.get_expense_transfers() $$,
  '42501', null, 'without a household there are no transfers to read'
);
select throws_ok(
  $$ select public.settle_expenses('{}', 'c5280000-0000-4000-8000-0000000000f0') $$,
  '42501', null, 'without a household nothing is settled'
);

-- ===========================================================================
-- create_expense(): the values (Marco, Casa D'Angelo)
-- ===========================================================================
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, null) $$,
  '22023', 'a request id is required', 'a request id is required'
);
select throws_ok(
  $$ select public.create_expense(0, pg_temp.today(), null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid amount', 'an amount of 0 is refused'
);
select throws_ok(
  $$ select public.create_expense(10000001, pg_temp.today(), null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid amount', 'more than 100.000 € is refused'
);
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today() + 1, null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid day', 'a day in the future is refused'
);
select throws_ok(
  $$ select public.create_expense(100, date '1999-12-31', null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid day', 'a day before 2000 is refused'
);
select throws_ok(
  format($$ select public.create_expense(100, pg_temp.today(), %L, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                         false, 'c5280000-0000-4000-8000-0000000000f1') $$, repeat('a', 81)),
  '22023', 'invalid description', '«Per che cosa» of 81 characters is refused'
);
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, null, 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'choose a category', 'a category is required'
);
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  null, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'choose who sees it', '«Solo io» must be said'
);
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, 'groceries', null,
                                  false, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid payer', '«Chi ha pagato» is required'
);
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, 'groceries', 'a1000000-0000-4000-8000-000000000003',
                                  false, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid payer', 'a child never pays'
);
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, 'groceries', 'b1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid payer', 'an adult of another household is not a payer (same answer as a wrong id)'
);
select throws_ok(
  $$ select public.create_expense(100, pg_temp.today(), null, 'groceries', 'a1000000-0000-4000-8000-000000000002',
                                  true, 'c5280000-0000-4000-8000-0000000000f1') $$,
  '22023', 'invalid payer', 'a «Solo io» expense is paid by its author'
);

-- ===========================================================================
-- create_expense(): writing (Marco)
-- ===========================================================================
select set_config('test.e1', public.create_expense(
  8640, pg_temp.today() - 2, '  Spesa   al supermercato ', 'groceries', 'a1000000-0000-4000-8000-000000000001',
  false, 'c5280000-0000-4000-8000-000000000001')::text, true);
select is(
  public.create_expense(1, pg_temp.today(), null, 'other', 'a1000000-0000-4000-8000-000000000001',
                        false, 'c5280000-0000-4000-8000-000000000001'),
  current_setting('test.e1')::uuid,
  'the same request id again (a retry): the same expense, nothing checked or written twice'
);
select results_eq(
  format($$ select amount_cents, spent_on, description, category::text, paid_by_member_id, is_private,
                   created_by_member_id, settlement_id
            from public.expenses where id = %L $$, current_setting('test.e1')),
  $$ values (8640, pg_temp.today() - 2, 'Spesa al supermercato'::text, 'groceries'::text,
             'a1000000-0000-4000-8000-000000000001'::uuid, false,
             'a1000000-0000-4000-8000-000000000001'::uuid, null::uuid) $$,
  'the expense is saved with the text normalised, the author set by the database and no settlement'
);
select is(
  (select count(*)::integer from public.expenses where household_id = '11111111-1111-4111-8111-111111111111'),
  1,
  'the retry wrote one expense only'
);

-- Laura (the other adult with an account) paid.
select set_config('test.e2', public.create_expense(
  5210, pg_temp.today() - 1, '   ', 'home', 'a1000000-0000-4000-8000-000000000002',
  false, 'c5280000-0000-4000-8000-000000000002')::text, true);
select is(
  (select description from public.expenses where id = current_setting('test.e2')::uuid),
  null,
  '«Per che cosa» only spaces is saved empty'
);

-- «Solo io» of Marco.
select set_config('test.e3', public.create_expense(
  2000, pg_temp.today(), 'Regalo', 'other', 'a1000000-0000-4000-8000-000000000001',
  true, 'c5280000-0000-4000-8000-000000000003')::text, true);
select is(
  (select count(*)::integer from public.expenses where household_id = '11111111-1111-4111-8111-111111111111'),
  3,
  'Marco reads his three expenses, «Solo io» included'
);

reset role;
select set_eq(
  format($$ select member_id from private.expense_participants where expense_id = %L $$, current_setting('test.e1')),
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid), ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'a shared expense is split between the two adults with an account, not the child'
);
select is(
  (select array_agg(party_id order by party_id) from private.expense_participants
   where expense_id = current_setting('test.e1')::uuid and is_payer),
  array['a1000000-0000-4000-8000-000000000001'::uuid],
  'the payer is marked among the participants'
);
select is_empty(
  format($$ select 1 from private.expense_participants where expense_id = %L $$, current_setting('test.e3')),
  'a «Solo io» expense has no participants'
);

-- ===========================================================================
-- The account of Casa D'Angelo: «a metà»
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select member_id, paid_cents, share_cents, balance_cents from public.get_expense_balance() order by member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 8640::bigint, 6925::bigint, 1715::bigint),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 5210::bigint, 6925::bigint, -1715::bigint) $$,
  'paid, «A testa» and balance of the two adults; the «Solo io» expense does not count'
);
select results_eq(
  $$ select from_member_id, to_member_id, amount_cents from public.get_expense_transfers() $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid, 1715::bigint) $$,
  '«Laura deve 17,15 € a Marco»'
);
select ok(pg_temp.account_consistent(), 'a metà: balances and transfers are the same integers');

-- Half a cent: one more cent paid by Laura, 138,51 € in two.
select set_config('test.atmp', public.create_expense(
  1, pg_temp.today(), null, 'other', 'a1000000-0000-4000-8000-000000000002',
  false, 'c5280000-0000-4000-8000-0000000000a5')::text, true);
select results_eq(
  $$ select member_id, paid_cents, share_cents, balance_cents from public.get_expense_balance() order by member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 8640::bigint, 6926::bigint, 1714::bigint),
            ('a1000000-0000-4000-8000-000000000002'::uuid, 5211::bigint, 6925::bigint, -1714::bigint) $$,
  'half a cent: 69,255 € each becomes 69,26 + 69,25 (the cent to the smaller member id); paid - share = balance'
);
select results_eq(
  $$ select from_member_id, to_member_id, amount_cents from public.get_expense_transfers() $$,
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid, 1714::bigint) $$,
  'half a cent: «Laura deve 17,14 € a Marco», the same number as the balance'
);
select ok(pg_temp.account_consistent(), 'half a cent: balances and transfers are the same integers');
select lives_ok(
  format($$ delete from public.expenses where id = %L $$, current_setting('test.atmp')),
  'the cent is deleted'
);

-- ===========================================================================
-- Isolation: Casa Bianchi cannot see or touch Casa D'Angelo
-- ===========================================================================
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select is_empty(
  $$ select 1 from public.expenses where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'Giulia (B) reads 0 expenses of A'
);
select is_empty(
  format($$ select 1 from public.expenses where id = %L $$, current_setting('test.e3')),
  'Giulia (B) does not read the «Solo io» of A either'
);
select is_empty(
  format($$ delete from public.expenses where id = %L returning id $$, current_setting('test.e1')),
  'Giulia (B) deletes nothing of A (0 rows)'
);
select throws_ok(
  format($$ select public.update_expense(%L, 1, pg_temp.today(), null, 'other',
                                         'b1000000-0000-4000-8000-000000000001', false) $$, current_setting('test.e1')),
  '42501', null, 'Giulia (B) cannot change an expense of A'
);
select throws_ok(
  $$ insert into public.expenses (household_id, amount_cents, spent_on, category, paid_by_member_id)
     values ('11111111-1111-4111-8111-111111111111', 100, current_date, 'other', 'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'Giulia (B) cannot insert an expense in A directly'
);
select throws_ok(
  $$ insert into public.expenses (household_id, amount_cents, spent_on, category, paid_by_member_id)
     values ('22222222-2222-4222-8222-222222222222', 100, current_date, 'other', 'b1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'nobody inserts an expense directly, not even in their own household'
);
select throws_ok(
  format($$ update public.expenses set amount_cents = 1 where id = %L $$, current_setting('test.e1')),
  '42501', null, 'nobody updates an expense directly'
);
select is_empty(
  $$ select * from public.get_expense_balance() $$,
  'the account of Giulia (B) shows nothing of A'
);
select is_empty(
  $$ select * from public.get_expense_transfers() $$,
  'the transfers of Giulia (B) show nothing of A'
);
select throws_ok(
  format($$ select public.settle_expenses(array[%L, %L]::uuid[], 'c5280000-0000-4000-8000-0000000000b1') $$,
         current_setting('test.e1'), current_setting('test.e2')),
  'FN022', 'the expenses changed', 'Giulia (B) cannot settle the expenses of A'
);

reset role;
select is(
  (select settlement_id from public.expenses where id = current_setting('test.e1')::uuid),
  null,
  'the expenses of A stay open'
);

-- ===========================================================================
-- Casa Bianchi: three adults with an account and one without, «Solo io» of Giulia, and the
-- other direction
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select set_config('test.b1', public.create_expense(
  1000, pg_temp.today(), 'Pizza', 'groceries', 'b1000000-0000-4000-8000-000000000001',
  false, 'c5280000-0000-4000-8000-0000000000b2')::text, true);
select set_config('test.b2', public.create_expense(
  5000, pg_temp.today(), 'Mio', 'other', 'b1000000-0000-4000-8000-000000000001',
  true, 'c5280000-0000-4000-8000-0000000000b3')::text, true);
select throws_ok(
  $$ select public.create_expense(1000, pg_temp.today(), null, 'groceries', 'b1000000-0000-4000-8000-000000000004',
                                  false, 'c5280000-0000-4000-8000-0000000000b6') $$,
  '22023', 'invalid payer', 'an adult without an account (Anna) never pays (decision of 11/12)'
);

reset role;
select set_eq(
  format($$ select member_id from private.expense_participants where expense_id = %L $$, current_setting('test.b1')),
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid), ('b1000000-0000-4000-8000-000000000002'::uuid),
            ('b1000000-0000-4000-8000-000000000005'::uuid) $$,
  'split only among the adults with an account (decision of 11/12): not Anna, who has none, nor the child'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select member_id, paid_cents, share_cents, balance_cents from public.get_expense_balance() order by member_id $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, 1000::bigint, 334::bigint, 666::bigint),
            ('b1000000-0000-4000-8000-000000000002'::uuid, 0::bigint, 333::bigint, -333::bigint),
            ('b1000000-0000-4000-8000-000000000005'::uuid, 0::bigint, 333::bigint, -333::bigint) $$,
  '10,00 € in three (one cent more than the thirds): the cent goes to the smaller member id; Anna and the «Solo io» do not count'
);
select results_eq(
  $$ select from_member_id, to_member_id, amount_cents from public.get_expense_transfers() $$,
  $$ values ('b1000000-0000-4000-8000-000000000002'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 333::bigint),
            ('b1000000-0000-4000-8000-000000000005'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 333::bigint) $$,
  'Paolo and Zeno each give 3,33 € to Giulia: exactly her balance'
);
select ok(pg_temp.account_consistent(), '10,00 € in three: balances and transfers are the same integers');

-- 20,00 € in three (one cent less than the rounded thirds): a second expense of 10,00 €.
select set_config('test.btmp', public.create_expense(
  1000, pg_temp.today(), null, 'groceries', 'b1000000-0000-4000-8000-000000000001',
  false, 'c5280000-0000-4000-8000-0000000000b5')::text, true);
select results_eq(
  $$ select member_id, paid_cents, share_cents, balance_cents from public.get_expense_balance() order by member_id $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, 2000::bigint, 667::bigint, 1333::bigint),
            ('b1000000-0000-4000-8000-000000000002'::uuid, 0::bigint, 667::bigint, -667::bigint),
            ('b1000000-0000-4000-8000-000000000005'::uuid, 0::bigint, 666::bigint, -666::bigint) $$,
  '20,00 € in three: 6,67 + 6,67 + 6,66, the two cents to the smaller member ids'
);
select results_eq(
  $$ select from_member_id, to_member_id, amount_cents from public.get_expense_transfers() $$,
  $$ values ('b1000000-0000-4000-8000-000000000002'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 667::bigint),
            ('b1000000-0000-4000-8000-000000000005'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 666::bigint) $$,
  '20,00 € in three: Zeno gives 6,66 €, exactly his balance (no cent lost)'
);
select ok(pg_temp.account_consistent(), '20,00 € in three: balances and transfers are the same integers');
select lives_ok(
  format($$ delete from public.expenses where id = %L $$, current_setting('test.btmp')),
  'the second expense is deleted'
);

-- Paolo, the other adult with an account of B.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';

select set_eq(
  $$ select id from public.expenses $$,
  format($$ values (%L::uuid) $$, current_setting('test.b1')),
  'Paolo reads the shared expense of Giulia, not her «Solo io»'
);
select is_empty(
  format($$ delete from public.expenses where id = %L returning id $$, current_setting('test.b2')),
  'Paolo cannot delete the «Solo io» of Giulia (0 rows)'
);
select throws_ok(
  format($$ select public.update_expense(%L, 1, pg_temp.today(), null, 'other',
                                         'b1000000-0000-4000-8000-000000000002', true) $$, current_setting('test.b2')),
  '42501', null, 'Paolo cannot change the «Solo io» of Giulia'
);
select throws_ok(
  format($$ select public.update_expense(%L, 1000, pg_temp.today(), 'Pizza', 'groceries',
                                         'b1000000-0000-4000-8000-000000000001', true) $$, current_setting('test.b1')),
  '42501', null, 'only the author makes an expense «Solo io»'
);
select lives_ok(
  format($$ select public.update_expense(%L, 1200, pg_temp.today(), 'Pizza e bibite', 'groceries',
                                         'b1000000-0000-4000-8000-000000000002', false) $$, current_setting('test.b1')),
  'any adult with an account changes a shared expense (amount, text, payer)'
);
select results_eq(
  format($$ select amount_cents, description, paid_by_member_id, created_by_member_id from public.expenses where id = %L $$,
         current_setting('test.b1')),
  $$ values (1200, 'Pizza e bibite'::text, 'b1000000-0000-4000-8000-000000000002'::uuid,
             'b1000000-0000-4000-8000-000000000001'::uuid) $$,
  'the change is saved; the author stays Giulia'
);
select throws_ok(
  format($$ select public.update_expense(%L, 1200, pg_temp.today(), 'Pizza e bibite', 'groceries',
                                         'b1000000-0000-4000-8000-000000000004', false) $$, current_setting('test.b1')),
  '22023', 'invalid payer', 'an adult without an account cannot become the payer of a shared expense'
);
reset role;
select is(
  (select array_agg(party_id) from private.expense_participants
   where expense_id = current_setting('test.b1')::uuid and is_payer),
  array['b1000000-0000-4000-8000-000000000002'::uuid],
  'the mark of the payer moved to Paolo'
);
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';

-- Marco (A) against B.
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.expenses where household_id = '22222222-2222-4222-8222-222222222222' $$,
  'Marco (A) reads 0 expenses of B'
);
select is_empty(
  format($$ delete from public.expenses where id = %L returning id $$, current_setting('test.b1')),
  'Marco (A) deletes nothing of B (0 rows)'
);
select throws_ok(
  format($$ select public.update_expense(%L, 1, pg_temp.today(), null, 'other',
                                         'a1000000-0000-4000-8000-000000000001', false) $$, current_setting('test.b1')),
  '42501', null, 'Marco (A) cannot change an expense of B'
);
select results_eq(
  $$ select member_id from public.get_expense_balance() order by member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid), ('a1000000-0000-4000-8000-000000000002'::uuid) $$,
  'the account of Marco has only the adults of A'
);

-- ===========================================================================
-- update_expense(): «Solo io» both ways and the payer (Marco, A)
-- ===========================================================================
select throws_ok(
  format($$ select public.update_expense(%L, 2000, pg_temp.today(), 'Regalo', 'other',
                                         'a1000000-0000-4000-8000-000000000002', true) $$, current_setting('test.e3')),
  '22023', 'invalid payer', 'a «Solo io» expense stays paid by its author'
);
select throws_ok(
  format($$ select public.update_expense(%L, 0, pg_temp.today(), 'Regalo', 'other',
                                         'a1000000-0000-4000-8000-000000000001', true) $$, current_setting('test.e3')),
  '22023', 'invalid amount', 'update_expense checks the amount'
);
select throws_ok(
  format($$ select public.update_expense(%L, 2000, pg_temp.today() + 1, 'Regalo', 'other',
                                         'a1000000-0000-4000-8000-000000000001', true) $$, current_setting('test.e3')),
  '22023', 'invalid day', 'update_expense checks the day'
);
select lives_ok(
  format($$ select public.update_expense(%L, 2000, pg_temp.today(), 'Regalo', 'other',
                                         'a1000000-0000-4000-8000-000000000001', false) $$, current_setting('test.e3')),
  'the author makes a «Solo io» expense shared'
);
select results_eq(
  $$ select member_id, balance_cents from public.get_expense_balance() order by member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 2715::bigint),
            ('a1000000-0000-4000-8000-000000000002'::uuid, -2715::bigint) $$,
  'now shared, it enters the account'
);
select lives_ok(
  format($$ select public.update_expense(%L, 2000, pg_temp.today(), 'Regalo', 'other',
                                         'a1000000-0000-4000-8000-000000000001', true) $$, current_setting('test.e3')),
  'the author makes it «Solo io» again'
);
select results_eq(
  $$ select member_id, balance_cents from public.get_expense_balance() order by member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 1715::bigint),
            ('a1000000-0000-4000-8000-000000000002'::uuid, -1715::bigint) $$,
  'back to «Solo io», it leaves the account'
);

-- A new adult with an account joins A (as the owner, to prepare): no part of the expenses
-- written before.
reset role;
insert into public.household_members (id, household_id, kind, name, color, user_id, joined_at)
values ('a1000000-0000-4000-8000-0000000000aa', '11111111-1111-4111-8111-111111111111', 'adult', 'Nonna', 'peonia',
        'aaaaaaaa-0000-4000-8000-0000000000aa', now());
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select results_eq(
  $$ select member_id, balance_cents from public.get_expense_balance() order by member_id $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 1715::bigint),
            ('a1000000-0000-4000-8000-000000000002'::uuid, -1715::bigint) $$,
  'an adult who joins later takes no part of the expenses written before'
);
select throws_ok(
  format($$ select public.update_expense(%L, 8640, pg_temp.today() - 2, 'Spesa al supermercato', 'groceries',
                                         'a1000000-0000-4000-8000-0000000000aa', false) $$, current_setting('test.e1')),
  '22023', 'invalid payer', 'the payer of a shared expense is one of the adults it is split among'
);
reset role;
delete from public.household_members where id = 'a1000000-0000-4000-8000-0000000000aa';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

-- ===========================================================================
-- settle_expenses() and undo_expense_settlement() (Marco, A)
-- ===========================================================================
select throws_ok(
  $$ select public.settle_expenses(null, 'c5280000-0000-4000-8000-000000000010') $$,
  '22023', 'invalid list of expenses', 'the list is required'
);
select throws_ok(
  $$ select public.settle_expenses('{}', null) $$,
  '22023', 'a request id is required', 'a request id is required'
);
select throws_ok(
  format($$ select public.settle_expenses(array[%L]::uuid[], 'c5280000-0000-4000-8000-000000000010') $$,
         current_setting('test.e1')),
  'FN022', 'the expenses changed', 'one open expense missing from the list: FN022'
);
select throws_ok(
  format($$ select public.settle_expenses(array[%L, %L, %L]::uuid[], 'c5280000-0000-4000-8000-000000000010') $$,
         current_setting('test.e1'), current_setting('test.e2'), current_setting('test.e3')),
  'FN022', 'the expenses changed', 'a «Solo io» expense in the list: FN022'
);
select throws_ok(
  format($$ select public.settle_expenses(array[%L, %L]::uuid[], 'c5280000-0000-4000-8000-000000000001') $$,
         current_setting('test.e1'), current_setting('test.e2')),
  '22023', 'the request id is already used', 'the request id of an expense cannot settle'
);

select set_config('test.s1', public.settle_expenses(
  array[current_setting('test.e2')::uuid, current_setting('test.e1')::uuid, current_setting('test.e1')::uuid],
  'c5280000-0000-4000-8000-000000000010')::text, true);
select is(
  public.settle_expenses('{}', 'c5280000-0000-4000-8000-000000000010'),
  current_setting('test.s1')::uuid,
  'the same request id again (a retry): the same settlement, before any check'
);
select results_eq(
  format($$ select created_by_member_id, expense_count, total_cents, first_spent_on, last_spent_on
            from public.expense_settlements where id = %L $$, current_setting('test.s1')),
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 2, 13850::bigint, pg_temp.today() - 2, pg_temp.today() - 1) $$,
  'the settlement keeps who, how many, the total and the first and last day'
);
select results_eq(
  format($$ select from_member_id, to_member_id, amount_cents from public.expense_settlement_transfers
            where settlement_id = %L $$, current_setting('test.s1')),
  $$ values ('a1000000-0000-4000-8000-000000000002'::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid, 1715::bigint) $$,
  '«Laura ha dato 17,15 € a Marco» is saved as computed'
);
select set_eq(
  $$ select id from public.expenses where settlement_id is not null $$,
  format($$ values (%L::uuid), (%L::uuid) $$, current_setting('test.e1'), current_setting('test.e2')),
  'the two shared expenses are closed; the «Solo io» stays out'
);
select is_empty($$ select * from public.get_expense_balance() $$, '«Il conto riparte da zero»: no balance');
select is_empty($$ select * from public.get_expense_transfers() $$, '«Siete pari»: no transfer');
select throws_ok(
  $$ select public.settle_expenses('{}', 'c5280000-0000-4000-8000-000000000011') $$,
  '22023', 'nothing to settle', 'nothing open: nothing to settle'
);
select throws_ok(
  format($$ select public.update_expense(%L, 1, pg_temp.today(), null, 'other',
                                         'a1000000-0000-4000-8000-000000000001', false) $$, current_setting('test.e1')),
  '22023', 'the expense is settled', 'a settled expense does not change'
);
select is_empty(
  format($$ delete from public.expenses where id = %L returning id $$, current_setting('test.e1')),
  'a settled expense is not deleted (0 rows)'
);
select throws_ok(
  format($$ select public.create_expense(1, pg_temp.today(), null, 'other', 'a1000000-0000-4000-8000-000000000001',
                                         false, %L) $$, 'c5280000-0000-4000-8000-000000000010'),
  '22023', 'the request id is already used', 'the request id of a settlement cannot write an expense'
);

-- B sees nothing of the settlements of A, and cannot undo them.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.expense_settlements where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'Giulia (B) reads 0 settlements of A'
);
select is_empty(
  $$ select 1 from public.expense_settlement_transfers where household_id = '11111111-1111-4111-8111-111111111111' $$,
  'Giulia (B) reads 0 transfers of A'
);
select throws_ok(
  format($$ select public.undo_expense_settlement(%L) $$, current_setting('test.s1')),
  '42501', null, 'Giulia (B) cannot undo a settlement of A'
);
select throws_ok(
  format($$ delete from public.expense_settlements where id = %L $$, current_setting('test.s1')),
  '42501', null, 'Giulia (B) cannot delete a settlement of A'
);
select throws_ok(
  $$ insert into public.expense_settlements (household_id, expense_count, total_cents, first_spent_on, last_spent_on)
     values ('11111111-1111-4111-8111-111111111111', 1, 1, current_date, current_date) $$,
  '42501', null, 'nobody inserts a settlement directly'
);

-- A second settlement in A, an hour later (the first one is moved back to tell them apart).
reset role;
update public.expense_settlements set created_at = now() - interval '1 hour' where id = current_setting('test.s1')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';

select set_config('test.e4', public.create_expense(
  3000, pg_temp.today(), 'Benzina', 'car', 'a1000000-0000-4000-8000-000000000002',
  false, 'c5280000-0000-4000-8000-000000000004')::text, true);
select set_config('test.s2', public.settle_expenses(
  array[current_setting('test.e4')::uuid], 'c5280000-0000-4000-8000-000000000012')::text, true);

select throws_ok(
  format($$ select public.undo_expense_settlement(%L) $$, current_setting('test.s1')),
  '22023', 'only the last settlement can be undone', 'only the last settlement is undone'
);
select throws_ok(
  format($$ delete from public.expense_settlements where id = %L $$, current_setting('test.s2')),
  '42501', null, 'the app never deletes a settlement directly, not even its own («Annulla» is the RPC)'
);
select lives_ok(
  format($$ select public.undo_expense_settlement(%L) $$, current_setting('test.s2')),
  '«Annulla» on the last settlement'
);
select is_empty(
  format($$ select 1 from public.expense_settlements where id = %L $$, current_setting('test.s2')),
  'the settlement is gone'
);
select throws_ok(
  format($$ select public.settle_expenses(array[%L]::uuid[], 'c5280000-0000-4000-8000-000000000012') $$,
         current_setting('test.e4')),
  '22023', 'the request is no longer valid', 'a late retry of an undone settlement does not settle again'
);
select is_empty(
  format($$ select 1 from public.expense_settlement_transfers where settlement_id = %L $$, current_setting('test.s2')),
  'its transfers are gone'
);
select results_eq(
  format($$ select settlement_id from public.expenses where id = %L $$, current_setting('test.e4')),
  $$ values (null::uuid) $$,
  'its expense is open again'
);
select results_eq(
  $$ select from_member_id, to_member_id, amount_cents from public.get_expense_transfers() $$,
  $$ values ('a1000000-0000-4000-8000-000000000001'::uuid, 'a1000000-0000-4000-8000-000000000002'::uuid, 1500::bigint) $$,
  'the open account has only the expense after the first settlement'
);
select throws_ok(
  format($$ select public.undo_expense_settlement(%L) $$, current_setting('test.s2')),
  '42501', null, 'a settlement already undone does not exist'
);
select lives_ok(
  format($$ delete from public.expenses where id = %L $$, current_setting('test.e4')),
  'an open expense is deleted directly («Elimina»)'
);
select is_empty(
  format($$ select 1 from public.expenses where id = %L $$, current_setting('test.e4')),
  'the deleted expense is gone'
);
select throws_ok(
  $$ select public.create_expense(3000, pg_temp.today(), 'Benzina', 'car', 'a1000000-0000-4000-8000-000000000002',
                                  false, 'c5280000-0000-4000-8000-000000000004') $$,
  '22023', 'the request is no longer valid', 'a late retry of a deleted expense does not write it again'
);
select is_empty(
  format($$ select 1 from public.expenses where id = %L $$, current_setting('test.e4')),
  'the deleted expense stays deleted'
);

-- ===========================================================================
-- anon
-- ===========================================================================
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok($$ select 1 from public.expenses $$, '42501', null, 'anon cannot read expenses');
select throws_ok($$ select 1 from public.expense_settlements $$, '42501', null, 'anon cannot read settlements');
select throws_ok($$ select 1 from public.expense_settlement_transfers $$, '42501', null, 'anon cannot read transfers');
select throws_ok(
  $$ select public.create_expense(100, current_date, null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000a0') $$,
  '42501', null, 'anon cannot write an expense'
);
select throws_ok($$ select * from public.get_expense_balance() $$, '42501', null, 'anon cannot read an account');
select throws_ok($$ select * from public.get_expense_transfers() $$, '42501', null, 'anon cannot read transfers by RPC');
select throws_ok(
  $$ select public.settle_expenses('{}', 'c5280000-0000-4000-8000-0000000000a0') $$,
  '42501', null, 'anon cannot settle'
);
select throws_ok(
  format($$ select public.undo_expense_settlement(%L) $$, current_setting('test.s1')),
  '42501', null, 'anon cannot undo'
);

-- ===========================================================================
-- service_role writes the fixtures; the participants follow
-- ===========================================================================
reset role;
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';

select lives_ok(
  $$ insert into public.expenses (id, household_id, amount_cents, spent_on, category, paid_by_member_id,
                                  created_by_member_id)
     values ('c5280000-0000-4000-8000-0000000000e9', '22222222-2222-4222-8222-222222222222', 900, current_date,
             'home', 'b1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000001') $$,
  'service_role still writes fixtures in expenses'
);
select throws_ok(
  $$ insert into public.expenses (household_id, amount_cents, spent_on, category, paid_by_member_id,
                                  created_by_member_id)
     values ('22222222-2222-4222-8222-222222222222', 900, current_date, 'home',
             'b1000000-0000-4000-8000-000000000004', 'b1000000-0000-4000-8000-000000000001') $$,
  '22023', 'invalid payer', 'the trigger refuses a shared expense paid by an adult without an account, for every writer'
);
select throws_ok(
  $$ insert into public.expenses (household_id, amount_cents, spent_on, category, created_by_member_id)
     values ('22222222-2222-4222-8222-222222222222', 900, current_date, 'home', 'b1000000-0000-4000-8000-000000000001') $$,
  '22023', 'invalid payer', 'the trigger refuses a shared expense without payer'
);
select throws_ok(
  $$ select public.create_expense(100, current_date, null, 'groceries', 'a1000000-0000-4000-8000-000000000001',
                                  false, 'c5280000-0000-4000-8000-0000000000a1') $$,
  '42501', null, 'service_role does not execute the RPC of the page'
);

reset role;
select set_eq(
  $$ select member_id from private.expense_participants where expense_id = 'c5280000-0000-4000-8000-0000000000e9' $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid), ('b1000000-0000-4000-8000-000000000002'::uuid),
            ('b1000000-0000-4000-8000-000000000005'::uuid) $$,
  'an expense of a fixture is split among the three adults with an account of B by the trigger'
);
select throws_ok(
  $$ insert into public.expenses (household_id, amount_cents, spent_on, category, paid_by_member_id, is_private,
                                  created_by_member_id)
     values ('22222222-2222-4222-8222-222222222222', 900, current_date, 'home',
             'b1000000-0000-4000-8000-000000000004', true, 'b1000000-0000-4000-8000-000000000001') $$,
  '23514', null, 'the table itself refuses a «Solo io» expense paid by somebody else'
);
select throws_ok(
  $$ insert into public.expenses (household_id, amount_cents, spent_on, category, paid_by_member_id)
     values ('22222222-2222-4222-8222-222222222222', 900, current_date, 'home', 'a1000000-0000-4000-8000-000000000001') $$,
  '23503', null, 'the table itself refuses a payer of another household'
);

-- ===========================================================================
-- Errors without detail
-- ===========================================================================
alter table public.expenses add constraint expenses_forced check (amount_cents < 0) not valid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  pg_temp.error_of($$ select public.create_expense(777, pg_temp.today(), 'Segreto', 'other',
                                                   'a1000000-0000-4000-8000-000000000001', false,
                                                   'c5280000-0000-4000-8000-0000000000d1') $$),
  '{"state": "23514", "message": "new row for relation \"expenses\" violates check constraint \"expenses_forced\"", "detail": "", "hint": ""}'::jsonb,
  'a forced constraint: same code and message, no row in the detail'
);
reset role;
alter table public.expenses drop constraint expenses_forced;

-- ===========================================================================
-- A member that leaves; the household deleted
-- ===========================================================================
-- Open account of B before Paolo leaves: «Pizza e bibite» 12,00 € paid by Paolo, the fixture
-- 9,00 € paid by Zeno, and 30,00 € paid by Giulia, each split among Giulia, Paolo and Zeno
-- (17,00 € each).
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select set_config('test.b4', public.create_expense(
  3000, pg_temp.today(), 'Bollette', 'home', 'b1000000-0000-4000-8000-000000000001',
  false, 'c5280000-0000-4000-8000-0000000000b7')::text, true);
select results_eq(
  $$ select member_id, paid_cents, share_cents, balance_cents from public.get_expense_balance() $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, 3000::bigint, 1700::bigint, 1300::bigint),
            ('b1000000-0000-4000-8000-000000000002'::uuid, 1200::bigint, 1700::bigint, -500::bigint),
            ('b1000000-0000-4000-8000-000000000005'::uuid, 900::bigint, 1700::bigint, -800::bigint) $$,
  'before Paolo leaves: Paolo owes 5,00 €, Zeno 8,00 €, Giulia is owed 13,00 €'
);

-- Paolo (B) writes a «Solo io» expense and leaves.
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}';
select set_config('test.b3', public.create_expense(
  700, pg_temp.today(), null, 'other', 'b1000000-0000-4000-8000-000000000002',
  true, 'c5280000-0000-4000-8000-0000000000b4')::text, true);
reset role;

select throws_ok(
  format($$ update public.expenses set paid_by_member_id = null where id = %L $$, current_setting('test.b4')),
  '22023', 'invalid payer', 'the payer of a shared expense is emptied only when that adult leaves'
);

delete from public.household_members where id = 'b1000000-0000-4000-8000-000000000002';
select is_empty(
  format($$ select 1 from public.expenses where id = %L $$, current_setting('test.b3')),
  'the «Solo io» expense of the member that leaves is deleted with them'
);
select results_eq(
  format($$ select paid_by_member_id, created_by_member_id from public.expenses where id = %L $$, current_setting('test.b1')),
  $$ values (null::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid) $$,
  'the shared expense they paid stays for the household, without payer'
);
select results_eq(
  $$ select count(*)::integer, count(member_id)::integer, count(*) filter (where is_payer)::integer
     from private.expense_participants where party_id = 'b1000000-0000-4000-8000-000000000002' $$,
  $$ values (3, 0, 1) $$,
  'their three parts stay without their name, and so does the mark of the expense they paid (decision of 11/12)'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select member_id, paid_cents, share_cents, balance_cents from public.get_expense_balance() $$,
  $$ values ('b1000000-0000-4000-8000-000000000001'::uuid, 3000::bigint, 1700::bigint, 1300::bigint),
            ('b1000000-0000-4000-8000-000000000005'::uuid, 900::bigint, 1700::bigint, -800::bigint),
            (null::uuid, 1200::bigint, 1700::bigint, -500::bigint) $$,
  'what Paolo owes stays pending on a row without name: Giulia and Zeno keep exactly their numbers (nothing passes to who stays)'
);
select results_eq(
  $$ select from_member_id, to_member_id, amount_cents from public.get_expense_transfers() $$,
  $$ values ('b1000000-0000-4000-8000-000000000005'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 800::bigint),
            (null::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 500::bigint) $$,
  'Zeno still gives 8,00 € to Giulia; the 5,00 € of the adult who left stay pending'
);
select ok(pg_temp.account_consistent(), 'after Paolo left: balances and transfers are the same integers');

-- Giulia settles: the pending part of Paolo is saved as it is.
select set_config('test.s3', public.settle_expenses(
  array[current_setting('test.b1')::uuid, current_setting('test.b4')::uuid,
        'c5280000-0000-4000-8000-0000000000e9'::uuid],
  'c5280000-0000-4000-8000-0000000000b8')::text, true);
select set_eq(
  format($$ select from_member_id, to_member_id, amount_cents from public.expense_settlement_transfers
            where settlement_id = %L $$, current_setting('test.s3')),
  $$ values ('b1000000-0000-4000-8000-000000000005'::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 800::bigint),
            (null::uuid, 'b1000000-0000-4000-8000-000000000001'::uuid, 500::bigint) $$,
  'the settlement keeps the pending 5,00 € of the adult who left'
);
select is_empty($$ select * from public.get_expense_balance() $$, 'after the settlement B is even');
reset role;

-- Laura (A) is removed: the settlement of the past keeps its amount without her.
delete from public.household_members where id = 'a1000000-0000-4000-8000-000000000002';
select results_eq(
  format($$ select from_member_id, to_member_id, amount_cents from public.expense_settlement_transfers
            where settlement_id = %L $$, current_setting('test.s1')),
  $$ values (null::uuid, 'a1000000-0000-4000-8000-000000000001'::uuid, 1715::bigint) $$,
  'a transfer of the past keeps the amount without the adult who left'
);

delete from public.households where id = '22222222-2222-4222-8222-222222222222';
select is_empty(
  $$ select 1 from public.expenses where household_id = '22222222-2222-4222-8222-222222222222'
     union all select 1 from private.expense_participants where household_id = '22222222-2222-4222-8222-222222222222'
     union all select 1 from private.expense_requests where household_id = '22222222-2222-4222-8222-222222222222' $$,
  'the household deleted takes every expense, part and request with it'
);
select is(
  (select count(*)::integer from public.expenses where household_id = '11111111-1111-4111-8111-111111111111'),
  3,
  'the expenses of A are untouched'
);

select * from finish();
rollback;
