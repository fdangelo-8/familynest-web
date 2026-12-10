-- Issue #522 (DB-12 «Turni», plan #501, R1): how «Lo porta» and «Lo riprende» of an event
-- that repeats are chosen (tu1-02, «Scegli come»).
--
-- - same_person: «Sempre la stessa persona» (events.escort_member_id / pickup_member_id);
-- - rotation:    «A turno», once each in the chosen order (event_ride_rotations, new);
-- - each_time:   «Si decide ogni volta» (events.escort_undecided / pickup_undecided).
--
-- Only additions in the future: the values are never renamed nor removed.

create type public.ride_mode as enum ('same_person', 'rotation', 'each_time');
