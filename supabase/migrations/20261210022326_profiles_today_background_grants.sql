-- Issue #533 (DB-23 «Sfondo come preferenza personale», plan #501), for B23 #400: the app
-- changes the background of Oggi and its tint in its own profile.
--
-- Column grant only, as for appearance (account_privacy_policies_and_grants): the existing
-- policies decide which row (profiles_update allows only the profile of the caller; there
-- is no insert or delete policy nor privilege, and anon has no policy and no update
-- privilege). Changing background and tint together is a single update (atomic): no RPC.
-- updated_at is written by the existing trigger profiles_set_updated_at.
grant update (today_background, today_background_tint)
  on table public.profiles to authenticated;
