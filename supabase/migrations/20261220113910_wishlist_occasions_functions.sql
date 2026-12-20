-- Issue #864 (for page A15 #548, docs/specifiche/548-liste-desideri.md §4 and §7): the
-- occasions and «Solo per noi» in the triggers and the functions of the wish list.
--
-- 1. Triggers (every role, administrative key included):
--    - private.wishlist_items_before_write(): private_note normalised as note (empty → null)
--      and checked (1-80) before the check constraints, with a message without values;
--    - private.wishlist_share_links_before_update(): the occasion of a link never changes.
--    Both stay security invoker and call nothing in the schema private: service_role has no
--    usage on it (lesson of #863), and the page tests write with the administrative key.
-- 2. Helpers (private, database owner only):
--    - private.wishlist_next_christmas(p_today): the next 25 December, p_today included;
--    - private.wishlist_item_shown_on_link(item occasion, link occasion): the only rule of
--      which ideas a link shows (lesson: one source for a visibility rule). Used by the three
--      public functions.
-- 3. Page functions (new signatures, old ones dropped: PostgREST must not choose between
--    two functions with the same name). The new arguments are last and have a default, so
--    the calls of the page of today (#32) keep working unchanged:
--    - add_wishlist_item(…, p_occasion, p_private_note): p_occasion default 'birthday' (the
--      only occasion of page #32; the page A15 always sends it), null → 22004;
--      p_private_note optional (null or empty = none);
--    - update_wishlist_item(p_item_id, p_title, p_note, p_occasion, p_private_note): also
--      changes the occasion (null or omitted = unchanged, so the page #32 does not move its
--      ideas) and «Solo per noi» (null or empty = none, the same rule as p_note: the call
--      sends the full new state of the texts);
--    - share_wishlist(p_member_id, p_occasion): p_occasion default 'birthday' (behaviour of
--      page #32). christmas needs no birth date; birthday needs it (FN006); none = the
--      nearest of the two (Christmas without birth date; on the same day the birthday, as
--      the order of the pills). An active link is returned as it is, whatever its occasion.
--      The result has one more column, occasion.
-- 4. Public functions (#33, D2), signatures unchanged:
--    - get_public_wishlist(): one more column, occasion (of the link; null when inactive);
--      only the ideas of the occasion of the link and those without occasion. Never
--      private_note (public.public_wishlist_item has no such field);
--    - get_public_wishlist_photo() and reserve_public_wishlist_item(): only the ideas the
--      page shows (an idea of another occasion is «not found», as an idea of another list).
--    private.wishlist_active_link() returns also the occasion of the link.
--
-- Errors (unchanged, #706: messages without titles, names, notes or codes):
-- 22004 a required argument is null; 23514 a value not allowed (private_note longer than 80
-- included); 42501 not of the caller's household; FN005 50 ideas; FN006 birth date required
-- (birthday only); FN007 list without ideas. Every function that writes as the owner raises
-- the errors of class 23 again without detail (private.raise_without_detail).
-- Execute grants are in the wishlist_occasions_grants migration.

-- ===========================================================================
-- 1. Triggers
-- ===========================================================================

-- Same function as the wishlist_functions_and_triggers migration (#259), plus private_note.
create or replace function private.wishlist_items_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- Maximum number of ideas of a list, taken or not (#32 §5 rule 6). The only place of
  -- this number in the database; the app has its own constant.
  c_max_items constant integer := 50;
  v_count integer;
begin
  new.title := btrim(regexp_replace(new.title, '\s+', ' ', 'g'));
  new.url := nullif(btrim(new.url), '');
  new.shop_name := nullif(btrim(regexp_replace(new.shop_name, '\s+', ' ', 'g')), '');
  new.note := nullif(btrim(regexp_replace(new.note, '\s+', ' ', 'g')), '');
  -- #864: «Solo per noi», the same normalisation as the note.
  new.private_note := nullif(btrim(regexp_replace(new.private_note, '\s+', ' ', 'g')), '');

  -- The same rules as the check constraints, verified here first: a failing check makes
  -- Postgres write the whole row (title, link, notes) in its log, this message has no values.
  if char_length(new.title) not between 1 and 80
     or char_length(new.url) not between 1 and 2000
     or new.url !~* '^https?://[^/?#\s]+'
     or new.url ~ '\s'
     or char_length(new.shop_name) not between 1 and 40
     or new.price_cents not between 1 and 9999999
     or char_length(new.note) not between 1 and 80
     or char_length(new.private_note) not between 1 and 80 then
    raise exception 'a field of the idea is not valid' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.household_id is distinct from old.household_id
       or new.wishlist_id is distinct from old.wishlist_id
       or new.created_at is distinct from old.created_at then
      raise exception 'this field of an idea cannot be changed' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.wishlist_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('public.wishlist_items:' || new.wishlist_id::text, 0));

    select count(*) into v_count
    from public.wishlist_items i
    where i.wishlist_id = new.wishlist_id;

    if v_count >= c_max_items then
      raise exception 'wishlist item limit reached' using errcode = 'FN005';
    end if;
  end if;

  return new;
end;
$$;

-- Same function as the wishlist_functions_and_triggers migration (#259), plus: the occasion
-- of a link never changes (a link shared for Christmas never starts showing the birthday
-- ideas). To share for another occasion the link is disabled and a new one is created.
create or replace function private.wishlist_share_links_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.household_id is distinct from old.household_id
     or new.wishlist_id is distinct from old.wishlist_id
     or new.code is distinct from old.code
     or new.occasion is distinct from old.occasion
     or new.created_at is distinct from old.created_at then
    raise exception 'this field of a link cannot be changed' using errcode = '42501';
  end if;
  if old.disabled_at is not null and new.disabled_at is distinct from old.disabled_at then
    raise exception 'a disabled link cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ===========================================================================
-- 2. Helpers
-- ===========================================================================

-- The next Christmas from p_today (included): 25 December of this year, or of the next one
-- from 26 December (§2: the 25th is still «this» Christmas).
create or replace function private.wishlist_next_christmas(p_today date)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when make_date(extract(year from p_today)::integer, 12, 25) >= p_today
    then make_date(extract(year from p_today)::integer, 12, 25)
    else make_date(extract(year from p_today)::integer + 1, 12, 25)
  end;
$$;

-- Whether a link for p_link_occasion shows an idea for p_item_occasion: the ideas of that
-- occasion and those without occasion (§4, §7 point 7). The only place of this rule.
create or replace function private.wishlist_item_shown_on_link(
  p_item_occasion public.wishlist_occasion,
  p_link_occasion public.wishlist_occasion
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_item_occasion = 'none' or p_item_occasion = p_link_occasion, false);
$$;

-- ===========================================================================
-- 3. Page functions
-- ===========================================================================

drop function if exists public.add_wishlist_item(uuid, text, text, text, integer, text, text, text);

-- ---------------------------------------------------------------------------
-- RPC (write): «Aggiungi un'idea» (#32 §5, A15 #548). Adds an idea to the list of the child,
-- and creates the list with the first idea. Returns the id of the new idea.
-- - p_title: the title (written by the user, or read from the shop by the server of the
--   app), 1-80 after normalisation;
-- - p_url, p_shop_name, p_price_cents: read from the shop by the server of the app;
--   optional. That an adult of the household writes them by hand is accepted (#32 Dati
--   punto 4: data of their own household);
-- - p_note: «Nota per chi regala», optional (empty = none); shown on the public page;
-- - p_photo_base64 + p_photo_content_type: the reduced copy of the photo made by the server
--   of the app (WebP or JPEG, at most 100 KB once decoded), both or neither. The photo is
--   stored with the idea, in the same transaction: it belongs to that idea only;
-- - p_occasion (#864): christmas, birthday or none; omitted = birthday (page #32), null is
--   refused (22004);
-- - p_private_note (#864): «Solo per noi», optional (empty = none), 1-80; never on the
--   public page.
-- The author is the member of the session. Everything is saved or nothing is.
-- ---------------------------------------------------------------------------
create or replace function public.add_wishlist_item(
  p_member_id uuid,
  p_title text,
  p_url text default null,
  p_shop_name text default null,
  p_price_cents integer default null,
  p_note text default null,
  p_photo_base64 text default null,
  p_photo_content_type text default null,
  p_occasion public.wishlist_occasion default 'birthday',
  p_private_note text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_child public.household_members;
  v_wishlist_id uuid;
  v_item_id uuid;
  v_photo bytea;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_child := private.wishlist_caller_child(p_member_id);

  if p_title is null or p_occasion is null then
    raise exception 'title and occasion are required' using errcode = '22004';
  end if;

  if (p_photo_base64 is null) <> (p_photo_content_type is null) then
    raise exception 'photo and content type go together' using errcode = '22023';
  end if;

  if p_photo_base64 is not null then
    begin
      v_photo := decode(p_photo_base64, 'base64');
    exception when others then
      raise exception 'the photo is not valid' using errcode = '22023';
    end;
  end if;

  -- The list is created with the first idea; two first ideas at the same time both find it.
  insert into public.wishlists (household_id, member_id)
  values (v_child.household_id, v_child.id)
  on conflict (member_id) do nothing;

  select w.id into v_wishlist_id
  from public.wishlists w
  where w.member_id = v_child.id
    and w.household_id = v_child.household_id;

  -- The limit of 50 is checked by the before insert trigger, under the lock of the list.
  insert into public.wishlist_items (
    household_id, wishlist_id, title, url, shop_name, price_cents, note, added_by_member_id,
    occasion, private_note
  )
  values (
    v_child.household_id, v_wishlist_id, p_title, p_url, p_shop_name, p_price_cents, p_note,
    (select private.current_member_id()), p_occasion, p_private_note
  )
  returning id into v_item_id;

  if v_photo is not null then
    insert into public.wishlist_item_photos (item_id, household_id, content_type, data)
    values (v_item_id, v_child.household_id, p_photo_content_type, v_photo);
  end if;

  return v_item_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

drop function if exists public.update_wishlist_item(uuid, text, text);

-- ---------------------------------------------------------------------------
-- RPC (write): «Salva» of an idea (#32 §7, A15 #548): the title (required, 1-80), the note
-- (null or empty = none), the occasion (#864: null or omitted = unchanged) and «Solo per
-- noi» (#864: null or empty = none). Link, shop, price and photo never change: to change
-- the link the idea is deleted and added again. An idea already taken can be changed too.
-- ---------------------------------------------------------------------------
create or replace function public.update_wishlist_item(
  p_item_id uuid,
  p_title text,
  p_note text default null,
  p_occasion public.wishlist_occasion default null,
  p_private_note text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_household_id uuid := (select public.current_household_id());
  v_rows integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  if (select auth.uid()) is null or v_household_id is null then
    raise exception 'permission denied for the wish list' using errcode = '42501';
  end if;

  if p_item_id is null or p_title is null then
    raise exception 'idea and title are required' using errcode = '22004';
  end if;

  update public.wishlist_items i
  set title = p_title,
      note = p_note,
      occasion = coalesce(p_occasion, i.occasion),
      private_note = p_private_note
  where i.id = p_item_id
    and i.household_id = v_household_id;

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'permission denied for the wish list' using errcode = '42501';
  end if;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

drop function if exists public.share_wishlist(uuid);

-- ---------------------------------------------------------------------------
-- RPC (write): «Condividi» (#32 §6, A15 #548 §4). Returns the active link of the list of the
-- child, or creates one for p_occasion:
-- - christmas: occasion_date = the next 25 December (day of Rome, today included); no birth
--   date needed;
-- - birthday (default, behaviour of page #32): the next birthday of the child (FN006 without
--   birth date);
-- - none: the nearest of the two; Christmas when the child has no birth date; the birthday
--   when they fall on the same day;
-- - expires_at: 00:00 of Rome of the second day after the occasion;
-- - code: 256 random bits by the column default.
-- An active link is returned as it is, whatever its occasion (also when the list has no
-- ideas any more, or the birth date was removed after it was created): to share for
-- another occasion the link is disabled first. To create a new link the list needs at least
-- one idea (FN007). An open link already expired is closed (disabled_at = now()) before the
-- new one is created: at most one open link per list (unique index), so at most one active
-- link, also when adults of the household press «Condividi» together (lock per child).
-- p_occasion null is refused (22004).
-- Returns one row: code, occasion_date, expires_at, occasion.
-- ---------------------------------------------------------------------------
create or replace function public.share_wishlist(
  p_member_id uuid,
  p_occasion public.wishlist_occasion default 'birthday'
)
returns table (
  code text,
  occasion_date date,
  expires_at timestamptz,
  occasion public.wishlist_occasion
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_child public.household_members;
  v_wishlist_id uuid;
  v_open public.wishlist_share_links;
  v_today date := (now() at time zone 'Europe/Rome')::date;
  v_occasion public.wishlist_occasion;
  v_day date;
  v_birthday date;
  v_christmas date;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_child := private.wishlist_caller_child(p_member_id);

  if p_occasion is null then
    raise exception 'the occasion is required' using errcode = '22004';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.wishlist_share_links:' || v_child.id::text, 0));

  select w.id into v_wishlist_id
  from public.wishlists w
  where w.member_id = v_child.id
    and w.household_id = v_child.household_id;

  if v_wishlist_id is not null then
    select l.* into v_open
    from public.wishlist_share_links l
    where l.wishlist_id = v_wishlist_id
      and l.disabled_at is null
    for update;

    if v_open.id is not null and v_open.expires_at > now() then
      return query select v_open.code, v_open.occasion_date, v_open.expires_at, v_open.occasion;
      return;
    end if;
  end if;

  v_christmas := private.wishlist_next_christmas(v_today);
  if v_child.birth_date is not null then
    v_birthday := private.wishlist_next_birthday(v_child.birth_date, v_today);
  end if;

  if p_occasion = 'christmas' then
    v_occasion := 'christmas';
    v_day := v_christmas;
  elsif p_occasion = 'birthday' then
    if v_birthday is null then
      raise exception 'birth date required' using errcode = 'FN006';
    end if;
    v_occasion := 'birthday';
    v_day := v_birthday;
  elsif v_birthday is not null and v_birthday <= v_christmas then
    v_occasion := 'birthday';
    v_day := v_birthday;
  else
    v_occasion := 'christmas';
    v_day := v_christmas;
  end if;

  if v_wishlist_id is null or not exists (
    select 1 from public.wishlist_items i where i.wishlist_id = v_wishlist_id
  ) then
    raise exception 'wishlist has no items' using errcode = 'FN007';
  end if;

  if v_open.id is not null then
    update public.wishlist_share_links l
    set disabled_at = now()
    where l.id = v_open.id;
  end if;

  insert into public.wishlist_share_links as l (household_id, wishlist_id, occasion, occasion_date, expires_at)
  values (v_child.household_id, v_wishlist_id, v_occasion, v_day, private.wishlist_link_expires_at(v_day))
  returning l.* into v_open;

  return query select v_open.code, v_open.occasion_date, v_open.expires_at, v_open.occasion;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- 4. Public functions (#33, D2)
-- ===========================================================================

-- The active link of a code, or no row. Same function as the wishlist_public_functions
-- migration (#259), plus the occasion of the link: the output changes, so it is dropped
-- and created again (grants in the wishlist_occasions_grants migration).
drop function if exists private.wishlist_active_link(text);

create function private.wishlist_active_link(p_code text)
returns table (
  link_id uuid,
  household_id uuid,
  wishlist_id uuid,
  occasion public.wishlist_occasion,
  occasion_date date,
  child_name text,
  child_color public.member_color
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.household_id, l.wishlist_id, l.occasion, l.occasion_date, m.name, m.color
  from public.wishlist_share_links l
  join public.wishlists w
    on w.id = l.wishlist_id
   and w.household_id = l.household_id
  join public.household_members m
    on m.id = w.member_id
   and m.household_id = w.household_id
   and m.kind = 'child'
  where p_code ~ '^[0-9a-f]{64}$'
    and l.code = p_code
    and l.disabled_at is null
    and l.expires_at > now();
$$;

-- The output changes (one more column): dropped and created again, same arguments (grants
-- in the wishlist_occasions_grants migration).
drop function if exists public.get_public_wishlist(text, text);

-- ---------------------------------------------------------------------------
-- 1. Reading the public list (#33 §2, §3, Dati punto 1; A15 #548 §4).
--
-- Always exactly one row.
-- - 'inactive' (see the wishlist_public_functions migration) with every other field null;
-- - 'active' with: child_name and child_color; occasion (christmas or birthday) and
--   occasion_month and occasion_day (1-12, 1-31) of the link, never its year; items: the
--   ideas of the list of the link for its occasion and those without occasion
--   (private.wishlist_item_shown_on_link), already in the order of the page: first those
--   not taken by others (free and mine), most recent first; then those taken by others,
--   most recently taken first. Every idea with only the fields of
--   public.public_wishlist_item (never «Solo per noi»). state 'mine' when the fingerprint
--   of p_giver_key (optional) is the one saved with the reservation.
-- Writes nothing.
-- ---------------------------------------------------------------------------
create function public.get_public_wishlist(p_code text, p_giver_key text default null)
returns table (
  status public.wishlist_link_status,
  child_name text,
  child_color public.member_color,
  occasion public.wishlist_occasion,
  occasion_month smallint,
  occasion_day smallint,
  items public.public_wishlist_item[]
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_link record;
  v_found boolean := false;
  v_hash bytea;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select a.* into v_link from private.wishlist_active_link(p_code) a;
  v_found := found;

  if not v_found then
    return query
      select 'inactive'::public.wishlist_link_status, null::text, null::public.member_color,
             null::public.wishlist_occasion, null::smallint, null::smallint,
             null::public.public_wishlist_item[];
    return;
  end if;

  v_hash := private.wishlist_giver_key_hash(p_giver_key, v_link.wishlist_id);

  return query
    with ideas as (
      select
        i.id,
        i.title,
        i.url,
        i.shop_name,
        i.note,
        i.price_cents,
        exists (select 1 from public.wishlist_item_photos p where p.item_id = i.id) as has_photo,
        case
          when r.id is null then 'free'
          when v_hash is not null and r.giver_key_hash = v_hash then 'mine'
          else 'taken'
        end::public.wishlist_item_state as state,
        i.created_at,
        r.created_at as taken_at
      from public.wishlist_items i
      left join public.wishlist_reservations r on r.item_id = i.id
      where i.wishlist_id = v_link.wishlist_id
        and i.household_id = v_link.household_id
        and private.wishlist_item_shown_on_link(i.occasion, v_link.occasion)
    )
    select
      'active'::public.wishlist_link_status,
      v_link.child_name,
      v_link.child_color,
      v_link.occasion,
      extract(month from v_link.occasion_date)::smallint,
      extract(day from v_link.occasion_date)::smallint,
      coalesce(
        (
          select array_agg(
            row(d.id, d.title, d.url, d.shop_name, d.note, d.price_cents, d.has_photo, d.state)::public.public_wishlist_item
            order by
              d.state = 'taken',
              case when d.state = 'taken' then d.taken_at end desc,
              d.created_at desc,
              d.id
          )
          from ideas d
        ),
        '{}'::public.public_wishlist_item[]
      );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. The photo of one idea shown by an active code (#32 Dati punto 6): one row with
-- content_type ('image/webp' or 'image/jpeg') and the bytes in base64 (without line
-- breaks), or no row at all when the code does not work, the idea is not of that list, is
-- of another occasion (#864) or has no photo (same answer in every case). Writes nothing.
-- ---------------------------------------------------------------------------
create or replace function public.get_public_wishlist_photo(p_code text, p_item_id uuid)
returns table (
  content_type text,
  data_base64 text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  return query
    select p.content_type, translate(encode(p.data, 'base64'), E'\n', '')
    from private.wishlist_active_link(p_code) a
    join public.wishlist_items i
      on i.wishlist_id = a.wishlist_id
     and i.household_id = a.household_id
    join public.wishlist_item_photos p
      on p.item_id = i.id
     and p.household_id = i.household_id
    where i.id = p_item_id
      and private.wishlist_item_shown_on_link(i.occasion, a.occasion);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. «Lo regalo io» (#33 §4, Dati punto 2). Same function as the wishlist_public_functions
-- migration (#259, with the handler of #706), with one difference: at step 4 the idea must
-- also be shown by the link (#864: its occasion or none), otherwise 'not_found'.
-- 1. the name, normalised, has 1-40 characters                        -> invalid_name
-- 2. the browser key has 32-128 characters of [A-Za-z0-9+/=_-]       -> invalid_key
-- 3. the code works                                                   -> inactive
-- 4. the idea belongs to the list of that link and the link shows it  -> not_found
-- 5. nobody took the idea yet                                         -> taken
-- 6. fewer than 30 ideas of this list were taken in the last hour     -> rate_limited
-- Then the reservation is saved -> reserved (and the «Regalo preso» notifications).
-- ---------------------------------------------------------------------------
create or replace function public.reserve_public_wishlist_item(
  p_code text,
  p_item_id uuid,
  p_name text,
  p_giver_key text
)
returns public.wishlist_reservation_outcome
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Maximum number of ideas of one list taken in the last hour (#33 Dati punto 2).
  c_max_per_hour constant integer := 30;
  v_name text;
  v_link record;
  v_count integer;
  v_rows integer;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  if char_length(v_name) not between 1 and 40 then
    return 'invalid_name';
  end if;

  if p_giver_key is null or p_giver_key !~ '^[A-Za-z0-9+/=_-]{32,128}$' then
    return 'invalid_key';
  end if;

  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then
    return 'inactive';
  end if;

  select l.id, l.household_id, l.wishlist_id, l.occasion into v_link
  from public.wishlist_share_links l
  join public.wishlists w
    on w.id = l.wishlist_id
   and w.household_id = l.household_id
  where l.code = p_code
    and l.disabled_at is null
    and l.expires_at > now()
  for share of l;

  if not found then
    return 'inactive';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.wishlist_reservations:' || v_link.wishlist_id::text, 0));

  perform 1
  from public.wishlist_items i
  where i.id = p_item_id
    and i.wishlist_id = v_link.wishlist_id
    and i.household_id = v_link.household_id
    and private.wishlist_item_shown_on_link(i.occasion, v_link.occasion)
  for share;

  if not found then
    return 'not_found';
  end if;

  if exists (select 1 from public.wishlist_reservations r where r.item_id = p_item_id) then
    return 'taken';
  end if;

  select count(*) into v_count
  from public.wishlist_reservations r
  join public.wishlist_items i on i.id = r.item_id
  where i.wishlist_id = v_link.wishlist_id
    and r.created_at > now() - interval '1 hour';

  if v_count >= c_max_per_hour then
    return 'rate_limited';
  end if;

  insert into public.wishlist_reservations (household_id, item_id, share_link_id, giver_name, giver_key_hash)
  values (
    v_link.household_id, p_item_id, v_link.id, v_name,
    private.wishlist_giver_key_hash(p_giver_key, v_link.wishlist_id)
  )
  on conflict (item_id) do nothing;

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 'taken';
  end if;

  return 'reserved';
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
