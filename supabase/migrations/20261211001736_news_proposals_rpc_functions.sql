-- Issue #516 (DB-7 «Novità» and «Proposte», point 4): the functions the app calls.
--
-- All security definer with an empty search_path, execute only for authenticated (never
-- anon; policies_and_grants migration). The app never reads the tables of the proposals,
-- of the votes, of the steps, of the state of the Novità or of the preview directly: only
-- these functions, which return the fields the pages show. Never returned: author_user_id,
-- a member, a household, the name or the email of who proposes or votes, the thank_by_name
-- of somebody else, the list of the voters, proposal_id of a release.
--
-- Novità (every signed-in account, also without a household): get_news_status(),
-- get_news(), mark_news_opened(), mark_news_sheet_shown().
-- Proposals and preview (an adult with an account of a household): list_proposals(),
-- list_my_proposals(), get_proposal(), submit_proposal(), set_proposal_vote(),
-- get_preview_group(), set_preview_group(), list_active_preview_features(),
-- answer_preview(). Only a session (the author and his own data, so the consent can always
-- be withdrawn and the data always exported, also after leaving the household):
-- set_proposal_thanks(), get_my_proposals_export().
--
-- Error codes (point 9; messages never contain titles, names or ids):
-- - P0001 «use POST»: every function, before reading anything (method other than POST);
-- - 42501: no session; no row of household_members for the proposals and the preview;
-- - 22004: a required argument is null;
-- - 22023: unknown filter; title empty or longer than 80 after the trim; body over 500;
-- - P0002: proposal missing or not visible (vote), not of the caller (name); release missing
--   or not published; feature in preview not active for the household;
-- - 55000: vote on a status that cannot be voted; sheet of a release that is not major or
--   not the latest major;
-- - FN015: a sixth 'received' proposal of the same account (reserved in #516).
--
-- Retries (DATABASE.md, «Retry idempotenti»): submit_proposal() takes p_client_request_id;
-- the same value again from the same account gives the saved id before every other check.
--
-- Locks: submit_proposal() takes only pg_advisory_xact_lock on the account, with the prefix
-- 'feature_proposals:' (a namespace distinct from the lock of a household, which hashes the
-- bare id), before counting the 'received' proposals (LEZIONI: limit per adult). No other
-- function takes a lock of its own: they never take the lock of a household (lock order of
-- the household_lock_order migration not involved).
--
-- Every function that writes as the owner catches the errors of class 23 and raises them
-- again without detail (private.raise_without_detail(), #706). No notification is written
-- (answer 65 of Francesco; the one for 'released' is out of DB-7).

-- ===========================================================================
-- Callers
-- ===========================================================================

-- The account of the session, or 42501.
create or replace function private.news_caller()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- The account of the session as an adult with an account of a household, or 42501. Returns
-- the account, the member and the household. No lock.
create or replace function private.proposal_caller()
returns table (user_id uuid, member_id uuid, household_id uuid)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := private.news_caller();
  v_member_id uuid;
  v_household_id uuid;
begin
  select m.id, m.household_id into v_member_id, v_household_id
  from public.household_members m
  where m.user_id = v_uid
    and m.kind = 'adult';

  if v_member_id is null then
    raise exception 'permission denied: an adult with an account of a household is required' using errcode = '42501';
  end if;

  user_id := v_uid;
  member_id := v_member_id;
  household_id := v_household_id;
  return next;
end;
$$;

-- ===========================================================================
-- Novità
-- ===========================================================================

-- The dot of the Novità: how many published releases are new for the caller, the headline of
-- the newest of them, and the sheet: the latest published major release overall (with its
-- highlights), only when it is new for the caller and not the one already shown. Reads only.
create or replace function public.get_news_status()
returns table (new_count integer, headline text, sheet jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_baseline timestamptz;
  v_major public.app_releases;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := private.news_caller();
  v_baseline := private.news_baseline(v_uid);

  select count(*)::integer, (array_agg(r.headline order by r.published_at desc, r.id desc))[1]
  into new_count, headline
  from public.app_releases r
  where r.published_at <= now()
    and r.published_at > v_baseline;

  select r.* into v_major
  from public.app_releases r
  where r.kind = 'major'
    and r.published_at <= now()
  order by r.published_at desc, r.id desc
  limit 1;

  sheet := null;
  if v_major.id is not null
     and v_major.published_at > v_baseline
     and v_major.id is distinct from (
       select s.last_sheet_release_id from public.user_news_states s where s.user_id = v_uid
     ) then
    select jsonb_build_object(
      'id', v_major.id,
      'published_at', v_major.published_at,
      'kind', v_major.kind,
      'title', v_major.title,
      'body', v_major.body,
      'headline', v_major.headline,
      'try_path', v_major.try_path,
      'is_new', true,
      'credit', c.credit,
      'credit_name', c.credit_name,
      'highlights', private.news_highlights(v_major.id)
    )
    into sheet
    from private.proposal_credit(v_major.proposal_id) c;
  end if;

  return next;
end;
$$;

-- The published releases, from the newest. is_new is computed against the last opening
-- before this call (this function writes nothing: mark_news_opened() is separate).
create or replace function public.get_news()
returns table (
  id uuid,
  published_at timestamptz,
  kind public.release_kind,
  title text,
  body text,
  headline text,
  try_path text,
  is_new boolean,
  credit text,
  credit_name text,
  highlights jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_baseline timestamptz;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := private.news_caller();
  v_baseline := private.news_baseline(v_uid);

  return query
  select r.id, r.published_at, r.kind, r.title, r.body, r.headline, r.try_path,
         coalesce(r.published_at > v_baseline, false),
         c.credit, c.credit_name,
         private.news_highlights(r.id)
  from public.app_releases r
  cross join lateral private.proposal_credit(r.proposal_id) c
  where r.published_at <= now()
  order by r.published_at desc, r.id desc;
end;
$$;

-- The caller opened the Novità: from now on nothing published so far is new.
create or replace function public.mark_news_opened()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := private.news_caller();

  insert into public.user_news_states (user_id, last_opened_at)
  values (v_uid, now())
  on conflict (user_id) do update
    set last_opened_at = excluded.last_opened_at;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- The sheet of p_release_id was shown to the caller: it is not shown again. Only the latest
-- published major release (55000 otherwise; P0002 when missing or not yet published).
-- Idempotent: the same release again changes nothing. It does not touch last_opened_at (the
-- sheet does not turn off the dot).
create or replace function public.mark_news_sheet_shown(p_release_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_release public.app_releases;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := private.news_caller();

  if p_release_id is null then
    raise exception 'a release is required' using errcode = '22004';
  end if;

  select r.* into v_release
  from public.app_releases r
  where r.id = p_release_id
    and r.published_at <= now();

  if v_release.id is null then
    raise exception 'release not found' using errcode = 'P0002';
  end if;

  if v_release.kind <> 'major' or exists (
    select 1
    from public.app_releases r
    where r.kind = 'major'
      and r.published_at <= now()
      and (r.published_at, r.id) > (v_release.published_at, v_release.id)
  ) then
    raise exception 'only the latest major release has a sheet' using errcode = '55000';
  end if;

  insert into public.user_news_states (user_id, last_sheet_release_id, sheet_shown_at)
  values (v_uid, v_release.id, now())
  on conflict (user_id) do update
    set last_sheet_release_id = excluded.last_sheet_release_id,
        sheet_shown_at = excluded.sheet_shown_at
    where public.user_news_states.last_sheet_release_id is distinct from excluded.last_sheet_release_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- ===========================================================================
-- Proposals: read
-- ===========================================================================

-- The published proposals of a filter, at most 50 (B6 question 5):
-- - top: new, reviewing, planned, in_progress; votes desc, then published_at desc;
-- - new: new; published_at desc;
-- - in_progress: planned, in_progress; votes desc;
-- - done: released; released_at desc;
-- the same value: id.
create or replace function public.list_proposals(p_filter text)
returns table (
  id uuid,
  title text,
  status public.proposal_status,
  planned_month date,
  released_at timestamptz,
  vote_count integer,
  voted_by_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_statuses public.proposal_status[];
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.user_id into v_uid from private.proposal_caller() c;

  if p_filter is null then
    raise exception 'a filter is required' using errcode = '22004';
  end if;

  v_statuses := case p_filter
    when 'top' then array['new', 'reviewing', 'planned', 'in_progress']::public.proposal_status[]
    when 'new' then array['new']::public.proposal_status[]
    when 'in_progress' then array['planned', 'in_progress']::public.proposal_status[]
    when 'done' then array['released']::public.proposal_status[]
  end;

  if v_statuses is null then
    raise exception 'unknown filter' using errcode = '22023';
  end if;

  return query
  select p.id, p.title, p.status, p.planned_month, p.released_at, v.vote_count, v.voted_by_me
  from public.feature_proposals p
  cross join lateral (
    select count(*)::integer as vote_count, coalesce(bool_or(x.user_id = v_uid), false) as voted_by_me
    from public.feature_proposal_votes x
    where x.proposal_id = p.id
  ) v
  where p.published_at is not null
    and p.status = any (v_statuses)
    and private.proposal_visible(p.id, v_uid)
  order by
    case when p_filter in ('top', 'in_progress') then v.vote_count end desc nulls last,
    case when p_filter in ('top', 'new') then p.published_at end desc nulls last,
    case when p_filter = 'done' then p.released_at end desc nulls last,
    p.id
  limit 50;
end;
$$;

-- Every proposal of the caller, from the newest, published or not ([L5] of B6).
create or replace function public.list_my_proposals()
returns table (
  id uuid,
  title text,
  area public.proposal_area,
  status public.proposal_status,
  planned_month date,
  created_at timestamptz,
  released_at timestamptz,
  is_published boolean,
  thank_by_name boolean,
  vote_count integer,
  voted_by_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.user_id into v_uid from private.proposal_caller() c;

  return query
  select p.id, p.title, p.area, p.status, p.planned_month, p.created_at, p.released_at,
         p.published_at is not null, p.thank_by_name, v.vote_count, v.voted_by_me
  from public.feature_proposals p
  cross join lateral (
    select count(*)::integer as vote_count, coalesce(bool_or(x.user_id = v_uid), false) as voted_by_me
    from public.feature_proposal_votes x
    where x.proposal_id = p.id
  ) v
  where p.author_user_id = v_uid
  order by p.created_at desc, p.id;
end;
$$;

-- One proposal with its steps: zero rows when it does not exist or is not visible to the
-- caller (the two cases cannot be told apart). thank_by_name only for the author.
create or replace function public.get_proposal(p_id uuid)
returns table (
  id uuid,
  title text,
  body text,
  area public.proposal_area,
  status public.proposal_status,
  planned_month date,
  created_at timestamptz,
  released_at timestamptz,
  vote_count integer,
  voted_by_me boolean,
  is_mine boolean,
  is_published boolean,
  thank_by_name boolean,
  steps jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.user_id into v_uid from private.proposal_caller() c;

  if p_id is null then
    raise exception 'a proposal is required' using errcode = '22004';
  end if;

  return query
  select p.id, p.title, p.body, p.area, p.status, p.planned_month, p.created_at, p.released_at,
         v.vote_count, v.voted_by_me,
         -- Never null: a released proposal whose author deleted the account has no author.
         coalesce(p.author_user_id = v_uid, false),
         p.published_at is not null,
         case when p.author_user_id = v_uid then p.thank_by_name end,
         coalesce(
           (select jsonb_agg(
                     jsonb_build_object('status', s.status, 'happened_on', s.happened_on, 'team_note', s.team_note)
                     order by s.happened_on, s.created_at, s.id
                   )
            from public.feature_proposal_steps s
            where s.proposal_id = p.id),
           '[]'::jsonb
         )
  from public.feature_proposals p
  cross join lateral (
    select count(*)::integer as vote_count, coalesce(bool_or(x.user_id = v_uid), false) as voted_by_me
    from public.feature_proposal_votes x
    where x.proposal_id = p.id
  ) v
  where p.id = p_id
    and private.proposal_visible(p.id, v_uid);
end;
$$;

-- ===========================================================================
-- Proposals: write
-- ===========================================================================

-- A new proposal of the caller, 'received' (seen only by him until the team reads it), with
-- his vote and the step 'received' of today in Europe/Rome; all or nothing. Order:
-- (1) session and member; (2) the same p_client_request_id again: the saved id, before every
-- other check; (3) the texts, trimmed; (4) the lock of the account, then at most 5
-- 'received' proposals (FN015); (5) the writes.
create or replace function public.submit_proposal(
  p_title text,
  p_body text,
  p_thank_by_name boolean,
  p_client_request_id uuid
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_id uuid;
  v_title text;
  v_body text;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.user_id into v_uid from private.proposal_caller() c;

  if p_client_request_id is null then
    raise exception 'a request id is required' using errcode = '22004';
  end if;

  select p.id into v_id
  from public.feature_proposals p
  where p.author_user_id = v_uid
    and p.client_request_id = p_client_request_id;
  if v_id is not null then
    return v_id;
  end if;

  if p_title is null or p_thank_by_name is null then
    raise exception 'a title and the choice about the name are required' using errcode = '22004';
  end if;

  v_title := btrim(p_title, E' \t\r\n');
  v_body := btrim(coalesce(p_body, ''), E' \t\r\n');
  if char_length(v_title) not between 1 and 80 then
    raise exception 'the title has 1 to 80 characters' using errcode = '22023';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'the description has at most 500 characters' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('feature_proposals:' || v_uid::text, 0));

  -- The same request may have been saved while waiting for the lock.
  select p.id into v_id
  from public.feature_proposals p
  where p.author_user_id = v_uid
    and p.client_request_id = p_client_request_id;
  if v_id is not null then
    return v_id;
  end if;

  if (
    select count(*)
    from public.feature_proposals p
    where p.author_user_id = v_uid
      and p.status = 'received'
  ) >= 5 then
    raise exception 'at most 5 proposals not yet read by the team' using errcode = 'FN015';
  end if;

  insert into public.feature_proposals (
    author_user_id, title, body, thank_by_name, thank_by_name_changed_at, client_request_id
  )
  values (
    v_uid, v_title, v_body, p_thank_by_name,
    case when p_thank_by_name then now() end,
    p_client_request_id
  )
  returning id into v_id;

  insert into public.feature_proposal_votes (proposal_id, user_id)
  values (v_id, v_uid);

  insert into public.feature_proposal_steps (proposal_id, status, happened_on)
  values (v_id, 'received', (now() at time zone 'Europe/Rome')::date);

  return v_id;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- The vote of the caller on a visible proposal: on or off, idempotent. Only on new,
-- reviewing, planned, in_progress (55000 otherwise, also on his own 'received'). Returns the
-- count and the vote of the caller, never the voters.
create or replace function public.set_proposal_vote(p_proposal_id uuid, p_voted boolean)
returns table (vote_count integer, voted_by_me boolean)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid;
  v_status public.proposal_status;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.user_id into v_uid from private.proposal_caller() c;

  if p_proposal_id is null or p_voted is null then
    raise exception 'a proposal and a vote are required' using errcode = '22004';
  end if;

  select p.status into v_status
  from public.feature_proposals p
  where p.id = p_proposal_id
    and private.proposal_visible(p.id, v_uid);

  if v_status is null then
    raise exception 'proposal not found' using errcode = 'P0002';
  end if;

  if v_status not in ('new', 'reviewing', 'planned', 'in_progress') then
    raise exception 'this proposal cannot be voted' using errcode = '55000';
  end if;

  if p_voted then
    insert into public.feature_proposal_votes (proposal_id, user_id)
    values (p_proposal_id, v_uid)
    on conflict (proposal_id, user_id) do nothing;
  else
    delete from public.feature_proposal_votes x
    where x.proposal_id = p_proposal_id
      and x.user_id = v_uid;
  end if;

  select count(*)::integer, coalesce(bool_or(x.user_id = v_uid), false)
  into vote_count, voted_by_me
  from public.feature_proposal_votes x
  where x.proposal_id = p_proposal_id;

  return next;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- «Ringraziami con il nome»: only the author, in every state (P0002 otherwise, as when it does
-- not exist). thank_by_name_changed_at only when the value changes. Only a session is needed:
-- the consent can always be withdrawn.
create or replace function public.set_proposal_thanks(p_id uuid, p_on boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := private.news_caller();

  if p_id is null or p_on is null then
    raise exception 'a proposal and a choice are required' using errcode = '22004';
  end if;

  if not exists (
    select 1 from public.feature_proposals p where p.id = p_id and p.author_user_id = v_uid
  ) then
    raise exception 'proposal not found' using errcode = 'P0002';
  end if;

  update public.feature_proposals p
  set thank_by_name = p_on,
      thank_by_name_changed_at = now()
  where p.id = p_id
    and p.author_user_id = v_uid
    and p.thank_by_name is distinct from p_on;

  return p_on;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- «I tuoi dati» (§7): only data of the caller. proposals: his own with their steps; votes:
-- title and date of the proposals he voted that he still sees; news: his state of the
-- Novità; preview_answers: his answers. No id, no author, no vote of somebody else. Only a
-- session is needed (right of access, also after leaving the household).
create or replace function public.get_my_proposals_export()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  v_uid := private.news_caller();

  return jsonb_build_object(
    'proposals', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'title', p.title,
                 'body', p.body,
                 'area', p.area,
                 'status', p.status,
                 'thank_by_name', p.thank_by_name,
                 -- The proof of the consent about the name (review of PR #746).
                 'thank_by_name_changed_at', p.thank_by_name_changed_at,
                 'created_at', p.created_at,
                 'published_at', p.published_at,
                 'released_at', p.released_at,
                 'steps', coalesce((
                   select jsonb_agg(
                            jsonb_build_object('status', s.status, 'happened_on', s.happened_on, 'team_note', s.team_note)
                            order by s.happened_on, s.created_at, s.id
                          )
                   from public.feature_proposal_steps s
                   where s.proposal_id = p.id
                 ), '[]'::jsonb)
               )
               order by p.created_at desc, p.id
             )
      from public.feature_proposals p
      where p.author_user_id = v_uid
    ), '[]'::jsonb),
    'votes', coalesce((
      select jsonb_agg(jsonb_build_object('title', p.title, 'voted_at', x.created_at) order by x.created_at desc, x.id)
      from public.feature_proposal_votes x
      join public.feature_proposals p on p.id = x.proposal_id
      where x.user_id = v_uid
        and private.proposal_visible(p.id, v_uid)
    ), '[]'::jsonb),
    'news', (
      select jsonb_build_object('last_opened_at', s.last_opened_at, 'sheet_shown_at', s.sheet_shown_at)
      from public.user_news_states s
      where s.user_id = v_uid
    ),
    'preview_answers', coalesce((
      select jsonb_agg(
               jsonb_build_object('name', f.name, 'answer', a.answer, 'answered_at', a.answered_at)
               order by a.answered_at desc, a.id
             )
      from public.preview_feedback a
      join public.household_members m on m.id = a.member_id
      join public.preview_features f on f.id = a.feature_id
      where m.user_id = v_uid
    ), '[]'::jsonb)
  );
end;
$$;

-- ===========================================================================
-- Preview group
-- ===========================================================================

-- The preview group of a household: one row, enabled or not; enabled_by_name is the current
-- name of the member who turned it on, only of the same household (null when he left).
create or replace function private.preview_group_of(p_household_id uuid)
returns table (enabled boolean, enabled_at timestamptz, enabled_by_name text)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  select true, g.enabled_at, m.name
  into enabled, enabled_at, enabled_by_name
  from public.household_preview_groups g
  left join public.household_members m
    on m.id = g.enabled_by_member_id
   and m.household_id = g.household_id
  where g.household_id = p_household_id;

  if enabled is null then
    enabled := false;
    enabled_at := null;
    enabled_by_name := null;
  end if;
  return next;
end;
$$;

create or replace function public.get_preview_group()
returns table (enabled boolean, enabled_at timestamptz, enabled_by_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_household_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.household_id into v_household_id from private.proposal_caller() c;

  return query select g.enabled, g.enabled_at, g.enabled_by_name from private.preview_group_of(v_household_id) g;
end;
$$;

-- On: the household enters the group with the caller and now() (already in: unchanged). Off:
-- the row goes. Idempotent; the answers stay.
create or replace function public.set_preview_group(p_on boolean)
returns table (enabled boolean, enabled_at timestamptz, enabled_by_name text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_member_id uuid;
  v_household_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.member_id, c.household_id into v_member_id, v_household_id from private.proposal_caller() c;

  if p_on is null then
    raise exception 'a choice is required' using errcode = '22004';
  end if;

  if p_on then
    insert into public.household_preview_groups (household_id, enabled_by_member_id, enabled_at)
    values (v_household_id, v_member_id, now())
    on conflict (household_id) do nothing;
  else
    delete from public.household_preview_groups g where g.household_id = v_household_id;
  end if;

  return query select g.enabled, g.enabled_at, g.enabled_by_name from private.preview_group_of(v_household_id) g;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;

-- The features in preview for the household of the caller, with his answer. Outside the
-- group: zero rows.
create or replace function public.list_active_preview_features()
returns table (key text, name text, spaces_href text, ends_on date, my_answer public.preview_answer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_member_id uuid;
  v_household_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.member_id, c.household_id into v_member_id, v_household_id from private.proposal_caller() c;

  return query
  select f.key, f.name, f.spaces_href, f.ends_on, a.answer
  from private.preview_active_features(v_household_id) f
  left join public.preview_feedback a
    on a.feature_id = f.id
   and a.member_id = v_member_id
  order by f.ends_on, f.key;
end;
$$;

-- The answer of the caller to a feature active for his household (P0002 otherwise): a new
-- one, or the previous one moved.
create or replace function public.answer_preview(p_feature_key text, p_answer public.preview_answer)
returns public.preview_answer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_household_id uuid;
  v_feature_id uuid;
begin
  if coalesce(current_setting('request.method', true), '') not in ('', 'POST') then
    raise exception 'use POST' using errcode = 'P0001';
  end if;

  select c.member_id, c.household_id into v_member_id, v_household_id from private.proposal_caller() c;

  if p_feature_key is null or p_answer is null then
    raise exception 'a feature and an answer are required' using errcode = '22004';
  end if;

  select f.id into v_feature_id
  from private.preview_active_features(v_household_id) f
  where f.key = p_feature_key;

  if v_feature_id is null then
    raise exception 'feature not available' using errcode = 'P0002';
  end if;

  insert into public.preview_feedback (household_id, member_id, feature_id, answer, answered_at)
  values (v_household_id, v_member_id, v_feature_id, p_answer, now())
  on conflict (member_id, feature_id) do update
    set answer = excluded.answer,
        answered_at = excluded.answered_at;

  return p_answer;
exception
  when integrity_constraint_violation then
    perform private.raise_without_detail(sqlstate, sqlerrm);
end;
$$;
