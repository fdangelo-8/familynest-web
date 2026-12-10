-- Issue #521 (DB-11 «Compleanni e ricorrenze», R6): the columns and the constraints of the
-- notifications of the birthdays and of the occasions, and the switch «Compleanni».
--
-- 1. notification_preferences.birthdays: cb1-45 «Compleanni», on by default, personal.
-- 2. notifications: the occasion, the child whose birthday it is, the day of the occasion
--    and when the alert of 30 days was put off («Dopo», cc1-05). Only references, a date and
--    an instant: never the title, the name or the age (composed when the notification is
--    read, with the permissions of the reader).
--
-- HOW TO EXTEND the fields of the kinds (DB-10 #520, DB-12 #522 and later): the rules are
-- split in two kinds of constraint, so that a new kind never has to rewrite the others.
-- - notifications_kind_fields: the columns that existed before DB-11 (the «legacy» ones).
--   A new kind adds one branch here (drop and add the constraint again, copying the
--   branches below as they are) saying which legacy columns it uses; the legacy columns are
--   never listed again.
-- - one constraint per group of new columns, here notifications_occasion_fields: the rules
--   of its own kinds and `else` its columns are null. A new kind that does not use them
--   needs no change to it. A new group of columns adds its own constraint the same way.
-- The checks are case expressions on kind with `else false` in notifications_kind_fields: a
-- kind added to the enum without its branch cannot be written.

-- ===========================================================================
-- 1. notification_preferences
-- ===========================================================================
-- The existing rows get the default when the column is added.
alter table public.notification_preferences
  -- cb1-45: «Compleanni» (occasion_reminder, child_birthday_soon).
  add column birthdays boolean not null default true;

-- ===========================================================================
-- 2. notifications
-- ===========================================================================
alter table public.notifications
  -- occasion_reminder of an occasion: which one.
  add column occasion_id uuid,
  -- occasion_reminder and child_birthday_soon of a child: whose birthday.
  add column birthday_member_id uuid,
  -- The day of the occasion or of the birthday the notification is about (Europe/Rome).
  add column occasion_date date,
  -- child_birthday_soon of 30 days: when the recipient chose «Dopo» (the job sends it again
  -- once, 23 days before).
  add column snoozed_at timestamptz;

-- Same-household rule without triggers, on delete cascade as every other reference: the
-- notification goes with the occasion and with the child.
alter table public.notifications
  add constraint notifications_occasion_fkey foreign key (occasion_id, household_id)
    references public.occasions (id, household_id) on delete cascade,
  add constraint notifications_birthday_member_fkey foreign key (birthday_member_id, household_id)
    references public.household_members (id, household_id) on delete cascade;

create index notifications_occasion_id_idx
  on public.notifications (occasion_id) where occasion_id is not null;
create index notifications_birthday_member_id_idx
  on public.notifications (birthday_member_id) where birthday_member_id is not null;

-- The legacy columns: same rules as before for the thirteen kinds of #229, #259, #511 and
-- #513 (unchanged branches), plus the two kinds of DB-11, which use only days_before among
-- them.
alter table public.notifications
  drop constraint notifications_kind_fields;

alter table public.notifications
  add constraint notifications_kind_fields check (
    case kind
      when 'todo_assigned' then
        actor_member_id is not null and todo_id is not null
        and num_nonnulls(deadline_id, event_id, occurrence_date, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'deadline_reminder' then
        deadline_id is not null and days_before is not null
        and num_nonnulls(actor_member_id, todo_id, event_id, occurrence_date, evening_date, free_from, item_count,
                         wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'free_together' then
        evening_date is not null and free_from is not null
        and num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, days_before, item_count,
                         wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'event_time_changed' then
        actor_member_id is not null and event_id is not null
        and num_nonnulls(todo_id, deadline_id, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'shopping_added' then
        actor_member_id is not null and item_count is not null
        and num_nonnulls(todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date, free_from,
                         wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'gift_taken' then
        wishlist_reservation_id is not null
        and num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, days_before,
                         evening_date, free_from, item_count, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'member_joined' then
        actor_member_id is not null
        and num_nonnulls(todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date, free_from,
                         item_count, wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'event_reminder' then
        event_id is not null and occurrence_date is not null
        and num_nonnulls(actor_member_id, todo_id, deadline_id, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'ride_reminder' then
        event_id is not null and occurrence_date is not null and ride_leg is not null
        and days_before in (0, 1)
        and num_nonnulls(actor_member_id, todo_id, deadline_id, evening_date, free_from, item_count,
                         wishlist_reservation_id, other_event_id, other_occurrence_date, subject_member_id) = 0
      when 'overlap_tomorrow' then
        event_id is not null and occurrence_date is not null
        and other_event_id is not null and other_occurrence_date is not null
        and subject_member_id is not null
        and (event_id, occurrence_date) < (other_event_id, other_occurrence_date)
        and num_nonnulls(actor_member_id, todo_id, deadline_id, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, ride_leg) = 0
      when 'ride_request' then
        actor_member_id is not null and event_id is not null and occurrence_date is not null
        and ride_leg is not null
        and num_nonnulls(todo_id, deadline_id, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, other_event_id, other_occurrence_date, subject_member_id) = 0
      when 'household_handed_over' then
        actor_member_id is not null
        and num_nonnulls(todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date, free_from,
                         item_count, wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      when 'data_export_ready' then
        num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date,
                     free_from, item_count, wishlist_reservation_id, ride_leg, other_event_id,
                     other_occurrence_date, subject_member_id) = 0
      -- DB-11: a week before (7) or the day itself (0).
      when 'occasion_reminder' then
        days_before in (7, 0)
        and num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, evening_date, free_from,
                         item_count, wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      -- DB-11: 30 days before, or 23 after «Dopo».
      when 'child_birthday_soon' then
        days_before in (30, 23)
        and num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, evening_date, free_from,
                         item_count, wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      else false
    end
  );

-- The columns of DB-11: only its two kinds use them.
alter table public.notifications
  add constraint notifications_occasion_fields check (
    case kind
      -- The day and exactly one origin: an occasion or the birthday of a child.
      when 'occasion_reminder' then
        occasion_date is not null
        and num_nonnulls(occasion_id, birthday_member_id) = 1
        and snoozed_at is null
      -- The child and the day of the birthday; only the alert of 30 days can be put off.
      when 'child_birthday_soon' then
        birthday_member_id is not null and occasion_date is not null
        and occasion_id is null
        and (snoozed_at is null or days_before = 30)
      else
        num_nonnulls(occasion_id, birthday_member_id, occasion_date, snoozed_at) = 0
    end
  );

-- 23 days only for the alert of a child's birthday put off with «Dopo»; the other values
-- as before.
alter table public.notifications
  drop constraint notifications_days_before_valid;

alter table public.notifications
  add constraint notifications_days_before_valid check (
    days_before is null
    or days_before in (30, 7, 1, 0)
    or (days_before = 23 and kind = 'child_birthday_soon')
  );

-- Idempotency of the job of 9:00 (R6: at most one notification per recipient, origin, day
-- and days_before, whatever the number of runs).
create unique index notifications_occasion_reminder_key
  on public.notifications (recipient_member_id, occasion_id, occasion_date, days_before)
  where kind = 'occasion_reminder' and occasion_id is not null;
create unique index notifications_occasion_reminder_child_key
  on public.notifications (recipient_member_id, birthday_member_id, occasion_date, days_before)
  where kind = 'occasion_reminder' and birthday_member_id is not null;
create unique index notifications_child_birthday_soon_key
  on public.notifications (recipient_member_id, birthday_member_id, occasion_date, days_before)
  where kind = 'child_birthday_soon';
