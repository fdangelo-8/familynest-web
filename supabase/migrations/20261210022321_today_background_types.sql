-- Issue #533 (DB-23 «Sfondo come preferenza personale», plan #501), for B23 #400: the
-- types of the background of Oggi («Sfondo di Oggi», sf1-01) and of the tint of the
-- «Semplice» background (sf1-10). Only types here (convenzioni-supabase): the columns are
-- in the profiles_today_background_columns migration.
--
-- STABLE KEYS (decision on #148): the local copy of Oggi and the native shell (#148, N4)
-- may store these values. A value of today_background and today_background_tint is never
-- renamed nor removed: new values are only added, in a migration of their own
-- (`alter type ... add value`), never in the same migration that uses them.

-- The five tiles of «Sfondo di Oggi» (sf1-01), in their order:
--   house  «La casa»          «La nostra, di sempre», the only scene at launch
--   sea    «Il mare»
--   city   «La città»
--   plain  «Semplice»         a flat tint, today_background_tint
--   photo  «Una vostra foto»  the photo stays on the phone (decision 69): only the choice
create type public.today_background as enum (
  'house',
  'sea',
  'city',
  'plain',
  'photo'
);

comment on type public.today_background is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

-- The five tints of «Semplice» (sf1-10, decision 120), in their order. The colours are
-- of the page, not of the database.
--   sage      «Salvia»
--   sky       «Cielo»
--   sand      «Sabbia»
--   lavender  «Lavanda»
--   grey      «Grigio»
create type public.today_background_tint as enum (
  'sage',
  'sky',
  'sand',
  'lavender',
  'grey'
);

comment on type public.today_background_tint is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';
