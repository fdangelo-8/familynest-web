-- Issue #521 (DB-11 «Compleanni e ricorrenze», plan #501, R1): the kind of a yearly
-- occasion of the household. Only the type here: the tables are in the occasions_tables
-- migration.
--   birthday     «Compleanno»  (the birthdays of the children come from their profile,
--                               household_members.birth_date, never from an occasion)
--   anniversary  «Anniversario»
--   name_day     «Onomastico»
--   other        «Altro»
--
-- Stable keys (as today_tile, decision on #148): a value is never renamed nor removed;
-- new values are only added, in a migration of their own.

create type public.occasion_kind as enum (
  'birthday',
  'anniversary',
  'name_day',
  'other'
);

comment on type public.occasion_kind is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';
