-- Issue #1105 (richiesta-db of A20 #553, CA-S14b), review of PR #1106: the step after the
-- confirmation of the address.
--
-- 1. finish_after_confirm_step() follows the same rule as advance_after_confirm_step():
--    'consents' → 'none' only in a session opened from a link sent to the address
--    (private.session_opened_from_mail_link()). In any other session it changes nothing and
--    returns 'consents'. Same signature: the grants of the after_confirm_steps_grants
--    migration stay (only authenticated).
-- 2. The trigger private.start_after_confirm_step() is unchanged. Its behaviour on an error
--    is now written on the function (decision of the coordinator on PR #1106, modifiable by
--    Francesco): if the step cannot be written, the confirmation of the address fails and
--    is rolled back, so the link of the mail can be used again. The exception block only
--    raises the errors of class 23 again without detail (#706); every other error reaches
--    Supabase Auth as it is.
-- 3. The table says who writes updated_at (no trigger: only the functions write the rows).
--
-- The rule on amr holds while Supabase Auth has SMS and phone sign-in off and
-- double_confirm_changes on (supabase/config.toml and the dashboard): if one of them
-- changes, the list of private.session_opened_from_mail_link() must be reviewed.

create or replace function public.finish_after_confirm_step()
returns public.after_confirm_step
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_step public.after_confirm_step;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select s.step into v_step
  from private.after_confirm_steps s
  where s.user_id = v_uid
  for update;

  if v_step is null then
    return 'none';
  end if;

  if v_step = 'consents' and private.session_opened_from_mail_link() then
    delete from private.after_confirm_steps s
    where s.user_id = v_uid;
    return 'none';
  end if;

  return v_step;
exception
  -- #706: no detail on a failed write.
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

comment on function public.finish_after_confirm_step() is
  'Step after the confirmation of the address (#1105): consents → none, only in a session opened from a link sent to the address. Otherwise returns the current step and changes nothing.';

comment on function public.advance_after_confirm_step() is
  'Step after the confirmation of the address (#1105): password → consents, only in a session opened from a link sent to the address. Otherwise returns the current step and changes nothing.';

comment on function private.start_after_confirm_step() is
  'Trigger of the confirmation of the address (#1105): starts the step at password for an account with an email identity and a password. On any error the confirmation fails and is rolled back (decision of the coordinator on PR #1106): the link of the mail can be used again. Class 23 is raised again without detail (#706).';

comment on function private.session_opened_from_mail_link() is
  'amr of the verified token has otp, email/signup, magiclink or recovery. Valid while SMS and phone sign-in are off and double_confirm_changes is on: review it if they change.';

comment on table private.after_confirm_steps is
  'Step after the confirmation of the address (#1105), one row per account while open; no row = none. Written only by start_after_confirm_step (trigger), advance_after_confirm_step and finish_after_confirm_step, which also write updated_at (no trigger).';
