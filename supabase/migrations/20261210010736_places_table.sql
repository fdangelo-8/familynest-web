-- Issue #530 (DB-20 «Luoghi», for page B20 #383): the places of a household.
--
-- The places the family goes to often (home, the swimming pool, the grandparents), saved
-- once and chosen in the field «Dove» of an event. Seen and changed by every adult with an
-- account of the household.
--
-- RLS is enabled here, in the same migration that creates the table. Policies and grants
-- are in the places_policies_and_grants migration: until then RLS denies every row to the
-- API roles, and the privileges given by default are revoked below. Normalisation, the
-- household set by the database, the rules of the school and the limit of 100 places per
-- household are enforced by the triggers of the places_functions_and_triggers migration;
-- the checks below are the same rules, valid for every role even without the triggers.
--
-- Deletions:
-- - household deleted → its places (`on delete cascade`);
-- - adult who leaves or deletes the account → the places stay with the household (no
--   author column);
-- - place deleted («Elimina») → the row goes (no soft delete); the events linked to it keep
--   their text «Dove» (events.place_id, next migration).
--
-- Stored personal data (privacy skill, issue #530):
-- - the address is optional and only text: no check, no geocoding, no coordinates, no map
--   service called by the database. It is never copied into the events (events.location is
--   always the name) nor sent out of the database by the database itself;
-- - the school is only the word «Scuola»: never an address nor the name of the school
--   (answer 64 of decisioni-fable.md), enforced by the check places_school_without_address
--   for every role. The travel time is allowed (drawn and approved);
-- - no author, no icon (the page chooses it from the category), no position.
-- Names and addresses are never written to logs, errors, analytics or URLs: the triggers
-- refuse the values before the checks with messages that never contain them.

create table public.places (
  id uuid primary key default gen_random_uuid(),
  -- Set by the database: the household of the caller.
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  -- «Come lo chiamate». For the school always «Scuola».
  name text not null,
  -- «Che posto è».
  category public.place_category not null,
  -- «Indirizzo, facoltativo»: free text, never checked nor geocoded. Never for the school.
  address text,
  -- «Quanto ci vuole da casa»: minutes, with the way (in auto, a piedi).
  travel_minutes smallint,
  travel_mode public.travel_mode,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Target of the composite foreign key of the events: an event is linked only to a place
  -- of its own household.
  constraint places_id_household_key unique (id, household_id),

  -- Stored normalised: no leading/trailing whitespace, inner whitespace runs become one
  -- space (as events.title).
  constraint places_name_normalized check (name = btrim(regexp_replace(name, '\s+', ' ', 'g'))),
  constraint places_name_length check (char_length(name) between 1 and 40),
  constraint places_address_normalized check (address = btrim(regexp_replace(address, '\s+', ' ', 'g'))),
  -- An empty address (or only spaces) is refused: the page sends null.
  constraint places_address_length check (char_length(address) between 1 and 200),
  constraint places_travel_minutes_range check (travel_minutes between 1 and 600),
  -- The way only with the minutes, the minutes only with the way.
  constraint places_travel_mode_with_minutes check ((travel_minutes is null) = (travel_mode is null)),
  -- The school (answer 64): never an address, never another name.
  constraint places_school_without_address check (category <> 'school' or (address is null and name = 'Scuola'))
);

-- One name per household, without differences of case (23505). Leading column household_id:
-- also the index of the foreign key towards households (cascade) and of the RLS policies.
create unique index places_household_name_key on public.places (household_id, lower(name));
-- At most one school per household (question 1 of the issue; 23505).
create unique index places_household_school_key on public.places (household_id) where category = 'school';

alter table public.places enable row level security;

-- Nothing for the API roles until the places_policies_and_grants migration (the default
-- privileges of the schema would give them everything).
revoke all on table public.places from anon, authenticated;
