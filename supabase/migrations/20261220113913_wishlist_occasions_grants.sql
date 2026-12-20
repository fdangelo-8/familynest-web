-- Issue #864: execute privileges of the functions created or created again by the
-- wishlist_occasions_functions migration. Same rules as the wishlist_policies_and_grants
-- migration (#259):
-- - internal helpers: the database owner only (never PUBLIC, anon or authenticated);
-- - the page functions: signed-in users only (service_role keeps the default privileges
--   of Supabase: administrative key of the page tests);
-- - the public page (D2): anon and signed-in users, never PUBLIC.
-- Functions changed with `create or replace` (triggers, get_public_wishlist_photo,
-- reserve_public_wishlist_item) keep their privileges. Tables, RLS and policies unchanged.

-- Internal helpers.
revoke execute on function private.wishlist_next_christmas(date) from public, anon, authenticated;
revoke execute on function private.wishlist_item_shown_on_link(public.wishlist_occasion, public.wishlist_occasion)
  from public, anon, authenticated;
revoke execute on function private.wishlist_active_link(text) from public, anon, authenticated;

-- The page functions: signed-in users only.
revoke execute on function public.add_wishlist_item(
  uuid, text, text, text, integer, text, text, text, public.wishlist_occasion, text
) from public, anon;
revoke execute on function public.update_wishlist_item(uuid, text, text, public.wishlist_occasion, text)
  from public, anon;
revoke execute on function public.share_wishlist(uuid, public.wishlist_occasion) from public, anon;
grant execute on function public.add_wishlist_item(
  uuid, text, text, text, integer, text, text, text, public.wishlist_occasion, text
) to authenticated;
grant execute on function public.update_wishlist_item(uuid, text, text, public.wishlist_occasion, text)
  to authenticated;
grant execute on function public.share_wishlist(uuid, public.wishlist_occasion) to authenticated;

-- The public page (decision D2): without an account.
revoke execute on function public.get_public_wishlist(text, text) from public;
grant execute on function public.get_public_wishlist(text, text) to anon, authenticated;
