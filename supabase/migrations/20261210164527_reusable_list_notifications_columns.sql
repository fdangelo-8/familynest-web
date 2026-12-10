-- Issue #523 (DB-13 «Liste da riusare», R9): the column and the constraints of
-- reusable_list_reminder («te la ricordiamo la sera prima», ls1-03).
--
-- notifications.reusable_list_id: the list attached to the event. Only a reference: never the
-- name of the list or of the event (composed when the notification is read, with the
-- permissions of the reader, in private.push_content()).
--
-- As the HOW TO EXTEND note of the birthday_notifications_columns migration says:
-- - notifications_kind_fields (the legacy columns): one branch more, the new kind uses
--   event_id and occurrence_date and no other legacy column. The other branches are copied as
--   they are from the school_calendar_columns migration;
-- - notifications_reusable_list_fields: a constraint of its own for the new column, as
--   notifications_school_fields (DB-10). notifications_occasion_fields and
--   notifications_school_fields need no change: their `else` keeps their columns null for the
--   new kind.

alter table public.notifications
  add column reusable_list_id uuid;

-- Same-household rule without triggers; the notification goes with the list.
alter table public.notifications
  add constraint notifications_reusable_list_fkey foreign key (reusable_list_id, household_id)
    references public.reusable_lists (id, household_id) on delete cascade;

create index notifications_reusable_list_id_idx
  on public.notifications (reusable_list_id) where reusable_list_id is not null;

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
      -- DB-10: no legacy column.
      when 'school_calendar_published' then
        num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date,
                     free_from, item_count, wishlist_reservation_id, ride_leg, other_event_id,
                     other_occurrence_date, subject_member_id) = 0
      when 'typical_week_review' then
        num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date,
                     free_from, item_count, wishlist_reservation_id, ride_leg, other_event_id,
                     other_occurrence_date, subject_member_id) = 0
      -- DB-13: the occurrence of the event, nothing else.
      when 'reusable_list_reminder' then
        event_id is not null and occurrence_date is not null
        and num_nonnulls(actor_member_id, todo_id, deadline_id, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      else false
    end
  );

-- The column of DB-13: only its kind uses it, and always.
alter table public.notifications
  add constraint notifications_reusable_list_fields check (
    case kind
      when 'reusable_list_reminder' then reusable_list_id is not null
      else reusable_list_id is null
    end
  );

-- Idempotency (R9): one reminder per recipient and occurrence, whatever the number of runs of
-- the job.
create unique index notifications_reusable_list_reminder_key
  on public.notifications (recipient_member_id, event_id, occurrence_date)
  where kind = 'reusable_list_reminder';
