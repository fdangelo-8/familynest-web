-- Issue #532 (DB-22 «Gamification», plan #501): the tables of thanks (R1), the counter of
-- the household (R3), its milestones (R4), challenges (R5), balance (R6), resolutions (R7)
-- and habits of «Stare bene» (R8).
--
-- The fixed rule (decisions 113–117, G1–G7 of #462): the household is rewarded, never a
-- person. So (R0, minimisation):
-- - household_tallies, household_milestones and challenge_step_requests have no column that
--   refers to a member;
-- - challenge_participants, todo_thanks and balance_area_owners have no count column;
-- - no table here has a child: every member reference is checked to be an adult with an
--   account by the functions that write it.
--
-- Same-household rule without triggers: every reference to a member, a thing to do, an
-- event or a challenge goes through a composite foreign key that includes household_id
-- (as todos and today_card_dismissals do), so no row can point to another household.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants
-- are in the gamification_policies_and_grants migration: until then RLS denies every row
-- to the API roles. Nobody writes these tables directly from the app, except
-- wellbeing_habits (insert of event_id and icon, delete), as R8 asks.
--
-- Stored personal data (privacy skill): who thanked whom (two adults), who takes care of an
-- area (adults, only with the yes of all of them), titles chosen by the household (free
-- text, never in logs or errors) and ids the adults already see. Nothing about children,
-- nothing about health or the body (no steps, weight, sleep, duration).

-- ---------------------------------------------------------------------------
-- todo_thanks (R1): «Grazie» from one adult to whoever did a thing to do.
-- The recipient is always todos.done_by_member_id, set by give_thanks() (never by the app).
-- One thanks per thing and giver. It lives as long as the thing (done things are deleted
-- after 90 days by the job of todos) and goes when the thing goes back to do, is done by
-- someone else or becomes «Solo io» (trigger on todos).
-- ---------------------------------------------------------------------------
create table public.todo_thanks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  todo_id uuid not null,
  giver_member_id uuid not null,
  recipient_member_id uuid not null,
  created_at timestamptz not null default now(),
  -- The recipient closed the thanks in Oggi (dismiss_thanks()).
  recipient_dismissed_at timestamptz,

  constraint todo_thanks_todo_fkey foreign key (todo_id, household_id)
    references public.todos (id, household_id) on delete cascade,
  constraint todo_thanks_giver_fkey foreign key (giver_member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  constraint todo_thanks_recipient_fkey foreign key (recipient_member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- One thanks per thing and giver (also the arbiter of give_thanks()). Leading column
  -- todo_id: it serves the composite foreign key of the thing.
  constraint todo_thanks_todo_giver_key unique (todo_id, giver_member_id),
  constraint todo_thanks_not_to_self check (giver_member_id <> recipient_member_id)
);

create index todo_thanks_household_id_idx on public.todo_thanks (household_id);
create index todo_thanks_giver_member_id_idx on public.todo_thanks (giver_member_id);
-- Foreign key of the recipient, the policies and the morning digest (thanks of yesterday).
create index todo_thanks_recipient_created_idx on public.todo_thanks (recipient_member_id, created_at);

alter table public.todo_thanks enable row level security;

-- ---------------------------------------------------------------------------
-- household_tallies (R3): how many things the household did. One row per household.
-- Moved only by the database: +1 when a thing to do that is not «Solo io» becomes done or a
-- thing of the shopping list is taken, -1 the other way round, never below 0. It does not
-- go down when the jobs delete done things or taken shopping: that is why it is stored.
-- No member.
-- ---------------------------------------------------------------------------
create table public.household_tallies (
  household_id uuid primary key references public.households (id) on delete cascade,
  things_done integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint household_tallies_things_done_not_negative check (things_done >= 0)
);

alter table public.household_tallies enable row level security;

-- ---------------------------------------------------------------------------
-- household_milestones (R4): the milestones the household reached. Created only by the
-- database (trigger on household_tallies, gamification job). Never deleted, except with
-- the household. No trace of the milestones not reached. No member.
-- Fields of each kind (household_milestones_kind_fields):
--   things_done          count_value (100)
--   first_week_together  nothing
--   resolution_kept      year, source_id (the resolution), title_snapshot, template_key
--   habit_occurrences    count_value (10, 20, …), source_id (the habit), title_snapshot
-- source_id has no foreign key on purpose: the milestone stays when its resolution or
-- habit is deleted.
-- ---------------------------------------------------------------------------
create table public.household_milestones (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind public.household_milestone_kind not null,
  count_value integer,
  year smallint,
  source_id uuid,
  template_key text,
  title_snapshot text,
  reached_at timestamptz not null default now(),
  created_at timestamptz not null default now(),

  -- Target of the composite foreign key of today_card_dismissals (R9).
  constraint household_milestones_id_household_key unique (id, household_id),
  constraint household_milestones_count_positive check (count_value is null or count_value >= 1),
  constraint household_milestones_year_range check (year is null or year between 2026 and 2100),
  constraint household_milestones_template_key_format check (
    template_key is null or template_key ~ '^[a-z0-9_]{1,60}$'
  ),
  constraint household_milestones_title_normalized check (
    title_snapshot is null or title_snapshot = btrim(regexp_replace(title_snapshot, '\s+', ' ', 'g'))
  ),
  constraint household_milestones_title_length check (
    title_snapshot is null or char_length(title_snapshot) between 1 and 80
  ),
  constraint household_milestones_kind_fields check (
    (
      kind = 'things_done'
      and count_value is not null and year is null and source_id is null
      and template_key is null and title_snapshot is null
    )
    or (
      kind = 'first_week_together'
      and count_value is null and year is null and source_id is null
      and template_key is null and title_snapshot is null
    )
    or (
      kind = 'resolution_kept'
      and count_value is null and year is not null and source_id is not null
      and title_snapshot is not null
    )
    or (
      kind = 'habit_occurrences'
      and count_value is not null and year is null and source_id is not null
      and template_key is null and title_snapshot is not null
    )
  )
);

-- One milestone per household, kind, value, year and source (the arbiter of the trigger and
-- of the job: running twice writes nothing more). Leading column household_id: it serves
-- the foreign key and the policies.
create unique index household_milestones_once_key
  on public.household_milestones (household_id, kind, count_value, year, source_id)
  nulls not distinct;

alter table public.household_milestones enable row level security;

-- ---------------------------------------------------------------------------
-- challenges (R5): a challenge of the household («Una settimana senza…»). At most one
-- active per household. The steps («Fatta una») are counted for the challenge, never for a
-- person: progress_count and last_step_at only.
-- ---------------------------------------------------------------------------
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null,
  icon text not null,
  template_key text,
  ends_on date not null,
  -- «Quante volte»: null for a challenge written by hand (question 4 of #532).
  target_count smallint,
  progress_count smallint not null default 0,
  last_step_at timestamptz,
  status public.challenge_status not null default 'active',
  -- Who proposed it. Null when that adult left the household; the challenge stays.
  proposed_by_member_id uuid,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Target of the composite foreign keys of participants, step requests and closed cards.
  constraint challenges_id_household_key unique (id, household_id),
  constraint challenges_proposed_by_fkey foreign key (proposed_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (proposed_by_member_id),
  constraint challenges_title_normalized check (title = btrim(regexp_replace(title, '\s+', ' ', 'g'))),
  constraint challenges_title_length check (char_length(title) between 1 and 80),
  constraint challenges_icon_format check (icon ~ '^[a-z_]{1,30}$'),
  constraint challenges_template_key_format check (template_key is null or template_key ~ '^[a-z0-9_]{1,60}$'),
  constraint challenges_target_count_range check (target_count is null or target_count between 1 and 31),
  constraint challenges_progress_count_not_negative check (progress_count >= 0),
  constraint challenges_ended_iff_not_active check ((status = 'active') = (ended_at is null))
);

-- At most one challenge in progress per household (question 5 of #532).
create unique index challenges_one_active_per_household_key
  on public.challenges (household_id)
  where status = 'active';
-- Foreign keys towards households and household_members, and the policies.
create index challenges_household_id_idx on public.challenges (household_id);
create index challenges_proposed_by_member_id_idx on public.challenges (proposed_by_member_id);
-- The job: active challenges by end day.
create index challenges_active_ends_on_idx on public.challenges (ends_on) where status = 'active';

alter table public.challenges enable row level security;

-- ---------------------------------------------------------------------------
-- challenge_participants (R5): the adults of a challenge and their answer. A «no» deletes
-- the row, without trace. No count.
-- ---------------------------------------------------------------------------
create table public.challenge_participants (
  challenge_id uuid not null,
  member_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  response public.challenge_response not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint challenge_participants_pkey primary key (challenge_id, member_id),
  constraint challenge_participants_challenge_fkey foreign key (challenge_id, household_id)
    references public.challenges (id, household_id) on delete cascade,
  constraint challenge_participants_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade
);

create index challenge_participants_member_id_idx on public.challenge_participants (member_id);
create index challenge_participants_household_id_idx on public.challenge_participants (household_id);

alter table public.challenge_participants enable row level security;

-- ---------------------------------------------------------------------------
-- challenge_step_requests (R5): the client_request_id of the steps sent by the queue on the
-- phone (as DB-24, #694): the same value counts once. No member: it never says who did the
-- step. It goes with the challenge. Nobody reads it from the app.
-- ---------------------------------------------------------------------------
create table public.challenge_step_requests (
  challenge_id uuid not null,
  client_request_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  created_at timestamptz not null default now(),

  constraint challenge_step_requests_pkey primary key (challenge_id, client_request_id),
  constraint challenge_step_requests_challenge_fkey foreign key (challenge_id, household_id)
    references public.challenges (id, household_id) on delete cascade
);

create index challenge_step_requests_household_id_idx on public.challenge_step_requests (household_id);

alter table public.challenge_step_requests enable row level security;

-- ---------------------------------------------------------------------------
-- balance_consents (R6): the answer of each adult to «Chi si occupa di cosa». The page is
-- on only with at least 2 adults with an account and the yes of all of them
-- (private.balance_is_active()).
-- ---------------------------------------------------------------------------
create table public.balance_consents (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  said_yes_at timestamptz,
  not_now_at timestamptz,
  not_now_count smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint balance_consents_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- One answer per adult. Its index has member_id as leading column: it serves the
  -- composite foreign key.
  constraint balance_consents_member_id_key unique (member_id),
  constraint balance_consents_not_now_count_not_negative check (not_now_count >= 0),
  constraint balance_consents_not_now_at_iff_count check ((not_now_at is null) = (not_now_count = 0))
);

create index balance_consents_household_id_idx on public.balance_consents (household_id);

alter table public.balance_consents enable row level security;

-- ---------------------------------------------------------------------------
-- balance_area_owners (R6): who takes care of an area (one or more adults). Readable only
-- while the balance is on. No count.
-- ---------------------------------------------------------------------------
-- Its own id, and the key (member_id, area) WITHOUT household_id: a key that covered both
-- foreign keys (households and household_members) would make the Data API read this table
-- as a junction between households and household_members, and every embed
-- households → household_members of the app would become ambiguous (PGRST201). A member
-- belongs to one household only, so (member_id, area) is the same rule as
-- (household_id, area, member_id).
create table public.balance_area_owners (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  area public.balance_area not null,
  member_id uuid not null,
  created_at timestamptz not null default now(),

  constraint balance_area_owners_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- One row per adult and area. Leading column member_id: it serves the composite foreign
  -- key of the member.
  constraint balance_area_owners_member_area_key unique (member_id, area)
);

-- Foreign key towards households, the policies and the replacement of one area.
create index balance_area_owners_household_area_idx on public.balance_area_owners (household_id, area);

alter table public.balance_area_owners enable row level security;

-- ---------------------------------------------------------------------------
-- household_resolutions (R7): the «Propositi di casa» of one year, 1 to 4.
-- ---------------------------------------------------------------------------
create table public.household_resolutions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  year smallint not null,
  position smallint not null,
  template_key text,
  title text not null,
  created_by_member_id uuid,
  created_at timestamptz not null default now(),

  constraint household_resolutions_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),
  constraint household_resolutions_year_range check (year between 2026 and 2100),
  constraint household_resolutions_position_range check (position between 1 and 4),
  constraint household_resolutions_template_key_format check (
    template_key is null or template_key ~ '^[a-z0-9_]{1,60}$'
  ),
  constraint household_resolutions_title_normalized check (title = btrim(regexp_replace(title, '\s+', ' ', 'g'))),
  constraint household_resolutions_title_length check (char_length(title) between 1 and 80),
  -- Leading column household_id: it serves the foreign key and the policies.
  constraint household_resolutions_household_year_position_key unique (household_id, year, position)
);

create unique index household_resolutions_household_year_title_key
  on public.household_resolutions (household_id, year, lower(title));
create index household_resolutions_created_by_member_id_idx
  on public.household_resolutions (created_by_member_id);
-- The job of 31 December: the resolutions of a year.
create index household_resolutions_year_idx on public.household_resolutions (year);

alter table public.household_resolutions enable row level security;

-- ---------------------------------------------------------------------------
-- wellbeing_habits (R8): a repeated event «Tutto il Nest» marked as a habit of «Stare
-- bene». No measure of any kind. It goes with the event, and when the event becomes «Solo
-- io», «Occupato» or «Solo alcune persone», or stops repeating (trigger on events).
-- ---------------------------------------------------------------------------
create table public.wellbeing_habits (
  id uuid primary key default gen_random_uuid(),
  -- The app may omit it: the household of the caller (the trigger sets it anyway).
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  event_id uuid not null,
  icon text not null,
  -- Set by the database. Null when that adult left the household; the habit stays.
  created_by_member_id uuid,
  created_at timestamptz not null default now(),

  constraint wellbeing_habits_event_fkey foreign key (event_id, household_id)
    references public.events (id, household_id) on delete cascade,
  constraint wellbeing_habits_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),
  -- One habit per event. Leading column event_id: it serves the composite foreign key.
  constraint wellbeing_habits_event_id_key unique (event_id),
  constraint wellbeing_habits_icon_format check (icon ~ '^[a-z_]{1,30}$')
);

create index wellbeing_habits_household_id_idx on public.wellbeing_habits (household_id);
create index wellbeing_habits_created_by_member_id_idx on public.wellbeing_habits (created_by_member_id);

alter table public.wellbeing_habits enable row level security;
