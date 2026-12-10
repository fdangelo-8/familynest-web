-- Issue #532 (DB-22 «Gamification», plan #501): the types of thanks, milestones,
-- challenges, balance («Chi si occupa di cosa»), resolutions and habits. Only types here:
-- the tables are in the gamification_tables migration.
--
-- The fixed rule of decisions 113–117 (G1–G7 of #462): the household is rewarded, never a
-- person. No type here describes points, rankings, streaks or counts of a person.
--
-- STABLE KEYS (#148): values are only added, in a migration of their own.

-- The milestones of the household (R4). Provisional values (answer 115, question 3 of #532):
--   things_done          the things done by the household reach 100 (household_tallies)
--   first_week_together  7 days after the second adult with an account joined
--   resolution_kept      31 December, one per resolution still chosen (R7)
--   habit_occurrences    every 10 past occurrences of a habit of «Stare bene» (R8)
create type public.household_milestone_kind as enum (
  'things_done',
  'first_week_together',
  'resolution_kept',
  'habit_occurrences'
);

comment on type public.household_milestone_kind is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

-- A challenge of the household (R5).
--   active     in progress (at most one per household)
--   succeeded  the goal was reached, or it ended with at least one step and no goal
--   ended      it ended without reaching the goal
create type public.challenge_status as enum (
  'active',
  'succeeded',
  'ended'
);

comment on type public.challenge_status is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

-- The answer of an adult invited to a challenge. A «no» leaves no trace: the row is deleted.
create type public.challenge_response as enum (
  'pending',
  'accepted'
);

comment on type public.challenge_response is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

-- The six areas of «Chi si occupa di cosa» (gm3-02).
create type public.balance_area as enum (
  'groceries_kitchen',
  'school',
  'pets',
  'home_bills',
  'car',
  'birthdays_gifts'
);

comment on type public.balance_area is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

-- The answer of the caller to «Chi si occupa di cosa» (get_balance_state()):
--   yes      «Sì»
--   not_now  «Non ora»
-- No answer yet: null.
create type public.balance_answer as enum (
  'yes',
  'not_now'
);

comment on type public.balance_answer is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';
