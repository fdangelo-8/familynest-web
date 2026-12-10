-- Issue #520 (DB-10 «Calendario scolastico e settimana tipo», plan #501, R2, R4, R5, R9,
-- R10): the tables of the school calendar and of the typical week.
--
-- - school_calendar_years, school_calendar_periods: the calendars of the regions. Official
--   rows (household_id null) are ours, the same for everybody, written only by a migration
--   with the source (a PR `db/*` per school year, with a human check: DB-10 creates only the
--   structure, no data). Manual rows (household_id set) are written by a household
--   («Scrivo io le date», cc1-11) only while there is no official calendar.
-- - child_school_day_times: «Un giorno ha un orario diverso» (cc1-10, mn1-27).
-- - school_closures, school_closure_members: «Scuola chiusa» (cc1-09).
-- - school_rides: «Scuola: Li porta / Li riprende» (mn1-28), one plan per household.
-- - typical_week_runs: «Metti in calendario» (mn1-29), once per household and school year.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants
-- are in the school_calendar_policies_and_grants migration: until then RLS denies every row
-- to the API roles, and the privileges given by default are revoked below. The app never
-- writes these tables directly (functions migration), except «Elimina» of a closure.
--
-- Same-household rule without triggers: every reference to a member goes through a
-- composite foreign key that includes household_id (with the kind of the member when only
-- children are allowed). No composite primary key with references to both households and
-- household_members (LEZIONI, PostgREST): every table has its own id and a unique key.
--
-- Deletions: household deleted → every row of the household (`on delete cascade`); the
-- official rows have no household and stay. Child removed → his day times and his rows in
-- the closures (cascade; a closure left without children is deleted by a trigger). Adult
-- removed or account deleted → the rides, the closures and the runs stay without him
-- (`on delete set null`). No soft delete.
--
-- Stored personal data (privacy skill, issue #520): the region of a child (one of 21, in
-- child_profiles), school hours and who takes the children to school: where the children
-- are, so only for the adults of the household. The reason of a closure is a short free text
-- (1 … 60 characters), never written to logs, errors, notifications or URLs. No address, no
-- name of the school, no coordinates, no health data.

-- ---------------------------------------------------------------------------
-- school_calendar_years: one school year of a region (2026 = «2026/27»)
-- ---------------------------------------------------------------------------
create table public.school_calendar_years (
  id uuid primary key default gen_random_uuid(),
  -- null = official (ours, same for every household); set = manual of that household.
  household_id uuid references public.households (id) on delete cascade,
  region public.school_region not null,
  -- The year the school year starts in: 2026 = «2026/27».
  school_year smallint not null,
  -- First and last day of lessons (Europe/Rome), inside the school year (1 September of
  -- school_year … 31 August of the year after).
  starts_on date not null,
  ends_on date not null,
  -- Where the official dates come from (the decree of the region). Never for a manual year.
  source_url text,
  created_at timestamptz not null default now(),

  constraint school_calendar_years_school_year_range check (school_year between 2020 and 2100),
  constraint school_calendar_years_order check (starts_on < ends_on),
  constraint school_calendar_years_inside_school_year check (
    starts_on >= make_date(school_year, 9, 1)
    and ends_on <= make_date(school_year + 1, 8, 31)
  ),
  constraint school_calendar_years_source check ((household_id is null) = (source_url is not null)),
  constraint school_calendar_years_source_url_valid check (
    source_url is null
    or (source_url ~ '^https://[^\s]+$' and char_length(source_url) <= 500)
  ),
  -- At most one manual year per household, region and school year (nulls are distinct: the
  -- official years have their own partial unique index below).
  constraint school_calendar_years_manual_key unique (household_id, region, school_year)
);

-- At most one official year per region and school year.
create unique index school_calendar_years_official_key
  on public.school_calendar_years (region, school_year)
  where household_id is null;

alter table public.school_calendar_years enable row level security;

