-- Issue #523 (DB-13 «Liste da riusare», plan #501, R2 … R5, R7): the tables of the lists to
-- use more than once (borsa della piscina, valigia, zaino), for page B12 #378 and the row
-- «Cosa portare» of an event (A2 #535).
--
-- - reusable_list_templates, reusable_list_template_items: the ready lists («Oppure parti da
--   una pronta», ls1-04). Ours, the same for everybody, without household_id: written only by
--   a migration. DB-13 inserts only the six lists (reusable_list_templates_data migration),
--   no row: their content is approved by Francesco in a PR `db/*` of its own (question 3).
-- - reusable_lists: the lists of a household (ls1-01).
-- - reusable_list_items: the things of a list («Costume», «Merenda · Per dopo», ls1-02).
-- - reusable_list_uses: the use going on of a list (at most one per list): the bag being
--   prepared now, optionally for one occurrence of an event.
-- - reusable_list_checks: the things already in the bag in that use («7 di 12 nella borsa»).
-- - event_reusable_lists: «Cosa portare», the list attached to an event (ls1-03, ap1-37).
--
-- The checks are of ONE use (answer 37): the day after the day of the use, the job of 3:00
-- (reusable_lists_functions_and_triggers migration) deletes the use and its checks and keeps
-- only reusable_lists.last_used_on («usata mercoledì»). The list and its things stay.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants
-- are in the reusable_lists_policies_and_grants migration: until then RLS denies every row to
-- the API roles, and the privileges given by default are revoked below. The app writes these
-- tables only through the functions, except the direct delete of a list and of a thing.
--
-- Same-household rule without triggers: every reference goes through a composite foreign key
-- that includes household_id (or list_id, for a check: a check of a thing of another list
-- cannot exist). No composite primary key with references to both households and
-- household_members (LEZIONI, PostgREST): the only composite primary key is the one of the
-- checks (use and thing), whose foreign keys are not contained in it, so PostgREST never
-- takes it for a junction table.
--
-- Deletions (no soft delete): household deleted → every row of the household (`on delete
-- cascade`); the ready lists have no household and stay. List deleted → its things, its use,
-- its checks and its attachments to events. Thing deleted → its checks. Event deleted → its
-- attachment; a use of one of its occurrences stays, without event and day (the trigger
-- reusable_list_uses_event_gone of the functions migration empties the day when the foreign
-- key empties the event).
--
-- Stored personal data (privacy skill, issue #523): only free texts written by the adults
-- (names of the lists and of the things, short notes); they may name a child («Piscina di
-- Sofia»), as the shopping list. No column of author, person, member, birth date, place or
-- health; the checks never say who or when. Free texts are never written to logs, errors,
-- notifications or URLs: the messages of the functions never contain the values.

-- ---------------------------------------------------------------------------
-- reusable_list_templates: the ready lists (ours)
-- ---------------------------------------------------------------------------
create table public.reusable_list_templates (
  -- Stable key ('swim'), used by create_reusable_list(p_template_key).
  key text primary key,
  name text not null,
  icon public.reusable_list_icon not null,
  -- Order of «Oppure parti da una pronta».
  position smallint not null,
  created_at timestamptz not null default now(),

  constraint reusable_list_templates_key_format check (key ~ '^[a-z_]{1,30}$'),
  -- Stored normalised as shopping_items.name.
  constraint reusable_list_templates_name_normalized check (name = btrim(regexp_replace(name, '\s+', ' ', 'g'))),
  constraint reusable_list_templates_name_length check (char_length(name) between 1 and 40),
  -- generic is the icon of a list written by hand, never of a ready list.
  constraint reusable_list_templates_icon_not_generic check (icon <> 'generic'),
  constraint reusable_list_templates_position_key unique (position)
);

alter table public.reusable_list_templates enable row level security;

revoke all on table public.reusable_list_templates from anon, authenticated;

-- ---------------------------------------------------------------------------
-- reusable_list_template_items: the things of a ready list (ours; none in DB-13)
-- ---------------------------------------------------------------------------
create table public.reusable_list_template_items (
  id uuid primary key default gen_random_uuid(),
  template_key text not null references public.reusable_list_templates (key) on delete cascade,
  position integer not null,
  name text not null,
  note text,
  created_at timestamptz not null default now(),

  -- One thing per place of a ready list. Also the index of the foreign key (leading column).
  constraint reusable_list_template_items_template_position_key unique (template_key, position),
  constraint reusable_list_template_items_position_positive check (position >= 1),
  constraint reusable_list_template_items_name_normalized check (name = btrim(regexp_replace(name, '\s+', ' ', 'g'))),
  constraint reusable_list_template_items_name_length check (char_length(name) between 1 and 80),
  constraint reusable_list_template_items_note_normalized check (note = btrim(regexp_replace(note, '\s+', ' ', 'g'))),
  constraint reusable_list_template_items_note_length check (char_length(note) between 1 and 60)
);

alter table public.reusable_list_template_items enable row level security;

revoke all on table public.reusable_list_template_items from anon, authenticated;

-- ---------------------------------------------------------------------------
-- reusable_lists: the lists of a household
-- ---------------------------------------------------------------------------
create table public.reusable_lists (
  id uuid primary key default gen_random_uuid(),
  -- Set by the database: the household of the caller (create_reusable_list()).
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  name text not null,
  -- Copied from the ready list; generic for a list written by hand. Never changed by the app
  -- (question 5).
  icon public.reusable_list_icon not null default 'generic',
  -- The last day the list was used (a use with checks or «Fatto»), Europe/Rome. Null = «mai
  -- usata». Written only by finish_reusable_list() and by the job of 3:00.
  last_used_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Target of the composite foreign keys of the other tables.
  constraint reusable_lists_id_household_key unique (id, household_id),
  constraint reusable_lists_name_normalized check (name = btrim(regexp_replace(name, '\s+', ' ', 'g'))),
  constraint reusable_lists_name_length check (char_length(name) between 1 and 40)
);

-- Foreign key towards households (cascade), RLS policies and the limit of 50 lists.
create index reusable_lists_household_id_idx on public.reusable_lists (household_id);

alter table public.reusable_lists enable row level security;

revoke all on table public.reusable_lists from anon, authenticated;

-- ---------------------------------------------------------------------------
-- reusable_list_items: the things of a list
-- ---------------------------------------------------------------------------
create table public.reusable_list_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  list_id uuid not null,
  name text not null,
  -- «Per dopo»: optional.
  note text,
  -- Order of the list: a new thing goes at the end; a check never changes it.
  position integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint reusable_list_items_list_fkey foreign key (list_id, household_id)
    references public.reusable_lists (id, household_id) on delete cascade,
  -- Target of the composite foreign key of the checks.
  constraint reusable_list_items_id_list_key unique (id, list_id),
  -- One thing per place of a list. Also the index of the foreign key towards the list
  -- (leading column list_id) and of the limit of 100 things.
  constraint reusable_list_items_list_position_key unique (list_id, position),
  constraint reusable_list_items_position_positive check (position >= 1),
  constraint reusable_list_items_name_normalized check (name = btrim(regexp_replace(name, '\s+', ' ', 'g'))),
  constraint reusable_list_items_name_length check (char_length(name) between 1 and 80),
  constraint reusable_list_items_note_normalized check (note = btrim(regexp_replace(note, '\s+', ' ', 'g'))),
  constraint reusable_list_items_note_length check (char_length(note) between 1 and 60)
);

-- RLS policies.
create index reusable_list_items_household_id_idx on public.reusable_list_items (household_id);

alter table public.reusable_list_items enable row level security;

revoke all on table public.reusable_list_items from anon, authenticated;

-- ---------------------------------------------------------------------------
-- reusable_list_uses: the use going on of a list (at most one)
-- ---------------------------------------------------------------------------
create table public.reusable_list_uses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  list_id uuid not null,
  -- The occurrence of an event the bag is for, chosen when the use starts: both or neither.
  event_id uuid,
  occurrence_date date,
  -- «Fatto» (Europe/Rome day): the checks stay until the job of 3:00.
  finished_on date,
  -- The last check, uncheck or «Fatto». Without an event the day of the use is the day of
  -- Rome of this instant.
  changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),

  constraint reusable_list_uses_list_fkey foreign key (list_id, household_id)
    references public.reusable_lists (id, household_id) on delete cascade,
  -- Event deleted: the use stays without event (the day is emptied by the trigger
  -- reusable_list_uses_event_gone).
  constraint reusable_list_uses_event_fkey foreign key (event_id, household_id)
    references public.events (id, household_id) on delete set null (event_id),
  -- One use at a time per list. Also the index of the foreign key towards the list.
  constraint reusable_list_uses_list_key unique (list_id),
  -- Target of the composite foreign key of the checks.
  constraint reusable_list_uses_id_list_key unique (id, list_id),
  constraint reusable_list_uses_event_and_day check ((event_id is null) = (occurrence_date is null))
);

