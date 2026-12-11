-- Issue #516 (DB-7 «Novità» and «Proposte», plan #501), point 1: the types.
--
-- - release_kind: a small release (only the list of the Novità) or a major one (also the
--   sheet shown once, with 1 to 3 highlights).
-- - proposal_status: the life of a proposal. 'received' is the only state not yet read by
--   the team (never visible to other people); the others are set by the team from Supabase.
-- - proposal_area: the part of the app a proposal is about, set by the team (B6 question 13).
-- - preview_answer: the answer of an adult to a feature in preview («Funziona», «C'è un
--   problema»).
--
-- Only additions in the future: the values are never renamed nor removed.

create type public.release_kind as enum ('small', 'major');

create type public.proposal_status as enum (
  'received',
  'new',
  'reviewing',
  'planned',
  'in_progress',
  'released',
  'not_now'
);

create type public.proposal_area as enum ('today', 'calendar', 'home', 'spaces', 'settings');

create type public.preview_answer as enum ('ok', 'problem');
