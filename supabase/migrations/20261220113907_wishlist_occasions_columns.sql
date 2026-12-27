-- Issue #864 (for page A15 #548, docs/specifiche/548-liste-desideri.md §7 points 2, 3, 5):
-- the occasion of an idea, its «Solo per noi» note and the occasion of a shared link.
--
-- wishlist_items.occasion: one occasion per idea (answer 21). The ideas saved before this
-- migration were written for the birthday (the only occasion of page #32), so the default
-- fills them with 'birthday'. The default stays: the page functions always pass the
-- occasion; the administrative key of the page tests may leave it out.
--
-- wishlist_items.private_note: «Solo per noi» (D8, answer 212), for example sizes and shoe
-- number of the child (allowed by the privacy skill). Optional, normalised as note (no
-- leading/trailing whitespace, inner whitespace runs become one space), 1-80 characters.
-- It stays inside the household: read only by the adults with an account of the household
-- (select policy of wishlist_items, unchanged), never returned by the public functions
-- (get_public_wishlist, get_public_wishlist_photo, reserve_public_wishlist_item: the type
-- public.public_wishlist_item has no such field). Never written to logs, errors, analytics
-- or URLs. Deleted with its idea (as the other fields of the idea).
--
-- wishlist_share_links.occasion: the occasion the link was created for (christmas or
-- birthday, never none: §7 point 5). occasion_date stays the day of that occasion, so the
-- expiry and the cleanup 30 days after the occasion do not change. The links saved before
-- this migration were all for the birthday: the default fills them with 'birthday'.
--
-- No new index: the ideas of a list are at most 50 and are read through
-- wishlist_items_wishlist_created_idx; the links through their code or their list.
-- RLS, policies and privileges of the two tables are unchanged (select only, for the
-- household; no direct write by the app, anon nothing). The select privilege of
-- authenticated on wishlist_items is table-wide, so it covers the new columns.

alter table public.wishlist_items
  add column occasion public.wishlist_occasion not null default 'birthday',
  add column private_note text;

alter table public.wishlist_items
  add constraint wishlist_items_private_note_normalized
    check (private_note = btrim(regexp_replace(private_note, '\s+', ' ', 'g'))),
  add constraint wishlist_items_private_note_length
    check (char_length(private_note) between 1 and 80);

alter table public.wishlist_share_links
  add column occasion public.wishlist_occasion not null default 'birthday';

alter table public.wishlist_share_links
  add constraint wishlist_share_links_occasion_not_none
    check (occasion in ('christmas', 'birthday'));
