-- Errors without personal data in the detail (#706): wish lists, their public link and the
-- profiles of the pets. Every function writes as the owner (security definer); see
-- 20261210075426_raise_without_detail.sql.
-- Signatures, grants and behaviour unchanged: only the handler of class 23 is added.

-- Wish lists (title, url, shop, note and photo of the ideas; secret code of the link; name
-- of the giver, an external person who calls as anon).
select private.add_errors_without_detail('public.add_wishlist_item(uuid,text,text,text,integer,text,text,text)'::regprocedure);
select private.add_errors_without_detail('public.update_wishlist_item(uuid,text,text)'::regprocedure);
select private.add_errors_without_detail('public.share_wishlist(uuid)'::regprocedure);
select private.add_errors_without_detail('public.disable_wishlist_share_link(uuid)'::regprocedure);
select private.add_errors_without_detail('public.reserve_public_wishlist_item(text,uuid,text,text)'::regprocedure);
select private.add_errors_without_detail('private.wishlist_reservations_notify()'::regprocedure);

-- Pets (vet, clinic, phone, food, note, photo).
select private.add_errors_without_detail('public.save_pet_profile(uuid,text,public.member_color,public.pet_species,public.pet_date_kind,public.pet_date_precision,date,integer,text,text,text,text,text,text,text,boolean)'::regprocedure);
