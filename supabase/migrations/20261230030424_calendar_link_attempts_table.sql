-- Issue #1227 (richiesta-db of #36, spec 36-calendari-icloud.md §7 point 2): the attempts
-- to link an iCloud account, for the limit of «Collega iCloud» (#36 requirement point 3): at
-- most 5 attempts refused by Apple in the last 15 minutes per adult.
--
-- One row per attempt still counted. Only who (the adult and their household) and when:
-- no mail, no password, no provider, no text of any kind. The rows of an adult live at most
-- 15 minutes in the count, and at most about 30 minutes in the table: they are deleted by
-- public.begin_icloud_link_attempt() (the rows of that adult older than 15 minutes), by
-- public.end_icloud_link_attempt() (an attempt Apple did not answer, or every row of the
-- adult after a link that worked) and, every 15 minutes, by the pg_cron job of the
-- schedule_calendar_link_attempts_purge migration.
--
-- The rows belong to the place of the adult in the household: the composite foreign key
-- towards household_members (id, household_id, kind) deletes them when the adult leaves
-- the household, is removed, deletes the account, or the household is deleted, and no row
-- can ever point to a member of another household or to a child. member_kind is always
-- 'adult' and exists only for that key (as in calendar_accounts).
--
-- Access (grants migration): RLS enabled with no policy, and no privilege for anon and
-- authenticated: no session of any household reads, adds, moves or deletes an attempt
-- (#36 CA-17). The rows are written only by the two functions (security definer, owner
-- postgres), called by the server with the administrative key. service_role keeps the
-- default privileges of Supabase, as for the other tables of the linked calendars: the page
-- tests read and prepare the rows with the administrative client (#36 CA-12, CA-14, CA-26).
--
-- Stored personal data (privacy skill): none beyond the link to the adult and the instant
-- of the attempt, needed by the limit (security of the Apple credentials, #36 §9). Nothing
-- about children.

create table public.calendar_link_attempts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- The adult who tried to link an account.
  member_id uuid not null,
  -- Always 'adult': part of the composite foreign key.
  member_kind public.member_kind not null default 'adult',
  created_at timestamptz not null default now(),

  constraint calendar_link_attempts_member_fkey foreign key (member_id, household_id, member_kind)
    references public.household_members (id, household_id, kind) on delete cascade,
  constraint calendar_link_attempts_member_kind_adult check (member_kind = 'adult')
);

-- The count of the limit and its cleaning (the rows of one adult in the last 15 minutes).
-- Also the index of the composite foreign key (leading column member_id).
create index calendar_link_attempts_member_id_created_at_idx
  on public.calendar_link_attempts (member_id, created_at);
-- Foreign key towards households (cascade when the household is deleted).
create index calendar_link_attempts_household_id_idx
  on public.calendar_link_attempts (household_id);
-- The purge every 15 minutes (rows older than 15 minutes, of every adult).
create index calendar_link_attempts_created_at_idx
  on public.calendar_link_attempts (created_at);

-- No policy: every row is denied to the API roles that RLS applies to.
alter table public.calendar_link_attempts enable row level security;

-- The default privileges of the public schema would give the table to anon and
-- authenticated until the grants migration: revoked at once.
revoke all on table public.calendar_link_attempts from public, anon, authenticated;
