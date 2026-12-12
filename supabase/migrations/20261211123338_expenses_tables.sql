-- Issue #528 (DB-18 «Conti», plan #501; page B18 #379): the tables of «Conti chiari».
--
-- - expense_settlements: one «Segna come saldato» (cc1-31, cc1-32): when, who pressed it, how
--   many expenses it closed, their total and their first and last day (the page writes
--   «Novembre, prima parte» from them). The expenses it closed point to it.
-- - expenses: one expense of the household (cc1-29): «Quanto» in euro cents, «Quando», «Per che
--   cosa» (optional), «Categoria», «Chi ha pagato», «Solo io», who wrote it, and the settlement
--   that closed it (null while it is still in the open account).
-- - expense_settlement_transfers: «Laura ha dato 40,40 € a Marco» (cc1-32, «Già saldati»): the
--   transfers computed by the database when the settlement was made, kept as they were.
-- - private.expense_participants: among whom a shared expense is split («si dividono a metà»,
--   cc1-31) and which of them paid it: the adults WITH AN ACCOUNT of the household when the
--   expense was shared (decision of Francesco of 11/12, #528), written only by a trigger. A
--   later adult (or an adult who gets an account later) does not take a share of the
--   expenses written before. A part stays when its adult leaves the household (decision of
--   Francesco of 11/12, #528: the unpaid parts stay pending, they do not pass to who stays):
--   member_id becomes null, party_id keeps telling the parts of that adult apart.
-- - private.expense_requests: the p_client_request_id of the expenses written and of the
--   settlements already made (a random uuid of the app, not personal data), so that the same
--   request sent again writes nothing twice (DATABASE.md, «Retry idempotenti»). The row stays
--   when its expense is deleted or its settlement undone (`set null`, review of PR #770): a
--   late retry then gets an error instead of writing the expense or the settlement again. It
--   goes away with the member and with the household.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants are
-- in the expenses_policies_and_grants migration: until then RLS denies every row to the API
-- roles, and the privileges given by default to anon and authenticated are revoked below
-- (service_role keeps them on the tables of public, for the fixtures of the tests).
--
-- Same-household rule without triggers: every reference goes through a composite foreign key
-- that includes household_id. No composite primary key (LEZIONI, PostgREST).
--
-- Deletions (no soft delete): household deleted → every row (`on delete cascade`). Member that
-- leaves (also an adult without account removed, or an account deleted): their «Solo io»
-- expenses are deleted with them (trigger, next migration); their shared expenses stay for the
-- household with «Chi ha pagato» and the author empty (`set null`); their parts stay in the
-- open account without their name (`set null` of member_id, party_id stays), so what they
-- owe and what they are owed stays pending and nothing passes to who stays; the transfers of
-- the past keep the amount without them (`set null`).
-- Settlement undone (undo_expense_settlement()): its expenses go back to the open account
-- (`set null`), its transfers go away (cascade).
--
-- Stored personal data (privacy skill): amounts, days, a short text written by the adults,
-- a category without health, references to adults already in the household. No bank, no
-- account number, no receipt. The text is never written to logs, errors, notifications or
-- URLs.

-- ---------------------------------------------------------------------------
-- expense_settlements
-- ---------------------------------------------------------------------------
create table public.expense_settlements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- The adult with an account who pressed «Segna come saldato». Null if they left.
  created_by_member_id uuid,
  -- The expenses it closed: how many, their total in cents, their first and last day.
  expense_count integer not null,
  total_cents bigint not null,
  first_spent_on date not null,
  last_spent_on date not null,
  -- «saldato oggi», «saldato il 2 novembre».
  created_at timestamptz not null default now(),

  constraint expense_settlements_id_household_key unique (id, household_id),
  constraint expense_settlements_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),
  constraint expense_settlements_expense_count_positive check (expense_count >= 1),
  constraint expense_settlements_total_cents_positive check (total_cents >= 1),
  constraint expense_settlements_days_ordered check (first_spent_on <= last_spent_on)
);

-- Foreign key towards households (cascade), RLS policies, «Già saldati» and the last one.
create index expense_settlements_household_id_idx on public.expense_settlements (household_id, created_at);
-- Foreign key towards household_members (set null).
create index expense_settlements_created_by_member_id_idx
  on public.expense_settlements (created_by_member_id) where created_by_member_id is not null;

alter table public.expense_settlements enable row level security;

revoke all on table public.expense_settlements from anon, authenticated;

-- ---------------------------------------------------------------------------
-- expenses
-- ---------------------------------------------------------------------------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- «Quanto», in euro cents: from 0,01 € to 100.000,00 €. Euro only (#379).
  amount_cents integer not null,
  -- «Quando»: a day, not an instant.
  spent_on date not null,
  -- «Per che cosa», optional («bastano l'importo e chi ha pagato», cc1-33).
  description text,
  -- «Categoria».
  category public.expense_category not null,
  -- «Chi ha pagato»: an adult with an account of the household (one of the participants of a
  -- shared expense). Null only when that adult left: for a shared expense the payer stays in
  -- private.expense_participants (is_payer).
  paid_by_member_id uuid,
  -- «Solo io»: only the author sees it and it never enters the account (cc1-29, risposta 61).
  is_private boolean not null default false,
  -- The adult with an account who wrote it, set by the database. Null only for a shared
  -- expense whose author left the household.
  created_by_member_id uuid,
  -- The settlement that closed it; null while it is in the open account.
  settlement_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint expenses_id_household_key unique (id, household_id),
  constraint expenses_paid_by_fkey foreign key (paid_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (paid_by_member_id),
  constraint expenses_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),
  constraint expenses_settlement_fkey foreign key (settlement_id, household_id)
    references public.expense_settlements (id, household_id) on delete set null (settlement_id),
  constraint expenses_amount_cents_range check (amount_cents between 1 and 10000000),
  constraint expenses_spent_on_min check (spent_on >= date '2000-01-01'),
  -- Stored normalised (spaces collapsed and trimmed), never empty: no text is null.
  constraint expenses_description_normalized check (description = btrim(regexp_replace(description, '\s+', ' ', 'g'))),
  constraint expenses_description_length check (char_length(description) between 1 and 80),
  -- A «Solo io» expense is paid by its author and never settled. The nulls are only the
  -- instant of a household being deleted, when the cascade can empty one of the two columns
  -- before it removes the row (a member that leaves takes their «Solo io» expenses with them,
  -- trigger household_members_delete_expenses).
  constraint expenses_private_paid_by_author check (
    not is_private
    or paid_by_member_id is null
    or created_by_member_id is null
    or paid_by_member_id = created_by_member_id
  ),
  constraint expenses_private_not_settled check (not is_private or settlement_id is null)
);

-- Foreign key towards households (cascade), RLS policies, the month («Novembre, fino a oggi»).
create index expenses_household_id_idx on public.expenses (household_id, spent_on);
-- The open account of a household: the shared expenses not yet settled.
create index expenses_open_idx on public.expenses (household_id) where settlement_id is null and not is_private;
-- Foreign keys towards household_members (set null) and the member that leaves.
create index expenses_paid_by_member_id_idx
  on public.expenses (paid_by_member_id) where paid_by_member_id is not null;
create index expenses_created_by_member_id_idx
  on public.expenses (created_by_member_id) where created_by_member_id is not null;
-- Foreign key towards expense_settlements (set null).
create index expenses_settlement_id_idx on public.expenses (settlement_id) where settlement_id is not null;

alter table public.expenses enable row level security;

revoke all on table public.expenses from anon, authenticated;

-- ---------------------------------------------------------------------------
-- expense_settlement_transfers
-- ---------------------------------------------------------------------------
create table public.expense_settlement_transfers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  settlement_id uuid not null,
  -- «Laura ha dato … a Marco»: who gave and who received. Null if that adult left.
  from_member_id uuid,
  to_member_id uuid,
  amount_cents bigint not null,
  created_at timestamptz not null default now(),

  constraint expense_settlement_transfers_settlement_fkey foreign key (settlement_id, household_id)
    references public.expense_settlements (id, household_id) on delete cascade,
  constraint expense_settlement_transfers_from_fkey foreign key (from_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (from_member_id),
  constraint expense_settlement_transfers_to_fkey foreign key (to_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (to_member_id),
  constraint expense_settlement_transfers_amount_positive check (amount_cents >= 1),
  constraint expense_settlement_transfers_two_people check (from_member_id <> to_member_id)
);

create index expense_settlement_transfers_household_id_idx on public.expense_settlement_transfers (household_id);
create index expense_settlement_transfers_settlement_id_idx on public.expense_settlement_transfers (settlement_id);
create index expense_settlement_transfers_from_member_id_idx
  on public.expense_settlement_transfers (from_member_id) where from_member_id is not null;
create index expense_settlement_transfers_to_member_id_idx
  on public.expense_settlement_transfers (to_member_id) where to_member_id is not null;

alter table public.expense_settlement_transfers enable row level security;

revoke all on table public.expense_settlement_transfers from anon, authenticated;

-- ---------------------------------------------------------------------------
-- private.expense_participants: among whom a shared expense is split
-- ---------------------------------------------------------------------------
-- In the private schema, with row level security on and no policy, and no privilege for any
-- API role: only the trigger of expenses writes it, only the functions of DB-18 read it.
create table private.expense_participants (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  expense_id uuid not null,
  -- The adult with an account; null once they left the household (their part stays pending).
  member_id uuid,
  -- The id of that adult when the part was written. It stays when they leave, so that the
  -- parts of two adults who left are never merged. No foreign key: the member may be gone.
  -- Never returned by any function.
  party_id uuid not null,
  -- The participant who paid the expense («Chi ha pagato»): exactly one per shared expense
  -- (trigger expenses_sync_participants). It stays when that adult leaves, so what they are
  -- owed stays pending too.
  is_payer boolean not null default false,
  created_at timestamptz not null default now(),

  constraint expense_participants_expense_fkey foreign key (expense_id, household_id)
    references public.expenses (id, household_id) on delete cascade,
  constraint expense_participants_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete set null (member_id),
  constraint expense_participants_member_is_party check (member_id is null or member_id = party_id),
  -- Also the index of the foreign key towards the expense (leading column).
  constraint expense_participants_expense_party_key unique (expense_id, party_id)
);

create index expense_participants_household_id_idx on private.expense_participants (household_id);
create index expense_participants_member_id_idx
  on private.expense_participants (member_id) where member_id is not null;
-- At most one payer per expense.
create unique index expense_participants_one_payer_idx
  on private.expense_participants (expense_id) where is_payer;

alter table private.expense_participants enable row level security;

revoke all on table private.expense_participants from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- private.expense_requests: the expenses and settlements already written (idempotency)
-- ---------------------------------------------------------------------------
create table private.expense_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  client_request_id uuid not null,
  -- What the request wrote: 'expense' (create_expense()) or 'settlement' (settle_expenses()).
  target text not null,
  -- The row it wrote; null once that expense is deleted or that settlement undone.
  expense_id uuid,
  settlement_id uuid,
  created_at timestamptz not null default now(),

  constraint expense_requests_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  constraint expense_requests_expense_fkey foreign key (expense_id, household_id)
    references public.expenses (id, household_id) on delete set null (expense_id),
  constraint expense_requests_settlement_fkey foreign key (settlement_id, household_id)
    references public.expense_settlements (id, household_id) on delete set null (settlement_id),
  constraint expense_requests_target_valid check (
    (target = 'expense' and settlement_id is null)
    or (target = 'settlement' and expense_id is null)
  ),
  -- Also the index of the foreign key towards the member (leading column).
  constraint expense_requests_member_request_key unique (member_id, client_request_id)
);

create index expense_requests_household_id_idx on private.expense_requests (household_id);
create index expense_requests_expense_id_idx on private.expense_requests (expense_id) where expense_id is not null;
create index expense_requests_settlement_id_idx on private.expense_requests (settlement_id) where settlement_id is not null;

alter table private.expense_requests enable row level security;

revoke all on table private.expense_requests from public, anon, authenticated, service_role;
