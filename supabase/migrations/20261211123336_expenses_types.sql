-- Issue #528 (DB-18 «Conti», plan #501; page B18 #379; design
-- docs/design/telefono/funzioni-fase-c/cc1-29 … cc1-33 and
-- docs/design/computer/contatti-documenti-conti-luoghi-p12-16, 08–11): the types of «Conti
-- chiari», the expenses of the household.
--
-- Enum values are only ever added, never renamed or removed (DATABASE.md). A new value goes
-- in a migration of its own (`alter type ... add value`), never in the same migration that
-- uses it.

-- «Categoria»: the six categories drawn by Fable (cc1-29), in their order. No category about
-- health or pharmacy (#379, «Rischi · Privacy»: no masked health data; a medical expense goes
-- in «Altro»), none about identity.
--   groceries «Spesa»
--   home      «Casa»
--   children  «Figli»
--   pets      «Animali»
--   car       «Auto»
--   other     «Altro»
create type public.expense_category as enum ('groceries', 'home', 'children', 'pets', 'car', 'other');
