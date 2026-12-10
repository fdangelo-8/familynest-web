-- Issue #532 (DB-22 «Gamification», R3): the starting value of the counter of every existing
-- household: the things to do that are done and not «Solo io», plus the shopping things
-- taken, present today (the ones the jobs already deleted are gone and cannot be counted).
-- A household that already has 100 or more gets the milestone things_done 100 from the
-- trigger on household_tallies. Idempotent: an existing row is set to the same value.

insert into public.household_tallies (household_id, things_done)
select
  h.id,
  (
    select count(*)::integer
    from public.todos t
    where t.household_id = h.id
      and t.done_at is not null
      and not t.is_private
  )
  + (
    select count(*)::integer
    from public.shopping_items s
    where s.household_id = h.id
      and s.checked_at is not null
  )
from public.households h
on conflict (household_id) do update
  set things_done = excluded.things_done;
