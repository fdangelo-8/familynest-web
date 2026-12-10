-- Issue #532 (DB-22 «Gamification», plan #501): privileges and RLS policies of thanks,
-- counter, milestones, challenges, balance, resolutions and habits.
--
-- Who can see what («adult» = an adult with an account of the household,
-- private.current_adult_member_id(); helpers of DB-21 and every other household read 0
-- rows; anon has no privilege at all, 42501):
-- - todo_thanks: only who gave and who received the thanks;
-- - household_tallies, household_milestones, challenges, challenge_participants,
--   balance_consents, household_resolutions, wellbeing_habits: the adults of the household;
-- - balance_area_owners: the adults of the household, only while the balance is on
--   (private.balance_is_active(): at least 2 adults and the yes of all of them);
-- - challenge_step_requests: nobody (technical rows of the queue on the phone).
-- Nobody inserts, changes or deletes a row directly from the app (no privilege: 42501),
-- except wellbeing_habits: insert of event_id and icon, and delete, by the adults of the
-- household (R8). The write policies refuse everything else anyway, so that even a privilege
-- given by mistake would not open them. Only the RPCs (security definer), the triggers and
-- the pg_cron job write.
-- service_role keeps the default privileges of Supabase (administrative key, server only).
-- Membership is checked with `household_id = (select public.current_household_id())` and
-- the adult with `(select private.current_adult_member_id())`. No policy reads another
-- table of DB-22.

-- ---------------------------------------------------------------------------
-- Privileges on the tables
-- ---------------------------------------------------------------------------
revoke all on table public.todo_thanks from anon, authenticated;
revoke all on table public.household_tallies from anon, authenticated;
revoke all on table public.household_milestones from anon, authenticated;
revoke all on table public.challenges from anon, authenticated;
revoke all on table public.challenge_participants from anon, authenticated;
revoke all on table public.challenge_step_requests from anon, authenticated;
revoke all on table public.balance_consents from anon, authenticated;
revoke all on table public.balance_area_owners from anon, authenticated;
revoke all on table public.household_resolutions from anon, authenticated;
revoke all on table public.wellbeing_habits from anon, authenticated;

grant select on table public.todo_thanks to authenticated;
grant select on table public.household_tallies to authenticated;
grant select on table public.household_milestones to authenticated;
grant select on table public.challenges to authenticated;
grant select on table public.challenge_participants to authenticated;
grant select on table public.balance_consents to authenticated;
grant select on table public.balance_area_owners to authenticated;
grant select on table public.household_resolutions to authenticated;
grant select, delete on table public.wellbeing_habits to authenticated;
grant insert (event_id, icon) on table public.wellbeing_habits to authenticated;

-- ---------------------------------------------------------------------------
-- Privileges on functions
-- ---------------------------------------------------------------------------

