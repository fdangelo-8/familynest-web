-- Decision A of Francesco (comment on #617, 30/11), data only: the households that became
-- «in coppia» after 20261127151328 (couples_become_equal) by losing a member, before the
-- trigger of the couples_equal_after_delete migration existed, may have only one of the two
-- organising. Here both organise. Same statement as 20261127151328: the households that are
-- not in a couple do not change, and a second run finds nothing to change.
--
-- Runs as the owner (postgres): the guard triggers of household_members trust it, and
-- private.household_is_couple() sees every member.

update public.household_members m
set is_admin = true
where not m.is_admin
  and m.kind = 'adult'
  and m.user_id is not null
  and private.household_is_couple(m.household_id);
