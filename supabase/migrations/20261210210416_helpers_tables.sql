-- Issue #531 (DB-21 «Aiutanti», nonni e babysitter, point 2): the tables of the helpers, the
-- number for the emergencies of the adults and the columns of the four notifications.
--
-- A helper is NOT a member (point 0): no row of household_members, no account, no user_id.
-- No existing policy changes: current_household_id() and private.is_household_member() never
-- see a helper. A helper reads and writes only through the 3 functions of the page without
-- account (helpers_rpc_functions migration), from the token of the link.
--
-- - public.household_helpers: the helpers of a household (at most 4, FN018 in
--   create_helper()). Name and relation only: no colour, email or phone. expires_at is always
--   there (00:00 Europe/Rome of the day after the last valid day), computed by the database.
--   last_seen_at («Ultima visita»): only the last time, written by get_helper_page() at most
--   once a minute; never an address, a browser or a place.
-- - private.helper_links: the links. Never exposed by the API (private schema, RLS on, no
--   privilege, not even service_role), as accepted by the security review of 09/12 and by
--   the decision of the coordinator on #531 (review 1 of PR #743): the token is saved here,
--   so «Manda di nuovo il link» (get_helper_link()) gives the same link again and only
--   «Rigenera il link» or a renewal change it. The token (64 lower-case hexadecimal
--   characters, 256 random bits made by the database) leaves the database only as the
--   result of the functions of the adults of 5.1, never in a log, an error or a
--   notification, and is looked up only by equality. A link is closed with 'renewed' (renewal or new link) or 'revoked' (the helper is
--   removed: every link of the helper, also the ones closed before); helper_id becomes null
--   when the helper is deleted, so a revoked link still answers «revoked» until the job
--   removes it (30 days); a link without helper that is not revoked answers «unknown». One
--   open link per helper.
--   A link is ACTIVE when it is open, its helper exists and now() < expires_at.
-- - private.helper_link_writes: one row per answer saved through a link, for the limit of 30
--   answers in 60 minutes (security review of #531, point 6). No personal data; rows older
--   than one hour are deleted by respond_helper_occurrence() and by the job.
-- - public.event_helpers: the helper of one way («Lo porta» escort, «Lo riprende» pickup)
--   of an event, for the whole series. One helper per way. Only on events «Tutto il Nest»,
--   not imported (set_event_helper() and the triggers of the functions migration).
-- - public.helper_responses: the answer of the helper on one occurrence and way
--   (occurrence_date = day of the series in Europe/Rome, as event_exceptions). It goes with
--   the row of event_helpers it answers (another helper on the way: the answers go).
-- - household_members.emergency_phone: the number for the emergencies of an adult with an
--   account, written only by that adult with set_my_emergency_phone(). Shown on the page of
--   every helper with an active link of the household, and only there (status 'active').
-- - notifications.helper_id, helper_expires_at: the helper of the four new kinds; the expiry
--   that a helper_expiring is about (it makes the job idempotent and comes again after a
--   renewal).
--
-- Same-household rule without triggers: every reference goes through a composite foreign key
-- that includes household_id. No composite primary key (LEZIONI, PostgREST): each table has
-- an id of its own and unique keys on the columns.
--
-- Deletions (no soft delete): household deleted → everything. Helper deleted (revocation, or
-- 30 days after the expiry by the job) → its ways, its answers and its notifications
-- (cascade); its links stay closed without helper until the job removes them. Event deleted
-- → its ways and answers. Adult who created the helper deleted → created_by_member_id null.
--
-- RLS is enabled here, in the same migration that creates each table. Policies and grants
-- are in the helpers_policies_and_grants migration: until then RLS denies every row to the
-- API roles, and the privileges given by default are revoked below.
--
-- Stored personal data (privacy skill, issue #531 «Dati personali»): the name and the
-- relation of the helper, written by the adults; the answers and the last visit of the
-- helper; the optional emergency number of an adult. No email, phone, address, place or
-- health data of anybody; nothing about the children beyond what the events already have.

-- ---------------------------------------------------------------------------
-- household_helpers
-- ---------------------------------------------------------------------------
create table public.household_helpers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null,
  relation public.helper_relation not null,
  expires_at timestamptz not null,
  last_seen_at timestamptz,
  created_by_member_id uuid,
  -- The p_client_request_id of the create_helper() that made the helper (a random uuid of
  -- the app, not personal data): the same request again by the same adult gives the saved
  -- helper, never a second one (DATABASE.md, «Retry idempotenti»).
  client_request_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint household_helpers_id_household_key unique (id, household_id),
  constraint household_helpers_created_by_fkey foreign key (created_by_member_id, household_id)
    references public.household_members (id, household_id) on delete set null (created_by_member_id),
  constraint household_helpers_name_normalized check (name = btrim(regexp_replace(name, '\s+', ' ', 'g'))),
  constraint household_helpers_name_length check (char_length(name) between 1 and 40),
  -- 00:00 Europe/Rome of the day after the last valid day.
  constraint household_helpers_expires_at_midnight check (
    (expires_at at time zone 'Europe/Rome')::time = time '00:00'
  )
);

create index household_helpers_household_id_idx on public.household_helpers (household_id);
create index household_helpers_created_by_member_id_idx
  on public.household_helpers (created_by_member_id) where created_by_member_id is not null;
create index household_helpers_expires_at_idx on public.household_helpers (expires_at);
create unique index household_helpers_client_request_key
  on public.household_helpers (created_by_member_id, client_request_id)
  where client_request_id is not null;

create trigger household_helpers_set_updated_at
  before update on public.household_helpers
  for each row execute function public.set_updated_at();

alter table public.household_helpers enable row level security;

revoke all on table public.household_helpers from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- private.helper_links
-- ---------------------------------------------------------------------------
create table private.helper_links (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  helper_id uuid,
  token text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  closed_at timestamptz,
  closed_reason text,
  relay_requested_at timestamptz,
  -- The p_client_request_id of the regenerate_helper_link() or renew_helper_access() that
  -- opened the link: the same request again gives the saved result (DATABASE.md).
  client_request_id uuid,
  created_at timestamptz not null default now(),

  constraint helper_links_helper_fkey foreign key (helper_id, household_id)
    references public.household_helpers (id, household_id) on delete set null (helper_id),
  constraint helper_links_token_key unique (token),
  constraint helper_links_token_format check (token ~ '^[0-9a-f]{64}$'),
  constraint helper_links_closed_reason_valid check (closed_reason in ('renewed', 'revoked')),
  constraint helper_links_closed_iff_reason check ((closed_at is null) = (closed_reason is null))
);

-- One open link per helper.
create unique index helper_links_one_open_key on private.helper_links (helper_id) where closed_at is null;
create index helper_links_helper_id_idx on private.helper_links (helper_id) where helper_id is not null;
create index helper_links_household_id_idx on private.helper_links (household_id);
create index helper_links_closed_at_idx on private.helper_links (closed_at) where closed_at is not null;
create unique index helper_links_client_request_key
  on private.helper_links (helper_id, client_request_id)
  where client_request_id is not null;

alter table private.helper_links enable row level security;

revoke all on table private.helper_links from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- private.helper_link_writes
-- ---------------------------------------------------------------------------
create table private.helper_link_writes (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references private.helper_links (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index helper_link_writes_link_created_idx on private.helper_link_writes (link_id, created_at);
create index helper_link_writes_created_at_idx on private.helper_link_writes (created_at);

alter table private.helper_link_writes enable row level security;

revoke all on table private.helper_link_writes from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- event_helpers
-- ---------------------------------------------------------------------------
create table public.event_helpers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  ride_leg public.ride_leg not null,
  helper_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  created_at timestamptz not null default now(),

  constraint event_helpers_event_fkey foreign key (event_id, household_id)
    references public.events (id, household_id) on delete cascade,
  constraint event_helpers_helper_fkey foreign key (helper_id, household_id)
    references public.household_helpers (id, household_id) on delete cascade,
  -- One helper per way, for the whole series.
  constraint event_helpers_event_leg_key unique (event_id, ride_leg),
  -- Target of the foreign key of helper_responses.
  constraint event_helpers_event_leg_helper_key unique (event_id, ride_leg, helper_id)
);

-- Foreign keys: event_id is the leading column of the unique keys.
create index event_helpers_helper_id_idx on public.event_helpers (helper_id);
create index event_helpers_household_id_idx on public.event_helpers (household_id);

alter table public.event_helpers enable row level security;

revoke all on table public.event_helpers from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- helper_responses
-- ---------------------------------------------------------------------------
create table public.helper_responses (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  occurrence_date date not null,
  ride_leg public.ride_leg not null,
  helper_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  response public.helper_response not null,
  -- How many times the answer was written (the first one counts 1); at most 10.
  change_count smallint not null default 1,
  responded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint helper_responses_event_fkey foreign key (event_id, household_id)
    references public.events (id, household_id) on delete cascade,
  constraint helper_responses_helper_fkey foreign key (helper_id, household_id)
    references public.household_helpers (id, household_id) on delete cascade,
  constraint helper_responses_event_helper_fkey foreign key (event_id, ride_leg, helper_id)
    references public.event_helpers (event_id, ride_leg, helper_id) on delete cascade,
  constraint helper_responses_occurrence_key unique (event_id, occurrence_date, ride_leg),
  constraint helper_responses_change_count_range check (change_count between 1 and 10)
);

-- Foreign keys: event_id is the leading column of the unique key; (event_id, ride_leg,
-- helper_id) has its own index.
create index helper_responses_event_leg_helper_idx on public.helper_responses (event_id, ride_leg, helper_id);
create index helper_responses_helper_id_idx on public.helper_responses (helper_id);
create index helper_responses_household_id_idx on public.helper_responses (household_id);
create index helper_responses_occurrence_date_idx on public.helper_responses (occurrence_date);

create trigger helper_responses_set_updated_at
  before update on public.helper_responses
  for each row execute function public.set_updated_at();

alter table public.helper_responses enable row level security;

revoke all on table public.helper_responses from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- household_members.emergency_phone
-- ---------------------------------------------------------------------------
-- Same format as the phone of the teachers (contacts.phone): 1-20 characters, digits,
-- spaces, `. - / ( )`, a leading `+`, 6-15 digits. Only an adult with an account. Not in the
-- column privileges of insert and update: only set_my_emergency_phone() writes it. Read by
-- the adults of the household like the other columns (open question 9).
alter table public.household_members
  add column emergency_phone text;

alter table public.household_members
  add constraint household_members_emergency_phone_owner check (
    emergency_phone is null or (kind = 'adult' and user_id is not null)
  ),
  add constraint household_members_emergency_phone_normalized check (
    emergency_phone is null or emergency_phone = btrim(regexp_replace(emergency_phone, '\s+', ' ', 'g'))
  ),
  add constraint household_members_emergency_phone_length check (
    emergency_phone is null or char_length(emergency_phone) between 1 and 20
  ),
  add constraint household_members_emergency_phone_characters check (
    emergency_phone is null or emergency_phone ~ '^\+?[0-9 ./()-]+$'
  ),
  add constraint household_members_emergency_phone_digits check (
    emergency_phone is null
    or char_length(regexp_replace(emergency_phone, '[^0-9]', '', 'g')) between 6 and 15
  );

-- ---------------------------------------------------------------------------
-- notifications: the four kinds of the helpers
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column helper_id uuid,
  add column helper_expires_at timestamptz;

alter table public.notifications
  add constraint notifications_helper_fkey foreign key (helper_id, household_id)
    references public.household_helpers (id, household_id) on delete cascade;

create index notifications_helper_id_idx on public.notifications (helper_id) where helper_id is not null;

-- As the HOW TO EXTEND note of the birthday_notifications_columns migration says: one branch
-- more in notifications_kind_fields for each new kind, with the legacy columns it uses; the
-- other branches are copied as they are from the ride_rotations_tables migration (DB-12, the
-- last one). helper_id and helper_expires_at have their own constraint below; the
-- constraints of the columns of DB-10, DB-11 and DB-13 need no change: their `else` keeps
-- their columns null for the new kinds.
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
      else false
    end
  );

-- The columns of DB-21: helper_id for the four kinds of the helpers and for no other;
-- helper_expires_at only for helper_expiring.
alter table public.notifications
  add constraint notifications_helper_fields check (
    case kind
      when 'helper_accepted' then helper_id is not null and helper_expires_at is null
      when 'helper_declined' then helper_id is not null and helper_expires_at is null
      when 'helper_expiring' then helper_id is not null and helper_expires_at is not null
      when 'helper_link_requested' then helper_id is not null and helper_expires_at is null
      else num_nonnulls(helper_id, helper_expires_at) = 0
    end
  );

-- One unread answer per recipient, occurrence and way: a new answer replaces it.
create unique index notifications_helper_answer_key
  on public.notifications (recipient_member_id, event_id, occurrence_date, ride_leg)
  where kind in ('helper_accepted', 'helper_declined') and read_at is null;

-- One helper_expiring per recipient, helper and expiry: the job may run every hour; after a
-- renewal it comes again for the new expiry; a new link (same expiry) does not repeat it.
create unique index notifications_helper_expiring_key
  on public.notifications (recipient_member_id, helper_id, helper_expires_at)
  where kind = 'helper_expiring';
