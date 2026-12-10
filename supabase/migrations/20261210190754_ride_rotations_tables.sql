-- Issue #522 (DB-12 «Turni», plan #501, R2, R4, R6): the tables of «A turno», the two flags
-- of the occurrences that follow the series and the constraints of ride_assigned.
--
-- - event_ride_rotations: «A turno» on one way (leg) of an event that repeats. starts_on is
--   the day from which the occurrences are counted (its occurrence goes to position 0).
-- - event_ride_rotation_members: the people of a rotation, in order (positions 0–5): only
--   adults of the household, from 2 to 6, all different (checked by set_event_ride(): 22023,
--   the seventh FN016). The table checks what it can by itself.
-- - event_exceptions.escort_from_series, pickup_from_series: true = on that occurrence the way
--   follows the series (the person on turn, the same person, «Si decide ogni volta»), with
--   *_member_id null and *_undecided false. Existing rows stay as they are (false: the values
--   written on the row).
-- - notifications: ride_assigned in notifications_kind_fields (actor, event, day and way,
--   nothing else) and one unread ride_assigned per recipient, occurrence and way.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants
-- are in the ride_rotations_policies_and_grants migration: until then RLS denies every row to
-- the API roles, and the privileges given by default are revoked below. The app never writes
-- these tables: only the functions of the ride_rotations_functions_and_triggers migration.
--
-- Same-household rule without triggers: every reference goes through a composite foreign key
-- that includes household_id. No composite primary key (LEZIONI, PostgREST): each table has
-- an id of its own and unique keys on the columns.
--
-- Deletions (no soft delete): household deleted → every row (`on delete cascade`). Event
-- deleted → its rotations and their people. Rotation deleted → its people. A member leaving
-- the household is taken out of the rotations by the trigger household_members_leave_rotations
-- (functions migration) before the cascade: positions packed again, the turn starts again;
-- with one person left the way becomes «Sempre la stessa persona» (events.*_after_rotation
-- true) and, when that person leaves too, «Si decide ogni volta» (CA-20).
--
-- Stored personal data (privacy skill, issue #522): only references to members already in
-- the household, an order and a day. No free text, no address, no place, no health data. No
-- history of who really took a child somewhere.

-- ---------------------------------------------------------------------------
-- event_ride_rotations: «A turno» on one way of an event
-- ---------------------------------------------------------------------------
create table public.event_ride_rotations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  leg public.ride_leg not null,
  -- The occurrence of this day goes to position 0; the following ones (by the rule of the
  -- repetition, removed and skipped ones included) to 1, 2, …; the ones before it backwards.
  starts_on date not null,
  updated_by_member_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint event_ride_rotations_event_fkey foreign key (event_id, household_id)
    references public.events (id, household_id) on delete cascade,
  constraint event_ride_rotations_updated_by_fkey foreign key (updated_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (updated_by_member_id),
  constraint event_ride_rotations_event_leg_key unique (event_id, leg)
);

-- Foreign keys: event_id is the leading column of the unique key.
create index event_ride_rotations_household_id_idx on public.event_ride_rotations (household_id);
create index event_ride_rotations_updated_by_member_id_idx
  on public.event_ride_rotations (updated_by_member_id) where updated_by_member_id is not null;

create trigger event_ride_rotations_set_updated_at
  before update on public.event_ride_rotations
  for each row execute function public.set_updated_at();

alter table public.event_ride_rotations enable row level security;

revoke all on table public.event_ride_rotations from anon, authenticated;

-- ---------------------------------------------------------------------------
-- event_ride_rotation_members: who is in a rotation, in order
-- ---------------------------------------------------------------------------
create table public.event_ride_rotation_members (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  leg public.ride_leg not null,
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  position smallint not null,
  member_id uuid not null,
  created_at timestamptz not null default now(),

  constraint event_ride_rotation_members_rotation_fkey foreign key (event_id, leg)
    references public.event_ride_rotations (event_id, leg) on delete cascade,
  constraint event_ride_rotation_members_event_fkey foreign key (event_id, household_id)
    references public.events (id, household_id) on delete cascade,
  constraint event_ride_rotation_members_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  -- At most 6 people (FN016 in set_event_ride() for the seventh).
  constraint event_ride_rotation_members_position_range check (position between 0 and 5),
  constraint event_ride_rotation_members_position_key unique (event_id, leg, position),
  constraint event_ride_rotation_members_member_key unique (event_id, leg, member_id)
);

-- Foreign keys: (event_id, leg) and event_id are leading columns of the unique keys.
create index event_ride_rotation_members_member_id_idx on public.event_ride_rotation_members (member_id);
create index event_ride_rotation_members_household_id_idx on public.event_ride_rotation_members (household_id);

alter table public.event_ride_rotation_members enable row level security;

revoke all on table public.event_ride_rotation_members from anon, authenticated;

-- ---------------------------------------------------------------------------
-- event_exceptions: a way that follows the series on a changed occurrence (R4)
-- ---------------------------------------------------------------------------
alter table public.event_exceptions
  add column escort_from_series boolean not null default false,
  add column pickup_from_series boolean not null default false;

alter table public.event_exceptions
  add constraint event_exceptions_escort_from_series check (
    not escort_from_series or (escort_member_id is null and not escort_undecided and not is_cancelled)
  ),
  add constraint event_exceptions_pickup_from_series check (
    not pickup_from_series or (pickup_member_id is null and not pickup_undecided and not is_cancelled)
  );

-- ---------------------------------------------------------------------------
-- events: a way left with one person by its rotation (CA-20)
-- ---------------------------------------------------------------------------
-- true = the way became «Sempre la stessa persona» because the others of its rotation left
-- the household (trigger household_members_leave_rotations): when that person leaves too,
-- the way becomes «Si decide ogni volta» instead of «nobody». Any other change of the way
-- puts it back to false (trigger events_ride_after_rotation_reset). Written only by the
-- database: no grant to the API roles (the grants of events are per column).
alter table public.events
  add column escort_after_rotation boolean not null default false,
  add column pickup_after_rotation boolean not null default false;

alter table public.events
  add constraint events_escort_after_rotation check (not escort_after_rotation or escort_member_id is not null),
  add constraint events_pickup_after_rotation check (not pickup_after_rotation or pickup_member_id is not null);

-- ---------------------------------------------------------------------------
-- notifications: ride_assigned (R6)
-- ---------------------------------------------------------------------------
-- As the HOW TO EXTEND note of the birthday_notifications_columns migration says: one branch
-- more in notifications_kind_fields, the new kind uses actor_member_id, event_id,
-- occurrence_date and ride_leg and no other legacy column. The other branches are copied as
-- they are from the reusable_list_notifications_columns migration (DB-13, the last one). The
-- constraints of the columns of DB-10, DB-11 and DB-13 need no change: their `else` keeps
-- their columns null for the new kind.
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
      -- DB-12: who chose, the occurrence and the way, nothing else.
      when 'ride_assigned' then
        actor_member_id is not null and event_id is not null and occurrence_date is not null
        and ride_leg is not null
        and num_nonnulls(todo_id, deadline_id, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, other_event_id, other_occurrence_date, subject_member_id) = 0
      else false
    end
  );

-- One unread ride_assigned per recipient, occurrence and way (a choice made again does not
-- add a second one; once read, a new choice gives a new one).
create unique index notifications_ride_assigned_key
  on public.notifications (recipient_member_id, event_id, occurrence_date, ride_leg)
  where kind = 'ride_assigned' and read_at is null;
