-- Issue #521 (DB-11 «Compleanni e ricorrenze», plan #501, R2 and R3): the yearly occasions
-- of a household and the members they are about.
--
-- One list per household (page B9 #387, Calendario, Oggi): birthdays, anniversaries, name
-- days and other occasions, seen by every adult with an account of the household. An
-- occasion is never an event: it has no row in events and never goes to the linked
-- calendars. The birthdays of the children are not occasions: they come from
-- household_members.birth_date (list_occasions(), functions migration).
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants
-- are in the occasions_policies_and_grants migration: until then RLS denies every row to the
-- API roles, and the privileges given by default are revoked below. The app never writes
-- the tables directly: save_occasion() creates and changes an occasion with its members;
-- the app only deletes («Elimina»).
--
-- Rules kept by the database for every role (not only through save_occasion()):
-- - the title is normalised, 1 … 60 characters; day and month are a real day of the year
--   (29 February allowed, 30 February and 31 April not);
-- - the year exists only for an anniversary (1900 or later; not after the current year and
--   only with at least one member: save_occasion() and the trigger of occasion_members);
-- - the members are adults or children of the same household (never a pet, never a member
--   of another household: composite foreign key with the kind of the member);
-- - a birthday is about one adult or about nobody (a person outside the household); a child
--   never has a birthday occasion (his birthday comes from the profile); an adult has at
--   most one birthday occasion.
--
-- Deletions:
-- - household deleted → its occasions and their members (`on delete cascade`);
-- - member removed, who leaves or deletes the account → his rows in occasion_members
--   (`on delete cascade`); an occasion left without members and without title is deleted,
--   one left without members with a title loses its year (trigger, functions migration): no
--   year stays tied to who no longer lives in the household (answer 38);
-- - author removed → the occasions stay with the household, without author
--   (`on delete set null (created_by_member_id)`).
-- No soft delete: «Elimina» deletes the row and its members.
--
-- Stored personal data (privacy skill, issue #521): of the persons outside the household
-- (who may be children of other families) only a free name of at most 60 characters, the
-- day and the month: never the year, so never an age. Of the adults of the household only
-- day and month of the birthday (household_members_adult_no_birth_date stays). Nothing new
-- about the children: their birth date stays in household_members and is never copied. No
-- note, contact, place, photo, surname or age column. Free texts are never written to logs,
-- errors, notifications or URLs.

-- ---------------------------------------------------------------------------
-- occasions
-- ---------------------------------------------------------------------------
create table public.occasions (
  id uuid primary key default gen_random_uuid(),
  -- Set by the database: the household of the caller (save_occasion() writes it).
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  kind public.occasion_kind not null,
  -- «Di chi, o che cosa» («Zia Carla», «Nonna Anna»). Required when the occasion has no
  -- member (save_occasion()); with members the page writes their names.
  title text,
  day smallint not null,
  month smallint not null,
  -- Only for an anniversary with at least one member («12 anni insieme»).
  year smallint,
  -- «Avvisami»: a week before and the day itself (job of 9:00).
  remind_week_before boolean not null default true,
  remind_same_day boolean not null default true,
  -- Set by the database: the adult who added the occasion.
  created_by_member_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Targets of the composite foreign keys of occasion_members (with the kind, for the rules
  -- of the birthdays) and of notifications.
  constraint occasions_id_household_key unique (id, household_id),
  constraint occasions_id_household_kind_key unique (id, household_id, kind),
  constraint occasions_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),

  -- Stored normalised as contacts.name: no leading/trailing whitespace, inner whitespace
  -- runs become one space.
  constraint occasions_title_normalized check (title = btrim(regexp_replace(title, '\s+', ' ', 'g'))),
  constraint occasions_title_length check (char_length(title) between 1 and 60),
  constraint occasions_month_range check (month between 1 and 12),
  -- A real day of the month; 29 February is allowed (28 February in the years that are not
  -- leap years).
  constraint occasions_day_valid check (
    day between 1 and (case when month = 2 then 29 when month in (4, 6, 9, 11) then 30 else 31 end)
  ),
  constraint occasions_year_only_anniversary check (year is null or kind = 'anniversary'),
  constraint occasions_year_range check (year >= 1900)
);

-- The list of a household by day of the year; leading column household_id: also the index
-- of the foreign key towards households (cascade) and of the RLS policies.
create index occasions_household_month_day_idx on public.occasions (household_id, month, day);
-- Foreign key of the author (set null when the adult leaves).
create index occasions_created_by_member_id_idx on public.occasions (created_by_member_id);

alter table public.occasions enable row level security;

-- Nothing for the API roles until the occasions_policies_and_grants migration (the default
-- privileges of the schema would give them everything).
revoke all on table public.occasions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- occasion_members: who an occasion is about (adults and children of the household)
-- ---------------------------------------------------------------------------
create table public.occasion_members (
  occasion_id uuid not null,
  member_id uuid not null,
  household_id uuid not null,
  -- Copies of the kinds, kept by the composite foreign keys (the kind of the occasion
  -- follows it with `on update cascade`): they let the database refuse a pet, a child in a
  -- birthday and a second birthday of the same adult with constraints, for every role.
  occasion_kind public.occasion_kind not null,
  member_kind public.member_kind not null,
  created_at timestamptz not null default now(),

  constraint occasion_members_pkey primary key (occasion_id, member_id),
  constraint occasion_members_occasion_fkey foreign key (occasion_id, household_id, occasion_kind)
    references public.occasions (id, household_id, kind) on delete cascade on update cascade,
  constraint occasion_members_member_fkey foreign key (member_id, household_id, member_kind)
    references public.household_members (id, household_id, kind) on delete cascade,
  -- Only adults and children (never a pet).
  constraint occasion_members_member_kind check (member_kind in ('adult', 'child')),
  -- The birthday of a child comes from his profile.
  constraint occasion_members_no_child_birthday check (occasion_kind <> 'birthday' or member_kind = 'adult')
);

-- A birthday is about one member at most, and an adult has at most one birthday.
create unique index occasion_members_birthday_occasion_key
  on public.occasion_members (occasion_id) where occasion_kind = 'birthday';
create unique index occasion_members_birthday_member_key
  on public.occasion_members (member_id) where occasion_kind = 'birthday';
-- Foreign key towards household_members (cascade when a member leaves).
create index occasion_members_member_id_idx on public.occasion_members (member_id);
-- RLS policies. occasion_id is indexed by the primary key (leading column).
create index occasion_members_household_id_idx on public.occasion_members (household_id);

alter table public.occasion_members enable row level security;

revoke all on table public.occasion_members from anon, authenticated;