revoke all on table public.school_calendar_years from anon, authenticated;

-- ---------------------------------------------------------------------------
-- school_calendar_periods: the days without lessons of a year («Vacanze di Natale»), also
-- the national holidays on days of lessons
-- ---------------------------------------------------------------------------
create table public.school_calendar_periods (
  id uuid primary key default gen_random_uuid(),
  year_id uuid not null references public.school_calendar_years (id) on delete cascade,
  -- Copied from the year by a trigger (for the RLS): null for the official periods.
  household_id uuid references public.households (id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),

  -- Stored normalised as contacts.name.
  constraint school_calendar_periods_name_normalized check (name = btrim(regexp_replace(name, '\s+', ' ', 'g'))),
  constraint school_calendar_periods_name_length check (char_length(name) between 1 and 60),
  constraint school_calendar_periods_order check (starts_on <= ends_on)
);

-- Foreign key towards the year (cascade) and the periods of a year.
create index school_calendar_periods_year_id_idx on public.school_calendar_periods (year_id, starts_on);
-- Foreign key towards households and RLS policies.
create index school_calendar_periods_household_id_idx on public.school_calendar_periods (household_id);

alter table public.school_calendar_periods enable row level security;

revoke all on table public.school_calendar_periods from anon, authenticated;

-- ---------------------------------------------------------------------------
-- child_school_day_times: a day of the week with hours different from the profile
-- ---------------------------------------------------------------------------
create table public.child_school_day_times (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  member_id uuid not null,
  member_kind public.member_kind not null default 'child',
  -- ISO day of the week (1 = Monday … 7 = Sunday), one of child_profiles.school_days
  -- (save_child_school_week() and the trigger of child_profiles).
  weekday smallint not null,
  starts_at time not null,
  ends_at time not null,
  created_at timestamptz not null default now(),

  constraint child_school_day_times_member_fkey foreign key (member_id, household_id, member_kind)
    references public.household_members (id, household_id, kind) on delete cascade,
  constraint child_school_day_times_member_kind_child check (member_kind = 'child'),
  constraint child_school_day_times_weekday_range check (weekday between 1 and 7),
  constraint child_school_day_times_order check (starts_at < ends_at),
  constraint child_school_day_times_member_weekday_key unique (member_id, weekday)
);

-- RLS policies and foreign key towards households. member_id is indexed by the unique key.
create index child_school_day_times_household_id_idx on public.child_school_day_times (household_id);

alter table public.child_school_day_times enable row level security;

revoke all on table public.child_school_day_times from anon, authenticated;

-- ---------------------------------------------------------------------------
-- school_closures: «Scuola chiusa», «Esce prima», «Entra dopo»
-- ---------------------------------------------------------------------------
create table public.school_closures (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  kind public.school_closure_kind not null,
  -- «Esce alle», «Entra alle»: only (and always) when the school is not closed all day.
  at_time time,
  -- «Perché» («La scuola è seggio elettorale»): optional, short, never in logs or
  -- notifications.
  reason text,
  created_by_member_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Target of the composite foreign key of school_closure_members.
  constraint school_closures_id_household_key unique (id, household_id),
  constraint school_closures_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),
  constraint school_closures_order check (starts_on <= ends_on),
  -- At most 31 days (question 6).
  constraint school_closures_length check (ends_on - starts_on <= 30),
  constraint school_closures_at_time check ((kind = 'all_day') = (at_time is null)),
  constraint school_closures_reason_normalized check (reason = btrim(regexp_replace(reason, '\s+', ' ', 'g'))),
  constraint school_closures_reason_length check (char_length(reason) between 1 and 60)
);

-- The closures of a household by day; leading column household_id: also the index of the
-- foreign key towards households and of the RLS policies.
create index school_closures_household_starts_idx on public.school_closures (household_id, starts_on);
-- Foreign key of the author (set null when the adult leaves).
create index school_closures_created_by_member_id_idx on public.school_closures (created_by_member_id);

