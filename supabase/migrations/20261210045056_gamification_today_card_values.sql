-- Issue #532 (DB-22 «Gamification», plan #501, R9): the new cards of Oggi that close with
-- the X. Only the values here, in a migration of their own (stable keys, decision on #148:
-- values of today_card are only added, never renamed nor removed, and never used in the
-- migration that adds them).
--   milestone            «Traguardo del Nest», one per milestone (milestone_id)
--   challenge_active     the challenge in progress, one per challenge and week (challenge_id
--                        and day = the Monday of the week)
--   challenge_end        the end of a challenge, one per challenge (challenge_id)
--   free_together        «Liberi insieme» of the weekend, one per week (day = the Monday)
--   resolutions_january  «Propositi di casa» of January, one per year (day = 1 January)

alter type public.today_card add value if not exists 'milestone';
alter type public.today_card add value if not exists 'challenge_active';
alter type public.today_card add value if not exists 'challenge_end';
alter type public.today_card add value if not exists 'free_together';
alter type public.today_card add value if not exists 'resolutions_january';
