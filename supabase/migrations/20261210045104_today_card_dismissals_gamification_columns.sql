-- Issue #532 (DB-22 «Gamification», R9): the cards of Oggi of DB-22 close in the same table
-- as the cards of DB-5 (#514), today_card_dismissals: no new table for the cards.
--
-- - Two columns: milestone_id and challenge_id, with composite foreign keys (cascade: the
--   row goes with its milestone or challenge), partial indexes, and part of the unique
--   index (closing twice writes no second row).
-- - The check today_card_dismissals_card_fields is widened. The five cards of DB-5 keep
--   exactly their fields, now also with milestone_id and challenge_id null:
--     milestone            milestone_id
--     challenge_end        challenge_id
--     challenge_active     challenge_id and day (a Monday)
--     free_together        day (a Monday)
--     resolutions_january  day (1 January)
-- - The policies of DB-5 are unchanged (each adult reads only their own rows; nobody writes
--   directly). RLS is already enabled.
-- The rows of the new cards are deleted 45 days after they were written (job of DB-5,
-- private.purge_today_card_dismissals(), replaced in the gamification jobs migration).

alter table public.today_card_dismissals
  add column milestone_id uuid,
  add column challenge_id uuid;

alter table public.today_card_dismissals
  add constraint today_card_dismissals_milestone_fkey foreign key (milestone_id, household_id)
    references public.household_milestones (id, household_id) on delete cascade,
  add constraint today_card_dismissals_challenge_fkey foreign key (challenge_id, household_id)
    references public.challenges (id, household_id) on delete cascade;

alter table public.today_card_dismissals
  drop constraint today_card_dismissals_card_fields;

alter table public.today_card_dismissals
  add constraint today_card_dismissals_card_fields check (
    (
      card = 'morning_digest'
      and day is not null
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
      and milestone_id is null
      and challenge_id is null
    )
    or (
      card in ('welcome', 'household_empty')
      and day is null
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
      and milestone_id is null
      and challenge_id is null
    )
    or (
      card = 'member_joined'
      and day is null
      and subject_member_id is not null
      and event_id is null
      and other_event_id is null
      and milestone_id is null
      and challenge_id is null
    )
    or (
      card = 'overlap'
      and day is not null
      and subject_member_id is null
      and event_id is not null
      and other_event_id is not null
      and event_id < other_event_id
      and milestone_id is null
      and challenge_id is null
    )
    or (
      card = 'milestone'
      and day is null
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
      and milestone_id is not null
      and challenge_id is null
    )
    or (
      card = 'challenge_end'
      and day is null
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
      and milestone_id is null
      and challenge_id is not null
    )
    or (
      card = 'challenge_active'
      and day is not null
      and extract(isodow from day) = 1
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
      and milestone_id is null
      and challenge_id is not null
    )
    or (
      card = 'free_together'
      and day is not null
      and extract(isodow from day) = 1
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
      and milestone_id is null
      and challenge_id is null
    )
    or (
      card = 'resolutions_january'
      and day is not null
      and extract(month from day) = 1
      and extract(day from day) = 1
      and subject_member_id is null
      and event_id is null
      and other_event_id is null
      and milestone_id is null
      and challenge_id is null
    )
  );

-- One row per member and closed card, now with the two new fields (same name, same role:
-- the arbiter of dismiss_today_card()).
drop index public.today_card_dismissals_member_card_key;

create unique index today_card_dismissals_member_card_key
  on public.today_card_dismissals (
    member_id, card, day, subject_member_id, event_id, other_event_id, milestone_id, challenge_id
  )
  nulls not distinct;

-- Foreign keys towards the milestones and the challenges.
create index today_card_dismissals_milestone_id_idx
  on public.today_card_dismissals (milestone_id)
  where milestone_id is not null;
create index today_card_dismissals_challenge_id_idx
  on public.today_card_dismissals (challenge_id)
  where challenge_id is not null;

-- The daily job: rows of the cards of DB-22, by age (45 days).
create index today_card_dismissals_gamification_created_at_idx
  on public.today_card_dismissals (created_at)
  where card in ('milestone', 'challenge_active', 'challenge_end', 'free_together', 'resolutions_january');
