-- Issue #514 (DB-5 «Oggi e benvenuto», plan #501): the tables of the personal layout of
-- Oggi, of the cards that close and of the starter list of who joins with an invitation.
--
-- Everything here is PERSONAL («Vale solo per te», og1-15): every row belongs to one adult
-- with an account (member_id) of one household (household_id). Only that adult reads it;
-- the other adults of the same household (administrators included) and every other
-- household read 0 rows (policies migration). Nobody writes these tables directly from the
-- app: only the functions of the functions migration do.
--
-- Same-household rule without triggers: the member goes through the composite foreign key
-- household_members (id, household_id), as notification_preferences, space_interests and
-- todos do. `on delete cascade`: the rows go when the member leaves the household, is
-- removed or deletes the account, and when the household is deleted.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants
-- are in the today_policies_and_grants migration: until then RLS denies every row to the
-- API roles.
--
-- Stored personal data (privacy skill): display choices, times of the steps and ids the
-- adult already sees. No free text, nothing new about children (an overlap row may point
-- to an event of a child, but only to an event the adult sees in full).

-- ---------------------------------------------------------------------------
-- today_tiles: the tiles of Oggi of one adult («Personalizza Oggi», og1-15, og1-16).
-- One row per tile that is ON, with its place (1 = top) and its size. A tile without a row
-- is off. No row at all = never saved: get_today_layout() gives the defaults without
-- writing anything. Written only by set_today_layout(), which replaces every row of the
-- member in one transaction.
-- ---------------------------------------------------------------------------
create table public.today_tiles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  tile public.today_tile not null,
  -- 1 = first tile of Oggi. set_today_layout() always writes 1..n without gaps.
  position smallint not null,
  size public.today_tile_size not null default 'expanded',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint today_tiles_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- One row per tile and member. Its index has member_id as leading column: it serves the
  -- composite foreign key (cascade when a member leaves) and the RLS policies.
  constraint today_tiles_member_tile_key unique (member_id, tile),
  constraint today_tiles_member_position_key unique (member_id, position),
  constraint today_tiles_position_positive check (position >= 1),
  -- «Sempre in cima» (og1-15): «La giornata» is always first, and only it.
  constraint today_tiles_day_first check ((tile = 'day') = (position = 1))
);

-- Foreign key towards households (cascade when a household is deleted).
create index today_tiles_household_id_idx on public.today_tiles (household_id);

alter table public.today_tiles enable row level security;

-- ---------------------------------------------------------------------------
-- today_card_dismissals: the cards of Oggi that an adult closed with the X.
-- Each card has exactly its own fields (today_card_dismissals_card_fields, same idea as
-- notifications_kind_fields):
--   morning_digest   day (the morning that was closed)
--   welcome          nothing (once)
--   household_empty  nothing (once)
--   member_joined    subject_member_id (the adult who joined)
--   overlap          day (day of Rome of the two occurrences), event_id < other_event_id
-- Closing twice writes no second row (unique index with nulls not distinct).
-- The pg_cron job deletes morning_digest, member_joined and overlap rows 7 days after they
-- were written; welcome and household_empty stay as long as the member.
-- ---------------------------------------------------------------------------
create table public.today_card_dismissals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  card public.today_card not null,
  day date,
  subject_member_id uuid,
  event_id uuid,
  other_event_id uuid,
  created_at timestamptz not null default now(),

  constraint today_card_dismissals_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- «Laura è entrata»: the row goes with Laura too.
  constraint today_card_dismissals_subject_fkey foreign key (subject_member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- Overlap: the row goes with either event (CA-13).
  constraint today_card_dismissals_event_fkey foreign key (event_id, household_id)
    references public.events (id, household_id) on delete cascade,
  constraint today_card_dismissals_other_event_fkey foreign key (other_event_id, household_id)
    references public.events (id, household_id) on delete cascade,
  constraint today_card_dismissals_card_fields check (
    (
      card = 'morning_digest'
      and day is not null
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
    )
    or (
      card in ('welcome', 'household_empty')
      and day is null
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
    )
    or (
      card = 'member_joined'
      and day is null
      and subject_member_id is not null
      and event_id is null
      and other_event_id is null
    )
    or (
      card = 'overlap'
      and day is not null
      and subject_member_id is null
      and event_id is not null
      and other_event_id is not null
      and event_id < other_event_id
    )
  )
);

-- One row per member and closed card (also the arbiter of dismiss_today_card()). Leading
-- column member_id: it serves the composite foreign key of the member and the policies.
create unique index today_card_dismissals_member_card_key
  on public.today_card_dismissals (member_id, card, day, subject_member_id, event_id, other_event_id)
  nulls not distinct;

-- Foreign keys towards households, the subject and the events.
create index today_card_dismissals_household_id_idx on public.today_card_dismissals (household_id);
create index today_card_dismissals_subject_member_id_idx
  on public.today_card_dismissals (subject_member_id)
  where subject_member_id is not null;
create index today_card_dismissals_event_id_idx
  on public.today_card_dismissals (event_id)
  where event_id is not null;
create index today_card_dismissals_other_event_id_idx
  on public.today_card_dismissals (other_event_id)
  where other_event_id is not null;
-- The daily job: rows that expire, by age.
create index today_card_dismissals_expiring_created_at_idx
  on public.today_card_dismissals (created_at)
  where card in ('morning_digest', 'member_joined', 'overlap');

alter table public.today_card_dismissals enable row level security;

-- ---------------------------------------------------------------------------
-- member_join_steps: «Per cominciare · 3 passi» of an adult who joined with an invitation
-- (ap1-31, ap1-32). Born in accept_invitation_with_color(); never for who creates the
-- household (complete_starter_list(), unchanged) nor for who was already in.
--   calendar_at       first calendar account linked (written by the database; it stays
--                     when the account is unlinked)
--   notifications_at  «Scegli quando avvisarti» (complete_join_step)
--   week_at           «Guarda la settimana di tutti» (complete_join_step)
--   completed_at      when the three steps were done (set by the database)
-- The first time of each step stays.
-- ---------------------------------------------------------------------------
create table public.member_join_steps (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  calendar_at timestamptz,
  notifications_at timestamptz,
  week_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint member_join_steps_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- One list per member. Its index has member_id as leading column: it serves the
  -- composite foreign key and the RLS policies.
  constraint member_join_steps_member_id_key unique (member_id),
  -- Completed exactly when the three steps are done (the before write trigger sets it).
  constraint member_join_steps_completed_iff_all_steps check (
    (completed_at is not null)
    = (calendar_at is not null and notifications_at is not null and week_at is not null)
  )
);

-- Foreign key towards households (cascade when a household is deleted).
create index member_join_steps_household_id_idx on public.member_join_steps (household_id);

alter table public.member_join_steps enable row level security;
