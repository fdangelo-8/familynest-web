-- Issue #520 (DB-10 «Calendario scolastico e settimana tipo», R3, R7, R8): the new columns
-- of existing tables.
--
-- 1. child_profiles.school_region: the region of the child (cc1-06, «Usa la stessa per
--    Tommaso»). Written only by set_child_school_region() (no column privilege for the
--    app): save_child_profile() never touches it.
-- 2. events: «Fino a: Fine della scuola», «Salta i giorni senza scuola» (ap1-38), the school
--    year of the series of «Metti in calendario» and the series a continued event comes
--    from (apply_typical_week()).
-- 3. notification_preferences.school_calendar: «Avvisami quando esce» (cc1-11), on by
--    default, personal.
-- 4. notifications: the region and the school year of the two new kinds. Only an enum
--    value and a number: never a name, a reason or a date of a child.

-- ===========================================================================
-- 1. child_profiles
-- ===========================================================================
alter table public.child_profiles
  add column school_region public.school_region;

-- The households with a child in a region (official calendar inserted, R2 and R7).
create index child_profiles_school_region_idx
  on public.child_profiles (school_region, household_id)
  where school_region is not null;

-- ===========================================================================
-- 2. events
-- ===========================================================================
alter table public.events
  -- «Fino a: Fine della scuola»: recurrence_until is written by the database (the latest
  -- last day of school of the children of the event, functions migration).
  add column recurrence_until_school_end boolean not null default false,
  -- «Salta i giorni senza scuola»: the occurrence of a day without school for every child
  -- of the event does not exist (computed when the events are read).
  add column skip_school_days_off boolean not null default false,
  -- The school year of a series «Scuola» created by apply_typical_week().
  add column typical_week_year smallint,
  -- The series of the previous school year this one continues (apply_typical_week()).
  add column copied_from_event_id uuid;

alter table public.events
  -- Both flags need a repetition (23514 for every role). The child among the members and
  -- the imported events are checked by the trigger events_school_flags.
  add constraint events_school_flags_repeated check (
    recurrence <> 'none' or not (recurrence_until_school_end or skip_school_days_off)
  ),
  add constraint events_typical_week_year_range check (typical_week_year between 2020 and 2100),
  add constraint events_copied_from_fkey foreign key (copied_from_event_id, household_id)
    references public.events (id, household_id) on delete set null (copied_from_event_id);

-- A series is continued at most once (23505), and the index of the foreign key.
create unique index events_copied_from_event_id_key
  on public.events (copied_from_event_id)
  where copied_from_event_id is not null;
-- The series of a school year of a household (apply_typical_week()).
create index events_typical_week_year_idx
  on public.events (household_id, typical_week_year)
  where typical_week_year is not null;
-- The events «Fino a: Fine della scuola» of a household (refreshed when a calendar or a
-- region changes).
create index events_school_end_idx
  on public.events (household_id)
  where recurrence_until_school_end;

-- ===========================================================================
-- 3. notification_preferences
-- ===========================================================================
alter table public.notification_preferences
  -- cc1-11: «Avvisami quando esce» (school_calendar_published).
  add column school_calendar boolean not null default true;

-- ===========================================================================
-- 4. notifications
-- ===========================================================================
alter table public.notifications
  -- school_calendar_published: the region of the calendar.
  add column school_region public.school_region,
  -- school_calendar_published and typical_week_review: the school year (2026 = «2026/27»).
  add column school_year smallint;

-- The legacy columns (see the HOW TO EXTEND note of the birthday_notifications_columns
-- migration): the branches of before, unchanged, plus the two kinds of DB-10, which use
-- none of them.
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
      else false
    end
  );

-- notifications_occasion_fields needs no change: its `else` keeps the columns of DB-11 null
-- for the kinds of DB-10.

-- The columns of DB-10: only its two kinds use them.
alter table public.notifications
  add constraint notifications_school_fields check (
    case kind
      when 'school_calendar_published' then
        school_region is not null and school_year between 2020 and 2100
      when 'typical_week_review' then
        school_region is null and school_year between 2020 and 2100
      else
        num_nonnulls(school_region, school_year) = 0
    end
  );

-- Idempotency (R7): one notification per recipient, region and school year, whatever the
-- number of times a calendar is inserted; one review per recipient and school year,
-- whatever the number of runs of the job.
create unique index notifications_school_calendar_published_key
  on public.notifications (recipient_member_id, school_region, school_year)
  where kind = 'school_calendar_published';
create unique index notifications_typical_week_review_key
  on public.notifications (recipient_member_id, school_year)
  where kind = 'typical_week_review';
