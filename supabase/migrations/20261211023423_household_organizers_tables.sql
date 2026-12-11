-- Issue #752 («Chi organizza»: one save for the roles, from A18 #551 and PR #750), part 1
-- of 3: the table of the requests already done.
--
-- public.set_household_organizers() (next migration) takes p_client_request_id: the same
-- value again from the same adult gives the saved result and changes nothing (DATABASE.md,
-- «Retry idempotenti»). This table keeps, for each save that went through, who made it and
-- its request id: a random uuid of the app, not personal data. Nothing else (no list of
-- members, no roles).
--
-- In the private schema, with row level security on and no policy, and no privilege for
-- any API role: only the function (owner: postgres) reads and writes it. The rows go with
-- the member (on delete cascade: «Esci dalla casa», «Togli», deletion of the account) and
-- with the household.

create table private.household_organizer_requests (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null,
  client_request_id uuid not null,
  created_at timestamptz not null default now(),

  constraint household_organizer_requests_member_fkey foreign key (member_id, household_id)
    references public.household_members (id, household_id) on delete cascade,
  constraint household_organizer_requests_member_request_key unique (member_id, client_request_id)
);

-- member_id is the first column of the unique key above, which serves its foreign key.
create index household_organizer_requests_household_id_idx
  on private.household_organizer_requests (household_id);

alter table private.household_organizer_requests enable row level security;

revoke all on table private.household_organizer_requests from public, anon, authenticated, service_role;
