-- Errors of the database without personal data in the detail (issue #706).
--
-- When a write fails on a constraint (class 23: 23502 not null, 23503 foreign key,
-- 23505 unique, 23514 check, 23P01 exclusion), Postgres adds a DETAIL to the error:
-- «Failing row contains (…)» with the whole row, or «Key (…)=(…)» with the values of the
-- key. It leaves it out when row level security applies to the role that writes, so the
-- direct writes of the app never carry it. It keeps it when the write runs as the owner of
-- the tables: functions and triggers `security definer`, the jobs of pg_cron, the
-- administrative key. Then names, birth dates, titles of the events, phone numbers, emails
-- and secret codes reach the caller and the log of Postgres.
--
-- The fix is made at the border: every function that writes as the owner catches the
-- errors of class 23 and raises them again through private.raise_without_detail(), with the
-- same SQLSTATE and the same message (the app recognises the cases from the message, which
-- carries only names of columns, tables and constraints) and without detail and hint.
-- Every other error passes unchanged. The constraints stay the last safety net; the explicit
-- checks already in place (#331, triggers of places and contacts) stay.
--
-- Accepted risk (decision of the coordinator on #706, open question 1): the direct writes
-- made with the administrative key or from the console (fixtures of the tests, seed,
-- manual interventions) are not users' writes and do not pass through these functions:
-- for them the detail stays in the log of Postgres. Errors of class 22 (wrong format of a
-- parameter, raised by PostgREST before the function) are out of this issue.
--
-- The guard test (supabase/tests/errors_without_detail.test.sql) fails when a function
-- `security definer` that writes, or an entry point private.run_scheduled_*, misses the
-- block: a new function must end its outermost block with
--
--   exception
--     when integrity_constraint_violation then
--       perform private.raise_without_detail(sqlstate, sqlerrm);
--
-- and must be written in plpgsql (a function in sql cannot catch errors).

create or replace function private.raise_without_detail(p_sqlstate text, p_message text)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  -- RAISE with USING and no format string: the message is taken as it is (a % in it is not
  -- read as a placeholder). No DETAIL, no HINT: nothing of the row or of the key.
  raise exception using errcode = p_sqlstate, message = p_message;
end;
$$;

comment on function private.raise_without_detail(text, text) is
  'Raises again an error with the same SQLSTATE and message, without detail and hint (#706). Only for the functions of the owner.';

-- Only the owner of the functions (postgres) runs it, from inside its own functions.
revoke all on function private.raise_without_detail(text, text) from public, anon, authenticated, service_role;
