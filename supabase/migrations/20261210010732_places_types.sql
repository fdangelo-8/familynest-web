-- Issue #530 (DB-20 «Luoghi», for page B20 #383 and the field «Dove» of A2 #535 and A3
-- #536): the types of a place.
--
-- place_category, «Che posto è» (cc1-34, ap1-07). No health value, not even in the type.
--   home      «Casa»
--   school    «Scuola» (never with an address nor with the name of the school: answer 64 of
--             decisioni-fable.md, enforced by the table)
--   sport     «Sport»
--   activity  «Attività»
--   family    «Famiglia»
--   shop      «Negozio»
--   other     «Altro»
--
-- travel_mode, how «Quanto ci vuole da casa» is meant: only the two drawn (question 3 of
-- the issue). Bike or public transport come later with a new value.
--   car   «in auto»
--   walk  «a piedi»

create type public.place_category as enum (
  'home',
  'school',
  'sport',
  'activity',
  'family',
  'shop',
  'other'
);

create type public.travel_mode as enum (
  'car',
  'walk'
);
