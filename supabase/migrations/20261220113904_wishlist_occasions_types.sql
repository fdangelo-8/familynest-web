-- Issue #864 (for page A15 #548 «Liste dei desideri», docs/specifiche/548-liste-desideri.md
-- §2 and §7): the occasion of an idea of a wish list and of a shared link. No table, no
-- stored data: the columns are in the wishlist_occasions_columns migration.
--
-- - christmas = «Natale»: the next 25 December (day of Rome, today included);
-- - birthday  = «Compleanno»: the next birthday of the child (needs the birth date);
-- - none      = «Senza occasione»: the idea is shown on the public page of every link.
-- A link is always for 'christmas' or 'birthday' (check of wishlist_share_links).
create type public.wishlist_occasion as enum ('christmas', 'birthday', 'none');
