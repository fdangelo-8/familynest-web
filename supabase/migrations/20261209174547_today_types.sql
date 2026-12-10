-- Issue #514 (DB-5 «Oggi e benvenuto», plan #501): the types of the personal layout of
-- Oggi, of the cards that close and of the starter list of who joins with an invitation.
-- Only types here (CA-26): the tables are in the today_tables migration.
--
-- STABLE KEYS (decision on #148): the local copy of Oggi, also used by the native widget,
-- stores these values. A value of today_tile, today_tile_size and today_card is never
-- renamed nor removed: new values are only added, in a migration of their own
-- (`alter type ... add value`), never in the same migration that uses them. The app ignores
-- without error a value it does not know (A1 #534).

-- The tiles of Oggi («Personalizza Oggi», og1-15), in the order of the catalogue. The
-- order of the enum is the order of the tiles that are off in get_today_layout().
--   day        «La giornata»       always first, only its size changes
--   my_things  «Le mie cose»
--   shopping   «Spesa»
--   deadlines  «Scadenze»
--   pets       «Animali»           off by default
create type public.today_tile as enum (
  'day',
  'my_things',
  'shopping',
  'deadlines',
  'pets'
);

comment on type public.today_tile is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

-- The size of a tile («Misura», og1-16): «Esteso» or «Solo il conto».
create type public.today_tile_size as enum (
  'expanded',
  'count_only'
);

comment on type public.today_tile_size is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

-- The cards of Oggi that close with the X.
--   morning_digest   «Sintesi del mattino» (mn1-19), one per morning
--   welcome          «Marco ti ha tenuto il posto» (ap1-31), once
--   household_empty  «È ancora tutto da riempire» (ap1-35), once
--   member_joined    «Laura è entrata» (ap1-33), one per adult who joined
--   overlap          two events at the same time tomorrow (mn1-23), one per pair and day
create type public.today_card as enum (
  'morning_digest',
  'welcome',
  'household_empty',
  'member_joined',
  'overlap'
);

comment on type public.today_card is
  'Stable keys (#148): values are never renamed nor removed, only added in a migration of their own.';

-- The three steps of «Per cominciare» of who joins with an invitation (ap1-31, ap1-32).
--   calendar       «Collega il tuo calendario» (written by the database)
--   notifications  «Scegli quando avvisarti»
--   week           «Guarda la settimana di tutti»
create type public.join_step as enum (
  'calendar',
  'notifications',
  'week'
);
