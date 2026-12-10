-- Issue #521 (DB-11 «Compleanni e ricorrenze», R7): the tile «Compleanni · Il prossimo» of
-- Oggi (og1-15). Only the value here, in a migration of its own (stable keys, decision on
-- #148: values of today_tile are only added, never renamed nor removed, and never used in
-- the migration that adds them).
--
-- Off by default with no other change: get_today_layout() gives every value of the enum,
-- and a tile without a saved row (or not among the defaults) is off, in the order of the
-- enum, so 'birthdays' comes after 'pets' among the tiles that are off.

alter type public.today_tile add value if not exists 'birthdays';
