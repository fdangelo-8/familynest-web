-- Issue #859: privileges of the notes of a child and of the new save_child_profile().
--
-- - notes: read with the rest of the profile (table select of the child_profiles
--   migration); inserted and changed by the app as the other contents of the profile, so
--   that save_child_profile(), which runs as the caller, can write them. Same RLS policies:
--   only the adults with an account of the child's household.
-- - sizes_updated_by_member_id: read with the rest of the profile, never written by the app
--   (no insert or update privilege: the trigger child_profiles_before_write writes it).
-- - anon: still no privilege at all.
-- - save_child_profile() with p_notes: for signed-in users only, as the old signature.
-- RLS policies are unchanged.

grant insert (notes) on table public.child_profiles to authenticated;
grant update (notes) on table public.child_profiles to authenticated;

revoke execute on function public.save_child_profile(
  uuid, text, public.member_color, jsonb, date, text, text, time, time, smallint[], text, text, text, text, text
) from public, anon;
grant execute on function public.save_child_profile(
  uuid, text, public.member_color, jsonb, date, text, text, time, time, smallint[], text, text, text, text, text
) to authenticated;
