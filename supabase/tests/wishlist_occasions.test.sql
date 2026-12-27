-- Occasions and «Solo per noi» of the wish list (issue #864, for page A15 #548,
-- docs/specifiche/548-liste-desideri.md §7): schema, seed, the triggers for every role (the
-- administrative key included: lesson of #863), the new arguments of add_wishlist_item,
-- update_wishlist_item and share_wishlist (Christmas without birth date, «none» = the nearest
-- occasion, an active link returned as it is), isolation between two households (A and B)
-- in reading and writing, a signed-in user without household (C), anon, and the public page:
-- only the ideas of the occasion of the link and those without occasion, and private_note
-- never returned to whoever has no account.
-- Seed ids: as in wishlists.test.sql. Marco (A) aaaaaaaa…01, Giulia (B) bbbbbbbb…01, Chiara
-- (C, no household) cccccccc…01. Sofia a1…03 (born 14/12/2016) with the list d1…01: Casco
-- d2…01 (taken, «Solo per noi» «Taglia S, testa 52-56 cm»), Puzzle d2…02 (taken), Biglietti
-- d2…03, Cuffie d2…04, Acquerelli d2…05, Diario d2…06; disabled link d3…01. Tommaso a1…04
-- (born 02/04/2020, no list). Leo b1…03 (Casa Bianchi, born 05/09/2019).
-- Every check runs inside one transaction, so now() is the same everywhere.
begin;
create extension if not exists pgtap with schema extensions;

select plan(83);

-- Today and the next Christmas in Rome, computed here without the helpers of the database.
select set_config('test.today', ((now() at time zone 'Europe/Rome')::date)::text, true);
select set_config('test.christmas', (
  select case
    when make_date(extract(year from d)::integer, 12, 25) >= d then make_date(extract(year from d)::integer, 12, 25)
    else make_date(extract(year from d)::integer + 1, 12, 25)
  end::text
  from (select current_setting('test.today')::date as d) t
), true);

-- ---------------------------------------------------------------------------
-- Schema and seed (as the database owner)
-- ---------------------------------------------------------------------------
select enum_has_labels('public', 'wishlist_occasion', array['christmas', 'birthday', 'none'],
  'wishlist_occasion: christmas, birthday, none');
select col_not_null('public', 'wishlist_items', 'occasion', 'every idea has an occasion');
select col_is_null('public', 'wishlist_items', 'private_note', '«Solo per noi» is optional');
select col_not_null('public', 'wishlist_share_links', 'occasion', 'every link has an occasion');
select hasnt_function('public', 'add_wishlist_item', array['uuid', 'text', 'text', 'text', 'integer', 'text', 'text', 'text'],
  'the old add_wishlist_item (8 arguments) is gone');
select hasnt_function('public', 'update_wishlist_item', array['uuid', 'text', 'text'],
  'the old update_wishlist_item (3 arguments) is gone');
select hasnt_function('public', 'share_wishlist', array['uuid'], 'the old share_wishlist (1 argument) is gone');
select results_eq(
  $$ select i.occasion::text, count(*)::integer from public.wishlist_items i group by 1 $$,
  $$ values ('birthday', 6) $$,
  'seed: the six ideas of Sofia are for the birthday'
);
select is(
  (select i.private_note from public.wishlist_items i where i.id = 'd2000000-0000-4000-8000-000000000001'),
  'Taglia S, testa 52-56 cm',
  'seed: the Casco has a «Solo per noi» note'
);
select is(
  (select l.occasion::text from public.wishlist_share_links l where l.id = 'd3000000-0000-4000-8000-000000000001'),
  'birthday',
  'seed: the disabled link of Sofia was for her birthday'
);
select throws_ok(
  $$ insert into public.wishlist_share_links (household_id, wishlist_id, occasion, occasion_date, expires_at)
     values ('11111111-1111-4111-8111-111111111111', 'd1000000-0000-4000-8000-000000000001', 'none',
             current_date, now() + interval '1 day') $$,
  '23514', null,
  'a link is never for «Senza occasione»'
);
select throws_ok(
  $$ insert into public.wishlist_items (household_id, wishlist_id, title, private_note)
     values ('11111111-1111-4111-8111-111111111111', 'd1000000-0000-4000-8000-000000000001', 'Trottola',
             repeat('p', 81)) $$,
  '23514', 'a field of the idea is not valid',
  '«Solo per noi» longer than 80 characters is refused by the trigger, with a message without values'
);
select throws_ok(
  $$ update public.wishlist_items set private_note = repeat('p', 81) where id = 'd2000000-0000-4000-8000-000000000003' $$,
  '23514', 'a field of the idea is not valid',
  '«Solo per noi» too long in a change is refused too'
);

-- ---------------------------------------------------------------------------
-- The administrative key (service_role): the triggers work for it (lesson of #863)
-- ---------------------------------------------------------------------------
set local role service_role;
select lives_ok(
  $$ insert into public.wishlist_items (id, household_id, wishlist_id, title, occasion, private_note)
     values ('d2000000-0000-4000-8000-000000000864', '11111111-1111-4111-8111-111111111111',
             'd1000000-0000-4000-8000-000000000001', '  Pigiama   di pile ', 'christmas', '  taglia   8 anni  ') $$,
  'service_role inserts an idea with occasion and «Solo per noi»'
);
select results_eq(
  $$ select i.title, i.occasion::text, i.private_note from public.wishlist_items i
     where i.id = 'd2000000-0000-4000-8000-000000000864' $$,
  $$ values ('Pigiama di pile', 'christmas', 'taglia 8 anni') $$,
  'the trigger normalised title and «Solo per noi» for service_role'
);
select lives_ok(
  $$ update public.wishlist_items set occasion = 'none', private_note = '   '
     where id = 'd2000000-0000-4000-8000-000000000864' $$,
  'service_role changes occasion and empties «Solo per noi»'
);
select results_eq(
  $$ select i.occasion::text, i.private_note from public.wishlist_items i
     where i.id = 'd2000000-0000-4000-8000-000000000864' $$,
  $$ values ('none', null::text) $$,
  'an empty «Solo per noi» is none'
);
select lives_ok(
  $$ insert into public.wishlist_items (id, household_id, wishlist_id, title)
     values ('d2000000-0000-4000-8865-000000000001', '11111111-1111-4111-8111-111111111111',
             'd1000000-0000-4000-8000-000000000001', 'Trottola') $$,
  'service_role inserts an idea without occasion (fixtures of the page tests)'
);
select is(
  (select i.occasion::text from public.wishlist_items i where i.id = 'd2000000-0000-4000-8865-000000000001'),
  'birthday',
  'an idea without occasion is for the birthday (default)'
);
select lives_ok(
  $$ insert into public.wishlist_share_links (id, household_id, wishlist_id, occasion_date, expires_at)
     values ('d3000000-0000-4000-8000-000000000864', '11111111-1111-4111-8111-111111111111',
             'd1000000-0000-4000-8000-000000000001', current_date + 3, now() + interval '5 days') $$,
  'service_role inserts a link without occasion (fixtures of the page tests)'
);
select is(
  (select l.occasion::text from public.wishlist_share_links l where l.id = 'd3000000-0000-4000-8000-000000000864'),
  'birthday',
  'a link without occasion is for the birthday (default)'
);
select throws_ok(
  $$ update public.wishlist_share_links set occasion = 'christmas' where id = 'd3000000-0000-4000-8000-000000000864' $$,
  '42501', 'this field of a link cannot be changed',
  'the occasion of a link never changes, not even for service_role'
);
reset role;
delete from public.wishlist_share_links where id = 'd3000000-0000-4000-8000-000000000864';
delete from public.wishlist_items where id in ('d2000000-0000-4000-8000-000000000864', 'd2000000-0000-4000-8865-000000000001');

-- ---------------------------------------------------------------------------
-- Marco (A): add and change with occasion and «Solo per noi»
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';

select is(
  (select i.private_note from public.wishlist_items i where i.id = 'd2000000-0000-4000-8000-000000000001'),
  'Taglia S, testa 52-56 cm',
  'A reads «Solo per noi» of his household'
);
select lives_ok(
  $$ select set_config('test.x1', public.add_wishlist_item(
       p_member_id => 'a1000000-0000-4000-8000-000000000004', p_title => 'Pattini',
       p_occasion => 'christmas', p_private_note => '  scarpe   32 ')::text, true) $$,
  'A adds a Christmas idea for Tommaso with «Solo per noi»'
);
select results_eq(
  $$ select i.occasion::text, i.private_note, i.note, i.household_id
     from public.wishlist_items i where i.id = current_setting('test.x1')::uuid $$,
  $$ values ('christmas', 'scarpe 32', null::text, '11111111-1111-4111-8111-111111111111'::uuid) $$,
  'the idea is for Christmas, «Solo per noi» normalised, in the household of A'
);
select lives_ok(
  $$ select set_config('test.x2', public.add_wishlist_item(
       p_member_id => 'a1000000-0000-4000-8000-000000000004', p_title => 'Puzzle')::text, true) $$,
  'A adds an idea without passing the occasion (call of page #32)'
);
select results_eq(
  $$ select i.occasion::text, i.private_note from public.wishlist_items i where i.id = current_setting('test.x2')::uuid $$,
  $$ values ('birthday', null::text) $$,
  'without the argument the idea is for the birthday, with no «Solo per noi»'
);
select lives_ok(
  $$ select set_config('test.x3', public.add_wishlist_item(
       p_member_id => 'a1000000-0000-4000-8000-000000000004', p_title => 'Libro',
       p_occasion => 'none', p_private_note => '   ')::text, true) $$,
  'A adds an idea without occasion and an empty «Solo per noi»'
);
select results_eq(
  $$ select i.occasion::text, i.private_note from public.wishlist_items i where i.id = current_setting('test.x3')::uuid $$,
  $$ values ('none', null::text) $$,
  'an empty «Solo per noi» is none'
);
select throws_ok(
  $$ select public.add_wishlist_item(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_title => 'Trottola',
       p_occasion => null) $$,
  '22004', null,
  'an occasion passed as null is refused'
);
select throws_ok(
  $$ select public.add_wishlist_item(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_title => 'Trottola',
       p_private_note => repeat('p', 81)) $$,
  '23514', null,
  '«Solo per noi» longer than 80 characters is refused'
);
select lives_ok(
  $$ select public.update_wishlist_item(p_item_id => current_setting('test.x1')::uuid, p_title => 'Pattini in linea',
       p_note => 'quelli blu', p_occasion => 'birthday', p_private_note => ' taglia  33 ') $$,
  'A changes title, note, occasion and «Solo per noi»'
);
select results_eq(
  $$ select i.title, i.note, i.occasion::text, i.private_note from public.wishlist_items i
     where i.id = current_setting('test.x1')::uuid $$,
  $$ values ('Pattini in linea', 'quelli blu', 'birthday', 'taglia 33') $$,
  'the idea moved to the birthday, with the new texts'
);
select lives_ok(
  $$ select public.update_wishlist_item(current_setting('test.x1')::uuid, 'Pattini in linea') $$,
  'A saves with the call of page #32 (title only)'
);
select results_eq(
  $$ select i.note, i.occasion::text, i.private_note from public.wishlist_items i
     where i.id = current_setting('test.x1')::uuid $$,
  $$ values (null::text, 'birthday', null::text) $$,
  'occasion omitted = unchanged; note and «Solo per noi» omitted = none'
);
select throws_ok(
  $$ select public.update_wishlist_item(p_item_id => current_setting('test.x1')::uuid, p_title => 'Pattini',
       p_private_note => repeat('p', 81)) $$,
  '23514', null,
  '«Solo per noi» too long in a change is refused'
);

-- ---------------------------------------------------------------------------
-- Marco (A): «Condividi» for an occasion
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select set_config('test.t_code', s.code, true)
     from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_occasion => 'christmas') s $$,
  'A shares the list of Tommaso for Christmas'
);
select results_eq(
  $$ select l.occasion::text, l.occasion_date, l.expires_at, l.disabled_at is null
     from public.wishlist_share_links l where l.code = current_setting('test.t_code') $$,
  $$ select 'christmas', current_setting('test.christmas')::date,
            ((current_setting('test.christmas')::date + 2)::timestamp at time zone 'Europe/Rome'), true $$,
  'the link is for the next Christmas and expires at 00:00 of Rome two days after'
);
select results_eq(
  $$ select s.code, s.occasion::text
     from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_occasion => 'birthday') s $$,
  $$ values (current_setting('test.t_code'), 'christmas') $$,
  'asking for the birthday while the Christmas link is active returns it as it is'
);
select is(
  (select s.occasion::text from public.share_wishlist('a1000000-0000-4000-8000-000000000004') s),
  'christmas',
  'the call of page #32 also returns the active link with its occasion'
);
select lives_ok(
  $$ select public.disable_wishlist_share_link('a1000000-0000-4000-8000-000000000004') $$,
  'A disables the link of Tommaso'
);
reset role;
update public.household_members set birth_date = null where id = 'a1000000-0000-4000-8000-000000000004';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select throws_ok(
  $$ select * from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_occasion => 'birthday') $$,
  'FN006', 'birth date required',
  'the birthday still needs the birth date (FN006)'
);
select results_eq(
  $$ select s.occasion::text, s.occasion_date
     from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_occasion => 'christmas') s $$,
  $$ select 'christmas', current_setting('test.christmas')::date $$,
  'Christmas needs no birth date'
);
select lives_ok(
  $$ select public.disable_wishlist_share_link('a1000000-0000-4000-8000-000000000004') $$,
  'A disables the Christmas link'
);
select results_eq(
  $$ select s.occasion::text, s.occasion_date
     from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_occasion => 'none') s $$,
  $$ select 'christmas', current_setting('test.christmas')::date $$,
  '«Senza occasione» without birth date: Christmas'
);
select lives_ok(
  $$ select public.disable_wishlist_share_link('a1000000-0000-4000-8000-000000000004') $$,
  'A disables it again'
);
-- Tommaso has his birthday today: it is the nearest occasion (also if today is Christmas).
reset role;
update public.household_members
set birth_date = make_date(2020, extract(month from current_setting('test.today')::date)::integer,
                           extract(day from current_setting('test.today')::date)::integer)