-- Foreign key towards events (set null when the event is deleted), the move of a split
-- series and the reminder of the evening before («a use of that occurrence with Fatto»).
create index reusable_list_uses_event_idx
  on public.reusable_list_uses (event_id, occurrence_date)
  where event_id is not null;
-- RLS policies and the job of one household.
create index reusable_list_uses_household_id_idx on public.reusable_list_uses (household_id);

alter table public.reusable_list_uses enable row level security;

revoke all on table public.reusable_list_uses from anon, authenticated;

-- ---------------------------------------------------------------------------
-- reusable_list_checks: the things already in the bag in a use. Neither who nor when.
-- ---------------------------------------------------------------------------
create table public.reusable_list_checks (
  use_id uuid not null,
  item_id uuid not null,
  list_id uuid not null,
  household_id uuid not null,

  constraint reusable_list_checks_pkey primary key (use_id, item_id),
  -- The use and the thing are of the same list: a check of a thing of another list cannot
  -- exist.
  constraint reusable_list_checks_use_fkey foreign key (use_id, list_id)
    references public.reusable_list_uses (id, list_id) on delete cascade,
  constraint reusable_list_checks_item_fkey foreign key (item_id, list_id)
    references public.reusable_list_items (id, list_id) on delete cascade,
  -- ... and the list is of the household of the row.
  constraint reusable_list_checks_list_fkey foreign key (list_id, household_id)
    references public.reusable_lists (id, household_id) on delete cascade
);

