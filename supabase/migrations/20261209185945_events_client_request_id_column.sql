-- Issue #692 (DB-24, for F7b #691): an event created without network and sent more than
-- once by the queue on the phone is saved once, also when the answer of the server is
-- lost.
--
-- events.client_request_id: a random uuid made on the phone for one queued create_event.
-- Technical value, not personal data (privacy skill): it says nothing about the family.
-- Null for every event created as of today (the form with network, the imported events,
-- the splits of a series): nothing changes for them.
--
-- The unique index is per author: the same value sent by two people, or by two
-- households, makes two events; the same value sent twice by the same person makes one
-- (create_event, next migration). It also indexes the lookup of create_event.
-- RLS is already enabled on events (#86); policies are unchanged.

alter table public.events
  add column client_request_id uuid;

create unique index events_author_client_request_key
  on public.events (author_member_id, client_request_id)
  where client_request_id is not null;