where id = 'a1000000-0000-4000-8000-000000000004';
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select results_eq(
  $$ select s.occasion::text, s.occasion_date
     from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_occasion => 'none') s $$,
  $$ select 'birthday', current_setting('test.today')::date $$,
  '«Senza occasione» with the birthday nearer than Christmas: the birthday'
);
select lives_ok(
  $$ select public.disable_wishlist_share_link('a1000000-0000-4000-8000-000000000004') $$,
  'A disables the birthday link'
);
select throws_ok(
  $$ select * from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_occasion => null) $$,
  '22004', null,
  'an occasion passed as null is refused'
);

-- ---------------------------------------------------------------------------
-- Giulia (B, administrator of another household): nothing of A, in reading and writing
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select i.private_note from public.wishlist_items i
     where i.household_id = '11111111-1111-4111-8111-111111111111' or i.private_note is not null $$,
  'B reads no idea and no «Solo per noi» of A'
);
select is_empty(
  $$ select l.occasion from public.wishlist_share_links l where l.household_id = '11111111-1111-4111-8111-111111111111' $$,
  'B reads no link (and no occasion) of A'
);
select throws_ok(
  $$ select public.update_wishlist_item(p_item_id => 'd2000000-0000-4000-8000-000000000001', p_title => 'Casco',
       p_occasion => 'christmas', p_private_note => 'Taglia XL') $$,
  '42501', null,
  'B cannot change occasion or «Solo per noi» of an idea of A'
);
select throws_ok(
  $$ select public.add_wishlist_item(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_title => 'Trottola',
       p_occasion => 'christmas', p_private_note => 'taglia 6') $$,
  '42501', null,
  'B cannot add an idea to Tommaso'
);
select throws_ok(
  $$ select * from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000003', p_occasion => 'christmas') $$,
  '42501', null,
  'B cannot share the list of Sofia for Christmas'
);
select lives_ok(
  $$ select set_config('test.leo_item', public.add_wishlist_item(
       p_member_id => 'b1000000-0000-4000-8000-000000000003', p_title => 'Costruzioni',
       p_occasion => 'christmas', p_private_note => 'SEGRETO-B-864')::text, true) $$,
  'B adds a Christmas idea with «Solo per noi» to Leo, his own household'
);
select is(
  (select i.private_note from public.wishlist_items i where i.id = current_setting('test.leo_item')::uuid),
  'SEGRETO-B-864',
  'B reads «Solo per noi» of his household'
);
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.wishlist_items i
     where i.id = current_setting('test.leo_item')::uuid or i.private_note = 'SEGRETO-B-864' $$,
  'A reads nothing of the idea of B, nor its «Solo per noi»'
);
select throws_ok(
  $$ select public.update_wishlist_item(p_item_id => current_setting('test.leo_item')::uuid, p_title => 'Costruzioni',
       p_occasion => 'none', p_private_note => 'cambiata') $$,
  '42501', null,
  'A cannot change the idea of B'
);
-- C (signed in, no household).
set local request.jwt.claims to '{"sub":"cccccccc-0000-4000-8000-000000000001","role":"authenticated"}';
select is_empty(
  $$ select i.private_note from public.wishlist_items i $$,
  'C (no household) reads no idea'
);
select throws_ok(
  $$ select * from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000003', p_occasion => 'christmas') $$,
  '42501', null,
  'C cannot share'
);
-- anon.
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$ select i.private_note from public.wishlist_items i $$,
  '42501', null,
  'anon cannot read «Solo per noi»'
);
select throws_ok(
  $$ select public.add_wishlist_item(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_title => 'Trottola',
       p_occasion => 'christmas') $$,
  '42501', null,
  'anon cannot add an idea'
);
select throws_ok(
  $$ select public.update_wishlist_item(p_item_id => 'd2000000-0000-4000-8000-000000000001', p_title => 'Casco',
       p_private_note => 'x') $$,
  '42501', null,
  'anon cannot change an idea'
);
select throws_ok(
  $$ select * from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000003', p_occasion => 'christmas') $$,
  '42501', null,
  'anon cannot share'
);
reset role;

