-- Issue #528 (DB-18 «Conti», plan #501; page B18 #379): the rules, the triggers and the RPC
-- of «Conti chiari».
--
-- Conventions (same as the other migrations, model DB-17):
-- - every function has `set search_path = ''` and fully qualified names;
-- - helpers and trigger functions live in the schema private (not exposed by the Data API,
--   not in the generated types); nobody executes them directly unless written in the grants
--   migration;
-- - the RPC that write are `security definer`: the app has no insert or update privilege on
--   the tables of DB-18. They never take the household from the app: always the caller's (an
--   adult with an account). Like every function of the owner that writes, they raise the
--   errors of class 23 again without detail (private.raise_without_detail(), #706);
-- - P0001 'use POST': an RPC that writes, called through the Data API with a method other than
--   POST (lesson of #112), before anything is read.
--
-- WHO SEES WHAT, IN ONE PLACE: private.expense_visible_to_member() (select and delete
-- policies of expenses, the RPC):
-- - the author: their expenses, «Solo io» included;
-- - the other adults with an account of the household: the shared expenses (not «Solo io»);
-- - nobody else (other households, anon, the helpers of DB-21, a link). Children have no
--   account (privacy skill), so «I conti li vedono solo gli adulti» (cc1-33) holds.
-- Settlements and their transfers: every adult with an account of the household.
--
-- THE ACCOUNT, IN ONE PLACE: private.expense_open_balances() and
-- private.expense_open_transfers() (get_expense_balance(), get_expense_transfers(),
-- settle_expenses()):
-- - the open account of a household is made of its shared expenses not yet settled; «Solo io»
--   expenses never enter it (cc1-31);
-- - a shared expense is split in equal parts among its participants: the adults of the
--   household (with or without an account) when it was written or made shared (trigger
--   expenses_sync_participants). With two adults this is «a metà» (risposta 62);
-- - for each adult: paid = the expenses they paid; share = the sum of their parts; balance =
--   paid - share, rounded to the cent at the end (half away from zero). An expense whose
--   payer left the household counts in no balance (nobody can be asked to pay it back);
-- - the transfers that make everybody even: who owes the most gives to who is owed the most,
--   in this order (ties by member id), until one side is even. With two adults: one transfer
--   («Laura deve 40,40 € a Marco») or none («Siete pari»).
--
-- «SEGNA COME SALDATO» (settle_expenses()): the page sends the ids of the open expenses it
-- showed; under the lock of the expenses of the household they must be exactly the open
-- expenses of now (otherwise FN022 and nothing is written: somebody added, changed or deleted
-- one meanwhile, the page reads again). The transfers are computed by the database and saved
-- as they are; the expenses are closed. «Il conto riparte da zero con la prossima spesa.»
-- «Annulla» (undo_expense_settlement()): only the last settlement of the household; its
-- expenses go back to the open account.
--
-- Errors (the page recognises them by code; the messages carry no name, text, amount or id):
-- - 42501: no signed-in user, the caller is not an adult with an account of a household, an
--   expense or a settlement of another household, not visible to the caller or that does not
--   exist (same answer); «Solo io» changed by somebody who is not the author;
-- - 22023: a value not valid (details in each function); an expense already settled; nothing
--   to settle; a settlement that is not the last one;
-- - FN022 'the expenses changed': the open expenses are no longer the ones the page showed
--   (reserved on #528).
--
-- Lock order (household_lock_order migration): the caller (row of household_members, `for key
-- share`), then the lock of the expenses of the household (`pg_advisory_xact_lock`, a key of
-- its own: hashtextextended('public.expenses:' || household_id, 0)), then the rows of the
-- expenses and of the settlements. A member that leaves locks its own row first (the delete),
-- then their «Solo io» expenses (trigger household_members_delete_expenses): the same order.
-- A direct delete of an expense («Elimina») locks only its row; settle_expenses() locks the
-- open rows before comparing them, so a delete is either before (FN022) or after (the row is
-- settled and the delete policy no longer matches it).
--
-- Decisions taken (modifiable by Francesco, written in the PR):
-- - amounts in euro cents, from 0,01 € to 100.000,00 € per expense; euro only (#379);
-- - «Quando» is a day from 1/1/2000 to today (Europe/Rome): no expense in the future;
-- - «Per che cosa» optional, up to 80 characters; «Categoria», «Chi ha pagato» and «Solo io»
--   required in the RPC (the table default of «Solo io» is off, as drawn);
-- - «Chi ha pagato» is any adult of the household, also without an account (cc1-29 shows the
--   faces of the adults); a «Solo io» expense is always paid by its author;
-- - any adult with an account who sees a shared expense changes and deletes it while it is
--   open; «Solo io» changes only by its author; a settled expense changes and is deleted only
--   after «Annulla» of its settlement;
-- - an adult that joins later takes no part of the expenses written before; an adult that
--   leaves (or is removed) leaves the open account: their parts are split among the others,
--   and the expenses they paid stay in the total but no longer in the account;
-- - «Segna come saldato» can be pressed by any adult with an account, also when the account
--   is already even (the expenses are closed with no transfer); «Annulla» only for the last
--   settlement, by any adult with an account, with no time limit.

-- ===========================================================================
-- 1. The rules
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Who sees an expense: the only rule (see the header). p_member_id is the member of the
-- caller (private.current_member_id()); null means nobody.
-- ---------------------------------------------------------------------------
create or replace function private.expense_visible_to_member(
  p_is_private boolean,
  p_created_by_member_id uuid,
  p_member_id uuid
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_member_id is not null
    and (p_is_private = false or p_created_by_member_id = p_member_id),
    false
  );
$$;

comment on function private.expense_visible_to_member(boolean, uuid, uuid) is
  'Who sees an expense (DB-18 #528): the only rule, used by the policies and the RPC.';

-- ---------------------------------------------------------------------------
-- The open account of a household: for each adult in it, what they paid and their share, in
-- cents, not rounded. Only the shared expenses not yet settled, with a payer and at least one
-- participant. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.expense_open_balances(p_household_id uuid)
returns table (member_id uuid, paid numeric, share numeric)
language sql
stable
set search_path = ''
as $$
  with open_expenses as (
    select e.id, e.amount_cents, e.paid_by_member_id
    from public.expenses e
    where e.household_id = p_household_id
      and e.settlement_id is null
      and not e.is_private
      and e.paid_by_member_id is not null
  ),
  parts as (
    select
      p.member_id,
      o.amount_cents::numeric / count(*) over (partition by p.expense_id) as part
    from private.expense_participants p
    join open_expenses o
      on o.id = p.expense_id
    where p.household_id = p_household_id
  ),
  shares as (
    select parts.member_id, sum(parts.part) as share
    from parts
    group by parts.member_id
  ),
  paid as (
    select o.paid_by_member_id as member_id, sum(o.amount_cents)::numeric as paid
    from open_expenses o
    where exists (
      select 1
      from private.expense_participants p
      where p.expense_id = o.id
    )
    group by o.paid_by_member_id
  )
  select
    coalesce(s.member_id, pd.member_id),
    coalesce(pd.paid, 0),
    coalesce(s.share, 0)
  from shares s
  full join paid pd
    on pd.member_id = s.member_id;
$$;

-- ---------------------------------------------------------------------------
-- The transfers that make the open account of a household even (see the header). Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.expense_open_transfers(p_household_id uuid)
returns table (from_member_id uuid, to_member_id uuid, amount_cents bigint)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_debtors uuid[];
  v_debts bigint[];
  v_creditors uuid[];
  v_credits bigint[];
  v_i integer := 1;
  v_j integer := 1;
  v_amount bigint;
begin
  select
    coalesce(array_agg(b.member_id order by b.balance, b.member_id) filter (where b.balance < 0), '{}'),
    coalesce(array_agg(-b.balance order by b.balance, b.member_id) filter (where b.balance < 0), '{}'),
    coalesce(array_agg(b.member_id order by b.balance desc, b.member_id) filter (where b.balance > 0), '{}'),
    coalesce(array_agg(b.balance order by b.balance desc, b.member_id) filter (where b.balance > 0), '{}')
  into v_debtors, v_debts, v_creditors, v_credits
  from (
    select ob.member_id, round(ob.paid - ob.share)::bigint as balance
    from private.expense_open_balances(p_household_id) ob
  ) b;

  while v_i <= cardinality(v_debtors) and v_j <= cardinality(v_creditors) loop
    v_amount := least(v_debts[v_i], v_credits[v_j]);
    if v_amount > 0 then
      from_member_id := v_debtors[v_i];
      to_member_id := v_creditors[v_j];
      amount_cents := v_amount;
      return next;
    end if;
    v_debts[v_i] := v_debts[v_i] - v_amount;
    v_credits[v_j] := v_credits[v_j] - v_amount;
    if v_debts[v_i] = 0 then
      v_i := v_i + 1;
    end if;
    if v_credits[v_j] = 0 then
      v_j := v_j + 1;
    end if;
  end loop;
end;
$$;

-- The text «Per che cosa» as stored: spaces collapsed and trimmed; null when empty. The
-- length is checked by the caller. Owner only.
create or replace function private.expense_description(p_description text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(regexp_replace(coalesce(p_description, ''), '\s+', ' ', 'g')), '');
$$;

-- True when p_member_id is an adult (with or without an account) of p_household_id. Owner
-- only.
create or replace function private.expense_member_is_adult(p_household_id uuid, p_member_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members m
    where m.id = p_member_id
      and m.household_id = p_household_id
      and m.kind = 'adult'
  );
$$;

-- ===========================================================================
-- 2. Triggers
-- ===========================================================================

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- The participants of a shared expense: written when the expense is written shared, or when a
-- «Solo io» expense becomes shared (the adults of the household at that moment); removed when
-- it becomes «Solo io». Works for every writer (the RPC, service_role in the fixtures).
-- Security definer: nobody else writes private.expense_participants.
-- ---------------------------------------------------------------------------
create or replace function private.expenses_sync_participants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_private then
    delete from private.expense_participants p
    where p.expense_id = new.id;
  else
    insert into private.expense_participants (household_id, expense_id, member_id)
    select new.household_id, new.id, m.id
    from public.household_members m
    where m.household_id = new.household_id
      and m.kind = 'adult'
    on conflict (expense_id, member_id) do nothing;
  end if;
  return null;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger expenses_sync_participants_insert
  after insert on public.expenses
  for each row
  when (not new.is_private)
  execute function private.expenses_sync_participants();

create trigger expenses_sync_participants_update
  after update of is_private on public.expenses
  for each row
  when (old.is_private is distinct from new.is_private)
  execute function private.expenses_sync_participants();

-- ---------------------------------------------------------------------------
-- A member leaves the household (or is removed, or deletes the account): their «Solo io»
-- expenses are deleted with them (nobody else could ever see them); their shared expenses
-- stay for the household (`set null` of the payer and of the author), their parts go away
-- with them (cascade). Security definer: those expenses are not visible to the caller (for
-- example an organiser removing an adult), and the cascade of an account can run as the auth
-- service.
-- ---------------------------------------------------------------------------
create or replace function private.household_members_delete_expenses()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.expenses e
  where e.created_by_member_id = old.id
    and e.is_private;
  return old;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

create trigger household_members_delete_expenses
  before delete on public.household_members
  for each row execute function private.household_members_delete_expenses();

-- ===========================================================================
-- 3. RPC of the pages
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- «Aggiungi la spesa» (cc1-29). Returns the id of the expense. The same p_client_request_id
-- again (a retry): the same id, before any other check, nothing written twice.
--
-- 42501: see the header.
-- 22023: p_client_request_id null; amount null or not between 1 and 10000000 cents; day null,
-- before 1/1/2000 or after today (Europe/Rome); «Per che cosa» longer than 80 characters;
-- category null; p_is_private null; the payer is not an adult of the household, or is not the
-- caller for a «Solo io» expense; the request id already used for a settlement.
-- ---------------------------------------------------------------------------
create or replace function public.create_expense(
  p_amount_cents integer,
  p_spent_on date,
  p_description text,
  p_category public.expense_category,
  p_paid_by_member_id uuid,
  p_is_private boolean,
  p_client_request_id uuid
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_description text;
  v_found boolean;
  v_expense_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function create_expense' using errcode = '42501';
  end if;

  -- The caller (step 2 of the lock order, `for key share` only).
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function create_expense' using errcode = '42501';
  end if;

  if p_client_request_id is null then
    raise exception 'a request id is required' using errcode = '22023';
  end if;

  -- One write at a time per household: the open account and the request ids.
  perform pg_advisory_xact_lock(hashtextextended('public.expenses:' || v_household_id::text, 0));

  -- The same request again: already written.
  select true, r.expense_id into v_found, v_expense_id
  from private.expense_requests r
  where r.member_id = v_member_id
    and r.client_request_id = p_client_request_id;

  if v_found then
    if v_expense_id is null then
      raise exception 'the request id is already used' using errcode = '22023';
    end if;
    return v_expense_id;
  end if;

  if p_amount_cents is null or p_amount_cents not between 1 and 10000000 then
    raise exception 'invalid amount' using errcode = '22023';
  end if;

  if p_spent_on is null
     or p_spent_on < date '2000-01-01'
     or p_spent_on > (now() at time zone 'Europe/Rome')::date then
    raise exception 'invalid day' using errcode = '22023';
  end if;

  v_description := private.expense_description(p_description);
  if char_length(v_description) > 80 then
    raise exception 'invalid description' using errcode = '22023';
  end if;

  if p_category is null then
    raise exception 'choose a category' using errcode = '22023';
  end if;

  if p_is_private is null then
    raise exception 'choose who sees it' using errcode = '22023';
  end if;

  if p_paid_by_member_id is null
     or not private.expense_member_is_adult(v_household_id, p_paid_by_member_id)
     or (p_is_private and p_paid_by_member_id <> v_member_id) then
    raise exception 'invalid payer' using errcode = '22023';
  end if;

  insert into public.expenses (
    household_id, amount_cents, spent_on, description, category, paid_by_member_id, is_private,
    created_by_member_id
  )
  values (
    v_household_id, p_amount_cents, p_spent_on, v_description, p_category, p_paid_by_member_id, p_is_private,
    v_member_id
  )
  returning id into v_expense_id;

  insert into private.expense_requests (household_id, member_id, client_request_id, expense_id)
  values (v_household_id, v_member_id, p_client_request_id, v_expense_id);

  return v_expense_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- The same sheet to change an open expense: saves the values as they are (the same call again
-- changes nothing more). Any adult with an account who sees the expense; «Solo io» changes
-- only by its author.
--
-- 42501: see the header; p_is_private different from the saved value and the caller is not
-- the author.
-- 22023: the expense is settled; the values as in create_expense(); for a shared expense, the
-- payer is not one of its participants (an adult who joined later), unless it becomes shared
-- now.
-- ---------------------------------------------------------------------------
create or replace function public.update_expense(
  p_expense_id uuid,
  p_amount_cents integer,
  p_spent_on date,
  p_description text,
  p_category public.expense_category,
  p_paid_by_member_id uuid,
  p_is_private boolean
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_expense public.expenses;
  v_description text;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function update_expense' using errcode = '42501';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function update_expense' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.expenses:' || v_household_id::text, 0));

  select e.* into v_expense
  from public.expenses e
  where e.id = p_expense_id
    and e.household_id = v_household_id
    and private.expense_visible_to_member(e.is_private, e.created_by_member_id, v_member_id)
  for update;

  if v_expense.id is null then
    raise exception 'permission denied for function update_expense' using errcode = '42501';
  end if;

  if v_expense.settlement_id is not null then
    raise exception 'the expense is settled' using errcode = '22023';
  end if;

  if p_amount_cents is null or p_amount_cents not between 1 and 10000000 then
    raise exception 'invalid amount' using errcode = '22023';
  end if;

  if p_spent_on is null
     or p_spent_on < date '2000-01-01'
     or p_spent_on > (now() at time zone 'Europe/Rome')::date then
    raise exception 'invalid day' using errcode = '22023';
  end if;

  v_description := private.expense_description(p_description);
  if char_length(v_description) > 80 then
    raise exception 'invalid description' using errcode = '22023';
  end if;

  if p_category is null then
    raise exception 'choose a category' using errcode = '22023';
  end if;

  if p_is_private is null then
    raise exception 'choose who sees it' using errcode = '22023';
  end if;

  if p_is_private <> v_expense.is_private
     and v_expense.created_by_member_id is distinct from v_member_id then
    raise exception 'permission denied for function update_expense' using errcode = '42501';
  end if;

  if p_paid_by_member_id is null
     or not private.expense_member_is_adult(v_household_id, p_paid_by_member_id)
     or (p_is_private and p_paid_by_member_id <> v_member_id)
     or (
       not p_is_private
       and not v_expense.is_private
       and not exists (
         select 1
         from private.expense_participants p
         where p.expense_id = v_expense.id
           and p.member_id = p_paid_by_member_id
       )
     ) then
    raise exception 'invalid payer' using errcode = '22023';
  end if;

  update public.expenses e
  set amount_cents = p_amount_cents,
      spent_on = p_spent_on,
      description = v_description,
      category = p_category,
      paid_by_member_id = p_paid_by_member_id,
      is_private = p_is_private
  where e.id = v_expense.id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Chi deve a chi · Come ci si arriva» (cc1-31): for each adult in the open account, what they
-- paid, their share and their balance (positive: they are owed; negative: they owe), in
-- cents. The total and «A testa» are read by the page from the rows. Read only.
-- 42501: see the header.
-- ---------------------------------------------------------------------------
create or replace function public.get_expense_balance()
returns table (member_id uuid, paid_cents bigint, share_cents bigint, balance_cents bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_household_id uuid;
begin
  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    raise exception 'permission denied for function get_expense_balance' using errcode = '42501';
  end if;

  return query
    select
      b.member_id,
      round(b.paid)::bigint,
      round(b.share)::bigint,
      round(b.paid - b.share)::bigint
    from private.expense_open_balances(v_household_id) b
    order by b.member_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- «Laura deve 40,40 € a Marco» (cc1-30, cc1-31): the transfers that make the open account
-- even; none when it is already even. Read only.
-- 42501: see the header.
-- ---------------------------------------------------------------------------
create or replace function public.get_expense_transfers()
returns table (from_member_id uuid, to_member_id uuid, amount_cents bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_household_id uuid;
begin
  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = (select auth.uid())
    and m.kind = 'adult';

  if v_household_id is null then
    raise exception 'permission denied for function get_expense_transfers' using errcode = '42501';
  end if;

  return query
    select t.from_member_id, t.to_member_id, t.amount_cents
    from private.expense_open_transfers(v_household_id) t;
end;
$$;

-- ---------------------------------------------------------------------------
-- «Segna come saldato» (cc1-31, cc1-32): closes the open account. p_expense_ids are the ids of
-- the open expenses the page showed (the shared expenses with settlement_id null). Returns the
-- id of the settlement. The same p_client_request_id again (a retry): the same id, before any
-- other check.
--
-- 42501: see the header.
-- 22023: p_client_request_id null; p_expense_ids null or with more than 10000 ids; nothing to
-- settle; the request id already used for an expense.
-- FN022: the open expenses are not exactly p_expense_ids (see the header).
-- ---------------------------------------------------------------------------
create or replace function public.settle_expenses(p_expense_ids uuid[], p_client_request_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_found boolean;
  v_settlement_id uuid;
  v_open uuid[];
  v_sent uuid[];
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function settle_expenses' using errcode = '42501';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function settle_expenses' using errcode = '42501';
  end if;

  if p_client_request_id is null then
    raise exception 'a request id is required' using errcode = '22023';
  end if;

  if p_expense_ids is null or cardinality(p_expense_ids) > 10000 then
    raise exception 'invalid list of expenses' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.expenses:' || v_household_id::text, 0));

  -- The same request again: already settled.
  select true, r.settlement_id into v_found, v_settlement_id
  from private.expense_requests r
  where r.member_id = v_member_id
    and r.client_request_id = p_client_request_id;

  if v_found then
    if v_settlement_id is null then
      raise exception 'the request id is already used' using errcode = '22023';
    end if;
    return v_settlement_id;
  end if;

  -- The open expenses, locked: nobody changes or deletes them until the end.
  perform 1
  from public.expenses e
  where e.household_id = v_household_id
    and e.settlement_id is null
    and not e.is_private
  order by e.id
  for update;

  select array_agg(e.id order by e.id) into v_open
  from public.expenses e
  where e.household_id = v_household_id
    and e.settlement_id is null
    and not e.is_private;

  select array_agg(distinct x order by x) into v_sent
  from unnest(p_expense_ids) x
  where x is not null;

  if v_open is null then
    if v_sent is null then
      raise exception 'nothing to settle' using errcode = '22023';
    end if;
    raise exception 'the expenses changed' using errcode = 'FN022';
  end if;

  if v_sent is distinct from v_open then
    raise exception 'the expenses changed' using errcode = 'FN022';
  end if;

  insert into public.expense_settlements (
    household_id, created_by_member_id, expense_count, total_cents, first_spent_on, last_spent_on
  )
  select v_household_id, v_member_id, count(*), sum(e.amount_cents), min(e.spent_on), max(e.spent_on)
  from public.expenses e
  where e.id = any (v_open)
  returning id into v_settlement_id;

  -- The transfers before closing the expenses (they are computed on the open account).
  insert into public.expense_settlement_transfers (
    household_id, settlement_id, from_member_id, to_member_id, amount_cents
  )
  select v_household_id, v_settlement_id, t.from_member_id, t.to_member_id, t.amount_cents
  from private.expense_open_transfers(v_household_id) t;

  update public.expenses e
  set settlement_id = v_settlement_id
  where e.id = any (v_open);

  insert into private.expense_requests (household_id, member_id, client_request_id, settlement_id)
  values (v_household_id, v_member_id, p_client_request_id, v_settlement_id);

  return v_settlement_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ---------------------------------------------------------------------------
-- «Annulla» after «Segnato come saldato» (cc1-32): deletes the last settlement of the
-- household; its expenses go back to the open account, its transfers go away.
--
-- 42501: see the header.
-- 22023: the settlement is not the last one of the household.
-- ---------------------------------------------------------------------------
create or replace function public.undo_expense_settlement(p_settlement_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_member_id uuid;
  v_household_id uuid;
  v_settlement public.expense_settlements;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'permission denied for function undo_expense_settlement' using errcode = '42501';
  end if;

  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult'
  for key share;

  if v_member_id is null then
    raise exception 'permission denied for function undo_expense_settlement' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.expenses:' || v_household_id::text, 0));

  select s.* into v_settlement
  from public.expense_settlements s
  where s.id = p_settlement_id
    and s.household_id = v_household_id
  for update;

  if v_settlement.id is null then
    raise exception 'permission denied for function undo_expense_settlement' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.expense_settlements s
    where s.household_id = v_household_id
      and (s.created_at, s.id) > (v_settlement.created_at, v_settlement.id)
  ) then
    raise exception 'only the last settlement can be undone' using errcode = '22023';
  end if;

  delete from public.expense_settlements s
  where s.id = v_settlement.id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