-- Foreign keys towards the things and the lists (cascade). use_id is indexed by the primary
-- key (leading column).
create index reusable_list_checks_item_id_idx on public.reusable_list_checks (item_id);
create index reusable_list_checks_list_id_idx on public.reusable_list_checks (list_id);
-- RLS policies.
create index reusable_list_checks_household_id_idx on public.reusable_list_checks (household_id);

alter table public.reusable_list_checks enable row level security;

revoke all on table public.reusable_list_checks from anon, authenticated;

-- ---------------------------------------------------------------------------
-- event_reusable_lists: «Cosa portare». An event has at most one list; a list may be
-- attached to many events. Imported events too (question 8).
-- ---------------------------------------------------------------------------
create table public.event_reusable_lists (
  event_id uuid primary key,
  household_id uuid not null,
  list_id uuid not null,
  created_at timestamptz not null default now(),

  constraint event_reusable_lists_event_fkey foreign key (event_id, household_id)
    references public.events (id, household_id) on delete cascade,
  constraint event_reusable_lists_list_fkey foreign key (list_id, household_id)
    references public.reusable_lists (id, household_id) on delete cascade
);

-- Foreign key towards the lists (cascade) and «Si attacca da sola al nuoto di Sofia».
create index event_reusable_lists_list_id_idx on public.event_reusable_lists (list_id);
-- RLS policies.
create index event_reusable_lists_household_id_idx on public.event_reusable_lists (household_id);

alter table public.event_reusable_lists enable row level security;

revoke all on table public.event_reusable_lists from anon, authenticated;