-- As the owner: B changed nothing of A.
select results_eq(
  $$ select i.title, i.occasion::text, i.private_note from public.wishlist_items i
     where i.id = 'd2000000-0000-4000-8000-000000000001' $$,
  $$ values ('Casco per la bici', 'birthday', 'Taglia S, testa 52-56 cm') $$,
  'the Casco of A is unchanged'
);

-- ---------------------------------------------------------------------------
-- The public page: only the ideas of the occasion of the link and those without occasion;
-- never «Solo per noi».
-- Sofia: Diario for Christmas, Acquerelli without occasion, the others for the birthday;
-- a «Solo per noi» on Diario and Acquerelli too; photos of Diario and Cuffie; a Christmas link.
-- ---------------------------------------------------------------------------
update public.wishlist_items set occasion = 'christmas', private_note = 'SEGRETO-NATALE-864'
where id = 'd2000000-0000-4000-8000-000000000006';
update public.wishlist_items set occasion = 'none', private_note = 'SEGRETO-NONE-864'
where id = 'd2000000-0000-4000-8000-000000000005';
insert into public.wishlist_item_photos (item_id, household_id, content_type, data)
values ('d2000000-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111', 'image/jpeg',
        '\xffd8ffe000104a46494600010100'::bytea),
       ('d2000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'image/jpeg',
        '\xffd8ffe000104a46494600010101'::bytea);
