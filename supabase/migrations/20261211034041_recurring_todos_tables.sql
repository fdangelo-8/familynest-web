-- Issue #515 (DB-6 «Animali parte B: cose di ogni giorno a turno», requirement #460 part B,
-- design docs/design/telefono/animali/4-5-* and 4-6-*): the tables of the things to do that
-- repeat, done in turns.
--
-- - recurring_todos: a thing of every day («Cibo di Biscotto»): title, «Per chi è», the days
--   of the repetition, «Quando», «Come si alterna», the day from which the turn is counted
--   (starts_on) and «Avvisa chi è di turno».
-- - recurring_todo_members: «Chi»: with «A turno» the people in order (positions 0–5), with
--   «Per giorno della settimana» one person for each day of the repetition (weekday 1–7, ISO:
--   1 = Monday). Only adults (with or without an account) and children of the household, never
--   a pet: checked by save_recurring_todo() (22023).
-- - recurring_todo_checks: «Fatto», one per thing and day: who touched it and when. Only for
--   7 days: the job of 3:00 deletes the older ones (recurring_todos_functions_and_triggers
--   migration).
-- - private.recurring_todo_requests: the p_client_request_id of the saves already done (a
--   random uuid of the app, not personal data), so that the same save sent again does nothing
--   twice (DATABASE.md, «Retry idempotenti»). Deleted with the thing, with the member and by
--   the job of 3:00 after 7 days.
-- - notifications.recurring_todo_id: the thing of the notification recurring_todo_turn («tocca
--   a te»), with occurrence_date = the day. Only references: never the title.
--
-- The engine of the turn is the one of DB-12 (#522), which came first: private.rotation_turn()
-- and private.ride_rotation_index() (ride_rotations_engine_functions migration), used as they
-- are by private.recurring_todo_turn() in the next migration.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants
-- are in the recurring_todos_policies_and_grants migration: until then RLS denies every row to
-- the API roles, and the privileges given by default are revoked below. The app writes these
-- tables only through the functions, except the direct delete of a thing («Elimina»).
--
-- Same-household rule without triggers: every reference goes through a composite foreign key
-- that includes household_id. No composite primary key (LEZIONI, PostgREST): each table has an
-- id of its own and unique keys on the columns.
--
-- Deletions (no soft delete): household deleted → every row (`on delete cascade`). Thing
-- deleted → its people, its checks, its requests and its notifications. A member leaving the
-- household (also when the account is deleted): out of the turns (trigger
-- household_members_leave_recurring_todos, next migration, then the cascade); «Per chi è» and
-- «Fatto da» become null (`set null`): the thing and the check stay («Fatto alle 19:10»).
--
-- Stored personal data (privacy skill, legal opinion on #460 CA-L1 … CA-L12): a title written
-- by the adults, references to members already in the household, days, a time, and for each
-- check who touched it and when (7 days). No note, no place, no health data, no history, no
-- points, no streaks. Children are only in the turns (name and colour are already in the
-- household): they are never the author of a check (only an adult with an account touches
-- it) and never receive a notification. Titles are never written to logs, errors,
-- notifications or URLs.

-- ---------------------------------------------------------------------------
-- Used by the check constraints (so it must exist before the tables): true when p_days is a
-- non-empty set of days of the week (1 … 7), without nulls or repetitions, in ascending order.
-- ---------------------------------------------------------------------------
create or replace function private.is_weekday_set(p_days smallint[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_days is not null
    and array_ndims(p_days) = 1
    and cardinality(p_days) between 1 and 7
    and array_position(p_days, null) is null
    and p_days = array(select distinct d from unnest(p_days) as d order by d)
    and p_days[1] >= 1
    and p_days[cardinality(p_days)] <= 7,
    false
  );
$$;

revoke execute on function private.is_weekday_set(smallint[]) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- recurring_todos: the things of every day of a household
-- ---------------------------------------------------------------------------
create table public.recurring_todos (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  title text not null,
  -- «Per chi è»: any member of the household (usually a pet), optional. Null when that member
  -- leaves (open question 11 of #460: the thing stays without «Per chi è»).
  for_member_id uuid,
  repeat public.recurring_todo_repeat not null,
  -- The days of the repetition (ISO, 1 = Monday), sorted: the seven days for «Ogni giorno».
  weekdays smallint[] not null,
  time_slot public.recurring_todo_time not null default 'anytime',
  -- Only for «Alle hh:mm», in steps of 5 minutes.
  at_time time,
  rotation public.recurring_todo_rotation not null,
  -- The day (Europe/Rome) from which «A turno» is counted: its day of the repetition goes to
  -- the first person. Set to today by every save that changes people, order, days or mode,
  -- and when a member of the turn leaves.
  starts_on date not null,
  -- «Avvisa chi è di turno»: only with a time («In qualsiasi momento» has none).
  notify boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Target of the composite foreign keys of the other tables.
  constraint recurring_todos_id_household_key unique (id, household_id),
  constraint recurring_todos_for_member_fkey foreign key (for_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (for_member_id),
  -- Stored normalised as todos.title.
  constraint recurring_todos_title_normalized check (title = btrim(regexp_replace(title, '\s+', ' ', 'g'))),
  constraint recurring_todos_title_length check (char_length(title) between 1 and 80),
  constraint recurring_todos_weekdays_valid check (private.is_weekday_set(weekdays)),
  constraint recurring_todos_daily_all_days check (repeat <> 'daily' or weekdays = '{1,2,3,4,5,6,7}'::smallint[]),
  constraint recurring_todos_at_time_only_at check ((time_slot = 'at') = (at_time is not null)),
  constraint recurring_todos_at_time_step check (
    at_time is null
    or (extract(second from at_time) = 0 and extract(minute from at_time)::integer % 5 = 0)
  ),
  constraint recurring_todos_notify_needs_time check (not notify or time_slot <> 'anytime')
);

-- Foreign key towards households (cascade), RLS policies, the limit of 30 and the jobs.
create index recurring_todos_household_id_idx on public.recurring_todos (household_id);
-- Foreign key towards household_members (set null) and the profile of the pet.
create index recurring_todos_for_member_id_idx
  on public.recurring_todos (for_member_id) where for_member_id is not null;
-- The reminders: only the things with «Avvisa chi è di turno».
create index recurring_todos_notify_idx on public.recurring_todos (household_id) where notify;

create trigger recurring_todos_set_updated_at
  before update on public.recurring_todos
  for each row execute function public.set_updated_at();

alter table public.recurring_todos enable row level security;

revoke all on table public.recurring_todos from anon, authenticated;

-- ---------------------------------------------------------------------------
-- recurring_todo_members: «Chi»
-- ---------------------------------------------------------------------------
create table public.recurring_todo_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  todo_id uuid not null,
  member_id uuid not null,
  -- «A turno»: the place in the order (0 = the first). Null with «Per giorno della settimana».
  position smallint,
  -- «Per giorno della settimana»: the day (ISO, 1 = Monday). Null with «A turno».
  weekday smallint,
  created_at timestamptz not null default now(),

  constraint recurring_todo_members_todo_fkey foreign key (todo_id, household_id)
    references public.recurring_todos (id, household_id) on delete cascade,
  constraint recurring_todo_members_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  constraint recurring_todo_members_position_or_weekday check (num_nonnulls(position, weekday) = 1),
  -- At most 6 people in a turn (FN016 in save_recurring_todo() for the seventh, as DB-12).
  constraint recurring_todo_members_position_range check (position between 0 and 5),
  constraint recurring_todo_members_weekday_range check (weekday between 1 and 7),
  -- One person per place and per day. Also the index of the foreign key towards the thing
  -- (leading column todo_id).
  constraint recurring_todo_members_todo_position_key unique (todo_id, position),
  constraint recurring_todo_members_todo_weekday_key unique (todo_id, weekday)
);

-- «A turno»: every person once.
create unique index recurring_todo_members_todo_member_rotation_key
  on public.recurring_todo_members (todo_id, member_id) where position is not null;
-- Foreign key towards household_members (cascade) and the member that leaves.
create index recurring_todo_members_member_id_idx on public.recurring_todo_members (member_id);
-- RLS policies.
create index recurring_todo_members_household_id_idx on public.recurring_todo_members (household_id);

alter table public.recurring_todo_members enable row level security;

revoke all on table public.recurring_todo_members from anon, authenticated;

-- ---------------------------------------------------------------------------
-- recurring_todo_checks: «Fatto», one per thing and day
-- ---------------------------------------------------------------------------
create table public.recurring_todo_checks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  todo_id uuid not null,
  -- The day of the check (Europe/Rome): always the day it was made (set_recurring_todo_done()).
  done_on date not null,
  -- The adult with an account who touched it, also out of turn. Null when that member leaves
  -- (or deletes the account): the row shows «Fatto alle 19:10».
  done_by_member_id uuid,
  done_at timestamptz not null default now(),
  created_at timestamptz not null default now(),

  constraint recurring_todo_checks_todo_fkey foreign key (todo_id, household_id)
    references public.recurring_todos (id, household_id) on delete cascade,
  constraint recurring_todo_checks_done_by_fkey foreign key (done_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (done_by_member_id),
  -- One check per thing and day. Also the index of the foreign key towards the thing.
  constraint recurring_todo_checks_todo_day_key unique (todo_id, done_on)
);

-- Foreign key towards household_members (set null).
create index recurring_todo_checks_done_by_member_id_idx
  on public.recurring_todo_checks (done_by_member_id) where done_by_member_id is not null;
-- RLS policies and the job of one household.
create index recurring_todo_checks_household_id_idx on public.recurring_todo_checks (household_id);
-- The job of 3:00 across households (checks older than 7 days).
create index recurring_todo_checks_done_on_idx on public.recurring_todo_checks (done_on);

alter table public.recurring_todo_checks enable row level security;

revoke all on table public.recurring_todo_checks from anon, authenticated;

-- ---------------------------------------------------------------------------
-- private.recurring_todo_requests: the saves already done (idempotency)
-- ---------------------------------------------------------------------------
-- In the private schema, with row level security on and no policy, and no privilege for any
-- API role: only save_recurring_todo() (owner: postgres) reads and writes it.
create table private.recurring_todo_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  client_request_id uuid not null,
  todo_id uuid not null,
  created_at timestamptz not null default now(),

  constraint recurring_todo_requests_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  constraint recurring_todo_requests_todo_fkey foreign key (todo_id, household_id)
    references public.recurring_todos (id, household_id) on delete cascade,
  -- Also the index of the foreign key towards the member (leading column).
  constraint recurring_todo_requests_member_request_key unique (member_id, client_request_id)
);

create index recurring_todo_requests_household_id_idx on private.recurring_todo_requests (household_id);
create index recurring_todo_requests_todo_id_idx on private.recurring_todo_requests (todo_id);
create index recurring_todo_requests_created_at_idx on private.recurring_todo_requests (created_at);

alter table private.recurring_todo_requests enable row level security;

revoke all on table private.recurring_todo_requests from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- notifications: recurring_todo_turn («Cibo di Biscotto: tocca a te, alle 19:00»)
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column recurring_todo_id uuid;

-- Same-household rule without triggers; the notification goes with the thing.
alter table public.notifications
  add constraint notifications_recurring_todo_fkey foreign key (recurring_todo_id, household_id)
    references public.recurring_todos (id, household_id) on delete cascade;

create index notifications_recurring_todo_id_idx
  on public.notifications (recurring_todo_id) where recurring_todo_id is not null;

-- As the HOW TO EXTEND note of the birthday_notifications_columns migration says: one branch
-- more in notifications_kind_fields, the new kind uses only occurrence_date (the day) among
-- the legacy columns. The other branches are copied as they are from the helpers_tables
-- migration (DB-21, the last one). The constraints of the columns of DB-10, DB-11, DB-13 and
-- DB-21 need no change: their `else` keeps their columns null for the new kind.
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
      -- DB-21: the occurrence and the way the helper answered on (no actor: the helper is not a
      -- member; helper_id in notifications_helper_fields).
      when 'helper_accepted' then
        event_id is not null and occurrence_date is not null and ride_leg is not null
        and num_nonnulls(actor_member_id, todo_id, deadline_id, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, other_event_id, other_occurrence_date, subject_member_id) = 0
      when 'helper_declined' then
        event_id is not null and occurrence_date is not null and ride_leg is not null
        and num_nonnulls(actor_member_id, todo_id, deadline_id, days_before, evening_date, free_from, item_count,
                         wishlist_reservation_id, other_event_id, other_occurrence_date, subject_member_id) = 0
      -- DB-21: no legacy column (helper_id, and helper_expires_at for helper_expiring).
      when 'helper_expiring' then
        num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date,
                     free_from, item_count, wishlist_reservation_id, ride_leg, other_event_id,
                     other_occurrence_date, subject_member_id) = 0
      when 'helper_link_requested' then
        num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date,
                     free_from, item_count, wishlist_reservation_id, ride_leg, other_event_id,
                     other_occurrence_date, subject_member_id) = 0
      -- DB-6: the day of the thing, nothing else (recurring_todo_id in
      -- notifications_recurring_todo_fields).
      when 'recurring_todo_turn' then
        occurrence_date is not null
        and num_nonnulls(actor_member_id, todo_id, deadline_id, event_id, days_before, evening_date, free_from,
                         item_count, wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      else false
    end
  );

-- The column of DB-6: only its kind uses it, and always.
alter table public.notifications
  add constraint notifications_recurring_todo_fields check (
    case kind
      when 'recurring_todo_turn' then recurring_todo_id is not null
      else recurring_todo_id is null
    end
  );

-- One per thing, recipient and day, whatever the number of runs of the job (CA-27).
create unique index notifications_recurring_todo_turn_key
  on public.notifications (recipient_member_id, recurring_todo_id, occurrence_date)
  where kind = 'recurring_todo_turn';
