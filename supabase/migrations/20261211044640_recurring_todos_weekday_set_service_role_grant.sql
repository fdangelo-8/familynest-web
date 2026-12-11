-- Issue #515 (DB-6, review of PR #758, point 1): the check constraint
-- recurring_todos_weekdays_valid calls private.is_weekday_set() as the role that writes. The
-- administrative key (service_role) keeps insert and update on public.recurring_todos (the
-- fixtures of the Playwright tests prepare their data with it, LEZIONI), so it needs the
-- execute privilege, otherwise every one of its writes fails with 42501. Same fix as
-- deadlines_reminder_days_valid (20261112221033) and child_school_days_valid (20261104164919).
-- Only the execute privilege: no usage on the schema private is needed to run a function
-- already bound by a constraint. anon and authenticated stay without it (they never write the
-- table directly).
grant execute on function private.is_weekday_set(smallint[]) to service_role;