-- Helpers used by the policies: signed-in users (they only answer about the caller, or a
-- boolean about the caller's household).
revoke execute on function private.current_adult_member_id() from public, anon;
grant execute on function private.current_adult_member_id() to authenticated;
revoke execute on function private.balance_is_active(uuid) from public, anon;
grant execute on function private.balance_is_active(uuid) to authenticated;

-- Trigger functions, internal helpers and the job: the database owner only.
revoke execute on function private.add_to_household_tally(uuid, integer) from public, anon, authenticated, service_role;
revoke execute on function private.todos_after_update_gamification() from public, anon, authenticated, service_role;
revoke execute on function private.shopping_items_after_update_gamification() from public, anon, authenticated, service_role;
revoke execute on function private.households_create_tally() from public, anon, authenticated, service_role;
revoke execute on function private.household_tallies_milestones() from public, anon, authenticated, service_role;
revoke execute on function private.close_finished_challenges(timestamptz, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.create_resolution_milestones(timestamptz, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.event_can_be_habit(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.wellbeing_habits_set_author() from public, anon, authenticated, service_role;
revoke execute on function private.wellbeing_habits_check_event() from public, anon, authenticated, service_role;
revoke execute on function private.events_drop_wellbeing_habit() from public, anon, authenticated, service_role;
revoke execute on function private.create_habit_milestones(timestamptz, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.create_first_week_milestones(timestamptz, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.gamification_jobs(timestamptz, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.run_scheduled_gamification_jobs(timestamptz) from public, anon, authenticated, service_role;
-- Replaced with the same signature (owner only, as before).
revoke execute on function private.purge_today_card_dismissals(timestamptz, uuid) from public, anon, authenticated, service_role;
revoke execute on function private.morning_digest(uuid, date) from public, anon, authenticated, service_role;

-- The pages: signed-in users only.
revoke execute on function public.give_thanks(uuid) from public, anon;
revoke execute on function public.dismiss_thanks(uuid) from public, anon;
revoke execute on function public.propose_challenge(text, text, text, date, smallint, uuid[]) from public, anon;
revoke execute on function public.respond_challenge(uuid, boolean) from public, anon;
revoke execute on function public.record_challenge_step(uuid, uuid) from public, anon;
revoke execute on function public.answer_balance(boolean) from public, anon;
revoke execute on function public.get_balance_state() from public, anon;
revoke execute on function public.set_balance_area_owners(public.balance_area, uuid[]) from public, anon;
revoke execute on function public.turn_off_balance() from public, anon;
revoke execute on function public.save_household_resolutions(smallint, text[], text[]) from public, anon;
revoke execute on function public.dismiss_today_card(public.today_card, date, uuid, uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.give_thanks(uuid) to authenticated;
grant execute on function public.dismiss_thanks(uuid) to authenticated;
grant execute on function public.propose_challenge(text, text, text, date, smallint, uuid[]) to authenticated;
grant execute on function public.respond_challenge(uuid, boolean) to authenticated;
grant execute on function public.record_challenge_step(uuid, uuid) to authenticated;
grant execute on function public.answer_balance(boolean) to authenticated;
grant execute on function public.get_balance_state() to authenticated;
grant execute on function public.set_balance_area_owners(public.balance_area, uuid[]) to authenticated;
grant execute on function public.turn_off_balance() to authenticated;
grant execute on function public.save_household_resolutions(smallint, text[], text[]) to authenticated;
grant execute on function public.dismiss_today_card(public.today_card, date, uuid, uuid, uuid, uuid, uuid) to authenticated;

-- The job for the tests: the administrative key only.
revoke execute on function public.run_gamification_job(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.run_gamification_job(uuid, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- todo_thanks: who gave and who received.
-- ---------------------------------------------------------------------------
drop policy if exists todo_thanks_select on public.todo_thanks;
create policy todo_thanks_select on public.todo_thanks
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (
      giver_member_id = (select private.current_adult_member_id())
      or recipient_member_id = (select private.current_adult_member_id())
    )
  );

drop policy if exists todo_thanks_insert on public.todo_thanks;
create policy todo_thanks_insert on public.todo_thanks
  for insert to authenticated
  with check (false);

drop policy if exists todo_thanks_update on public.todo_thanks;
create policy todo_thanks_update on public.todo_thanks
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists todo_thanks_delete on public.todo_thanks;
create policy todo_thanks_delete on public.todo_thanks
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- household_tallies: the adults of the household.
-- ---------------------------------------------------------------------------
drop policy if exists household_tallies_select on public.household_tallies;
create policy household_tallies_select on public.household_tallies
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
  );

drop policy if exists household_tallies_insert on public.household_tallies;
create policy household_tallies_insert on public.household_tallies
  for insert to authenticated
  with check (false);

drop policy if exists household_tallies_update on public.household_tallies;
create policy household_tallies_update on public.household_tallies
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists household_tallies_delete on public.household_tallies;
create policy household_tallies_delete on public.household_tallies
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- household_milestones: the adults of the household.
-- ---------------------------------------------------------------------------
drop policy if exists household_milestones_select on public.household_milestones;
create policy household_milestones_select on public.household_milestones
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
  );

drop policy if exists household_milestones_insert on public.household_milestones;
create policy household_milestones_insert on public.household_milestones
  for insert to authenticated
  with check (false);

drop policy if exists household_milestones_update on public.household_milestones;
create policy household_milestones_update on public.household_milestones
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists household_milestones_delete on public.household_milestones;
create policy household_milestones_delete on public.household_milestones
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- challenges: the adults of the household.
-- ---------------------------------------------------------------------------
drop policy if exists challenges_select on public.challenges;
create policy challenges_select on public.challenges
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
  );

drop policy if exists challenges_insert on public.challenges;
create policy challenges_insert on public.challenges
  for insert to authenticated
  with check (false);

drop policy if exists challenges_update on public.challenges;
create policy challenges_update on public.challenges
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists challenges_delete on public.challenges;
create policy challenges_delete on public.challenges
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- challenge_participants: the adults of the household.
-- ---------------------------------------------------------------------------
drop policy if exists challenge_participants_select on public.challenge_participants;
create policy challenge_participants_select on public.challenge_participants
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
  );

drop policy if exists challenge_participants_insert on public.challenge_participants;
create policy challenge_participants_insert on public.challenge_participants
  for insert to authenticated
  with check (false);

drop policy if exists challenge_participants_update on public.challenge_participants;
create policy challenge_participants_update on public.challenge_participants
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists challenge_participants_delete on public.challenge_participants;
create policy challenge_participants_delete on public.challenge_participants
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- challenge_step_requests: nobody from the app (no privilege either).
-- ---------------------------------------------------------------------------
drop policy if exists challenge_step_requests_select on public.challenge_step_requests;
create policy challenge_step_requests_select on public.challenge_step_requests
  for select to authenticated
  using (false);

drop policy if exists challenge_step_requests_insert on public.challenge_step_requests;
create policy challenge_step_requests_insert on public.challenge_step_requests
  for insert to authenticated
  with check (false);

drop policy if exists challenge_step_requests_update on public.challenge_step_requests;
create policy challenge_step_requests_update on public.challenge_step_requests
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists challenge_step_requests_delete on public.challenge_step_requests;
create policy challenge_step_requests_delete on public.challenge_step_requests
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- balance_consents: the adults of the household.
-- ---------------------------------------------------------------------------
drop policy if exists balance_consents_select on public.balance_consents;
create policy balance_consents_select on public.balance_consents
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
  );

drop policy if exists balance_consents_insert on public.balance_consents;
create policy balance_consents_insert on public.balance_consents
  for insert to authenticated
  with check (false);

drop policy if exists balance_consents_update on public.balance_consents;
create policy balance_consents_update on public.balance_consents
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists balance_consents_delete on public.balance_consents;
create policy balance_consents_delete on public.balance_consents
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- balance_area_owners: the adults of the household, only while the balance is on.
-- ---------------------------------------------------------------------------
drop policy if exists balance_area_owners_select on public.balance_area_owners;
create policy balance_area_owners_select on public.balance_area_owners
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
    and (select private.balance_is_active((select public.current_household_id())))
  );

drop policy if exists balance_area_owners_insert on public.balance_area_owners;
create policy balance_area_owners_insert on public.balance_area_owners
  for insert to authenticated
  with check (false);

drop policy if exists balance_area_owners_update on public.balance_area_owners;
create policy balance_area_owners_update on public.balance_area_owners
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists balance_area_owners_delete on public.balance_area_owners;
create policy balance_area_owners_delete on public.balance_area_owners
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- household_resolutions: the adults of the household.
-- ---------------------------------------------------------------------------
drop policy if exists household_resolutions_select on public.household_resolutions;
create policy household_resolutions_select on public.household_resolutions
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
  );

drop policy if exists household_resolutions_insert on public.household_resolutions;
create policy household_resolutions_insert on public.household_resolutions
  for insert to authenticated
  with check (false);

drop policy if exists household_resolutions_update on public.household_resolutions;
create policy household_resolutions_update on public.household_resolutions
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists household_resolutions_delete on public.household_resolutions;
create policy household_resolutions_delete on public.household_resolutions
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- wellbeing_habits: the adults of the household read, add (event_id and icon; the trigger
-- sets household, author and time and checks the event) and delete.
-- ---------------------------------------------------------------------------
drop policy if exists wellbeing_habits_select on public.wellbeing_habits;
create policy wellbeing_habits_select on public.wellbeing_habits
  for select to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
  );

drop policy if exists wellbeing_habits_insert on public.wellbeing_habits;
create policy wellbeing_habits_insert on public.wellbeing_habits
  for insert to authenticated
  with check (
    household_id = (select public.current_household_id())
    and created_by_member_id = (select private.current_adult_member_id())
  );

drop policy if exists wellbeing_habits_update on public.wellbeing_habits;
create policy wellbeing_habits_update on public.wellbeing_habits
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists wellbeing_habits_delete on public.wellbeing_habits;
create policy wellbeing_habits_delete on public.wellbeing_habits
  for delete to authenticated
  using (
    household_id = (select public.current_household_id())
    and (select private.current_adult_member_id()) is not null
  );