insert into public.wishlist_share_links (id, household_id, wishlist_id, occasion, occasion_date, expires_at)
values ('d3000000-0000-4000-8000-000000000865', '11111111-1111-4111-8111-111111111111',
        'd1000000-0000-4000-8000-000000000001', 'christmas', current_setting('test.christmas')::date,
        ((current_setting('test.christmas')::date + 2)::timestamp at time zone 'Europe/Rome'));
select set_config('test.k_xmas', (select l.code from public.wishlist_share_links l where l.id = 'd3000000-0000-4000-8000-000000000865'), true);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
set local request.method to 'POST';
select results_eq(
  $$ select w.status::text, w.child_name, w.occasion::text, w.occasion_month::integer, w.occasion_day::integer
     from public.get_public_wishlist(current_setting('test.k_xmas')) w $$,
  $$ values ('active', 'Sofia', 'christmas', 12, 25) $$,
  'the Christmas link: active, with its occasion, 25 December'
);
select results_eq(
  $$ select i.title from public.get_public_wishlist(current_setting('test.k_xmas')) w, unnest(w.items) i order by 1 $$,
  $$ values ('Diario segreto con lucchetto'), ('Set di acquerelli con pennelli') $$,
  'the Christmas link shows only the Christmas idea and the one without occasion'
);
select ok(
  (select row_to_json(w)::text !~ '(SEGRETO|Taglia|52-56|private_note)'
   from public.get_public_wishlist(current_setting('test.k_xmas'), 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123456789_-') w),
  'the Christmas link never returns «Solo per noi» to anon'
);
select isnt_empty(
  $$ select 1 from public.get_public_wishlist_photo(current_setting('test.k_xmas'), 'd2000000-0000-4000-8000-000000000006') $$,
  'the photo of the Christmas idea through the Christmas link'
);
select is_empty(
  $$ select 1 from public.get_public_wishlist_photo(current_setting('test.k_xmas'), 'd2000000-0000-4000-8000-000000000004') $$,
  'no photo of a birthday idea through the Christmas link'
);
select is(
  public.reserve_public_wishlist_item(current_setting('test.k_xmas'), 'd2000000-0000-4000-8000-000000000004', 'Nonna Rosa',
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123456789_-')::text,
  'not_found',
  'a birthday idea cannot be taken through the Christmas link'
);
select is(
  public.reserve_public_wishlist_item(current_setting('test.k_xmas'), 'd2000000-0000-4000-8000-000000000005', 'Nonna Rosa',
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123456789_-')::text,
  'reserved',
  'the idea without occasion is taken through the Christmas link'
);
reset role;

-- The Christmas link is disabled; a birthday link of Sofia.
update public.wishlist_share_links set disabled_at = now() where id = 'd3000000-0000-4000-8000-000000000865';
insert into public.wishlist_share_links (id, household_id, wishlist_id, occasion, occasion_date, expires_at)
select 'd3000000-0000-4000-8000-000000000866', '11111111-1111-4111-8111-111111111111',
       'd1000000-0000-4000-8000-000000000001', 'birthday', o.day, private.wishlist_link_expires_at(o.day)
from (select private.wishlist_next_birthday('2016-12-14', current_setting('test.today')::date) as day) o;
select set_config('test.k_bd', (select l.code from public.wishlist_share_links l where l.id = 'd3000000-0000-4000-8000-000000000866'), true);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
set local request.method to 'POST';
select results_eq(
  $$ select w.occasion::text, w.occasion_month::integer, w.occasion_day::integer
     from public.get_public_wishlist(current_setting('test.k_bd')) w $$,
  $$ values ('birthday', 12, 14) $$,
  'the birthday link: its occasion, 14 December'
);
select results_eq(
  $$ select i.title, i.state::text from public.get_public_wishlist(current_setting('test.k_bd')) w, unnest(w.items) i order by 1 $$,
  $$ values ('Biglietti per il musical', 'free'), ('Casco per la bici', 'taken'), ('Cuffie senza fili per bambini', 'free'),
            ('Puzzle da 1000 pezzi', 'taken'), ('Set di acquerelli con pennelli', 'taken') $$,
  'the birthday link shows the birthday ideas and the one without occasion (taken), never the Christmas one'
);
select ok(
  (select row_to_json(w)::text !~ '(SEGRETO|Taglia|52-56|private_note)'
   from public.get_public_wishlist(current_setting('test.k_bd')) w),
  'the birthday link never returns «Solo per noi» (the Casco has one) to anon'
);
select is_empty(
  $$ select 1 from public.get_public_wishlist_photo(current_setting('test.k_bd'), 'd2000000-0000-4000-8000-000000000006') $$,
  'no photo of the Christmas idea through the birthday link'
);
select is(
  public.reserve_public_wishlist_item(current_setting('test.k_bd'), 'd2000000-0000-4000-8000-000000000006', 'Zio Luca',
    'ZYXWVUTSRQPONMLKJIHGFEDCBA9876543210abcdef')::text,
  'not_found',
  'the Christmas idea cannot be taken through the birthday link'
);
reset role;
-- A signed-in adult of the household gets the same public answer (no «Solo per noi»).
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
select ok(
  (select row_to_json(w)::text !~ '(SEGRETO|Taglia|52-56|private_note)'
   from public.get_public_wishlist(current_setting('test.k_bd')) w),
  'the public function never returns «Solo per noi», not even to an adult of the household'
);
reset role;
select is(
  (select count(*)::integer from public.wishlist_reservations r where r.item_id = 'd2000000-0000-4000-8000-000000000006'),
  0,
  'the refused reservations saved nothing'
);

-- No function anon can run mentions «Solo per noi»; the idea of the public page has no such field.
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private')
       and has_function_privilege('anon', p.oid, 'execute')
       and p.prosrc ~ 'private_note' $$,
  'no function executable by anon reads private_note'
);
select ok(
  not exists (
    select 1 from pg_attribute a
    where a.attrelid = (select t.typrelid from pg_type t where t.oid = 'public.public_wishlist_item'::regtype)
      and a.attname = 'private_note'
  )
  and not exists (
    select 1 from pg_proc p
    where p.oid = 'public.get_public_wishlist(text, text)'::regprocedure
      and 'private_note' = any (p.proargnames)
  ),
  'neither the idea of the public page nor get_public_wishlist have a private_note field'
);
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private'
       and p.proname in ('wishlist_next_christmas', 'wishlist_item_shown_on_link', 'wishlist_active_link')
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) $$,
  'the new internal helpers cannot be called by the app'
);

-- ---------------------------------------------------------------------------
-- FN007: a list without ideas cannot be shared, for any occasion
-- ---------------------------------------------------------------------------
delete from public.wishlist_items i
where i.wishlist_id = (select w.id from public.wishlists w where w.member_id = 'a1000000-0000-4000-8000-000000000004');
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.method to 'POST';
select throws_ok(
  $$ select * from public.share_wishlist(p_member_id => 'a1000000-0000-4000-8000-000000000004', p_occasion => 'christmas') $$,
  'FN007', 'wishlist has no items',
  'a list without ideas cannot be shared for Christmas (FN007)'
);
reset role;

select * from finish();
rollback;
