-- Issue #869 (DB-8 #517, for A23 #556 «Link scaduto»): what «Chiedi un link nuovo» needs to
-- store.
--
-- 1. private.invitation_link_requests: one row each time a request from an expired
--    invitation really reached who invited, so public.request_invitation_link() (next
--    migration) can apply its limit: at most one notice every 24 hours and at most 3 notices
--    for the same invitation. Only which invitation, which household and when: no name, no
--    address, no token, nothing about who opened the link (minimisation, privacy skill).
--    The rows go with the invitation (cascade): when who invited sends a new link the
--    expired invitation becomes revoked and stays, with its rows, until the invitation or
--    the household is deleted. The schema private is not exposed by the Data API and no API
--    role has a privilege on the table; RLS is on with no policy.
-- 2. public.notifications: the new kind invitation_link_requested («Laura chiede un link
--    nuovo»). Who receives it: who invited (an adult with an account). actor_member_id: the
--    invited adult, still without an account, so the app reads the name from
--    household_members with the permissions of the reader (no text is copied). No other
--    column. The constraints of the columns of DB-6, DB-10, DB-11, DB-13 and DB-21 need no
--    change: their `else` keeps their columns null for the new kind.

-- ===========================================================================
-- 1. private.invitation_link_requests
-- ===========================================================================
create table private.invitation_link_requests (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- The limit counts the rows of one invitation (and the last one); leading column also
-- indexes the invitation_id foreign key.
create index invitation_link_requests_invitation_created_idx
  on private.invitation_link_requests (invitation_id, created_at);
-- Foreign key towards households (cascade when the household is deleted).
create index invitation_link_requests_household_id_idx
  on private.invitation_link_requests (household_id);

-- No policy: even with a privilege, an API role would read and write 0 rows.
alter table private.invitation_link_requests enable row level security;

revoke all on table private.invitation_link_requests from public, anon, authenticated, service_role;

-- ===========================================================================
-- 2. notifications: the new kind
-- ===========================================================================
-- The branches of the recurring_todos_tables migration (DB-6, the last one), unchanged, plus
-- invitation_link_requested: the invited adult as actor, nothing else.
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
      -- DB-8 (#869): the invited adult who asks for a new link, nothing else.
      when 'invitation_link_requested' then
        actor_member_id is not null
        and num_nonnulls(todo_id, deadline_id, event_id, occurrence_date, days_before, evening_date, free_from,
                         item_count, wishlist_reservation_id, ride_leg, other_event_id, other_occurrence_date,
                         subject_member_id) = 0
      else false
    end
  );
