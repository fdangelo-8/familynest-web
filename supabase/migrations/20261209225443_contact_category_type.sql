-- Issue #529 (DB-19 «Contatti», for page B19 #385): the category of a contact.
--
-- The five groups of the contacts page (cc1-16). There is no health category, not even in
-- the type (decision D1, answer 54 of decisioni-fable.md): a doctor or a paediatrician is
-- never proposed.
--   school_sports  «Scuola e sport» (the teachers of the children are always here)
--   home           «Casa»
--   family_friends «Famiglia e amici»
--   car_paperwork  «Auto e pratiche»
--   other          «Altro»

create type public.contact_category as enum (
  'school_sports',
  'home',
  'family_friends',
  'car_paperwork',
  'other'
);