alter table public.school_closures enable row level security;

revoke all on table public.school_closures from anon, authenticated;

-- ---------------------------------------------------------------------------
-- school_closure_members: the children a closure is about (at least one)
-- ---------------------------------------------------------------------------
create table public.school_closure_members (
  id uuid primary key default gen_random_uuid(),
  closure_id uuid not null,
  member_id uuid not null,
  household_id uuid not null,
  member_kind public.member_kind not null default 'child',
  created_at timestamptz not null default now(),

  constraint school_closure_members_closure_fkey foreign key (closure_id, household_id)
    references public.school_closures (id, household_id) on delete cascade,
  constraint school_closure_members_member_fkey foreign key (member_id, household_id, member_kind)
    references public.household_members (id, household_id, kind) on delete cascade,
  constraint school_closure_members_member_kind_child check (member_kind = 'child'),
  constraint school_closure_members_closure_member_key unique (closure_id, member_id)
);

-- Foreign key towards household_members (cascade when a child leaves). closure_id is
-- indexed by the unique key (leading column).
create index school_closure_members_member_id_idx on public.school_closure_members (member_id);
-- RLS policies.
create index school_closure_members_household_id_idx on public.school_closure_members (household_id);

alter table public.school_closure_members enable row level security;

revoke all on table public.school_closure_members from anon, authenticated;

-- ---------------------------------------------------------------------------
-- school_rides: who takes the children to school and who picks them up, per day of the
-- week. A missing row is «Ancora nessuno».
-- ---------------------------------------------------------------------------
create table public.school_rides (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  weekday smallint not null,
  leg public.ride_leg not null,
  -- An adult of the household (save_school_rides()). With alternate_member_id: in the week
  -- of the first day of school, and every other week after it.
  member_id uuid,
  -- «A settimane alterne»: the adult of the other weeks.
  alternate_member_id uuid,
  -- «Da decidere»: nobody, on purpose.
  undecided boolean not null default false,
  created_at timestamptz not null default now(),

  constraint school_rides_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete set null (member_id),
  constraint school_rides_alternate_member_fkey foreign key (alternate_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (alternate_member_id),
  constraint school_rides_weekday_range check (weekday between 1 and 7),
  constraint school_rides_person_or_undecided check (
    not (undecided and num_nonnulls(member_id, alternate_member_id) > 0)
  ),
  constraint school_rides_alternate_differs check (alternate_member_id <> member_id),
  constraint school_rides_household_weekday_leg_key unique (household_id, weekday, leg)
);

-- Foreign keys towards household_members (set null when an adult leaves). household_id is
-- indexed by the unique key (leading column).
create index school_rides_member_id_idx on public.school_rides (member_id);
create index school_rides_alternate_member_id_idx on public.school_rides (alternate_member_id);

alter table public.school_rides enable row level security;

revoke all on table public.school_rides from anon, authenticated;

-- ---------------------------------------------------------------------------
-- typical_week_runs: «Metti in calendario», once per household and school year
-- ---------------------------------------------------------------------------
create table public.typical_week_runs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  school_year smallint not null,
  applied_at timestamptz not null default now(),
  applied_by_member_id uuid,
  created_at timestamptz not null default now(),

  constraint typical_week_runs_applied_by_fkey foreign key (applied_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (applied_by_member_id),
  constraint typical_week_runs_school_year_range check (school_year between 2020 and 2100),
  constraint typical_week_runs_household_year_key unique (household_id, school_year)
);

-- Foreign key of the adult (set null when he leaves). household_id is indexed by the
-- unique key (leading column).
create index typical_week_runs_applied_by_member_id_idx on public.typical_week_runs (applied_by_member_id);

alter table public.typical_week_runs enable row level security;

revoke all on table public.typical_week_runs from anon, authenticated;
