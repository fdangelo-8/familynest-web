-- Issue #531 (DB-21 «Aiutanti», point 4 and file §4): policies and privileges, explicit
-- (security review of #531, point 1): every privilege given by default is revoked before
-- any grant.
--
-- Who sees what:
-- - household_helpers, event_helpers, helper_responses: the adults with an account of the
--   household (current_household_id()); every adult manages every helper. event_helpers and
--   helper_responses also need the event seen in full (private.can_read_event(): a helper
--   is only on events «Tutto il Nest», so it changes nothing for the adults; it keeps a row
--   left on another event out of sight). No write from the API (42501 for a direct insert,
--   update or delete, the administrator too): only the functions of 5.1 and the triggers.
--   Other households: 0 rows. anon: no privilege.
-- - private.helper_links, private.helper_link_writes: nobody of the API (service_role
--   included); RLS on, no policy.
-- - household_members.emergency_phone: read by the adults of the household like the other
--   columns of the row (open question 9, table privilege of select); never written directly
--   (not in the column privileges of insert and update): only set_my_emergency_phone().
-- - notifications.helper_id, helper_expires_at: read like the other columns, by the
--   recipient only (existing policy).
-- - The helper is not a member: no policy of any table includes him. He reads and writes only
--   through the 3 functions of 5.2, which read none of places, occasions, reusable lists,
--   rotations, data of DB-10, contacts, profiles of the children or of the pets (#531 §11).
--   dismiss_today_card() and the cards of Oggi stay for the adults with an account only
--   (authenticated, a row of household_members of the session): DB-21 changes nothing there.
-- - Functions: 5.1 authenticated only; 5.2 anon and authenticated; every new private
--   function nobody of the API (the cleanup not even service_role: only its owner, from the
--   job).
-- Every policy is `to authenticated`; no policy reads another table of DB-21 directly.

-- ===========================================================================
-- Tables
-- ===========================================================================
revoke all on table public.household_helpers from public, anon, authenticated;
revoke all on table public.event_helpers from public, anon, authenticated;
revoke all on table public.helper_responses from public, anon, authenticated;
revoke all on table private.helper_links from public, anon, authenticated, service_role;
revoke all on table private.helper_link_writes from public, anon, authenticated, service_role;

grant select on table public.household_helpers to authenticated;
grant select on table public.event_helpers to authenticated;
grant select on table public.helper_responses to authenticated;

-- household_helpers
drop policy if exists household_helpers_select on public.household_helpers;
create policy household_helpers_select on public.household_helpers
  for select to authenticated
  using (household_id = (select public.current_household_id()));

drop policy if exists household_helpers_insert on public.household_helpers;
create policy household_helpers_insert on public.household_helpers
  for insert to authenticated
  with check (false);

drop policy if exists household_helpers_update on public.household_helpers;
create policy household_helpers_update on public.household_helpers
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists household_helpers_delete on public.household_helpers;
create policy household_helpers_delete on public.household_helpers
  for delete to authenticated
  using (false);

-- event_helpers
drop policy if exists event_helpers_select on public.event_helpers;
create policy event_helpers_select on public.event_helpers
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and private.can_read_event(event_id)
  );

drop policy if exists event_helpers_insert on public.event_helpers;
create policy event_helpers_insert on public.event_helpers
  for insert to authenticated
  with check (false);

drop policy if exists event_helpers_update on public.event_helpers;
create policy event_helpers_update on public.event_helpers
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists event_helpers_delete on public.event_helpers;
create policy event_helpers_delete on public.event_helpers
  for delete to authenticated
  using (false);

-- helper_responses
drop policy if exists helper_responses_select on public.helper_responses;
create policy helper_responses_select on public.helper_responses
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and private.can_read_event(event_id)
  );

drop policy if exists helper_responses_insert on public.helper_responses;
create policy helper_responses_insert on public.helper_responses
  for insert to authenticated
  with check (false);

drop policy if exists helper_responses_update on public.helper_responses;
create policy helper_responses_update on public.helper_responses
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists helper_responses_delete on public.helper_responses;
create policy helper_responses_delete on public.helper_responses
  for delete to authenticated
  using (false);

-- ===========================================================================
-- Functions
-- ===========================================================================

-- 5.1: authenticated only.
revoke execute on function public.create_helper(text, public.helper_relation, public.helper_access_duration, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.create_helper(text, public.helper_relation, public.helper_access_duration, uuid)
  to authenticated;

revoke execute on function public.get_helper_link(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_helper_link(uuid) to authenticated;

revoke execute on function public.renew_helper_access(uuid, public.helper_access_duration, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.renew_helper_access(uuid, public.helper_access_duration, uuid) to authenticated;

revoke execute on function public.regenerate_helper_link(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.regenerate_helper_link(uuid, uuid) to authenticated;

revoke execute on function public.revoke_helper(uuid) from public, anon, authenticated, service_role;
grant execute on function public.revoke_helper(uuid) to authenticated;

revoke execute on function public.set_event_helper(uuid, public.ride_leg, uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_event_helper(uuid, public.ride_leg, uuid) to authenticated;

revoke execute on function public.set_my_emergency_phone(text) from public, anon, authenticated, service_role;
grant execute on function public.set_my_emergency_phone(text) to authenticated;

-- 5.2: anon and authenticated (the session is never read).
revoke execute on function public.get_helper_page(text) from public, anon, authenticated, service_role;
grant execute on function public.get_helper_page(text) to anon, authenticated;

revoke execute on function public.respond_helper_occurrence(
  text, uuid, date, public.ride_leg, public.helper_response
) from public, anon, authenticated, service_role;
grant execute on function public.respond_helper_occurrence(
  text, uuid, date, public.ride_leg, public.helper_response
) to anon, authenticated;

revoke execute on function public.request_helper_relay(text) from public, anon, authenticated, service_role;
grant execute on function public.request_helper_relay(text) to anon, authenticated;

-- Private functions of DB-21: nobody of the API (their owner runs them from the functions
-- above and from the triggers).
revoke execute on function private.helper_new_link(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.helper_open_token(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.helper_link_of_token(text) from public, anon, authenticated, service_role;
revoke execute on function private.helper_last_valid_day(timestamptz) from public, anon, authenticated, service_role;
revoke execute on function private.helper_expires_at(date, public.helper_access_duration)
  from public, anon, authenticated, service_role;
revoke execute on function private.helper_assigned_occurrences(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.helper_caller() from public, anon, authenticated, service_role;
revoke execute on function private.helper_locked(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.helper_replace_link(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.events_drop_helpers() from public, anon, authenticated, service_role;
revoke execute on function private.event_ride_rotations_drop_helpers() from public, anon, authenticated, service_role;
revoke execute on function private.event_external_links_drop_helpers() from public, anon, authenticated, service_role;
