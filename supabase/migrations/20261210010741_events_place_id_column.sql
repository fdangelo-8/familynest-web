-- Issue #530 (DB-20 «Luoghi»): the optional link of an event to a place of the household.
--
-- events.place_id: the place chosen in the field «Dove» (cc1-35), or null (a text written
-- by hand, an imported event, every event as of today). events.location stays and is
-- always the text shown and synchronised: with a place it is the name of the place, never
-- its address (rules in the trigger of the events_place_functions migration).
--
-- Same-household rule without triggers: the composite foreign key includes household_id,
-- so an event never points to a place of another household (23503). When the place is
-- deleted only place_id becomes null; the event and its text «Dove» stay.
-- RLS is already enabled on events (#86); the policies are unchanged.

alter table public.events
  add column place_id uuid;

alter table public.events
  add constraint events_place_fkey foreign key (place_id, household_id)
    references public.places (id, household_id) on delete set null (place_id);

-- Foreign key (set null when the place is deleted), the renaming of a place and «Gli
-- impegni qui» (list_place_events).
create index events_place_id_idx on public.events (place_id);
