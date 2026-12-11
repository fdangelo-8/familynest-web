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
-- - a shared expense is split in equal parts among its participants: the adults WITH AN
--   ACCOUNT of the household when it was written or made shared (trigger
--   expenses_sync_participants; decision of Francesco of 11/12 on #528). Adults without an
--   account never take a part and never pay. With two adults this is «a metà» (risposta 62);
-- - an adult that leaves the household stays in the open account without a name (decision of
--   Francesco of 11/12 on #528: their unpaid parts stay pending, they do not pass to who
--   stays): their parts and the expenses they paid stay as they were (party_id and is_payer
--   of private.expense_participants), the account of who stays does not change. Their row
--   and their transfers carry member_id null until the account is settled;
-- - for each adult (also one who left), in whole cents (review of PR #770): paid = the
--   expenses they paid; share = the exact sum of their parts (a fraction), turned into cents
--   ONCE for the whole account by the largest remainder: everybody gets the cents below their
--   share, and the cents left (total paid - the sum of those) go one each to the adults with
--   the largest remainder (ties: the smaller party id, the member id of the adult). So the
--   shares add up exactly to the total paid, the balance = paid - share holds on every row,
--   and the balances add up to zero;
-- - the transfers that make everybody even, from the same integer balances: who owes the most
--   gives to who is owed the most, in this order (ties by party id), until one side is even.
--   Every transfer evens out at least one adult, so with n adults there are at most n-1
--   transfers (not always the fewest possible). With two adults: one transfer («Laura deve
--   40,40 € a Marco») or none («Siete pari»). get_expense_balance(), get_expense_transfers()
--   and the transfers saved by settle_expenses() all use these same numbers.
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
--   to settle; a settlement that is not the last one; a request id already used for the other
--   kind of request, or whose expense was deleted or whose settlement was undone (a late
--   retry writes nothing again: 'the request is no longer valid');
-- - FN022 'the expenses changed': the open expenses are no longer the ones the page showed
--   (reserved on #528).
--
-- Lock order (household_lock_order migration, review of PR #770), the same in every function
-- of DB-18 that writes:
--   1. the caller (row of household_members, `for key share`);
--   2. the lock of the expenses of the household (`pg_advisory_xact_lock`, a key of its own:
--      hashtextextended('public.expenses:' || household_id, 0));
--   3. the rows of all the adults of the household, `for key share`, in order of id
--      (private.expense_lock_adults()): the payers, the participants and the people of the
--      transfers, before any row of the DB-18 tables that points to them;
--   4. only then the rows of the expenses and of the settlements.
-- A member that leaves (or an account deleted) locks its own row first (the delete, strong),
-- then the rows of the expenses that point to it (their «Solo io» deleted by the trigger
-- household_members_delete_expenses, the others `set null`): member before expense, as in
-- step 3 before step 4, so the two never wait for each other in a cycle. A function at step
-- 3 simply waits for the member to be gone and then reads what is left.
-- A direct delete of an expense («Elimina») locks only its row; settle_expenses() locks the
-- open rows before comparing them, so a delete is either before (FN022) or after (the row is
-- settled and the delete policy no longer matches it).
--
-- Decisions taken (modifiable by Francesco, written in the PR):
-- - amounts in euro cents, from 0,01 € to 100.000,00 € per expense; euro only (#379);
-- - «Quando» is a day from 1/1/2000 to today (Europe/Rome): no expense in the future;
-- - «Per che cosa» optional, up to 80 characters; «Categoria», «Chi ha pagato» and «Solo io»
--   required in the RPC (the table default of «Solo io» is off, as drawn);
-- - «Chi ha pagato» is an adult with an account of the household (consequence of the decision
--   of Francesco of 11/12: who pays is one of the adults the expense is split among); a «Solo
--   io» expense is always paid by its author;
-- - any adult with an account who sees a shared expense changes and deletes it while it is
--   open; «Solo io» changes only by its author; a settled expense changes and is deleted only
--   after «Annulla» of its settlement;
-- - an adult that joins later (or gets an account later) takes no part of the expenses
--   written before; an adult that leaves (or is removed, or deletes the account) stays in the
--   open account without a name: what they owe and what they are owed stays pending until
--   «Segna come saldato» (decision of Francesco of 11/12 on #528);
-- - «Segna come saldato» can be pressed by any adult with an account, also when the account
--   is already even (the expenses are closed with no transfer); «Annulla» only for the last
--   settlement, by any adult with an account, with no time limit;
-- - the cents that do not divide evenly (20,00 € in three) go one each to the adults with the
--   largest remainder, ties to the smaller member id: the shares always add up to the total,
--   and each share differs from the exact one by less than one cent.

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
-- The open account of a household: for each adult in it (also one who left), what they paid
-- and their share, in whole cents (see the header: one allocation by the largest remainder,
-- so that the shares add up exactly to what was paid). Only the shared expenses not yet
-- settled, with their payer among the participants (is_payer).
-- party_id tells the adults apart (also two adults who left); member_id is null for an adult
-- who left. party_id never leaves the private functions.
-- Exact arithmetic: every part amount/n is scaled by D, the least common multiple of the
-- numbers of participants of the open expenses, so that every scaled part is an integer; no
-- division is ever rounded before the allocation. Owner only.
-- ---------------------------------------------------------------------------
create or replace function private.expense_open_balances(p_household_id uuid)
returns table (party_id uuid, member_id uuid, paid_cents bigint, share_cents bigint)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_denominator numeric := 1;
  v_count numeric;
begin
  for v_count in
    select distinct count(*)::numeric
    from private.expense_participants p
    join public.expenses e
      on e.id = p.expense_id
    where e.household_id = p_household_id
      and e.settlement_id is null
      and not e.is_private
      and exists (
        select 1 from private.expense_participants q where q.expense_id = e.id and q.is_payer
      )
    group by p.expense_id
  loop
    v_denominator := lcm(v_denominator, v_count);
  end loop;

  return query
    with open_expenses as (
      select e.id, e.amount_cents, q.party_id as payer
      from public.expenses e
      join private.expense_participants q
        on q.expense_id = e.id
       and q.is_payer
      where e.household_id = p_household_id
        and e.settlement_id is null
        and not e.is_private
    ),
    counts as (
      select p.expense_id, count(*)::numeric as n
      from private.expense_participants p
      join open_expenses o
        on o.id = p.expense_id
      group by p.expense_id
    ),
    scaled_shares as (
      select p.party_id as pid, sum(o.amount_cents * (v_denominator / c.n)) as scaled
      from private.expense_participants p
      join open_expenses o
        on o.id = p.expense_id
      join counts c
        on c.expense_id = p.expense_id
      group by p.party_id
    ),
    paid as (
      select o.payer as pid, sum(o.amount_cents)::bigint as paid
      from open_expenses o
      group by o.payer
    ),
    people as (
      select
        coalesce(s.pid, pd.pid) as pid,
        coalesce(pd.paid, 0)::bigint as paid,
        coalesce(s.scaled, 0) as scaled
      from scaled_shares s
      full join paid pd
        on pd.pid = s.pid
    ),
    floored as (
      select
        pe.pid,
        pe.paid,
        floor(pe.scaled / v_denominator)::bigint as share_floor,
        mod(pe.scaled, v_denominator) as remainder
      from people pe
    ),
    ranked as (
      select
        f.pid,
        f.paid,
        f.share_floor,
        row_number() over (order by f.remainder desc, f.pid) as position,
        (select sum(x.paid) from floored x) - (select sum(x.share_floor) from floored x) as extra
      from floored f
    )
    select
      r.pid,
      -- Null when the adult left the household.
      (select m.id from public.household_members m where m.id = r.pid and m.household_id = p_household_id),
      r.paid,
      r.share_floor + case when r.position <= r.extra then 1 else 0 end
    from ranked r;
end;
$$;

-- ---------------------------------------------------------------------------
-- The transfers that make the open account of a household even (see the header). An adult who
-- left gives or receives with member_id null. Owner only.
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
  -- Ordered by balance, ties by party id; the arrays carry the member id (null if left), so
  -- that cardinality() counts the adults who left too.
  select
    coalesce(array_agg(b.member_id order by b.balance, b.party_id) filter (where b.balance < 0), '{}'),
    coalesce(array_agg(-b.balance order by b.balance, b.party_id) filter (where b.balance < 0), '{}'),
    coalesce(array_agg(b.member_id order by b.balance desc, b.party_id) filter (where b.balance > 0), '{}'),
    coalesce(array_agg(b.balance order by b.balance desc, b.party_id) filter (where b.balance > 0), '{}')
  into v_debtors, v_debts, v_creditors, v_credits
  from (
    select ob.party_id, ob.member_id, ob.paid_cents - ob.share_cents as balance
    from private.expense_open_balances(p_household_id) ob
  ) b;

  while v_i <= cardinality(v_debts) and v_j <= cardinality(v_credits) loop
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

-- True when p_member_id is an adult with an account of p_household_id: who may pay and take
-- a part (decision of Francesco of 11/12 on #528). Owner only.
create or replace function private.expense_member_has_account(p_household_id uuid, p_member_id uuid)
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
      and m.user_id is not null
  );
$$;

-- Step 3 of the lock order (see the header): the rows of all the adults of the household, `for
-- key share`, in order of id. Called after the lock of the expenses of the household and
-- before any row of expenses or settlements. Owner only.
create or replace function private.expense_lock_adults(p_household_id uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  perform 1
  from public.household_members m
  where m.household_id = p_household_id
    and m.kind = 'adult'
  order by m.id
  for key share;
end;
$$;

-- ===========================================================================
-- 2. Triggers
-- ===========================================================================

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- The participants of a shared expense and its payer:
-- - written when the expense is written shared, or when a «Solo io» expense becomes shared:
--   the adults WITH AN ACCOUNT of the household at that moment (decision of Francesco of
--   11/12 on #528), the payer marked (is_payer);
-- - removed when it becomes «Solo io»;
-- - when «Chi ha pagato» changes, the mark moves to the new payer;
-- - when the payer leaves the household (`set null` of paid_by_member_id by the foreign key),
--   nothing changes: what they are owed stays pending.
-- The payer of a shared expense must be one of its participants still in the household
-- (22023 'invalid payer'): an adult without an account, a child, an adult who joined later,
-- no payer. Works for every writer (the RPC, service_role in the fixtures).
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
    return null;
  end if;

  if tg_op = 'INSERT' or old.is_private then
    insert into private.expense_participants (household_id, expense_id, member_id, party_id, is_payer)
    select new.household_id, new.id, m.id, m.id, coalesce(m.id = new.paid_by_member_id, false)
    from public.household_members m
    where m.household_id = new.household_id
      and m.kind = 'adult'
      and m.user_id is not null
    on conflict (expense_id, party_id) do nothing;
  elsif new.paid_by_member_id is null then
    -- The payer left the household (the foreign key, after their row is gone): their mark
    -- stays, what they are owed stays pending. A payer emptied while still in the household
    -- (a direct write of service_role) is refused.
    if exists (
      select 1
      from public.household_members m
      where m.id = old.paid_by_member_id
    ) then
      raise exception 'invalid payer' using errcode = '22023';
    end if;
    return null;
  else
    -- Two statements: the unique index of the payer is checked row by row.
    update private.expense_participants p
    set is_payer = false
    where p.expense_id = new.id
      and p.is_payer;
    update private.expense_participants p
    set is_payer = true
    where p.expense_id = new.id
      and p.member_id = new.paid_by_member_id;
  end if;

  if not exists (
    select 1
    from private.expense_participants p
    where p.expense_id = new.id
      and p.is_payer
      and p.member_id is not null
      and p.member_id = new.paid_by_member_id
  ) then
    raise exception 'invalid payer' using errcode = '22023';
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
  after update of is_private, paid_by_member_id on public.expenses
  for each row
  when (
    old.is_private is distinct from new.is_private
    or (not new.is_private and old.paid_by_member_id is distinct from new.paid_by_member_id)
  )
  execute function private.expenses_sync_participants();

-- ---------------------------------------------------------------------------
-- A member leaves the household (or is removed, or deletes the account): their «Solo io»
-- expenses are deleted with them (nobody else could ever see them); their shared expenses
-- stay for the household (`set null` of the payer and of the author), their parts stay in
-- the open account without their name (`set null` of member_id; decision of Francesco of
-- 11/12 on #528: what they owe stays pending and does not pass to who stays).
-- Security definer: those expenses are not visible to the caller (for example an organiser
-- removing an adult), and the cascade of an account can run as the auth service.
-- ---------------------------------------------------------------------------
create or replace function private.household_members_delete_expenses()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The whole household is being deleted: its cascade removes every expense and request.
  if not exists (select 1 from public.households h where h.id = old.household_id) then
    return old;
  end if;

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
-- category null; p_is_private null; the payer is not an adult with an account of the household
-- (an adult without an account never pays), or is not the caller for a «Solo io» expense; the
-- request id already used for a settlement; the request id
-- of an expense deleted since (a late retry: 'the request is no longer valid').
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
  v_target text;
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
  perform private.expense_lock_adults(v_household_id);

  -- The same request again: already written.
  select r.target, r.expense_id into v_target, v_expense_id
  from private.expense_requests r
  where r.member_id = v_member_id
    and r.client_request_id = p_client_request_id;

  if v_target is not null then
    if v_target <> 'expense' then
      raise exception 'the request id is already used' using errcode = '22023';
    end if;
    -- The expense was deleted after it was written: a late retry does not write it again.
    if v_expense_id is null then
      raise exception 'the request is no longer valid' using errcode = '22023';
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
     or not private.expense_member_has_account(v_household_id, p_paid_by_member_id)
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

  insert into private.expense_requests (household_id, member_id, client_request_id, target, expense_id)
  values (v_household_id, v_member_id, p_client_request_id, 'expense', v_expense_id);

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
-- payer is not one of its participants still in the household (an adult who joined later or
-- got an account later), unless it becomes shared now. An expense whose payer left needs a
-- new payer to be changed: the mark moves to them and what the adult who left was owed for it
-- goes away with the change.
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
  perform private.expense_lock_adults(v_household_id);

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
     or not private.expense_member_has_account(v_household_id, p_paid_by_member_id)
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
-- paid, their share and their balance (positive: they are owed; negative: they owe), in whole
-- cents: on every row balance_cents = paid_cents - share_cents, and the balances add up to
-- zero (the same numbers as get_expense_transfers()). The total of the account and «A testa»
-- are read by the page from the rows. member_id is null on the row of an adult who left the
-- household («un adulto uscito dal Nest»): one row for each of them, after the others. Read
-- only.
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
      b.paid_cents,
      b.share_cents,
      b.paid_cents - b.share_cents
    from private.expense_open_balances(v_household_id) b
    order by b.member_id nulls last, b.party_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- «Laura deve 40,40 € a Marco» (cc1-30, cc1-31): the transfers that make the open account
-- even; none when it is already even. from_member_id or to_member_id is null for an adult who
-- left the household (what they owe or are owed stays pending). Read only.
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
-- settle; the request id already used for an expense; the request id of a settlement undone
-- since (a late retry: 'the request is no longer valid').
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
  v_target text;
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
  -- Step 3 of the lock order: the adults (payers, participants, people of the transfers)
  -- before the rows of the expenses, as when an adult is removed (review of PR #770).
  perform private.expense_lock_adults(v_household_id);

  -- The same request again: already settled.
  select r.target, r.settlement_id into v_target, v_settlement_id
  from private.expense_requests r
  where r.member_id = v_member_id
    and r.client_request_id = p_client_request_id;

  if v_target is not null then
    if v_target <> 'settlement' then
      raise exception 'the request id is already used' using errcode = '22023';
    end if;
    -- The settlement was undone after it was made: a late retry does not settle again.
    if v_settlement_id is null then
      raise exception 'the request is no longer valid' using errcode = '22023';
    end if;
    return v_settlement_id;
  end if;

  -- The open expenses, locked (step 4): nobody changes or deletes them until the end.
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

  insert into private.expense_requests (household_id, member_id, client_request_id, target, settlement_id)
  values (v_household_id, v_member_id, p_client_request_id, 'settlement', v_settlement_id);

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
  perform private.expense_lock_adults(v_household_id);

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
