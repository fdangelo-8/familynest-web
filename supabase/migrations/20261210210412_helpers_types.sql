-- Issue #531 (DB-21 «Aiutanti», nonni e babysitter, plan #501), point 1: the types.
--
-- - helper_relation: who the helper is for the family (cc1-20). Shown as written by the
--   adults next to the name; gender and «Papà di …» are not saved (open question 3).
-- - helper_access_duration: how long the link works, chosen when the helper is invited or
--   renewed. Never saved: the database turns it into household_helpers.expires_at.
-- - helper_response: «Ok, ci penso io» (yes) or «Non posso» (no) on one occurrence.
-- - helper_response_outcome: what respond_helper_occurrence() returns instead of an error
--   (security review of #531, point 2): saved, unavailable (unknown, closed, revoked or
--   expired link, occurrence not entrusted to the helper or out of the 7 days), already
--   started, too many changes (more than 10 on the same occurrence), rate limited (30
--   answers of the same link in 60 minutes).
--
-- Only additions in the future: the values are never renamed nor removed.

create type public.helper_relation as enum ('grandparent', 'babysitter', 'aunt_uncle', 'friend');

create type public.helper_access_duration as enum ('one_month', 'three_months', 'until_june');

create type public.helper_response as enum ('yes', 'no');

create type public.helper_response_outcome as enum (
  'saved',
  'unavailable',
  'already_started',
  'too_many_changes',
  'rate_limited'
);
