-- Issue #523 (DB-13 «Liste da riusare», plan #501, R1): the icon of a list to use more than
-- once (borsa della piscina, valigia, zaino). Only the type here: the tables are in the
-- reusable_lists_tables migration.
--
-- reusable_list_icon:
--   generic   a list written by hand (no icon chooser, question 5): the default
--   swim      «Piscina»
--   beach     «Mare»
--   backpack  «Zaino»
--   mountain  «Montagna»
--   camping   «Campeggio»
--   travel    «Viaggio»
-- The six icons other than generic come from the ready lists (reusable_list_templates).
--
-- Stable keys (as today_tile, decision on #148): a value is never renamed nor removed; new
-- values are only added, in a migration of their own.

create type public.reusable_list_icon as enum (
  'generic',
  'swim',
  'beach',
  'backpack',
  'mountain',
  'camping',
  'travel'
);

comment on type public.reusable_list_icon is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';
